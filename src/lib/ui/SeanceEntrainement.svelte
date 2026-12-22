<script lang="ts">
  // Une question à la fois. Pas de note, pas de temps, arrêt possible à tout
  // moment : la question sans réponse attend le retour de l'élève.
  import { onDestroy, onMount, tick } from 'svelte'
  import type { EtatEntrainement } from '$lib/entrainement/etat.svelte'
  import { QUESTIONS_MAX, placesPrises } from '$lib/entrainement/diagnostic'
  import { tentativesDe } from '$lib/entrainement/journal'
  import { estNotation, remarque } from '$lib/entrainement/libelles'
  import { resultatDe } from '$lib/entrainement/progression'
  import type { Noeud } from '$lib/entrainement/genere/orienter'
  import type { ExercicePrepare, Moteur, ResultatVerification } from '$lib/moteur'
  import { retourSi } from '$lib/navigation.svelte'
  import { ouvrirLien } from '$lib/fichiers'
  import { dansTauri } from '$lib/stockage'
  import { TYPES_SIGNALEMENT, mailSignalementExercice, plateforme, type TypeSignalement } from '$lib/signalement'
  import { referentielPret } from '$lib/references.svelte'
  import { version } from '../../../package.json'
  import { garderSaisie } from './barreDuBas'
  import BlocQuestion from './BlocQuestion.svelte'
  import Chargement from './Chargement.svelte'
  import { boutonAction, boutonInverse, boutonLien, elementListe, listeGroupee } from './classes'
  import EnTete from './EnTete.svelte'
  import Feuille from './Feuille.svelte'
  import TexteFormules from './TexteFormules.svelte'
  import TitreFormules from './TitreFormules.svelte'

  let { etat, moteur, onquitter, onfin }: { etat: EtatEntrainement; moteur: Moteur; onquitter: () => void; onfin: () => void } = $props()

  let exercice: ExercicePrepare | null = $state.raw(null)
  let bloc: BlocQuestion | undefined = $state()
  let aSaisi = $state(false)
  let erreur = $state('')
  /** L'exercice en pause ne se refait plus à l'identique */
  let retire = $state(false)
  let prepare = $state(true)
  /** Même question, solution déjà vue */
  let refait = $state(false)
  let tour = $state(0)
  let signale = $state(false)

  const s = $derived(etat.seance)
  const q = $derived(etat.question)
  const tentatives = $derived(s && q ? tentativesDe(s, q.id) : [])
  const derniere = $derived(refait ? undefined : tentatives.at(-1))
  const repondue = $derived(!!derniere)
  const visee = $derived(s?.mode === 'validation' ? etat.contenu?.chapitres.flatMap((c) => c.groupes).find((b) => b.id === s.cible) : undefined)
  const titre = $derived(s?.mode === 'diagnostic' ? 'Faire le point' : visee ? visee.titre : 'S’entraîner')
  const verdict = $derived.by(() => {
    if (!derniere) return ''
    const r = resultatDe(derniere)
    if (r === 'reussi') return derniere.aide ? 'Réussi avec aide' : 'Réponse correcte'
    return r === 'partiel' ? 'Réponse en partie correcte' : r === 'passee' ? 'Question passée' : 'Réponse à revoir'
  })

  // Clavier et barre du bas : mêmes règles que la séance d'un parcours (Seance.svelte)
  let hoteClavier: HTMLDivElement
  let hauteurClavier = $state(0)
  let hauteurBarre = $state(0)
  let demonterClavier: (() => void) | undefined
  let mesure: ReturnType<typeof setInterval> | undefined
  $effect(() => {
    if (!hauteurBarre) return
    document.documentElement.style.setProperty('--barre-seance', `${hauteurBarre}px`)
    return () => document.documentElement.style.removeProperty('--barre-seance')
  })

  async function montrer(e: ExercicePrepare) {
    exercice = e
    refait = false
    aSaisi = false
    tour++
    scrollTo({ top: 0 })
    await tick()
    if (!repondue) bloc?.focaliser()
  }
  async function suivante(plusLoin?: Noeud) {
    bloc?.envoyerBrouillon()
    prepare = true
    erreur = ''
    try {
      // Attente dessinée d'abord : la préparation occupe ensuite le fil principal
      await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)))
      const e = await etat.suivante(moteur, plusLoin)
      if (e === null) return
      if (e === 'fin') return await finir()
      if (e === 'indisponible') {
        exercice = null
        erreur = 'Exercice indisponible pour le moment. Rien n’est compté ; choisir un autre savoir-faire.'
      } else if (e !== 'refusee') {
        retire = false
        await montrer(e)
      }
    } catch (x) {
      exercice = null
      erreur = `Impossible de préparer la question : ${(x as Error).message}`
    } finally {
      prepare = false
    }
  }
  async function finir() {
    if (await etat.terminer()) onfin()
  }
  async function passer() {
    if (await etat.passer()) await suivante()
  }
  async function remplacer() {
    await etat.remplacer()
    await suivante()
  }
  async function recommencer() {
    const e = await etat.reprendre(moteur)
    if (!e) return
    await montrer(e)
    refait = true
    await tick()
    bloc?.focaliser()
  }
  async function verifier() {
    erreur = ''
    try {
      await bloc?.verifier()
    } catch (e) {
      erreur = `Cette question ne peut pas être vérifiée (${(e as Error).message}).`
    }
  }
  async function verifiee(r: ResultatVerification) {
    try {
      await etat.repondre(moteur, exercice!, r)
      // Le bloc garde sa correction affichée : seule la barre change
      refait = false
    } catch (e) {
      erreur = `Réponse non enregistrée (${(e as Error).message}).`
    }
  }
  function quitter() {
    bloc?.envoyerBrouillon()
    void etat.quitter().finally(onquitter)
  }
  retourSi(() => true, () => (signale ? (signale = false) : quitter()))

  async function ecrireSignalement(type: TypeSignalement) {
    signale = false
    if (!q || !s) return
    const t = tentatives.at(-1)
    await referentielPret()
    await ouvrirLien(
      mailSignalementExercice(
        {
          parcours: { id: s.chapitre, version: 1, titre: `S’entraîner, ${s.titre}` },
          etape: { uuid: q.uuid, id: q.ref, titre: q.libelles.noeud, nbQuestions: q.nbQuestions, ...q.reglages },
          rang: 0,
          question: q.indice,
          questions: [{ numero: q.indice, reponses: t?.reponses ?? s.brouillons[q.id], ...(t?.statut === 'repondue' ? { verdict: resultatDe(t) === 'reussi' ? 'correcte' as const : resultatDe(t) === 'partiel' ? 'en partie correcte' as const : 'incorrecte' as const, correction: q.correction } : {}) }],
          versionApp: version,
          moteur: moteur.VERSION_MOTEUR,
          plateforme: plateforme(navigator.userAgent, navigator.maxTouchPoints, dansTauri),
          navigateur: navigator.userAgent,
        },
        type,
      ),
    )
  }

  onMount(async () => {
    demonterClavier = moteur.monterClavier(hoteClavier)
    mesure = setInterval(() => {
      const clavier = document.getElementById('mathalea-virtual-keyboard')
      const affiche = !!clavier && clavier.getBoundingClientRect().height > 0 && getComputedStyle(clavier).display !== 'none'
      const visible = affiche ? Math.max(0, Math.round(innerHeight - clavier!.getBoundingClientRect().top)) : 0
      hauteurClavier = visible > 8 ? visible : 0
    }, 120)
    // Séance reprise : la même question, ou la suivante si elle avait sa réponse
    if (!q) return suivante()
    if (tentatives.length && s?.mode === 'diagnostic') return suivante()
    const e = await etat.reprendre(moteur)
    if (e) await montrer(e)
    else if (tentatives.length) return suivante()
    else retire = true
    prepare = false
  })
  onDestroy(() => {
    clearInterval(mesure)
    demonterClavier?.()
  })
</script>

<div class="flex flex-col min-h-screen bg-coopmaths-canvas dark:bg-coopmathsdark-canvas">
  <EnTete {titre}>
    {#snippet gauche()}
      <button type="button" aria-label="Quitter" onclick={quitter} class="bouton-icone"><i aria-hidden="true" class="bx bx-x text-3xl"></i></button>
    {/snippet}
  </EnTete>

  <main class="lecture flex-1 px-4 pt-2" style="padding-bottom: calc({hauteurClavier + hauteurBarre}px + 1.5rem)">
    {#if s && q && !prepare && !erreur}
      <div class="flex flex-row items-center pb-2">
        <p class="text-sm font-light text-coopmaths-corpus-lightest dark:text-coopmathsdark-corpus-lightest">
          {#if s.mode === 'diagnostic'}Question {placesPrises(s)} sur {QUESTIONS_MAX} au maximum{:else}<TitreFormules texte={q.libelles.savoir} formule={etat.formule} />{/if}
        </p>
        <button type="button" class="bouton-icone ml-auto -my-2" aria-label="Signaler un problème dans cet exercice" onclick={() => (signale = true)}>
          <i aria-hidden="true" class="bx bx-flag text-xl"></i>
        </button>
      </div>
    {/if}
    {#if erreur}<p class="py-4 font-bold text-coopmaths-action dark:text-coopmathsdark-action" role="alert">{erreur}</p>{/if}
    {#if prepare}
      <Chargement texte="Préparation de la question…" />
    {:else if retire && q}
      <p class="py-2 font-bold text-coopmaths-struct dark:text-coopmathsdark-struct" role="status">Cet exercice a changé depuis la pause. Il est remplacé, sans compter de faute.</p>
      <p><TexteFormules {moteur} texte={q.enonce} /></p>
    {:else if exercice && q && s}
      {#key `${q.id}-${tour}`}
        <BlocQuestion
          bind:this={bloc}
          bind:aSaisi
          {moteur}
          {exercice}
          question={q.indice}
          avecContexte
          essai={derniere && derniere.statut === 'repondue' ? { etape: 0, question: q.indice, juste: derniere.points >= derniere.total, points: derniere.points, total: derniere.total, reponses: derniere.reponses, le: derniere.le } : undefined}
          brouillon={refait ? undefined : s.brouillons[q.id]}
          notation={!!derniere && estNotation(derniere)}
          onverifiee={verifiee}
          onbrouillon={(b) => etat.brouillon(q.id, b)}
          onvalider={() => (!repondue && aSaisi ? void verifier() : undefined)}
        />
      {/key}
      {#if derniere && !etat.aReenregistrer}
        <div class="flex flex-col items-start -ml-3 pb-4">
          {#if resultatDe(derniere) !== 'reussi'}
            <button type="button" class={boutonLien} style="min-height: 44px" disabled={etat.occupe} onclick={recommencer}>
              <i aria-hidden="true" class="bx bx-refresh text-xl"></i>Recommencer cette question
            </button>
          {/if}
          {#if etat.plusLoin}
            {@const n = etat.plusLoin}
            <button type="button" class={boutonLien} style="min-height: 44px" disabled={etat.occupe} onclick={() => suivante(n)}>
              <i aria-hidden="true" class="bx bx-trending-up text-xl"></i>Aller plus loin
            </button>
          {/if}
        </div>
      {/if}
    {/if}
  </main>

  {#if !prepare}
    <footer
      use:garderSaisie
      class="barre-seance barre-bas fixed bottom-0 left-0 right-0 flex flex-col gap-3 px-4 py-3 zone-sure-bas
      border-t border-coopmaths-canvas-darkest dark:border-coopmathsdark-canvas-darkest
      bg-coopmaths-canvas dark:bg-coopmathsdark-canvas"
      bind:offsetHeight={hauteurBarre}
    >
      <!-- Verdict ici et non en haut de la page : toujours à l'écran, même après une longue résolution -->
      {#if exercice && etat.aReenregistrer}
        <div role="alert" class="flex flex-col items-start">
          <p class="font-bold text-coopmaths-action dark:text-coopmathsdark-action">Réponse pas encore enregistrée sur l’appareil.</p>
          <p class="text-sm text-coopmaths-corpus dark:text-coopmathsdark-corpus">Libérer un peu de place, puis réessayer.</p>
        </div>
      {:else if exercice}
        <div role="status" class="flex flex-col gap-1 text-coopmaths-corpus dark:text-coopmathsdark-corpus" class:sr-only={!derniere} aria-busy={etat.occupe}>
          {#if derniere}
            <p class="font-bold text-coopmaths-struct dark:text-coopmathsdark-struct">{verdict}</p>
            {#if remarque(derniere)}<p class="text-sm">{remarque(derniere)}</p>{/if}
            {#if derniere.aide && resultatDe(derniere) === 'reussi'}<p class="text-sm">Solution déjà vue : répondre à une autre question pour valider ce savoir-faire.</p>{/if}
          {/if}
        </div>
      {/if}
      <div class="flex flex-row gap-3">
        {#if retire}
          <button type="button" class="{boutonAction} flex-1" style="min-height: 44px" onclick={remplacer}>Continuer avec une autre question</button>
        {:else if !exercice}
          <button type="button" class="{boutonAction} flex-1" style="min-height: 44px" onclick={quitter}>Revenir au chapitre</button>
        {:else if etat.aReenregistrer}
          <button type="button" class="{boutonInverse} flex-1" style="min-height: 44px" onclick={quitter}>Revenir au chapitre</button>
          <button type="button" class="{boutonAction} flex-1" style="min-height: 44px" disabled={etat.occupe} onclick={etat.reenregistrer}>Enregistrer de nouveau</button>
        {:else if repondue}
          {#if s?.mode === 'diagnostic' && !etat.aUneSuite}
            <button type="button" class="{boutonAction} flex-1" style="min-height: 44px" disabled={etat.occupe} onclick={finir}>Voir le bilan</button>
          {:else if s?.mode === 'validation' && derniere && !derniere.aide && resultatDe(derniere) === 'reussi'}
            <button type="button" class="{boutonAction} flex-1" style="min-height: 44px" disabled={etat.occupe} onclick={finir}>Revenir au chapitre</button>
          {:else}
            <button type="button" class="{boutonInverse} flex-1" style="min-height: 44px" disabled={etat.occupe} onclick={finir}>{s?.mode === 'diagnostic' ? 'Arrêter et voir le bilan' : 'Terminer'}</button>
            <button type="button" class="{boutonAction} flex-1" style="min-height: 44px" disabled={etat.occupe} onclick={() => suivante()}>Question suivante</button>
          {/if}
        {:else}
          {#if !refait}<button type="button" class="{boutonInverse} flex-1" style="min-height: 44px" disabled={etat.occupe} onclick={passer}>Passer</button>{/if}
          <button type="button" class="{boutonAction} flex-1 disabled:opacity-40" style="min-height: 44px" disabled={!aSaisi || etat.occupe} onclick={verifier}>Vérifier</button>
        {/if}
      </div>
    </footer>
  {/if}
  <div bind:this={hoteClavier}></div>
  {#if signale}
    <Feuille onfermer={() => (signale = false)}>
      <p role="alert" class="font-bold text-coopmaths-struct dark:text-coopmathsdark-struct">Signaler un problème</p>
      <p class="text-sm">Un mail s’ouvre pour l’équipe MathALÉA, avec l’exercice, la réponse donnée et la version de l’application.</p>
      <ul class={listeGroupee}>
        {#each TYPES_SIGNALEMENT as t (t.type)}
          <li>
            <button type="button" class={elementListe} onclick={() => void ecrireSignalement(t.type)}>
              <span class="flex flex-row items-center gap-3"><i aria-hidden="true" class="bx {t.icone} text-2xl text-coopmaths-action dark:text-coopmathsdark-action"></i>{t.libelle}</span>
            </button>
          </li>
        {/each}
      </ul>
    </Feuille>
  {/if}
</div>
