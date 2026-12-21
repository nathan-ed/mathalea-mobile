<script lang="ts">
  import { garderSaisie } from './barreDuBas'
  import { onDestroy, onMount, tick } from 'svelte'
  import { couleurCeinture, nomPalier, paliersDe, placeDe, reessaiPropose, titreVisible, type Parcours } from '$lib/catalogue'
  import { NIVEAUX_TEST, ceintureDu, couleurDu, niveauDuTest } from '$lib/testNiveau'
  import type { ExercicePrepare, Moteur, ResultatVerification } from '$lib/moteur'
  import { cleQuestion, ecrirePoints, fixerOrdre, premiersEssais, questionsDe, questionsOrdonnees, valeur, type Seance } from '$lib/progression'
  import BlocQuestion from './BlocQuestion.svelte'
  import { boutonAction, boutonInverse, boutonLien, elementListe, listeGroupee } from './classes'
  import EnTete from './EnTete.svelte'
  import Chargement from './Chargement.svelte'
  import Feuille from './Feuille.svelte'
  import { retourSi } from '$lib/navigation.svelte'
  import { ouvrirLien } from '$lib/fichiers'
  import { dansTauri } from '$lib/stockage'
  import { TYPES_SIGNALEMENT, mailSignalementExercice, plateforme, type QuestionSignalee, type TypeSignalement } from '$lib/signalement'
  import { referentielPret } from '$lib/references.svelte'
  import { version } from '../../../package.json'

  let {
    parcours,
    seance = $bindable(),
    moteur,
    onsauver,
    onquitter,
    onterminer,
    onsupprimer,
    bilanDirect = false,
  }: {
    parcours: Parcours
    seance: Seance
    moteur: Moteur
    onsauver: (s: Seance) => void
    onquitter: () => void
    onterminer: () => void
    onsupprimer?: () => void // absent dans l'aperçu de l'éditeur : quitter suffit
    /** Correction à la fin : le bilan suit la soumission, sans page de relecture (Teste ton niveau) */
    bilanDirect?: boolean
  } = $props()

  type Ref = { etape: number; question: number; rang: number }

  let exercices: Record<number, ExercicePrepare> = $state({})
  let pret = $state(false)
  let erreur = $state('')
  let inconnus = false // aucun exercice connu de ce moteur (parcours plus récent que l'app)
  let hoteClavier: HTMLDivElement
  let hauteurClavier = $state(0)
  // Barre d'actions fixe en bas : le clavier de MathALÉA s'ouvre juste au-dessus
  // d'elle (Nathan, 3 novembre 2026 : Vérifier et Passer ne bougent plus quand le
  // clavier s'ouvre ou se ferme). Sa hauteur est donnée au clavier par --barre-seance
  let hauteurBarre = $state(0)
  $effect(() => {
    if (!hauteurBarre) return
    document.documentElement.style.setProperty('--barre-seance', `${hauteurBarre}px`)
    return () => document.documentElement.style.removeProperty('--barre-seance')
  })
  let aSaisi = $state(false)
  let blocs: (BlocQuestion | undefined)[] = $state([])
  let demonterClavier: (() => void) | undefined
  let mesure: ReturnType<typeof setInterval> | undefined

  const liste: Ref[] = $derived(pret ? questionsOrdonnees(seance).map((q, rang) => ({ ...q, rang })) : [])
  // La présentation et le moment de validation sont choisis par l'enseignant
  const presentation = $derived(parcours.presentation)
  // Sans en-tête d'exercice, les questions s'enchaînent, numérotées 1, 2, 3…
  const sansEnTete = $derived(!!parcours.enTetesMasques)
  const finale = $derived(parcours.correction === 'parcours')
  // Une fois la tentative soumise, toutes les questions sur une page, corrigées
  const relecture = $derived(finale && !!seance.soumise)
  const pages: Ref[][] = $derived.by(() => {
    if (relecture) return liste.length ? [liste] : []
    if (presentation === 'une_question_par_page') return liste.map((q) => [q])
    if (presentation === 'un_exo_par_page') return seance.etapes.map((e) => liste.filter((q) => q.etape === e))
    return liste.length ? [liste] : []
  })
  const page = $derived(Math.max(0, pages.findIndex((p) => p.some((q) => q.rang === seance.position))))
  const premiers = $derived(premiersEssais(seance))
  const unique = $derived(presentation === 'une_question_par_page' && !relecture)
  // Validation question par question sur une page qui en contient plusieurs
  const parQuestion = $derived(parcours.correction === 'question' && !unique && !relecture)
  const derniere = $derived(page + 1 >= pages.length)
  const pageVerifiee = $derived(
    !!pages[page] &&
      pages[page].every(
        (q) => premiers.has(cleQuestion(q.etape, q.question)) || !exercices[q.etape]?.questions[q.question]?.interactive,
      ),
  )
  const libelleVerifier = $derived(
    unique ? 'Vérifier' : presentation === 'un_exo_par_page' ? 'Vérifier l’exercice' : 'Vérifier les réponses',
  )
  const libelleSuivant = $derived(
    derniere ? 'Voir le bilan' : presentation === 'une_question_par_page' ? 'Question suivante' : 'Exercice suivant',
  )

  // Palier ou ceinture en cours, affiché en haut de la séance
  const palier = $derived.by(() => {
    // Teste ton niveau : la ceinture du niveau passé
    const rang = niveauDuTest(parcours.id)
    if (rang !== -1) return { nom: `${NIVEAUX_TEST[rang].nom} · ${ceintureDu(rang).toLowerCase()}`, court: `${NIVEAUX_TEST[rang].nom} · ${ceintureDu(rang).toLowerCase()}`, couleur: couleurDu(rang) }
    const ps = paliersDe(parcours)
    const lieu = placeDe(parcours, seance.etapes)
    if (!lieu || (ps.length < 2 && lieu.j === -1)) return null
    const k = lieu.k
    if (lieu.j !== -1) {
      // Une partie : son titre, à côté de la ceinture visée
      const partie = ps[k].parties[lieu.j].titre.trim() || `Partie ${lieu.j + 1}`
      return { nom: `${nomPalier(parcours, k)} · ${partie}`, court: partie, couleur: parcours.style === 'ceintures' ? couleurCeinture(parcours, k) : null }
    }
    const titre = ps[k].titre.trim()
    return { nom: titre ? `${nomPalier(parcours, k)} · ${titre}` : nomPalier(parcours, k), court: nomPalier(parcours, k), couleur: parcours.style === 'ceintures' ? couleurCeinture(parcours, k) : null }
  })


  // Bilan direct : la relecture corrige toutes les questions sans être montrée,
  // puis le bilan s'ouvre (au plus tard après 10 s si une question échoue)
  const correctionCachee = $derived(bilanDirect && relecture)
  let bilanOuvert = false
  function ouvrirBilan() {
    if (bilanOuvert) return
    bilanOuvert = true
    onterminer()
  }
  $effect(() => {
    if (!correctionCachee || !pret) return
    const minuterie = setTimeout(ouvrirBilan, 10_000)
    if (liste.every((q) => premiers.has(cleQuestion(q.etape, q.question)) || !exercices[q.etape]?.questions[q.question]?.interactive)) ouvrirBilan()
    return () => clearTimeout(minuterie)
  })

  /** Segment de la barre de progression : vert si correcte, orange si incorrecte (une fois corrigée), sinon en cours, répondue ou à faire */
  function etatSegment(ref: Ref, actuelle: boolean) {
    const cle = cleQuestion(ref.etape, ref.question)
    const e = premiers.get(cle)
    if (e && !(finale && !seance.soumise)) {
      // Vert et orange de MathALÉA dans les deux thèmes (le « warn » sombre est rose) ; orange clair : en partie correcte
      const v = valeur(e)
      return v === 1 ? 'fond-vert-mathalea' : v > 0 ? 'fond-orange-clair' : 'bg-coopmaths-action'
    }
    if (actuelle) return 'bg-coopmaths-struct dark:bg-coopmathsdark-struct'
    if (e || Object.keys(seance.brouillons[cle] ?? {}).length) return 'bg-coopmaths-struct-light dark:bg-coopmathsdark-struct-light'
    return 'bg-coopmaths-canvas-darkest dark:bg-coopmathsdark-canvas-darkest'
  }
  function nomSegment(ref: Ref, i: number) {
    const e = premiers.get(cleQuestion(ref.etape, ref.question))
    const etat = e && !(finale && !seance.soumise) ? (valeur(e) === 1 ? ', correcte' : valeur(e) > 0 ? ', en partie correcte' : ', incorrecte') : ''
    return `Question ${i + 1}${etat}`
  }

  function smiley(etape: number, q: number) {
    if (finale && !seance.soumise) return ''
    const e = premiers.get(cleQuestion(etape, q))
    return e ? (valeur(e) === 1 ? 'correcte' : 'incorrecte') : ''
  }

  function scoreEtape(etape: number) {
    if (finale && !seance.soumise) return ''
    const qs = liste.filter((q) => q.etape === etape)
    const faites = qs.filter((q) => premiers.has(cleQuestion(q.etape, q.question)))
    if (!faites.length) return ''
    return `${ecrirePoints(faites.reduce((a, q) => a + valeur(premiers.get(cleQuestion(q.etape, q.question))), 0))}/${qs.length}`
  }

  // Tentative supprimée : un brouillon envoyé en partant ne doit pas la recréer
  let supprimee = false
  function sauver() {
    if (supprimee) return
    onsauver($state.snapshot(seance) as Seance)
  }

  function enregistrerEssai(ref: Ref, r: ResultatVerification) {
    seance.essais.push({
      etape: ref.etape,
      question: ref.question,
      juste: r.juste,
      points: r.points,
      total: r.total,
      reponses: r.reponses,
      le: new Date().toISOString(),
    })
    delete seance.brouillons[cleQuestion(ref.etape, ref.question)]
    sauver()
  }

  function enregistrerCorrectionVue(ref: Ref) {
    seance.papier = { ...seance.papier, [cleQuestion(ref.etape, ref.question)]: true }
    sauver()
  }

  function enregistrerBrouillon(ref: Ref, saisies: Record<string, string>) {
    seance.brouillons[cleQuestion(ref.etape, ref.question)] = saisies
    sauver()
  }

  /** Brouillons des questions affichées, enregistrés avant de quitter la page */
  function garderBrouillons() {
    for (const bloc of blocs) bloc?.envoyerBrouillon()
  }

  // ---------- Nouvel essai après une réponse incorrecte ----------
  // La même question avec d'autres valeurs, juste sous la correction : hors
  // score, rien n'est enregistré (réglage `reessayer` du parcours, jamais avec
  // la correction à la fin). Le score reste celui de la première vérification.
  const avecReessai = $derived(reessaiPropose(parcours) && !relecture)
  type Reessai = { exercice: ExercicePrepare; question: number; tour: number; resultat: ResultatVerification | null }
  let reessais: Record<string, Reessai> = $state({})
  let blocsReessai: Record<string, BlocQuestion | undefined> = $state({})
  let reessaiEnPreparation: string | null = $state(null)
  // Numéros d'exercice à part : les champs du nouvel essai ne portent pas les identifiants de la question d'origine
  const NUMERO_REESSAI = 500

  const reessaiPossible = (ref: Ref) => {
    if (!avecReessai || !exercices[ref.etape]?.questions[ref.question]?.interactive) return false
    const e = premiers.get(cleQuestion(ref.etape, ref.question))
    return !!e && valeur(e) < 1
  }

  // Le clavier s'ouvre sur le champ du nouvel essai : son bouton « Vérifier », plus bas dans la
  // page, ne reste pas dessous (bouton caché sur téléphone, novembre 2026)
  $effect(() => {
    const h = hauteurClavier
    if (!h) return
    const essai = (document.activeElement as HTMLElement | null)?.closest?.('section[aria-label="Nouvel essai"]')
    const bouton = essai?.querySelector('button')
    if (!bouton) return
    const depasse = bouton.getBoundingClientRect().bottom + 12 - (innerHeight - h)
    if (depasse > 0) scrollBy({ top: depasse })
  })

  async function reessayer(ref: Ref) {
    const cle = cleQuestion(ref.etape, ref.question)
    if (reessaiEnPreparation) return
    reessaiEnPreparation = cle
    try {
      // Sans graine : le moteur en tire une nouvelle
      const { alea: _alea, ...params } = parcours.etapes[ref.etape]
      const exercice = await moteur.preparerExercice(params, NUMERO_REESSAI + ref.rang)
      // Même rang de question ; à défaut, la première à laquelle on peut répondre
      const question = exercice.questions[ref.question]?.interactive ? ref.question : exercice.questions.findIndex((x) => x.interactive)
      if (question === -1) return
      reessais[cle] = { exercice, question, tour: (reessais[cle]?.tour ?? 0) + 1, resultat: null }
      await tick()
      blocsReessai[cle]?.focaliser(true)
    } catch (e) {
      erreur = `Impossible de préparer un nouvel essai : ${(e as Error).message}`
    } finally {
      reessaiEnPreparation = null
    }
  }

  async function allerPage(p: number) {
    if (!pages[p]) return
    garderBrouillons()
    reessais = {}
    seance.position = pages[p][0].rang
    aSaisi = false
    sauver()
    scrollTo({ top: 0 })
    await tick()
    if (unique) blocs[0]?.focaliser()
  }

  function avancer() {
    if (!derniere) void allerPage(page + 1)
    // Fin de l'activité : signaler d'abord les questions passées (avec la
    // correction par question, celles de la page viennent d'être signalées)
    else garder(parQuestion ? liste.filter((r) => !pages[page]?.some((q) => q.rang === r.rang)) : liste, true, 'Terminer quand même', onterminer)
  }

  // ---------- Garde-fou : réponses manquantes ou pas encore vérifiées ----------
  type Manque = { ref: Ref; raison: 'vide' | 'saisie' }
  let avertissement: { manques: Manque[]; libelle: string; continuer: () => void } | null = $state(null)
  // Sortie (croix ou retour du téléphone) : reprendre plus tard, terminer
  // tout de suite ou supprimer la tentative
  let sortie: 'choix' | 'suppression' | null = $state(null)
  function demanderSortie() {
    // Exercices inconnus de ce moteur : rien à reprendre, la tentative vide ne reste pas « en cours »
    if (inconnus) return onsupprimer ? supprimerTentative() : onquitter()
    garderBrouillons()
    if (onsupprimer) sortie = 'choix'
    else onquitter()
  }
  // Signaler un problème dans un exercice : mail à l'équipe avec de quoi le rejouer
  let signale: { etape: number; question?: number } | null = $state(null)
  /** Texte d'une correction HTML (DOMParser : rien n'est chargé ni exécuté), formules gardées entre $ */
  const texteHtml = (html: string) => (new DOMParser().parseFromString(html, 'text/html').body.textContent ?? '').replace(/\s+/g, ' ').trim()

  /** Réponses de l'élève aux questions signalées ; la correction seulement s'il l'a déjà vue (sinon le mail la lui donnerait) */
  function questionsSignalees(etape: number, question?: number): QuestionSignalee[] {
    const numeros = question !== undefined ? [question] : liste.filter((q) => q.etape === etape).map((q) => q.question)
    return numeros.map((q) => {
      const cle = cleQuestion(etape, q)
      const essai = premiers.get(cle)
      const corrige = !!essai && !(finale && !seance.soumise)
      const vue = corrige || seance.papier?.[cle] === true
      const v = essai ? valeur(essai) : 0
      const correction = exercices[etape]?.questions[q]?.correction
      return {
        numero: q,
        reponses: essai?.reponses ?? seance.brouillons[cle],
        verdict: corrige ? (v === 1 ? 'correcte' : v > 0 ? 'en partie correcte' : 'incorrecte') : undefined,
        correction: vue && correction ? texteHtml(correction) : undefined,
      }
    })
  }

  let mailEnPreparation = $state(false)
  async function ecrireSignalement(type: TypeSignalement) {
    if (!signale) return
    const { etape, question } = signale
    signale = null
    garderBrouillons()
    // Référence actuelle de l'exercice : séance ouverte avant la lecture du
    // référentiel. Occupé jusqu'à l'ouverture du mail
    mailEnPreparation = true
    try {
      await referentielPret()
      await ouvrirLien(
        mailSignalementExercice({
          parcours,
          etape: parcours.etapes[etape],
          rang: etape,
          question,
          questions: questionsSignalees(etape, question),
          versionApp: version,
          moteur: moteur.VERSION_MOTEUR,
          plateforme: plateforme(navigator.userAgent, navigator.maxTouchPoints, dansTauri),
          navigateur: navigator.userAgent,
        }, type),
      )
    } finally {
      mailEnPreparation = false
    }
  }
  // Esquisse de courbe (apigeom) : menu ouvert ou plein écran, refermés par
  // Échap ; le plein écran passe par-dessus la séance
  const esquisseOuverte = () => document.querySelector('.apigeom-sketch-menu, [data-sketch-fullscreen]') !== null
  // Bouton retour du téléphone : referme ce qui est ouvert, sinon demande quoi faire
  retourSi(
    () => true,
    () => {
      if (esquisseOuverte()) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
      else if (signale) signale = null
      else if (avertissement) avertissement = null
      else demanderSortie()
    },
  )
  // Rien de répondu : terminer donnerait un passage vide
  const peutTerminer = $derived(seance.essais.length > 0 || Object.keys(seance.brouillons).length > 0 || !!seance.soumise)

  /** Correction à la fin pas encore demandée : on soumet ; sinon, bilan avec ce qui est fait */
  function terminerMaintenant() {
    garderBrouillons()
    sortie = null
    if (finale && !seance.soumise) void soumettreTentative()
    else onterminer()
  }

  function supprimerTentative() {
    supprimee = true
    sortie = null
    onsupprimer?.()
  }

  function etatDe(ref: Ref): 'verifiee' | 'saisie' | 'vide' {
    const i = pages[page]?.findIndex((q) => q.rang === ref.rang) ?? -1
    if (i !== -1 && blocs[i]) return blocs[i]!.etat()
    const cle = cleQuestion(ref.etape, ref.question)
    if (premiers.has(cle)) return 'verifiee'
    return Object.keys(seance.brouillons[cle] ?? {}).length ? 'saisie' : 'vide'
  }

  const nomQuestion = (ref: Ref) => (sansEnTete || unique ? `Question ${ref.rang + 1}` : `Ex ${seance.etapes.indexOf(ref.etape) + 1} · Q${ref.question + 1}`)

  /** Continue tout de suite, ou signale d'abord ce qui manque */
  function garder(refs: Ref[], exigerVerification: boolean, libelle: string, continuer: () => void) {
    const manques: Manque[] = []
    for (const ref of refs) {
      if (!exercices[ref.etape]?.questions[ref.question]?.interactive) continue
      const e = etatDe(ref)
      if (e === 'vide') manques.push({ ref, raison: 'vide' })
      else if (e === 'saisie' && exigerVerification) manques.push({ ref, raison: 'saisie' })
    }
    if (manques.length === 0) return continuer()
    avertissement = { manques, libelle, continuer }
  }

  async function allerA(ref: Ref) {
    avertissement = null
    const p = pages.findIndex((pg) => pg.some((q) => q.rang === ref.rang))
    if (p !== page) await allerPage(p)
    await tick()
    blocs[pages[p].findIndex((q) => q.rang === ref.rang)]?.focaliser(true)
  }

  function continuerQuandMeme() {
    const c = avertissement?.continuer
    avertissement = null
    c?.()
  }

  function suivant() {
    // Après chaque question : signaler celles de la page qui ne sont pas vérifiées
    if (parQuestion && !pageVerifiee) garder(pages[page], true, 'Continuer quand même', avancer)
    else avancer()
  }

  /** Touche Entrée dans une question : ne révèle jamais une correction que le bouton ne révélerait pas */
  function surEntree(i: number) {
    if (relecture) return
    if (unique && finale) {
      if (!derniere) void allerPage(page + 1)
    } else if (unique) {
      if (pageVerifiee) suivant()
      else if (aSaisi) void verifierPage()
    } else {
      // Plusieurs questions sur la page : la correction attend le bouton Soumettre
      blocs[i + 1]?.focaliser(true)
    }
  }

  /** Bouton Vérifier (une question) ou Soumettre (page entière) */
  function verifierPageAvecGarde() {
    if (unique) void verifierPage()
    else garder(pages[page], false, 'Vérifier quand même', () => void verifierPage())
  }

  /** Vérifie toutes les questions de la page (bouton Vérifier ou Soumettre) */
  async function verifierPage() {
    erreur = ''
    for (const bloc of blocs) {
      try {
        await bloc?.verifier()
      } catch (e) {
        erreur = `Une question ne peut pas être vérifiée (${(e as Error).message}).`
      }
    }
  }

  function soumettreAvecGarde() {
    garder(liste, false, 'Terminer quand même', () => void soumettreTentative())
  }

  /** Correction à la fin : toutes les questions sont vérifiées en relecture */
  async function soumettreTentative() {
    garderBrouillons()
    seance.soumise = true
    seance.position = 0
    sauver()
    scrollTo({ top: 0 })
  }

  // Titres d'exercices : MathALÉA y met du LaTeX ($ax+bx$)
  function latex(noeud: HTMLElement, texte: string) {
    const rendre = (t: string) => {
      noeud.textContent = t
      void moteur.afficher(noeud)
    }
    rendre(texte)
    return { update: rendre }
  }

  onMount(async () => {
    demonterClavier = moteur.monterClavier(hoteClavier)
    // Le clavier de MathALÉA (au-dessus de la barre d'actions) : la page garde
    // de la place pour lui, la question n'est jamais dessous
    mesure = setInterval(() => {
      const clavier = document.getElementById('mathalea-virtual-keyboard')
      const h = clavier?.getBoundingClientRect().height ?? 0
      const affiche = !!clavier && h > 0 && getComputedStyle(clavier).display !== 'none'
      // Toujours la partie visible du clavier : pendant qu'il monte, la barre
      // ne couvre pas la question (un toucher tombait sur elle) ; quand il se
      // referme (WebKit), elle passe au-dessus de ce qui en reste, jamais dessous
      const visible = affiche ? Math.max(0, Math.round(innerHeight - clavier!.getBoundingClientRect().top)) : 0
      // Pavé de chiffres propre à un élément de MathALÉA (pyramide de nombres), fixé en bas lui aussi
      const pave = [...document.querySelectorAll<HTMLElement>('main .contenu-mathalea .fixed.bottom-0')].find((x) => !x.hidden && x.getClientRects().length)
      const hautPave = pave ? Math.max(0, Math.round(innerHeight - pave.getBoundingClientRect().top)) : 0
      hauteurClavier = Math.max(hautPave, visible > 8 ? visible : 0)
    }, 120)
    try {
      // L'écran de chargement d'abord dessiné : la préparation occupe ensuite le fil principal
      await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)))
      for (const etape of seance.etapes) {
        const ex = await moteur.preparerExercice({ ...parcours.etapes[etape], alea: seance.graines[etape] }, etape)
        exercices[etape] = ex
        seance.graines[etape] = ex.graine
        seance.nbQuestions[etape] = ex.questions.length
        // Questions sans réponse à saisir : sur papier, hors du score
        ex.questions.forEach((q, i) => {
          const cle = cleQuestion(etape, i)
          if (!q.interactive) seance.papier = { ...seance.papier, [cle]: seance.papier?.[cle] ?? false }
        })
      }
      // Exercice que ce moteur ne connaît pas (parcours écrit avec un MathALÉA
      // plus récent que l'app) : MathALÉA le rend vide, sans question. Aucune
      // question du tout : l'élève le sait, au lieu d'un écran vide
      if (seance.etapes.every((etape) => exercices[etape].questions.length === 0)) {
        // Exercices laissés hors du moteur de l'app (applications externes,
        // 5N1E-5) : une mise à jour n'y changerait rien
        erreur = seance.etapes.every((etape) => exercices[etape].horsMoteur)
          ? 'Ces exercices ne sont pas disponibles dans l’application, seulement sur le site MathALÉA.'
          : 'Ces exercices demandent une version plus récente de MathALÉA : mettre l’application à jour, puis revenir.'
        inconnus = true
        return
      }
      seance.moteur = moteur.VERSION_MOTEUR
      fixerOrdre(seance)
      if (seance.position >= questionsDe(seance).length) seance.position = 0
      pret = true
      sauver()
      await tick()
      if (unique) blocs[0]?.focaliser()
    } catch (e) {
      erreur = `Impossible de préparer les exercices : ${(e as Error).message}`
    }
  })

  onDestroy(() => {
    clearInterval(mesure)
    demonterClavier?.()
  })
</script>

<div class="flex flex-col min-h-screen bg-coopmaths-canvas dark:bg-coopmathsdark-canvas">
  <!-- Barre : la ceinture (ou le palier) travaillée, en entier ; le titre du parcours se coupait -->
  <EnTete titre={palier ? palier.court : parcours.titre} couleurTitre={palier?.couleur ?? undefined}>
    {#snippet gauche()}
      <button type="button" aria-label="Quitter" onclick={demanderSortie} class="bouton-icone">
        <i aria-hidden="true" class="bx bx-x text-3xl"></i>
      </button>
    {/snippet}
    <!-- Pas de score pendant la séance (Nathan, 2 décembre 2026 : « score au bilan ») :
         « 0/4 » à côté de « Question 1 sur 4 » se lisait comme un numéro de question -->
  </EnTete>


  {#snippet drapeau(etape: number, question?: number)}
    <!-- Signaler un problème dans cet exercice : discret, au bout de l'en-tête -->
    <button
      type="button"
      class="bouton-icone ml-auto -my-2"
      aria-label="Signaler un problème dans cet exercice"
      onclick={() => (signale = { etape, question })}
    >
      <i aria-hidden="true" class="bx bx-flag text-xl"></i>
    </button>
  {/snippet}

  {#if pret && unique && pages.length > 1}
    <!-- Une question par page : barre de progression à segments (un toucher pour aller à une question) -->
    <div class="px-4 pt-2 pb-2">
      <div class="flex flex-row items-center" role="tablist" aria-label="Questions">
        {#each pages as p, i (i)}
          <button type="button" role="tab" aria-selected={i === page} aria-label={nomSegment(p[0], i)} class="flex-1 px-0.5 py-3" onclick={() => allerPage(i)}>
            <!-- Question affichée : segment plus épais -->
            <span class="block {i === page ? 'h-2.5' : 'h-1.5'} rounded-full {etatSegment(p[0], i === page)}"></span>
          </button>
        {/each}
      </div>
      <!-- Drapeau sur la ligne du numéro : plus de ligne vide à lui seul au-dessus de l'énoncé (Rémi, 26 novembre 2026) -->
      <div class="flex flex-row items-center">
        <p class="text-sm font-light text-coopmaths-corpus-lightest dark:text-coopmathsdark-corpus-lightest">Question {page + 1} sur {pages.length}</p>
        {#if pages[page]?.[0]}{@render drapeau(pages[page][0].etape, pages[page][0].question)}{/if}
      </div>
    </div>
  {:else if pret && pages.length > 1}
    <!-- Onglets de la vue élève de MathALÉA (Eleve.svelte) -->
    <div
      class="flex flex-row overflow-x-auto w-full mt-2 mb-4 border-b-2 border-coopmaths-struct dark:border-coopmathsdark-struct
      bg-coopmaths-canvas dark:bg-coopmathsdark-canvas"
      role="tablist"
      aria-label={unique ? 'Questions' : sansEnTete ? 'Pages' : 'Exercices'}
    >
      {#each pages as p, i (i)}
        <button
          role="tab"
          aria-selected={i === page}
          aria-label={unique ? `Question ${i + 1}${smiley(p[0].etape, p[0].question) ? `, ${smiley(p[0].etape, p[0].question)}` : ''}` : sansEnTete ? `Page ${i + 1}` : `Exercice ${i + 1}`}
          class="relative group flex-1 {i === page ? 'border-b-4' : 'border-b-0'} border-coopmaths-struct dark:border-coopmathsdark-struct text-coopmaths-action dark:text-coopmathsdark-action"
          style="min-width: 2.75rem"
          onclick={() => allerPage(i)}
        >
          <div class="py-2 px-2 text-xl font-light whitespace-nowrap">
            {#if unique}
              {i + 1}{#if smiley(p[0].etape, p[0].question)}<i aria-hidden="true" class="bx {smiley(p[0].etape, p[0].question) === 'correcte' ? 'bx-check' : 'bx-x'} ml-0.5 text-base align-middle"></i>{/if}
            {:else}
              {sansEnTete ? 'Page' : 'Ex'} {i + 1}<span class="ml-1 text-sm font-bold">{scoreEtape(p[0].etape)}</span>
            {/if}
          </div>
        </button>
      {/each}
    </div>
  {/if}

  <main class="lecture flex-1 px-4" class:pt-4={pages.length <= 1} style="padding-bottom: calc({hauteurClavier}px + 6rem)">
    {#if seance.code}
      <p class="pb-2 text-sm font-light text-coopmaths-corpus-lightest dark:text-coopmathsdark-corpus-lightest">
        Session <span class="font-bold text-coopmaths-struct dark:text-coopmathsdark-struct">{seance.code}</span>
      </p>
    {/if}
    {#if erreur}
      <p class="py-4 font-bold text-coopmaths-action dark:text-coopmathsdark-action" role="alert">{erreur}</p>
    {/if}

    {#if !pret && !erreur}
      <Chargement texte="Préparation des questions…" />
    {/if}
    {#if correctionCachee}
      <p class="py-8 text-center font-light text-coopmaths-corpus-lightest dark:text-coopmathsdark-corpus-lightest" role="status" aria-busy="true">Correction…</p>
    {/if}
    {#if pret && pages[page]}
      <div style:visibility={correctionCachee ? 'hidden' : undefined}>
      {#key `${presentation}-${page}-${relecture}`}
        {#each pages[page] as ref, i (ref.rang)}
          {@const ex = exercices[ref.etape]}
          {@const debutEtape = i === 0 || pages[page][i - 1].etape !== ref.etape}
          {#if sansEnTete && unique && pages.length > 1}
            <!-- Drapeau déjà sur la ligne « Question n sur N » -->
          {:else if sansEnTete}
            <div class="flex flex-row items-center text-coopmaths-struct dark:text-coopmathsdark-struct pb-2" class:mt-6={i > 0}>
              {#if !unique && liste.length > 1}
                <!-- Numéro de la question, au style de l'en-tête d'exercice (aucun pour une seule question) -->
                <div class="inline-flex items-center justify-center h-6 w-6 bg-coopmaths-struct text-coopmaths-canvas font-light text-lg">
                  {ref.rang + 1}
                </div>
              {/if}
              {@render drapeau(ref.etape, ref.question)}
            </div>
          {:else if debutEtape && unique && pages.length > 1 && seance.etapes.length <= 1 && !titreVisible(parcours, parcours.etapes[ref.etape])}
            <!-- En-tête vide (ni numéro ni titre) : rien, le drapeau est sur la ligne « Question n sur N » -->
          {:else if debutEtape}
            <!-- En-tête d'exercice de la vue élève (HeaderExerciceVueEleve.svelte) -->
            <h1 class="text-coopmaths-struct dark:text-coopmathsdark-struct pb-2 flex flex-row items-center" class:mt-6={i > 0}>
              <div class="flex flex-row justify-start items-start">
                {#if seance.etapes.length > 1}
                  <!-- Numéro de l'exercice : aucun s'il n'y en a qu'un -->
                  <div
                    class="inline-flex items-center justify-center h-6 w-6 bg-coopmaths-struct text-coopmaths-canvas font-light text-lg translate-y-1"
                  >
                    {seance.etapes.indexOf(ref.etape) + 1}
                  </div>
                {/if}
                <div class="font-light {seance.etapes.length > 1 ? 'ml-2' : ''}" style="font-size: 1.25rem; line-height: 1.3;">
                  {#if titreVisible(parcours, parcours.etapes[ref.etape])}<span use:latex={parcours.etapes[ref.etape].titre || ex.titre}></span>{/if}
                </div>
              </div>
              {#if !(unique && pages.length > 1)}{@render drapeau(ref.etape, unique ? ref.question : undefined)}{/if}
            </h1>
          {/if}
          <BlocQuestion
            bind:this={blocs[i]}
            bind:aSaisi
            {moteur}
            exercice={ex}
            question={ref.question}
            avecContexte={unique || debutEtape}
            verifierAuMontage={relecture}
            avecBouton={parQuestion}
            essai={premiers.get(cleQuestion(ref.etape, ref.question))}
            brouillon={seance.brouillons[cleQuestion(ref.etape, ref.question)]}
            onverifiee={(r) => enregistrerEssai(ref, r)}
            onbrouillon={(s) => enregistrerBrouillon(ref, s)}
            onvalider={parQuestion ? undefined : () => surEntree(i)}
            onsaisie={() => (avertissement = null)}
            correctionVue={seance.papier?.[cleQuestion(ref.etape, ref.question)] === true}
            onvoircorrection={() => enregistrerCorrectionVue(ref)}
          />
          {#if reessaiPossible(ref)}
            {@const cle = cleQuestion(ref.etape, ref.question)}
            {@const r = reessais[cle]}
            {#if r}
              <section aria-label="Nouvel essai" class="mt-2">
                <p class="pb-3 font-bold text-coopmaths-struct dark:text-coopmathsdark-struct">
                  Nouvel essai
                  <span class="text-sm font-light text-coopmaths-corpus-lightest dark:text-coopmathsdark-corpus-lightest">· ne compte pas dans le score</span>
                </p>
                {#key r.tour}
                  <BlocQuestion
                    bind:this={blocsReessai[cle]}
                    {moteur}
                    exercice={r.exercice}
                    question={r.question}
                    avecContexte
                    avecBouton
                    essai={undefined}
                    brouillon={undefined}
                    onverifiee={(x) => (r.resultat = x)}
                    onbrouillon={() => {}}
                  />
                {/key}
              </section>
            {/if}
            <!-- Proposé après l'erreur, puis de nouveau si le nouvel essai est manqué -->
            {#if !r || (r.resultat && r.resultat.points < r.resultat.total)}
              <div class="mb-4">
                <button
                  type="button"
                  class="{boutonLien} -ml-3"
                  style="min-height: 44px"
                  aria-busy={reessaiEnPreparation === cle}
                  disabled={reessaiEnPreparation !== null}
                  onclick={() => reessayer(ref)}
                >
                  <i aria-hidden="true" class="bx bx-refresh text-xl"></i>
                  Réessayer avec d’autres valeurs
                </button>
              </div>
            {/if}
          {/if}
        {/each}
      {/key}
      </div>
    {/if}
  </main>

  {#if pret && !correctionCachee}
    <footer
      use:garderSaisie
      class="barre-seance barre-bas fixed bottom-0 left-0 right-0 flex flex-col gap-3 px-4 py-3 zone-sure-bas
      border-t border-coopmaths-canvas-darkest dark:border-coopmathsdark-canvas-darkest
      bg-coopmaths-canvas dark:bg-coopmathsdark-canvas"
      bind:offsetHeight={hauteurBarre}
    >
      <div class="flex flex-row gap-3">
      {#if finale && !seance.soumise}
        {#if derniere}
          <button type="button" class="{boutonAction} flex-1" style="min-height: 44px" onclick={soumettreAvecGarde}>
            Terminer l’essai
          </button>
        {:else}
          <button type="button" class="{boutonAction} flex-1" style="min-height: 44px" onclick={() => allerPage(page + 1)}>
            {presentation === 'une_question_par_page' ? 'Question suivante' : 'Exercice suivant'}
          </button>
        {/if}
      {:else if pageVerifiee || parQuestion}
        <button type="button" class="{boutonAction} flex-1" style="min-height: 44px" onclick={suivant}>
          {libelleSuivant}
        </button>
      {:else}
        <button type="button" class="{boutonInverse} flex-1" style="min-height: 44px" onclick={suivant}>
          {derniere ? 'Terminer' : 'Passer'}
        </button>
        <button
          type="button"
          class="{boutonAction} flex-1 disabled:opacity-40"
          style="min-height: 44px"
          disabled={unique && !aSaisi}
          onclick={verifierPageAvecGarde}
        >
          {libelleVerifier}
        </button>
      {/if}
      </div>
    </footer>
  {/if}

  <div bind:this={hoteClavier}></div>
  {#if mailEnPreparation}<p class="sr-only" role="status" aria-busy="true">Préparation du mail…</p>{/if}
  {#if signale}
    <Feuille onfermer={() => (signale = null)}>
      <p role="alert" class="font-bold text-coopmaths-struct dark:text-coopmathsdark-struct">Signaler un problème</p>
      <p class="text-sm">Un mail s’ouvre pour l’équipe MathALÉA, avec l’exercice, la réponse donnée et la version de l’application.</p>
      <ul class={listeGroupee}>
        {#each TYPES_SIGNALEMENT as t (t.type)}
          <li>
            <button type="button" class={elementListe} onclick={() => void ecrireSignalement(t.type)}>
              <span class="flex flex-row items-center gap-3 text-coopmaths-corpus dark:text-coopmathsdark-corpus">
                <i aria-hidden="true" class="bx {t.icone} text-2xl text-coopmaths-action dark:text-coopmathsdark-action"></i>
                {t.libelle}
              </span>
            </button>
          </li>
        {/each}
      </ul>
    </Feuille>
  {:else if avertissement}
    <!-- Garde-fou : questions sans réponse ou pas encore vérifiées -->
    {@const vides = avertissement.manques.filter((m) => m.raison === 'vide')}
    {@const saisies = avertissement.manques.filter((m) => m.raison === 'saisie')}
    <Feuille onfermer={() => (avertissement = null)}>
      <div role="alert" class="flex flex-col gap-1 text-sm">
        <p class="text-base font-bold text-coopmaths-struct dark:text-coopmathsdark-struct">{avertissement.libelle} ?</p>
        {#if vides.length}
          <p>
            {vides.length === 1 ? 'Il reste une question sans réponse' : `Il reste ${vides.length} questions sans réponse`} :
            {vides.map((m) => nomQuestion(m.ref)).join(', ')}.
          </p>
        {/if}
        {#if saisies.length}
          <p>
            {saisies.length === 1 ? 'Une réponse n’est pas encore vérifiée' : `${saisies.length} réponses ne sont pas encore vérifiées`} :
            {saisies.map((m) => nomQuestion(m.ref)).join(', ')}.
          </p>
        {/if}
      </div>
      <button type="button" class="{boutonAction} w-full" style="min-height: 44px" onclick={() => allerA(avertissement!.manques[0].ref)}>
        Aller à {nomQuestion(avertissement.manques[0].ref)}
      </button>
      <button type="button" class={boutonLien} onclick={continuerQuandMeme}>{avertissement.libelle}</button>
    </Feuille>
  {:else if sortie === 'choix'}
    <Feuille onfermer={() => (sortie = null)}>
      <p role="alert" class="font-bold text-coopmaths-struct dark:text-coopmathsdark-struct">Quitter l’activité ?</p>
      <button type="button" class="{boutonAction} w-full" style="min-height: 44px" onclick={onquitter}>Reprendre plus tard</button>
      <div class="flex flex-row justify-center">
        {#if peutTerminer}
          <button type="button" class="{boutonLien} flex-1" onclick={terminerMaintenant}>
            Terminer maintenant
          </button>
        {/if}
        <button type="button" class="{boutonLien} flex-1" onclick={() => (sortie = 'suppression')}>Supprimer cet essai</button>
      </div>
    </Feuille>
  {:else if sortie === 'suppression'}
    <Feuille onfermer={() => (sortie = 'choix')}>
      <p role="alert" class="font-bold text-coopmaths-struct dark:text-coopmathsdark-struct">Supprimer cet essai ?</p>
      <p class="text-sm">Les réponses de cet essai seront effacées. Les essais terminés sont gardés.</p>
      <div class="flex flex-row gap-3">
        <button type="button" class="{boutonInverse} flex-1" style="min-height: 44px" onclick={() => (sortie = 'choix')}>Annuler</button>
        <button type="button" class="{boutonAction} flex-1" style="min-height: 44px" onclick={supprimerTentative}>Supprimer</button>
      </div>
    </Feuille>
  {/if}
</div>
