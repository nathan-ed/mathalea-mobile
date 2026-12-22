<script lang="ts">
  // Un chapitre : ses savoir-faire par groupes et ce que l'élève peut faire
  // maintenant. Tout est ouvert : aucun groupe ni difficulté n'en attend une autre.
  import { objectifsDe, validationDe, type GroupeChapitre, type Chapitre } from '$lib/entrainement/contenu'
  import type { EtatEntrainement } from '$lib/entrainement/etat.svelte'
  import { nbReussis, resultatDe, resume } from '$lib/entrainement/progression'
  import { ORIGINES, RESULTATS } from '$lib/entrainement/libelles'
  import { boutonAction, boutonInverse, elementListe, listeGroupee, titreSection } from './classes'
  import EnTete from './EnTete.svelte'
  import Feuille from './Feuille.svelte'
  import LigneSavoir from './LigneSavoir.svelte'
  import TitreFormules from './TitreFormules.svelte'

  let {
    etat,
    chapitre,
    onretour,
    onpoint,
    onentrainer,
    onvalider,
  }: {
    etat: EtatEntrainement
    chapitre: Chapitre
    onretour: () => void
    onpoint: () => void
    onentrainer: (savoir: string, noeud?: string) => void
    onvalider: (b: GroupeChapitre) => void
  } = $props()

  const discret = 'text-sm font-light text-coopmaths-corpus-lightest dark:text-coopmathsdark-corpus-lightest'
  const reussis = $derived(nbReussis(chapitre, etat.etats))
  const diagnosticEnPause = $derived(etat.enPause(chapitre, 'diagnostic').length > 0)
  let feuille: { type: 'savoir'; id: string } | { type: 'groupe'; b: GroupeChapitre } | { type: 'choix' } | null = $state(null)
  const objectifs = $derived(objectifsDe(chapitre))
  // Prérequis rencontrés dans ce chapitre : eux aussi se travaillent
  const prerequis = $derived([...etat.etats.keys()].filter((id) => !objectifs.includes(id) && etat.difficultes(chapitre, id).length > 0))
  const date = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })
</script>

{#snippet savoirs(b: GroupeChapitre, ouvrir: (id: string) => void)}
  <ul class={listeGroupee}>
    {#each b.savoirs as id (id)}
      <li><LigneSavoir titre={etat.titreSavoir(id)} formule={etat.formule} etat={etat.etats.get(id)} onclick={() => ouvrir(id)} /></li>
    {/each}
  </ul>
{/snippet}

<div class="flex flex-col min-h-screen bg-coopmaths-canvas dark:bg-coopmathsdark-canvas">
  <EnTete titre={chapitre.titre} {onretour} />
  <main class="flex-1 flex flex-col gap-3 p-4 zone-sure-bas">
    <p class={discret}>{etat.contenu?.niveaux[chapitre.niveau] ?? chapitre.niveau} · {reussis} savoir-faire réussi{reussis > 1 ? 's' : ''} sur {objectifs.length}</p>
    <div class="flex flex-row gap-3">
      <button type="button" class="{reussis && !diagnosticEnPause ? boutonInverse : boutonAction} flex-1" style="min-height: 44px" onclick={onpoint}>
        {diagnosticEnPause ? 'Reprendre le diagnostic' : 'Faire le point'}
      </button>
      <button type="button" class="{reussis && !diagnosticEnPause ? boutonAction : boutonInverse} flex-1" style="min-height: 44px" onclick={() => (feuille = { type: 'choix' })}>S’entraîner</button>
    </div>
    {#each chapitre.groupes as b (b.id)}
      {@const n = b.savoirs.filter((id) => etat.etats.get(id)?.premiere).length}
      <section class="flex flex-col" aria-label={b.titre}>
        <button type="button" class="{elementListe} mt-2" onclick={() => (feuille = { type: 'groupe', b })}>
          <span class="min-w-0 font-semibold text-coopmaths-struct dark:text-coopmathsdark-struct">{b.titre}</span>
          <span class="flex flex-row items-center gap-1 shrink-0">
            <span class={discret}>{n} sur {b.savoirs.length}<span class="sr-only"> réussi{n > 1 ? 's' : ''}</span></span>
            <i aria-hidden="true" class="bx bx-chevron-right text-2xl text-coopmaths-action dark:text-coopmathsdark-action"></i>
          </span>
        </button>
        {@render savoirs(b, (id) => (feuille = { type: 'savoir', id }))}
      </section>
    {/each}
    {#if prerequis.length}
      <section class="flex flex-col" aria-label="Prérequis rencontrés">
        <h2 class={titreSection}>Prérequis rencontrés</h2>
        <ul class={listeGroupee}>
          {#each prerequis as id (id)}
            <li><LigneSavoir titre={etat.titreSavoir(id)} formule={etat.formule} etat={etat.etats.get(id)} onclick={() => (feuille = { type: 'savoir', id })} /></li>
          {/each}
        </ul>
      </section>
    {/if}
  </main>

  {#if feuille?.type === 'savoir'}
    {@const id = feuille.id}
    {@const e = etat.etats.get(id)}
    {@const difficultes = etat.difficultes(chapitre, id)}
    <Feuille onfermer={() => (feuille = null)}>
      <h2 class="font-bold text-lg text-coopmaths-struct dark:text-coopmathsdark-struct"><TitreFormules texte={etat.titreSavoir(id)} formule={etat.formule} /></h2>
      <p>{resume(e).texte}</p>
      {#if difficultes.length}
        <button type="button" class="{boutonAction} w-full" style="min-height: 44px" onclick={() => onentrainer(id)}>S’entraîner</button>
        {#if difficultes.length > 1}
          <h3 class={titreSection}>Choisir une difficulté</h3>
          <ul class={listeGroupee}>
            {#each difficultes as n (n.id)}
              <li>
                <button type="button" class={elementListe} onclick={() => onentrainer(id, n.id)}>
                  <span class="min-w-0"><TitreFormules texte={n.titre} formule={etat.formule} /></span>
                  <span class="{discret} shrink-0">niveau {n.cran}</span>
                </button>
              </li>
            {/each}
          </ul>
        {/if}
      {:else}
        <p class={discret}>Exercices indisponibles pour le moment.</p>
      {/if}
      {#if e?.faits.length}
        <h3 class={titreSection}>Réponses données</h3>
        <ul class={listeGroupee}>
          {#each [...e.faits].reverse() as f (f.tentative.id)}
            <li class="py-2">
              <span class="block"><TitreFormules texte={f.question.libelles.noeud} formule={etat.formule} /></span>
              <span class={discret}>{date(f.tentative.le)} · {ORIGINES[f.tentative.origine]} · {f.tentative.aide && resultatDe(f.tentative) === 'reussi' ? 'Réussi avec aide' : RESULTATS[resultatDe(f.tentative)]}</span>
            </li>
          {/each}
        </ul>
      {/if}
    </Feuille>
  {:else if feuille?.type === 'groupe'}
    {@const b = feuille.b}
    {@const v = etat.contenu && validationDe(etat.contenu, chapitre, b)}
    {@const deja = v && etat.etats.get(v.savoir)}
    <Feuille onfermer={() => (feuille = null)}>
      <h2 class="font-bold text-lg text-coopmaths-struct dark:text-coopmathsdark-struct">{b.titre}</h2>
      {#if v && !(deja?.premiere && !deja.aRevoir)}
        <p><TitreFormules texte={etat.titreSavoir(v.savoir)} formule={etat.formule} /> : une réponse entièrement juste, sans aide, suffit.</p>
        <button type="button" class="{boutonAction} w-full" style="min-height: 44px" onclick={() => onvalider(b)}>Valider en une question</button>
      {/if}
      {@render savoirs(b, (id) => (feuille = { type: 'savoir', id }))}
    </Feuille>
  {:else if feuille?.type === 'choix'}
    <Feuille onfermer={() => (feuille = null)}>
      <h2 class="font-bold text-lg text-coopmaths-struct dark:text-coopmathsdark-struct">Choisir un savoir-faire</h2>
      {@const propose = etat.proposition(chapitre)}
      <ul class={listeGroupee}>
        {#each [propose, ...objectifs.filter((id) => id !== propose)] as id (id)}
          <li><LigneSavoir titre={etat.titreSavoir(id)} formule={etat.formule} etat={etat.etats.get(id)} texte={id === propose ? `Proposé maintenant · ${resume(etat.etats.get(id)).texte}` : undefined} onclick={() => onentrainer(id)} /></li>
        {/each}
      </ul>
    </Feuille>
  {/if}
</div>
