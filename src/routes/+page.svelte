<script lang="ts">
  import { onMount } from 'svelte'
  import { aDesPaliers, avecArticle, couleurCeinture, ficheDe, nomPalier, paliersDe, placeDe, type Fiche, type Parcours } from '$lib/catalogue'
  import { formuleBrute, type RenduFormule } from '$lib/texteRiche'
  import { CLE_FICHES, type FicheDuParcours } from '$lib/fiches'
  import Fiches from '$lib/ui/Fiches.svelte'
  import { CLE_AVANT_RESTAURATION, apercuFusion, exporterSauvegarde, fusionnerSauvegarde, restaurerSauvegarde, resumerSauvegarde } from '$lib/sauvegarde'
  import { chargerMoteur, chargerStyleMoteur, chercherMiseAJourMoteur, executerMoteurEnFond, fixerLangueMoteur, prechargerMoteur, respirer, infoMoteur, misesAJourMoteur, moteurDisponible, neChercherPasLeMoteur, type InfoMoteur, type Moteur, type Pays } from '$lib/moteur'
  import { dansTauri } from '$lib/stockage'
  import { enregistrerFichier } from '$lib/fichiers'
  import { exporter, lireBibliotheque } from '$lib/bibliotheque'
  import { heure, suivreHeure } from '$lib/heure.svelte'
  import { acquisDe, ceinturesObtenues, conditionPalier, etatsPaliers, partiesAcquises, type Objectif } from '$lib/objectifs'
  import { ecrireClasses, fusionnerCatalogues, lienDeClasse, lireClasses, lireExplorer, sourcesExplorer, nomHorodate, memeClasse, separerClasse, synchroniserClasse, type Classe } from '$lib/partage'
  import { arborescence, reperesDu, reperesParDefaut, type Repere } from '$lib/explorer'
  import { choisirPaysReferences, indexEnTableau, lireReferentielAvec, poserIndex, poserReferentiel, sansReferentielFrancais, type IndexEnTableau } from '$lib/references.svelte'
  import { version as versionApp } from '../../package.json'
  import {
    bilan,
    ecrireSeance,
    etapesAAmeliorer,
    lireHistorique,
    lireResultats,
    lireSeance,
    nouvelleSeance,
    premiersEssais,
    questionsDe,
    questionsOrdonnees,
    terminerSeance,
    supprimerSeance,
    type ResultatEtape,
    type Seance as TSeance,
  } from '$lib/progression'
  import { ouvrirStockage, type Stockage } from '$lib/stockage'
  import Accueil, { type Resume, type Source } from '$lib/ui/Accueil.svelte'
  import type { Organisation } from '$lib/ui/ContenuClasse.svelte'
  import Bilan from '$lib/ui/Bilan.svelte'
  import Cours from '$lib/ui/Cours.svelte'
  import ChoixProfil from '$lib/ui/ChoixProfil.svelte'
  import DetailParcours from '$lib/ui/DetailParcours.svelte'
  import Reglages from '$lib/ui/Reglages.svelte'
  import Relecture from '$lib/ui/Relecture.svelte'
  import Scanner from '$lib/ui/Scanner.svelte'
  import EcranRevisions from '$lib/ui/Revisions.svelte'
  import {
    aRevoir,
    barrettes,
    TAILLE_PAR_DEFAUT,
    annonceAProposer,
    aReviserPourEvaluation,
    estRevision,
    evaluationEnCours,
    jourEnMots,
    migrerChapitres,
    preparerAnnonce,
    suivreAnnonces,
    ID_REVISIONS,
    integrerPassages,
    prochaineRevision,
    quand as quandRevision,
    resultatsRevision,
    revisionsVides,
    tirerRevision,
    type Annonce,
    type Evaluation,
    type Revisions,
  } from '$lib/revisions'
  import Feuille from '$lib/ui/Feuille.svelte'
  import { boutonAction, boutonInverse } from '$lib/ui/classes'
  import { decoderClasse, decoderInvitation, moteurPlusAncien, type InvitationSession } from '$lib/invitation'
  import Seance from '$lib/ui/Seance.svelte'
  import Chargement from '$lib/ui/Chargement.svelte'
  import Suivi from '$lib/ui/Suivi.svelte'
  import TestNiveau from '$lib/ui/TestNiveau.svelte'
  import ChoixEnregistrement from '$lib/ui/ChoixEnregistrement.svelte'
  import { NB_QUESTIONS, NIVEAUX_TEST, SEUIL_TEST, ceintureDu, couleurDu, estTest, niveauDuTest, presenterTest, sujetsDu, tirerTest, type EtatTest } from '$lib/testNiveau'
  import type { ExerciceDuReferentiel, MiseAJourMoteur } from '$lib/moteur'
  import { navigation, retourDeBase } from '$lib/navigation.svelte'
  import { EtatEntrainement } from '$lib/entrainement/etat.svelte'
  import type { SeanceEntrainement as TSeanceEntrainement } from '$lib/entrainement/types'
  import BilanEntrainement from '$lib/ui/BilanEntrainement.svelte'
  import Chapitre from '$lib/ui/Chapitre.svelte'
  import Entrainement from '$lib/ui/Entrainement.svelte'
  import RelectureEntrainement from '$lib/ui/RelectureEntrainement.svelte'
  import SeanceEntrainement from '$lib/ui/SeanceEntrainement.svelte'

  type Vue = 'accueil' | 'parcours' | 'seance' | 'bilan' | 'reglages' | 'relecture' | 'test' | 'revisions' | 'cours' | 'chapitre' | 'entrainement' | 'bilan-entrainement' | 'relecture-entrainement'

  let stockage: Stockage | undefined
  let pret = $state(false)
  let moteur: Moteur | undefined = $state()
  /**
   * Lancement (Nathan, 7 décembre 2026 : « 3,5 s, c'est plus long que le
   * lancement du site » ; « s'il s'affiche l'accueil mais on ne peut pas
   * toucher, c'est pire »). L'accueil n'attend que la feuille de style du
   * moteur (`infoChoisi`) ; le code du moteur, qui occupe le fil principal 2 s
   * d'un seul tenant sur un téléphone lent, se charge à la première action qui
   * en a besoin (séance, fiche, test, relecture, bilan, impression), sous
   * l'écran de chargement.
   */
  let infoChoisi: InfoMoteur | null = $state(null)
  let chargementMoteur: Promise<Moteur> | null = null
  function demanderMoteur(): Promise<Moteur> {
    chargementMoteur ??= chargerMoteur().then((m) => {
      moteur = m
      // Moteur téléchargé abandonné au chargement : le livré l'a remplacé
      infoChoisi = infoMoteur()
      return m
    })
    chargementMoteur.catch((e) => {
      erreurMoteur = (e as Error).message
      chargementMoteur = null
    })
    return chargementMoteur
  }
  // Texte de l'écran de chargement pendant que le moteur se charge pour une action
  let attenteMoteur: string | null = $state(null)
  async function avecMoteur(texte = 'Préparation des questions…'): Promise<Moteur | null> {
    if (moteur) return moteur
    attenteMoteur = texte
    try {
      // L'écran de chargement dessiné avant que le moteur n'occupe le fil principal
      await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)))
      return await demanderMoteur()
    } catch {
      return null
    } finally {
      attenteMoteur = null
    }
  }
  let erreurMoteur = $state('')
  // Premier lancement passé (programme choisi) ; « enseignant » d'avant la 0.6 vaut élève
  let profil: string | null = $state(null)
  let pays: Pays = $state('FR')
  let vue: Vue = $state('accueil')
  type Onglet = 'mes' | 'explorer' | 'entrainement' | 'suivi' | 'fiches'
  let onglet: Onglet = $state('mes')
  let actif: Parcours | undefined = $state()
  // S'entraîner (essai, Suisse) : séances à part, sans effet sur les parcours ni les révisions
  const entrainement = new EtatEntrainement()
  const entrainementPropose = $derived((pays as Pays) === 'CH' && entrainement.reglage.actif)
  let entrainementRelu: TSeanceEntrainement | null = $state.raw(null)
  // Onglet masqué ou programme changé : jamais un onglet sans contenu
  $effect(() => {
    if (pret && onglet === 'entrainement' && !entrainementPropose) onglet = 'mes'
  })
  /** Ouvre une séance (diagnostic, entraînement, validation) une fois le moteur prêt */
  async function lancerEntrainement(ouvrirLa: () => void) {
    if (!(await avecMoteur('Préparation de la question…'))) return
    ouvrirLa()
    // Déjà dans une séance (depuis le bilan) : l'écran repart de zéro
    aller('entrainement')
  }
  const entrainer = (savoir: string, noeud?: string) => void lancerEntrainement(() => entrainement.sEntrainer(entrainement.chapitre!, savoir, noeud))
  // Fiche de cours ouverte, l'écran d'où elle vient et, avant une séance, de quoi la lancer
  let cours: { fiche: Fiche; depuis: Vue; ensuite?: () => void; parcours?: Parcours } | null = $state(null)
  let fichesVues: string[] = $state([]) // fiches déjà montrées d'office (« id#palier »)
  let fichesEnregistrees: FicheDuParcours[] = $state([]) // onglet Fiches, dans l'ordre de l'élève
  // Formules des fiches : KaTeX du moteur (centrées : style « display »)
  const formule: RenduFormule = $derived((latex: string, centree: boolean) =>
    moteur?.titreHtml ? moteur.titreHtml(`$${centree ? '\\displaystyle ' : ''}${latex}$`) : formuleBrute(latex, centree),
  )
  // Intitulés de S'entraîner : composés une fois le moteur là, demandé sans bloquer l'écran
  $effect(() => {
    entrainement.formule = moteur?.titreHtml ? formule : null
  })
  $effect(() => {
    if (pret && !moteur && (vue === 'chapitre' || vue === 'bilan-entrainement')) void executerMoteurEnFond().then(() => demanderMoteur()).catch(() => {})
  })
  async function ouvrirCours(fiche: Fiche, ensuite?: () => void, parcours?: Parcours) {
    // Formules de la fiche : KaTeX du moteur
    const depuis = vue
    if (!(await avecMoteur('Préparation de la fiche…'))) return
    cours = { fiche, depuis, ensuite, parcours }
    aller('cours')
  }
  /** Fiche de l'onglet Fiches ou de la recherche : son parcours, s'il est toujours là, mène à sa page (jamais une séance directe) */
  function ouvrirFiche(f: FicheDuParcours) {
    const id = f.cle.slice(0, f.cle.lastIndexOf('#'))
    ouvrirCours(f.fiche, undefined, tous.find((x) => x.id === id))
  }
  let seance: TSeance | undefined = $state()
  let relue: TSeance | undefined = $state()
  // Séance relue depuis la page de son parcours ou depuis le Suivi (onglet Séances) : le retour y ramène
  let relueDepuis: 'parcours' | 'suivi' = $state('parcours')
  let vueSuivi: 'activite' | 'objectifs' | 'ceintures' | 'seances' = $state('activite')
  let seances: Record<string, TSeance | null> = $state({})
  let resultats: Record<string, Record<number, ResultatEtape>> = $state({})
  let historiques: Record<string, TSeance[]> = $state({})
  let derniersComplets: Record<string, number | null> = $state({})
  let classes: Classe[] = $state([])
  let epingles: string[] = $state([])
  // Parcours cachés de l'accueil (élève) : rangés en bas, remis d'un toucher
  let caches: string[] = $state([])
  // L'élève a dit ne pas avoir de lien de classe : l'accueil ne le lui demande plus
  let sansLien = $state(false)
  let organisations: Record<string, Organisation> = $state({})
  let miseAJourMoteur: string | null = $state(null)
  // Versions des boutiques : moteur livré seulement (pas de recherche de mise à jour)
  let moteurMisAJour = $state(false)

  /**
   * Mise à jour du moteur proposée sur l'accueil (Nathan, 3 décembre 2026 : un
   * bouton « Mettre à jour » dès qu'un moteur est disponible). Annoncée dès que
   * la forge en publie un, téléchargée en tâche de fond, utilisée au toucher du
   * bouton : la page se recharge avec le nouveau moteur.
   */
  let majMoteur: MiseAJourMoteur | null = $state(null)
  // « Mettre à jour » touché avant la fin du téléchargement : recharger dès qu'il est prêt
  let rechargerQuandPret = false

  let rechercheMoteur: Promise<string> | null = null
  function chercherMoteur(): Promise<string> {
    // Une seule recherche à la fois (automatique, accueil et bouton des réglages)
    rechercheMoteur ??= rechercherMoteur().finally(() => (rechercheMoteur = null))
    return rechercheMoteur
  }
  async function rechercherMoteur(): Promise<string> {
    try {
      const disponible = await moteurDisponible()
      if (!disponible) {
        majMoteur = null
        return 'Le moteur est à jour.'
      }
      let version = disponible.version
      if (!disponible.installe) {
        majMoteur = { version, etat: rechargerQuandPret ? 'telechargement' : 'disponible' }
        const installee = await chercherMiseAJourMoteur()
        if (!installee) {
          majMoteur = null
          return 'Le moteur est à jour.'
        }
        version = installee
      }
      majMoteur = { version, etat: 'prete' }
      miseAJourMoteur = version
      // Jamais pendant une séance : partie de l'accueil, l'élève retouchera « Mettre à jour »
      if (rechargerQuandPret && vue === 'accueil') location.reload()
      rechargerQuandPret = false
      return ''
    } catch (e) {
      console.warn('Mise à jour du moteur', e)
      rechargerQuandPret = false
      if (majMoteur) majMoteur = { ...majMoteur, etat: 'echec' }
      return 'Mise à jour impossible pour le moment (connexion ou serveur indisponible).'
    }
  }
  function mettreAJourMoteur() {
    if (!majMoteur) return
    if (majMoteur.etat === 'prete') {
      location.reload()
      return
    }
    rechargerQuandPret = true
    majMoteur = { ...majMoteur, etat: 'telechargement' }
    void chercherMoteur()
  }
  // L'élève choisit sa classe dans un dossier qui en a plusieurs
  const aChoisir = $derived(classes.filter((c) => !c.nom && c.disponibles.length > 1).map((c) => ({ lien: c.lien, disponibles: c.disponibles })))
  // Bibliothèque d'un enseignant d'avant la 0.6 : exportable pour la page Parcours du site
  let bibliothequeExportable = $state(false)
  // Aucun parcours intégré : tout vient des dossiers partagés
  const sources: Source[] = $derived(classes.filter((c) => c.nom).map((c) => ({ id: c.lien, nom: c.nom, parcours: c.parcours })))
  // Explorer : catalogue de l'équipe MathALÉA (dernière copie reçue des dossiers kDrive) et parcours ajoutés à l'accueil
  let catalogue: Parcours[] | null = $state(null)
  // Dernière lecture des dossiers de l'Explorer : en cours, réussie, ou impossible (hors connexion)
  let etatExplorer: 'lecture' | 'lu' | 'injoignable' = $state('lecture')
  /** Copie de l'accueil remplacée par la version du catalogue si elle est plus récente */
  const plusRecent = (a: Parcours) => {
    const c = catalogue?.find((p) => p.id === a.id)
    return c && c.version > a.version ? c : a
  }
  // Degrés et chapitres du référentiel du pays (moteur), pour ranger l'Explorer ; degré et chapitre ouverts
  let reperes: Repere[] | null = $state(null)
  const explorer = $derived(arborescence(catalogue ?? [], pays, reperes ?? reperesParDefaut(pays)))
  let explorerNiveau: string | null = $state(null)
  /**
   * Repères et références tirés du référentiel du moteur : ils ne changent
   * qu'avec le moteur ou l'app, gardés sur l'appareil. Les recalculer
   * (listerExercices) occupait le fil principal juste après l'affichage de
   * l'accueil, à chaque lancement (7 décembre 2026).
   */
  const CLE_REFERENTIEL = 'referentiel'
  type CopieReferentiel = { cle: string; reperes: Repere[] | null; index: Partial<Record<Pays, IndexEnTableau>> }
  // Copie absente ou d'un autre moteur : recalculée au retour à l'accueil, une fois le moteur chargé
  let referentielARecalculer = $state(false)
  async function lireReperes() {
    const p = pays
    choisirPaysReferences(p)
    if (!infoChoisi) return
    const cleCopie = `${versionApp}|${infoChoisi.version}|${p}`
    try {
      const copie = await stockage!.lire<CopieReferentiel>(CLE_REFERENTIEL)
      // Copie de ce pays, même d'un autre moteur : elle sert en attendant
      if (copie && copie.cle.endsWith(`|${p}`)) {
        for (const [x, entrees] of Object.entries(copie.index)) if (entrees) poserIndex(x as Pays, entrees)
        if (p === pays) reperes = copie.reperes
      }
      if (copie?.cle === cleCopie) return
      if (!moteur) {
        referentielARecalculer = true
        return
      }
      const liste = (await suivre(moteur.listerExercices(p))) ?? []
      const r = reperesDu(liste)
      if (liste.length) poserReferentiel(p, liste)
      if (p === pays) reperes = r.length ? r : null
      // Référence française d'un exercice absent du référentiel suisse
      if (liste.length && p !== 'FR' && sansReferentielFrancais()) poserReferentiel('FR', (await suivre(moteur.listerExercices('FR'))) ?? [])
      if (liste.length && p === pays)
        await stockage!.ecrire(CLE_REFERENTIEL, { cle: cleCopie, reperes: r.length ? r : null, index: { [p]: indexEnTableau(p), FR: indexEnTableau('FR') } } satisfies CopieReferentiel)
    } catch (e) {
      console.warn('Référentiel', e)
    }
  }
  // Signalement ou impression avant que le référentiel soit lu : le moteur est chargé pour lui
  lireReferentielAvec(async () => {
    await demanderMoteur()
    referentielARecalculer = false
    await lireReperes()
  })
  $effect(() => {
    if (vue !== 'accueil' || !moteur || !referentielARecalculer) return
    referentielARecalculer = false
    setTimeout(() => void suivre(lireReperes()), 500)
  })
  let ajoutes: Parcours[] = $state([])
  const tous: Parcours[] = $derived.by(() => {
    const vus = new Map<string, Parcours>()
    for (const s of sources) for (const p of s.parcours) vus.set(p.id, p)
    for (const p of ajoutes) if (!vus.has(p.id)) vus.set(p.id, p)
    return [...vus.values()]
  })
  // Onglet Fiches : dépliés et recherche gardés au retour d'une fiche
  let fichesOuvertes: string[] = $state([])
  let rechercheFiches = $state('')
  const dansSources = (id: string) => sources.some((s) => s.parcours.some((p) => p.id === id))
  const totalQuestions = (p: Parcours) => p.etapes.reduce((a, e) => a + (e.nbQuestions ?? 0), 0)

  /** Paliers et parties d'un parcours, d'après les derniers résultats et tout ce qui a déjà été réussi */
  function etatsDe(p: Parcours) {
    const passages = historiques[p.id] ?? []
    return etatsPaliers(p, resultats[p.id] ?? {}, heure.maintenant, Date.now(), acquisDe(p, passages), partiesAcquises(p, passages))
  }
  function resumePaliers(p: Parcours) {
    const c = ceinturesObtenues(p, historiques[p.id] ?? [])
    return {
      reussis: c.filter((x) => x.obtenue).length,
      total: paliersDe(p).length,
      ...(p.style === 'ceintures' ? { ceintures: c.map((x) => ({ couleur: x.couleur, obtenue: x.obtenue })) } : {}),
    }
  }
  const resumes = $derived.by(() => {
    const r: Record<string, Resume> = {}
    for (const p of tous) {
      const s = seances[p.id]
      const enCours = !!s && !s.fin
      r[p.id] = {
        // Questions répondues, plus celles sur papier dont la correction a été vue
        fait: enCours && s ? premiersEssais(s).size + Object.values(s.papier ?? {}).filter(Boolean).length : 0,
        sur: enCours && s ? questionsDe(s).length || totalQuestions(p) : totalQuestions(p),
        enCours,
        pourcentage: derniersComplets[p.id] ?? null,
        ...(aDesPaliers(p) ? { paliers: resumePaliers(p) } : {}),
      }
    }
    return r
  })

  async function chargerParcours(p: Parcours) {
    // Quatre lectures en même temps : dans l'app, chacune est un aller-retour vers SQLite
    const [s, r, h, c] = await Promise.all([lireSeance(stockage!, p.id), lireResultats(stockage!, p), lireHistorique(stockage!, p.id), stockage!.lire<number>(`complet:${p.id}`)])
    seances[p.id] = s
    resultats[p.id] = r
    historiques[p.id] = h
    derniersComplets[p.id] = c
  }

  // Travail en cours (démarrage, référentiel, relecture des dossiers et de
  // l'Explorer) : aria-busy sur la colonne, le contenu peut encore changer
  let travaux = $state(1)
  async function suivre<T>(travail: Promise<T>): Promise<T> {
    travaux++
    try {
      return await travail
    } finally {
      travaux--
    }
  }

  onMount(async () => {
    try {
      await demarrer()
    } finally {
      travaux--
    }
  })
  async function demarrer() {
    // Feuille de style du moteur demandée d'abord : elle se charge pendant la
    // lecture des données de l'élève
    const style = chargerStyleMoteur()
    style.catch(() => {})
    const misAJour = misesAJourMoteur()
    stockage = await ouvrirStockage()
    const st = stockage
    // Toutes les lectures en même temps : dans l'app, chacune est un aller-retour vers SQLite
    const [lus, cl, bib, et] = await Promise.all([
      Promise.all([
        st.lire<string>('profil'),
        st.lire<Pays>('pays'),
        st.lire<string[]>('epingles'),
        st.lire<string[]>('caches'),
        st.lire<boolean>('sans-lien'),
        st.lire<string[]>('fiches-vues'),
        st.lire<FicheDuParcours[]>(CLE_FICHES),
        st.lire<Record<string, Organisation>>('chapitres'),
        st.lire<Parcours[]>('explorer'),
        st.lire<Pays>('explorer-pays'),
        st.lire<Parcours[]>('ajoutes'),
        st.lire<string>(CLE_AVANT_RESTAURATION),
        // Écran où l'on était à la dernière fermeture, lu avant que l'accueil ne l'écrase
        st.lire<Ecran>('ecran'),
      ] as const),
      lireClasses(st),
      lireBibliotheque(st),
      st.lire<EtatTest>('test-niveau'),
      entrainement.lire(st),
    ])
    const [pr, pa, ep, ca, sl, fv, fe, org, cat, paysCopie, aj, avantRestauration, ecranAvant] = lus
    profil = pr
    pays = pa ?? 'FR'
    fixerLangueMoteur(pays === 'CH' ? 'fr-CH' : 'fr-FR')
    classes = cl
    epingles = ep ?? []
    caches = ca ?? []
    sansLien = sl ?? false
    fichesVues = fv ?? []
    fichesEnregistrees = fe ?? []
    organisations = org ?? {}
    // Copie du catalogue reçue la dernière fois : l'Explorer s'affiche aussitôt, même hors connexion.
    // Copie reçue pour l'autre pays : pas montrée (le dossier décide du pays)
    catalogue = paysCopie && paysCopie !== pays ? null : cat
    // Un test ajouté à l'accueil par une version précédente : il vit dans Teste ton niveau.
    // Un parcours de l'Explorer ajouté à l'accueil suit sa nouvelle version (mise à jour de l'app)
    ajoutes = (aj ?? []).filter((p) => !estTest(p.id)).map((a) => plusRecent(a))
    bibliothequeExportable = bib.parcours.length > 0
    etatTest = et ?? {}
    for (const e of Object.values(etatTest)) if (e.tirage) e.tirage = presenterTest(e.tirage)
    restaurationAnnulable = !!avantRestauration
    const tirages = Object.values(etatTest).flatMap((e) => (e.tirage ? [e.tirage] : []))
    await Promise.all([...[...tirages, ...(catalogue ?? []), ...tous].map(chargerParcours), chargerRevisions()])
    vue = 'accueil'
    pret = true
    try {
      moteurMisAJour = await misAJour
      infoChoisi = await style
      // Écran repris qui demande le moteur (séance) : son écran de chargement
      // remplace aussitôt le dé, sans passer par l'accueil
      const reprise = ecranAvant ? reprendreEcran(ecranAvant) : null
      void suivre(lireReperes())
      await reprise
    } catch (e) {
      erreurMoteur = (e as Error).message
    }
    actualiser()
    void moteurEnFond()
  }

  /**
   * Une fois l'accueil dessiné et touchable, le moteur s'exécute en arrière-plan
   * par petits morceaux (executerMoteurEnFond), puis se prépare : la première
   * question ne l'attend plus (Nathan, 7 décembre 2026 : « moins de 3 s pour le
   * premier exo »).
   */
  async function moteurEnFond() {
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)))
    prechargerMoteur()
    if (!(await executerMoteurEnFond())) return
    try {
      await respirer()
      const m = await demanderMoteur()
      await m.prechauffer?.(respirer)
    } catch {
      // erreurMoteur déjà posé par demanderMoteur
    }
  }

  // Parcours des dossiers suivis, Explorer et moteur : relus au lancement, à chaque retour
  // dans l'app, au retour de la connexion et toutes les 10 minutes tant qu'elle est affichée
  const ECART_MINIMUM = 60_000
  let actualiseLe = 0
  let actualisation: Promise<unknown> | null = null
  function actualiser() {
    if (!pret || actualisation || Date.now() - actualiseLe < ECART_MINIMUM) return
    actualiseLe = Date.now()
    actualisation = suivre(Promise.all([
      classes.length ? synchroniserClasses() : null,
      synchroniserExplorer(),
      infoChoisi && moteurMisAJour ? chercherMoteur() : null,
    ])).finally(
      () => (actualisation = null),
    )
  }
  onMount(() => {
    const auPremierPlan = () => {
      if (document.visibilityState === 'visible') actualiser()
    }
    const minuteur = setInterval(auPremierPlan, 10 * 60_000)
    document.addEventListener('visibilitychange', auPremierPlan)
    window.addEventListener('online', auPremierPlan)
    const arreterHeure = suivreHeure()
    return () => {
      arreterHeure()
      clearInterval(minuteur)
      document.removeEventListener('visibilitychange', auPremierPlan)
      window.removeEventListener('online', auPremierPlan)
    }
  })

  /** Catalogue relu sur les dossiers de l'Explorer ; les parcours ajoutés suivent leur nouvelle version */
  let lectureExplorer: Promise<void> | null = null
  function synchroniserExplorer(): Promise<void> {
    lectureExplorer ??= lireCatalogue().finally(() => (lectureExplorer = null))
    return lectureExplorer
  }
  async function lireCatalogue() {
    const lu = pays
    etatExplorer = 'lecture'
    try {
      const recu = await lireExplorer(sourcesExplorer(lu))
      // Pays changé pendant la lecture : changerPays relit le bon dossier
      if (pays !== lu) return
      // Un dossier illisible : ses parcours restent ceux de la copie
      const liste = recu.complet ? recu.parcours : fusionnerCatalogues(catalogue ?? [], recu.parcours)
      catalogue = liste
      etatExplorer = recu.complet ? 'lu' : 'injoignable'
      await stockage!.ecrire('explorer', $state.snapshot(liste))
      await stockage!.ecrire('explorer-pays', lu)
      ajoutes = ajoutes.map((a) => plusRecent(a))
      await stockage!.ecrire('ajoutes', $state.snapshot(ajoutes))
      await Promise.all([...ajoutes, ...liste].map(chargerParcours))
    } catch (e) {
      // Hors connexion ou dossier indisponible : la copie de l'appareil reste affichée
      console.warn('Explorer', e)
      if (pays === lu) etatExplorer = 'injoignable'
    }
  }

  async function basculerAjout(p: Parcours) {
    if (estTest(p.id)) return
    ajoutes = ajoutes.some((a) => a.id === p.id) ? ajoutes.filter((a) => a.id !== p.id) : [...ajoutes, p]
    await stockage!.ecrire('ajoutes', $state.snapshot(ajoutes))
    await chargerParcours(p)
  }

  /** Explorer, élève : plusieurs parcours ajoutés à l'accueil d'un coup */
  async function ajouterPlusieurs(liste: Parcours[]) {
    const nouveaux = liste.filter((p) => !estTest(p.id) && !ajoutes.some((a) => a.id === p.id))
    ajoutes = [...ajoutes, ...nouveaux]
    await stockage!.ecrire('ajoutes', $state.snapshot(ajoutes))
    for (const p of nouveaux) await chargerParcours(p)
  }

  /** Explorer, élève : parcours retirés de l'accueil et de ses épingles */
  async function retirerPlusieurs(liste: Parcours[]) {
    const ids = liste.map((p) => p.id)
    ajoutes = ajoutes.filter((a) => !ids.includes(a.id))
    await stockage!.ecrire('ajoutes', $state.snapshot(ajoutes))
    if (epingles.some((id) => ids.includes(id))) {
      epingles = epingles.filter((id) => !ids.includes(id))
      await stockage!.ecrire('epingles', epingles)
    }
    // Remis plus tard depuis l'Explorer : il revient visible
    if (caches.some((id) => ids.includes(id))) {
      caches = caches.filter((id) => !ids.includes(id))
      await stockage!.ecrire('caches', caches)
    }
  }

  async function changerPays(p: Pays) {
    const autre = p !== pays
    pays = p
    fixerLangueMoteur(p === 'CH' ? 'fr-CH' : 'fr-FR')
    reperes = null
    explorerNiveau = null
    void lireReperes()
    await stockage!.ecrire('pays', p)
    if (!autre) return
    // L'Explorer de l'autre pays : son dossier, relu après une lecture en cours
    catalogue = null
    void (async () => {
      await lectureExplorer
      await synchroniserExplorer()
    })()
  }

  // Profondeur de chaque écran : un écran plus profond arrive par la droite, un retour par la gauche
  const PROFONDEUR: Record<Vue, number> = { accueil: 0, reglages: 1, parcours: 1, test: 1, revisions: 1, seance: 2, relecture: 2, bilan: 2, cours: 2, chapitre: 1, entrainement: 2, 'bilan-entrainement': 2, 'relecture-entrainement': 2 }
  let sens: 'avant' | 'arriere' = $state('avant')

  function aller(v: Vue) {
    sens = PROFONDEUR[v] < PROFONDEUR[vue] ? 'arriere' : 'avant'
    vue = v
    scrollTo(0, 0)
  }

  const accueil = () => aller('accueil')

  // Reprise après une fermeture (Android arrête l'app laissée en arrière-plan) :
  // retour sur l'écran où l'on était, une séance en cours reprend à sa question
  type Ecran = { vue: Vue; onglet: Onglet; parcours?: string; chapitre?: string | null; entrainement?: string | null }
  $effect(() => {
    if (!pret || !stockage) return
    void stockage.ecrire('ecran', { vue, onglet, parcours: actif?.id, chapitre: entrainement.chapitreId, entrainement: entrainement.seanceId } satisfies Ecran)
  })
  async function reprendreEcran(e: Ecran) {
    if (profil === null) return
    // Onglets d'avant la 0.6 (enseignant) : l'accueil
    if (['mes', 'explorer', 'suivi', 'fiches'].includes(e.onglet) || (e.onglet === 'entrainement' && entrainementPropose)) onglet = e.onglet
    if (['chapitre', 'entrainement', 'bilan-entrainement'].includes(e.vue)) {
      entrainement.chapitreId = e.chapitre ?? null
      if (!entrainementPropose || !entrainement.chapitre) return
      const s = entrainement.seances.find((x) => x.id === e.entrainement)
      if (s) entrainement.seanceId = s.id
      if (e.vue === 'entrainement' && s && !s.fin) return lancerEntrainement(() => {})
      return aller(e.vue === 'bilan-entrainement' && s?.fin ? 'bilan-entrainement' : 'chapitre')
    }
    const tests = NIVEAUX_TEST.flatMap((n) => etatTest[n.cle]?.tirage ?? [])
    const p = e.parcours ? [...tous, ...(catalogue ?? []), ...tests].find((x) => x.id === e.parcours) : undefined
    if (e.vue === 'test') return testPropose ? ouvrirTest() : undefined
    if (!p || !['parcours', 'seance', 'bilan', 'relecture'].includes(e.vue)) return
    const s = seances[p.id]
    if (e.vue === 'seance' && s && !s.fin) {
      actif = p
      return lancer(s)
    }
    if (estTest(p.id)) return ouvrirTest()
    ouvrir(p)
  }
  navigation.versAccueil = () => {
    onglet = 'mes'
    accueil()
  }

  // Écran qui affiche des exercices (relecture d'une séance…) : le moteur se charge
  $effect(() => {
    if (moteur || attenteMoteur || !['relecture', 'seance', 'bilan', 'cours', 'entrainement', 'relecture-entrainement'].includes(vue)) return
    void avecMoteur()
  })

  // Écran de lancement (app.html) : retiré quand le moteur est prêt ou en erreur
  $effect(() => {
    if (!((infoChoisi && pret) || erreurMoteur)) return
    const lancement = document.getElementById('lancement')
    lancement?.classList.add('fini')
    setTimeout(() => lancement?.remove(), 250)
  })

  // Bouton retour du téléphone : écran précédent (séance et éditeur ont leur propre garde-fou)
  $effect(() => {
    const precedent: Partial<Record<Vue, () => void>> = {
      reglages: accueil,
      parcours: accueil,
      relecture: () => aller('parcours'),
      seance: quitterSeance,
      bilan: quitterSeance,
      test: accueil,
      chapitre: accueil,
      'bilan-entrainement': () => aller('chapitre'),
      'relecture-entrainement': accueil,
    }
    retourDeBase(profil !== null ? (precedent[vue] ?? null) : null)
  })

  // ---------- Teste ton niveau ----------

  let etatTest: EtatTest = $state({})
  // Sujets de la CAN du référentiel (lus à la première ouverture du test)
  let referentielCan: ExerciceDuReferentiel[] | null = $state(null)
  const disponiblesTest = $derived(referentielCan ? Object.fromEntries(NIVEAUX_TEST.map((n) => [n.cle, sujetsDu(n, referentielCan!).length])) : null)
  const enCoursTest = $derived(Object.fromEntries(NIVEAUX_TEST.map((n) => [n.cle, !!etatTest[n.cle]?.tirage && !!seances[etatTest[n.cle].tirage!.id] && !seances[etatTest[n.cle].tirage!.id]!.fin])))
  // Dernière ceinture obtenue, pour la tuile de l'Explorer
  const resumeTest = $derived.by(() => {
    const rang = NIVEAUX_TEST.findLastIndex((n) => etatTest[n.cle]?.valideLe)
    return rang >= 0 ? `${ceintureDu(rang)} · ${NIVEAUX_TEST[rang].nom} validé` : 'Du CM1 à la Terminale'
  })
  // Ceintures du test pour le Suivi : toutes, obtenues ou non, dès qu'un test a été passé
  // Teste ton niveau : niveaux français (CM1 à Terminale), seulement en France
  // (Nathan, 1er novembre 2026 : en Suisse, on ne le propose pas)
  const testPropose = $derived((pays as Pays) !== 'CH')
  const ceinturesTest = $derived(
    NIVEAUX_TEST.some((n) => etatTest[n.cle]?.tirage)
      ? NIVEAUX_TEST.map((n, rang) => ({ nom: ceintureDu(rang), niveau: n.nom, couleur: couleurDu(rang), obtenue: !!etatTest[n.cle]?.valideLe }))
      : [],
  )
  // Suivi : parcours des dossiers, de l'Explorer (même non ajoutés) et tests passés
  const parcoursSuivis: Parcours[] = $derived.by(() => {
    const vus = new Map(tous.map((p) => [p.id, p]))
    for (const p of [...(catalogue ?? []), ...NIVEAUX_TEST.flatMap((n) => etatTest[n.cle]?.tirage ?? [])]) if (!vus.has(p.id)) vus.set(p.id, p)
    return [...vus.values()]
  })

  async function ouvrirTest() {
    // Sujets de la CAN lus dans le référentiel du moteur
    if (await avecMoteur('Lecture des sujets…')) aller('test')
  }
  // Sujets lus dès que l'écran des niveaux s'affiche, quel que soit le chemin
  // (séance de test reprise au relancement puis tentative supprimée : l'écran
  // restait sur « Lecture des sujets… »)
  let lectureCan = false
  $effect(() => {
    if (vue !== 'test' || referentielCan || !moteur || lectureCan) return
    lectureCan = true
    // Référentiel français quel que soit le pays (la CAN n'existe que là)
    void moteur
      .listerExercices('FR')
      .then((liste) => (referentielCan = liste.filter((e) => e.niveau === 'CAN')))
      .finally(() => (lectureCan = false))
  })

  async function sauverTest() {
    await stockage!.ecrire('test-niveau', $state.snapshot(etatTest))
  }

  /** Nouveau tirage d'un niveau, puis le test */
  async function lancerTest(rang: number) {
    if (!referentielCan) return
    const n = NIVEAUX_TEST[rang]
    const avant = etatTest[n.cle]
    const p = tirerTest(n, sujetsDu(n, referentielCan), `${Date.now()}-${Math.random()}`, (avant?.tirage?.version ?? 0) + 1)
    etatTest[n.cle] = { ...avant, tirage: p, reperage: undefined }
    await sauverTest()
    await chargerParcours(p)
    actif = p
    void lancer((v) => nouvelleSeance(p, v, 'complet'))
  }

  function reprendreTest(rang: number) {
    const p = etatTest[NIVEAUX_TEST[rang].cle]?.tirage
    const s = p ? seances[p.id] : null
    if (!p || !s || s.fin) return
    actif = p
    void lancer(s)
  }

  // Passage complet réussi : la ceinture est obtenue
  const testReussi = (s: TSeance) => s.etapes.length === s.contenu.etapes.length && bilan(s).pourcentage >= SEUIL_TEST

  async function noterTest(s: TSeance) {
    const n = NIVEAUX_TEST[niveauDuTest(s.parcours)]
    if (!n || !testReussi(s)) return
    etatTest[n.cle] = { ...etatTest[n.cle], valideLe: s.fin }
    await sauverTest()
  }

  /** Verdict du bilan d'un test et suites proposées */
  const testDuBilan = $derived.by(() => {
    if (!seance || !seance.fin || !estTest(seance.parcours)) return null
    const rang = niveauDuTest(seance.parcours)
    if (rang === -1) return null
    const ouvert = (i: number) => (disponiblesTest?.[NIVEAUX_TEST[i].cle] ?? 0) > 0
    const suivant = NIVEAUX_TEST.findIndex((_, i) => i > rang && ouvert(i))
    const precedent = NIVEAUX_TEST.findLastIndex((_, i) => i < rang && ouvert(i))
    const ceinture = ceintureDu(rang).toLowerCase()
    const retour = { libelle: 'Retour aux niveaux', fn: () => aller('test') }
    if (testReussi(seance))
      return {
        message: `${ceintureDu(rang)} obtenue : niveau ${NIVEAUX_TEST[rang].nom} validé.`,
        actions: [...(suivant >= 0 ? [{ libelle: `Niveau suivant : ${NIVEAUX_TEST[suivant].nom}`, fn: () => void lancerTest(suivant) }] : []), retour],
      }
    return {
      message: `Il faut ${SEUIL_TEST} % (${Math.ceil((SEUIL_TEST * NB_QUESTIONS) / 100)} sur ${NB_QUESTIONS}) pour obtenir la ${ceinture}.`,
      actions: [
        { libelle: 'Recommencer avec de nouvelles questions', fn: () => void lancerTest(rang) },
        ...(precedent >= 0 ? [{ libelle: `Essayer le niveau ${NIVEAUX_TEST[precedent].nom}`, fn: () => void lancerTest(precedent) }] : []),
        retour,
      ],
    }
  })

  /** Fermer le bilan : la carte du parcours ; le test revient à ses niveaux */
  function quitterSeance() {
    aller(estTest(seance?.parcours) ? 'test' : estRevision(seance?.parcours) ? 'revisions' : 'parcours')
  }
  /** Quitter une séance en cours (« Reprendre plus tard ») : l'accueil (Nathan, après la première séance en classe) */
  function quitterVersAccueil() {
    if (estTest(seance?.parcours) || estRevision(seance?.parcours)) return quitterSeance()
    aller('accueil')
  }

  // ---------- Révisions espacées (sur l'appareil, d'après les passages terminés) ----------
  let revisions: Revisions = $state(revisionsVides())
  let issuesRevision: Record<number, { reussi: boolean; quand: string }> | null = $state(null)
  // Barrettes gagnées par la séance qui vient de finir (bilan) : ceintures obtenues dont les exercices
  // ont été réussis de nouveau après plusieurs jours. Par chapitre et par ceinture, comme dans le Suivi.
  let barrettesGagnees: { nom: string; couleur: string; theme: string; barrettes: number }[] = $state([])
  function gainsDeBarrettes(avant: Revisions, apres: Revisions) {
    const gains = new Map<string, { nom: string; couleur: string; theme: string; barrettes: number }>()
    for (const p of parcoursSuivis) {
      if (p.style !== 'ceintures' || !aDesPaliers(p)) continue
      const obtenues = ceinturesObtenues(p, historiques[p.id] ?? [])
      paliersDe(p).forEach((x, k) => {
        if (!obtenues[k]?.obtenue) return
        const etapes = x.etapes.map((i) => p.etapes[i])
        const n = barrettes(apres, etapes)
        if (n <= barrettes(avant, etapes)) return
        const cle = `${p.niveau}|${p.theme}|${obtenues[k].nom}`
        if (n > (gains.get(cle)?.barrettes ?? 0)) gains.set(cle, { nom: obtenues[k].nom, couleur: obtenues[k].couleur, theme: p.theme, barrettes: n })
      })
    }
    return [...gains.values()]
  }
  async function chargerRevisions() {
    const avant = (await stockage!.lire<Revisions>('revisions')) ?? revisionsVides()
    const cles = (await stockage!.cles()).filter((c) => c.startsWith('historique:'))
    const passages = (await Promise.all(cles.map((c) => stockage!.lire<TSeance[]>(c)))).flatMap((h) => h ?? [])
    revisions = migrerChapitres(integrerPassages(avant, passages, estTest))
    // Évaluation passée : la préparation s'efface, les révisions habituelles reprennent
    if (revisions.evaluation && !evaluationEnCours(revisions)) {
      const { evaluation: _passee, ...reste } = revisions
      revisions = reste
    }
    if (revisions !== avant) await stockage!.ecrire('revisions', $state.snapshot(revisions))
    seances[ID_REVISIONS] = await lireSeance(stockage!, ID_REVISIONS)
    historiques[ID_REVISIONS] = await lireHistorique(stockage!, ID_REVISIONS)
  }
  const revisionEnCours = $derived(!!seances[ID_REVISIONS] && !seances[ID_REVISIONS]!.fin)
  const evaluation = $derived(evaluationEnCours(revisions))
  // Évaluations annoncées par l'enseignant à la classe de l'élève (fichier du dossier partagé)
  const annonces: Annonce[] = $derived(classes.filter((c) => c.nom).flatMap((c) => c.fichier?.find((f) => f.nom === c.nom)?.evaluations ?? []))
  const annonce = $derived(annonceAProposer(revisions, annonces))
  // La préparation suit son annonce (jour ou parcours changés par l'enseignant, annonce retirée)
  $effect(() => {
    // Fichier d'une classe pas encore relu (données d'une version précédente) : on ne conclut rien
    if (!pret || !stockage || classes.some((c) => c.nom && !c.fichier)) return
    const suite = suivreAnnonces(revisions, annonces)
    if (suite === revisions) return
    revisions = suite
    void stockage.ecrire('revisions', $state.snapshot(revisions))
  })
  async function preparerEvaluationAnnoncee(a: Annonce) {
    revisions = preparerAnnonce(revisions, a)
    await stockage!.ecrire('revisions', $state.snapshot(revisions))
    aller('revisions')
  }
  // Évaluation en préparation : ce qui n'a pas encore été réussi aujourd'hui dans ses parcours
  // Tous les exercices de ses parcours, faits ou non, d'après leur version sur l'appareil (classes choisies et Explorer)
  const dusRevision = $derived(evaluation ? aReviserPourEvaluation(revisions, evaluation, undefined, tous).length : aRevoir(revisions).length)
  const resumeRevisions = $derived(
    Object.keys(revisions.elements).length || evaluation || annonce
      ? { dus: dusRevision, prochaine: prochaineRevision(revisions), enCours: revisionEnCours, evaluation: evaluation ? jourEnMots(evaluation.date) : null, aPreparer: annonce ? jourEnMots(annonce.date) : null }
      : null,
  )
  // Parcours que l'élève peut mettre dans une évaluation, avec ce qu'il lui reste à y obtenir
  const parcoursPourEvaluation = $derived(
    tous
      .filter((p) => !caches.includes(p.id) && !estTest(p.id))
      .map((p) => {
        const passages = historiques[p.id] ?? []
        const total = paliersDe(p).length
        const avecPaliers = aDesPaliers(p)
        const obtenus = avecPaliers ? acquisDe(p, passages).filter(Boolean).length : 0
        const nom = p.style === 'ceintures' ? 'ceinture' : 'palier'
        const reste = !passages.length ? 'Pas encore commencé' : avecPaliers && obtenus < total ? `${obtenus} ${nom}${obtenus > 1 ? 's' : ''} sur ${total}` : undefined
        return { id: p.id, titre: p.titre, niveau: p.niveau, theme: p.theme, reste }
      }),
  )
  // ---------- Accueil : une seule action proposée ----------
  // Reprendre la séance commencée ; sinon la révision du jour ; sinon la
  // ceinture (ou le palier) suivante du parcours travaillé en dernier.
  /** Palier d'une séance (rang dans le parcours), pour nommer et dessiner sa ceinture */
  const palierDeSeance = (p: Parcours, s: TSeance | null | undefined) => (s && aDesPaliers(p) ? (placeDe(p, s.etapes)?.k ?? -1) : -1)
  const actionProposee = $derived.by((): { libelle: string; detail: string; fn: () => void; id?: string; titre?: string; contexte?: string; couleur?: string } | null => {
    const visibles = tous.filter((p) => !caches.includes(p.id))
    // 1. Séance commencée, la plus récente
    const commencees = visibles.filter((p) => resumes[p.id]?.enCours).sort((a, b) => (seances[b.id]?.debut ?? '').localeCompare(seances[a.id]?.debut ?? ''))
    if (revisionEnCours) return { libelle: 'Reprendre la révision', detail: 'Révision commencée', fn: lancerRevision }
    if (commencees.length) {
      const p = commencees[0]
      const r = resumes[p.id]
      const k = palierDeSeance(p, seances[p.id])
      const question = `question ${Math.min(r.fait + 1, r.sur)} sur ${r.sur}`
      return {
        libelle: 'Reprendre',
        detail: `${p.titre} · ${question}`,
        titre: p.titre,
        contexte: k >= 0 ? `${nomPalier(p, k)} · ${question}` : question.charAt(0).toUpperCase() + question.slice(1),
        couleur: k >= 0 && p.style === 'ceintures' ? couleurCeinture(p, k) : undefined,
        fn: () => commencer(p),
        id: p.id,
      }
    }
    // 2. Évaluation annoncée par l'enseignant : un toucher pour préparer ses révisions
    if (annonce) return { libelle: 'Préparer l’évaluation', detail: [`Évaluation ${jourEnMots(annonce.date)}`, annonce.titre].filter(Boolean).join(' · '), fn: () => void preparerEvaluationAnnoncee(annonce) }
    // 3. Révision du jour, à la taille choisie (jamais un stock)
    const dus = dusRevision
    if (dus > 0) {
      const n = Math.min(dus, revisions.taille ?? TAILLE_PAR_DEFAUT)
      const questions = `${n} question${n > 1 ? 's' : ''}`
      if (evaluation) return { libelle: 'Réviser pour l’évaluation', detail: `Évaluation ${jourEnMots(evaluation.date)} · ${questions}`, fn: lancerRevision }
      return { libelle: 'Réviser maintenant', detail: `Révision du jour · ${questions}`, fn: lancerRevision }
    }
    // 4. Ceinture ou palier suivant, ouvert et pas encore réussi, du parcours travaillé en dernier
    const dernierPassage = (p: Parcours) => (historiques[p.id] ?? []).at(-1)?.fin ?? ''
    const entames = visibles.filter((p) => aDesPaliers(p) && dernierPassage(p)).sort((a, b) => dernierPassage(b).localeCompare(dernierPassage(a)))
    for (const p of entames) {
      const acquis = acquisDe(p, historiques[p.id] ?? [])
      const etats = etatsDe(p)
      const k = etats.findIndex((x, i) => x.ouvert && !acquis[i])
      if (k === -1) continue
      // Ceinture en parties : le choix de la partie se fait sur la page du parcours
      const parties = etats[k].parties
      const faites = parties.filter((x) => x.reussie).length
      if (parties.length)
        return {
          libelle: `${faites ? 'Continuer' : 'Commencer'} ${avecArticle(nomPalier(p, k))}`,
          detail: `${p.titre} · ${faites} partie${faites > 1 ? 's' : ''} sur ${parties.length}`,
          titre: p.titre,
          contexte: `${nomPalier(p, k)} · ${faites} partie${faites > 1 ? 's' : ''} sur ${parties.length}`,
          couleur: p.style === 'ceintures' ? couleurCeinture(p, k) : undefined,
          fn: () => ouvrir(p),
        }
      return {
        libelle: `Commencer ${avecArticle(nomPalier(p, k))}`,
        detail: [p.titre, etats[k].titre.trim()].filter(Boolean).join(' · '),
        titre: p.titre,
        contexte: [nomPalier(p, k), etats[k].titre.trim()].filter(Boolean).join(' · '),
        couleur: p.style === 'ceintures' ? couleurCeinture(p, k) : undefined,
        fn: () => commencer(p, etats[k].etapes),
      }
    }
    return null
  })

  /** Reprend la séance commencée, sinon en tire une nouvelle (exercices à revoir aujourd'hui) */
  function lancerRevision() {
    const commencee = seances[ID_REVISIONS]
    if (commencee && !commencee.fin) {
      actif = commencee.contenu
      void lancer(commencee)
      return
    }
    const p = tirerRevision(revisions, undefined, undefined, tous)
    if (!p) return
    actif = p
    void lancer((v) => nouvelleSeance(p, v, 'complet'))
  }
  async function choisirTaille(n: number) {
    revisions = { ...revisions, taille: n }
    await stockage!.ecrire('revisions', $state.snapshot(revisions))
  }
  async function choisirChapitres(sans: string[] | undefined) {
    revisions = { ...revisions, sansChapitres: sans }
    await stockage!.ecrire('revisions', $state.snapshot(revisions))
  }
  async function choisirEvaluation(e: Evaluation | undefined) {
    revisions = { ...revisions, evaluation: e }
    await stockage!.ecrire('revisions', $state.snapshot(revisions))
  }
  function ouvrirDepuisRevisions(id: string) {
    const p = tous.find((x) => x.id === id)
    if (p) ouvrir(p)
  }

  // ---------- Élève ----------

  async function sauverSeance(s: TSeance) {
    seance = s
    seances[s.parcours] = s
    await ecrireSeance(stockage!, s)
  }

  function ouvrir(p: Parcours) {
    actif = p
    aller('parcours')
  }

  /** Séance donnée, ou fabriquée avec la version du moteur (chargé d'abord s'il ne l'est pas) */
  async function lancer(s: TSeance | ((versionMoteur: string) => TSeance)) {
    const m = await avecMoteur()
    if (!m) return
    await sauverSeance(typeof s === 'function' ? s(m.VERSION_MOTEUR) : s)
    aller('seance')
  }

  /** Tout le parcours, ou un palier ; une tentative en cours de ces exercices reprend là où elle en était */
  function commencer(p: Parcours, etapes?: number[]) {
    actif = p
    // Parcours de l'Explorer : commencé, il rejoint Mes parcours
    if (catalogue?.some((c) => c.id === p.id) && !dansSources(p.id) && !ajoutes.some((a) => a.id === p.id)) void basculerAjout(p)
    const existante = seances[p.id]
    const memes = !etapes || (existante && existante.etapes.join() === etapes.join())
    if (existante && !existante.fin && memes) return void lancer(existante)
    // Palier fermé (seuil pas atteint, date d'ouverture pas arrivée) : rien ne se lance
    const palier = etapes && etatsDe(p)[placeDe(p, etapes)?.k ?? -1]
    if (palier && !palier.ouvert) return
    const nouvelle = () => void lancer((v) => nouvelleSeance(p, v, 'complet', etapes))
    // Fiche de cours à lire d'abord, la première fois seulement
    const f = ficheDe(p, etapes)
    if (f?.fiche.avant && !fichesVues.includes(f.cle)) {
      fichesVues = [...fichesVues, f.cle]
      void stockage!.ecrire('fiches-vues', $state.snapshot(fichesVues))
      return ouvrirCours(f.fiche, nouvelle)
    }
    nouvelle()
  }

  // Refaire : les mêmes exercices que la dernière tentative (un palier, ou tout le parcours)
  const refaire = () => void lancer((v) => nouvelleSeance(actif!, v, 'complet', seances[actif!.id]?.etapes))
  /**
   * Ce qui manque pour ouvrir le palier suivant, dit au bilan. Le seuil du
   * suivant est celui qui fait obtenir celui-ci : « au moins 80 % (obtenu
   * 75 %) » répétait « Obtenue dès 4 sur 4 » autrement (Nathan, 2 décembre
   * 2026) ; on dit donc « obtenir la ceinture blanche », avec la date s'il y en a une.
   */
  function conditionBilan(p: Parcours, k: number, suivant: ReturnType<typeof etatsPaliers>[number], courant: ReturnType<typeof etatsPaliers>[number]) {
    const seuilManque = suivant.acces === 'seuil' && !(courant.fini && (courant.parties.length > 0 || courant.pourcentage >= suivant.seuil))
    if (!seuilManque) return conditionPalier(suivant, courant)
    const date = conditionPalier({ ...suivant, acces: 'libre' }, courant)
    const ceinture = p.style === 'ceintures'
    const nom = avecArticle(nomPalier(p, k))
    return date ? `${date}, une fois ${nom} ${ceinture ? 'obtenue' : 'réussi'}` : `${ceinture ? 'obtenir' : 'réussir'} ${nom}`
  }
  /** Bilan d'une séance de palier : nom, pause, et palier suivant avec son état d'après les nouveaux résultats */
  const palierDuBilan = $derived.by(() => {
    if (!seance || !actif || seance.contenu.id !== actif.id) return null
    if (!aDesPaliers(actif)) return null
    const etats = etatsDe(actif)
    const lieu = placeDe(actif, seance.etapes)
    if (!lieu) return null
    const k = lieu.k
    const suivant = etats[k + 1]
    // Ceinture ou palier déjà réussi lors d'un autre passage que celui-ci
    const autres = (historiques[actif.id] ?? []).filter((s) => s.debut !== seance!.debut)
    // Une partie, ou toute une ceinture en parties faite d'un bloc : l'image de la ceinture remplace le verdict seul
    const partie = lieu.j === -1 ? null : etats[k].parties[lieu.j]
    const obtenuesAvant = partiesAcquises(actif, autres)[k] ?? []
    return {
      parties: etats[k].parties.length
        ? { k, j: lieu.j, liste: etats[k].parties, obtenue: etats[k].fini, titre: partie ? partie.titre.trim() || `Partie ${lieu.j + 1}` : '', nouvelle: partie?.reussie && !obtenuesAvant[lieu.j] ? lieu.j : -1 }
        : null,
      nom: nomPalier(actif, k),
      couleur: actif.style === 'ceintures' ? couleurCeinture(actif, k) : null,
      attendu: partie?.seuil ?? etats[k].attendu,
      deja: (partie && obtenuesAvant[lieu.j] === true) || ceinturesObtenues(actif, autres)[k]?.obtenue === true,
      pause: etats[k].pause,
      ressource: etats[k].ressource,
      fiche: partie?.fiche ?? etats[k].fiche,
      suite: suivant
        ? {
            nom: nomPalier(actif, k + 1),
            ouvert: suivant.ouvert,
            libre: suivant.acces !== 'seuil',
            etapes: suivant.etapes,
            enParties: suivant.parties.length > 0,
            condition: conditionBilan(actif, k, suivant, etats[k]),
            // Réussite suffisante : seule la date d'ouverture manque
            attendDate: suivant.avantOuverture && (suivant.acces !== 'seuil' || (etats[k].fini && (etats[k].parties.length > 0 || etats[k].pourcentage >= suivant.seuil))),
          }
        : null,
    }
  })

  // QR code scanné depuis l'accueil : une session partagée (créée par un
  // camarade ou par l'enseignant) ou une classe (lien du dossier partagé)
  let scanSession = $state(false)
  let invitationAncienne: { inv: InvitationSession; p: Parcours } | null = $state(null)
  async function lireInvitation(texte: string): Promise<'nouveau' | 'autre' | { erreur: string }> {
    const cl = decoderClasse(texte)
    const lienSeul = /^https?:\/\/\S+$/.test(texte.trim()) ? separerClasse(texte) : null
    if (cl || lienSeul) {
      const r = cl ? await rejoindreClasse(cl.l, cl.c) : await rejoindreClasse(lienSeul!.lien, lienSeul!.classe)
      if (r === 'nouveau') scanSession = false
      return r
    }
    const inv = decoderInvitation(texte)
    if (!inv) return 'autre'
    const p = await parcoursDeSession(inv)
    if ('erreur' in p) return p
    // Exercices du palier de la session : dans une autre version du parcours, ils peuvent ne plus exister (tout le parcours alors)
    const valides = !inv.e || inv.e.every((k) => k < p.etapes.length)
    if (!valides && p.version === inv.v) return { erreur: 'Ce QR code de session est abîmé : afficher à nouveau la session, puis scanner son QR code.' }
    const session = valides ? inv : { ...inv, e: undefined }
    scanSession = false
    if (moteurPlusAncien(infoChoisi!.version, inv.m)) invitationAncienne = { inv: session, p }
    else await rejoindreSession(session, p)
    return 'nouveau'
  }

  /**
   * Parcours d'une session : à la version du QR code, ou plus récente. Celle de
   * l'appareil est prise aussitôt si elle est la même ou plus récente, sans
   * rien télécharger (Nathan, 25 novembre 2026 : « si j'avais V3 et maintenant
   * V2, garder V3 »). Plus ancienne ou absente : seul le dossier du QR code est
   * lu (ajouté s'il n'est pas suivi), comme un lien ajouté à la main, et sa
   * version la plus récente est prise, même plus ancienne que la session (sans
   * bloquer : quelques questions peuvent différer). Les autres dossiers et
   * l'Explorer ne sont relus que si le parcours reste introuvable, ou pour un
   * QR code sans dossier (tout relire laissait « chargement » 5 à 10 s).
   */
  async function parcoursDeSession(inv: InvitationSession): Promise<Parcours | { erreur: string }> {
    const connus = () => [...tous, ...classes.flatMap((c) => (c.fichier ?? []).flatMap((f) => f.parcours)), ...(catalogue ?? [])]
    const recent = () => connus().reduce<Parcours | undefined>((a, x) => (x.id === inv.p && (!a || x.version > a.version) ? x : a), undefined)
    const aJour = () => {
      const p = recent()
      return p && p.version >= inv.v ? p : undefined
    }
    if (aJour()) return aJour()!
    let relu = ''
    if (inv.l) {
      const { lien, classe } = separerClasse(inv.l)
      // Dossier déjà suivi : relu, l'élève garde sa classe
      const r = classes.some((c) => c.lien === lien) ? await relireDossier(lien) : await rejoindreClasse(lien, classe)
      // Dossier illisible (hors connexion…) : le parcours de l'appareil suffit
      if (r !== 'nouveau' && !recent()) return r
      // Le parcours vient de ce dossier : rien d'autre à relire
      if (recent()) return recent()!
      relu = lien
    }
    const autres = classes.filter((c) => c.lien !== relu)
    await Promise.all([autres.length ? synchroniserClasses(autres) : null, synchroniserExplorer()])
    return recent() ?? { erreur: 'Ce parcours n’est pas sur cet appareil : ajouter d’abord la classe de l’enseignant, puis scanner à nouveau.' }
  }

  async function rejoindreSession(inv: InvitationSession, p: Parcours) {
    invitationAncienne = null
    // Ajouté à l'accueil s'il n'y est pas : l'élève y retrouve son bilan
    if (!dansSources(p.id) && !estTest(p.id)) {
      const deja = ajoutes.find((a) => a.id === p.id)
      if (!deja || deja.version < p.version) {
        ajoutes = [...ajoutes.filter((a) => a.id !== p.id), p]
        await stockage!.ecrire('ajoutes', $state.snapshot(ajoutes))
      }
    }
    await chargerParcours(p)
    actif = p
    await lancer((v) => nouvelleSeance(p, v, 'complet', inv.e, inv.c))
  }

  /** Lien du dossier d'un parcours de classe, avec la classe : porté par le QR code de session */
  /** Provenance écrite dans un signalement : dossier de la classe, ou Explorer */
  function sourceDuParcours(id: string): string {
    const c = classes.find((x) => x.parcours.some((p) => p.id === id))
    if (c) return `dossier ${c.lien}${c.nom ? ` (classe ${c.nom})` : ''}`
    return catalogue?.some((p) => p.id === id) ? 'Explorer de l’équipe MathALÉA' : 'appareil de l’élève'
  }

  function lienDuParcours(id: string): string | undefined {
    const c = classes.find((x) => x.nom && x.parcours.some((p) => p.id === id))
    return c && /^https?:\/\//.test(c.lien) ? lienDeClasse(c.lien, c.nom) : undefined
  }

  // Avec des paliers : la session porte sur un palier ouvert, choisi au lancement
  const session = (code: string, etapes?: number[]) => void lancer((v) => nouvelleSeance(actif!, v, 'complet', etapes, code))

  function ameliorer() {
    const etapes = etapesAAmeliorer(actif!, resultats[actif!.id] ?? {})
    if (etapes.length) void lancer((v) => nouvelleSeance(actif!, v, 'ciblee', etapes))
  }

  async function terminer() {
    const s = seance!
    const r = await terminerSeance(stockage!, s)
    // Résultats de la version courante seulement
    if (s.contenu.version === actif?.version) resultats[s.parcours] = r
    seances[s.parcours] = s
    historiques[s.parcours] = await lireHistorique(stockage!, s.parcours)
    if (estTest(s.parcours)) await noterTest(s)
    // Révisions : une séance de révision fait avancer ou reculer ses exercices ;
    // un autre passage terminé fait entrer les siens
    const revisionsAvant = revisions
    if (estRevision(s.parcours)) {
      const { revisions: suite, issues } = resultatsRevision(revisions, s)
      revisions = suite
      // Évaluation en préparation : l'exercice revient dans une prochaine série, pas à sa date de révision
      const suiteDe = (v: (typeof issues)[number]) =>
        evaluation ? (v.reussi ? 'Réussi aujourd’hui' : 'À revoir avant l’évaluation') : `Revient ${quandRevision(v.apres.prochaine)}`
      issuesRevision = Object.fromEntries(Object.entries(issues).map(([k, v]) => [k, { reussi: v.reussi, quand: suiteDe(v) }]))
    } else revisions = integrerPassages(revisions, [s], estTest)
    barrettesGagnees = gainsDeBarrettes(revisionsAvant, revisions)
    await stockage!.ecrire('revisions', $state.snapshot(revisions))
    // Pourcentage du parcours : seulement pour un passage sur tous ses exercices (pas un palier seul)
    if (s.type === 'complet' && s.etapes.length === s.contenu.etapes.length) {
      derniersComplets[s.parcours] = bilan(s).pourcentage
      await stockage!.ecrire(`complet:${s.parcours}`, derniersComplets[s.parcours])
    }
    aller('bilan')
  }

  async function supprimerTentative(id: string) {
    await supprimerSeance(stockage!, id)
    seances[id] = null
    if (seance?.parcours === id) seance = undefined
    // Un test n'a pas de fiche de parcours : retour à ses niveaux
    aller(estTest(id) ? 'test' : 'parcours')
  }

  function revenirAuxPassees() {
    const s = seance!
    const passees = bilan(s).passees
    s.fin = undefined
    // Première question passée dans l'ordre d'affichage (mélangé ou non)
    s.position = questionsOrdonnees(s).findIndex((q) => passees.some((p) => p.etape === q.etape && p.question === q.question))
    void lancer(s)
  }

  async function basculerCache(p: Parcours) {
    caches = caches.includes(p.id) ? caches.filter((id) => id !== p.id) : [...caches, p.id]
    await stockage!.ecrire('caches', caches)
  }

  async function basculerEpingle(p: Parcours) {
    epingles = epingles.includes(p.id) ? epingles.filter((id) => id !== p.id) : [...epingles, p.id]
    await stockage!.ecrire('epingles', epingles)
  }

  async function ajouterClasse(saisi: string): Promise<string | null> {
    // Lien avec « classe=… » : la classe est choisie d'office
    const { lien, classe } = separerClasse(saisi)
    if (classe) {
      const r = await rejoindreClasse(lien, classe)
      if (r !== 'nouveau') return r.erreur
      return null
    }
    if (classes.some((c) => c.lien === lien)) return 'Cette classe est déjà ajoutée.'
    const c = await synchroniserClasse({ lien, nom: '', disponibles: [], parcours: [] })
    if (c.erreur) return c.erreur
    classes = [...classes, c]
    await ecrireClasses(stockage!, classes)
    for (const p of c.parcours) await chargerParcours(p)
    return null
  }

  /** Relit les dossiers suivis (tous, ou ceux de `quelles`) */
  async function synchroniserClasses(quelles: Classe[] = classes) {
    const avant = $state.snapshot(quelles) as Classe[]
    const recues = await Promise.all(avant.map((c) => synchroniserClasse(c)))
    // Une classe ajoutée, choisie ou retirée pendant le téléchargement garde son état
    classes = classes.map((c) => {
      const i = avant.findIndex((a) => a.lien === c.lien && a.nom === c.nom)
      return i < 0 ? c : recues[i]
    })
    await ecrireClasses(stockage!, classes)
    await Promise.all(recues.flatMap((c) => c.parcours.map(chargerParcours)))
  }

  /** Relit un dossier suivi (QR code de session) : la classe choisie ne change pas */
  async function relireDossier(lien: string): Promise<'nouveau' | { erreur: string }> {
    const avant = classes.filter((c) => c.lien === lien)
    await synchroniserClasses(avant)
    const erreur = classes.find((c) => c.lien === lien)?.erreur
    return erreur ? { erreur } : 'nouveau'
  }

  // Lien ou QR code de classe : le dossier de l'enseignant, avec la classe déjà
  // choisie ; sans classe (tout le dossier), l'élève garde la sienne ou la choisit ensuite
  async function rejoindreClasse(lien: string, nom: string): Promise<'nouveau' | { erreur: string }> {
    const deja = classes.find((c) => c.lien === lien)
    const c = await synchroniserClasse({ ...(deja ? ($state.snapshot(deja) as Classe) : { lien, nom: '', disponibles: [], parcours: [] }), ...(nom ? { nom } : {}) })
    if (c.erreur) return { erreur: c.erreur }
    if (nom && !memeClasse(c.nom, nom)) return { erreur: `La classe ${nom} n’est pas encore sur le drive de l’enseignant.` }
    classes = deja ? classes.map((x) => (x.lien === lien ? c : x)) : [...classes, c]
    await ecrireClasses(stockage!, classes)
    await Promise.all(c.parcours.map(chargerParcours))
    return 'nouveau'
  }

  async function choisirClasse(lien: string, nom: string) {
    const c = classes.find((x) => x.lien === lien)
    if (!c) return
    const maj = await synchroniserClasse({ ...($state.snapshot(c) as Classe), nom, parcours: [] })
    classes = classes.map((x) => (x.lien === lien ? maj : x))
    await ecrireClasses(stockage!, classes)
    for (const p of maj.parcours) await chargerParcours(p)
  }

  async function sauvegarder() {
    const nom = `sauvegarde-mathalea-${new Date().toISOString().slice(0, 10)}.json`
    const fait = await enregistrerFichier(nom, await exporterSauvegarde(stockage!))
    return fait === 'partage' ? 'Sauvegarde envoyée.' : fait ? `${nom} enregistré.` : 'Sauvegarde annulée.'
  }

  async function restaurer(texte: string) {
    try {
      await restaurerSauvegarde(stockage!, texte)
      neChercherPasLeMoteur()
      location.reload()
      return ''
    } catch (e) {
      return (e as Error).message
    }
  }

  /** Sauvegarde d'un autre appareil de l'élève, réunie avec celui-ci */
  async function fusionner(texte: string) {
    try {
      await fusionnerSauvegarde(stockage!, texte)
      neChercherPasLeMoteur()
      location.reload()
      return ''
    } catch (e) {
      return (e as Error).message
    }
  }

  /**
   * Sauvegarde choisie depuis l'accueil : appareil vide, on la récupère ;
   * appareil qui a déjà des passages, séances, dossiers ou parcours, on
   * propose la fusion puis « Tout remplacer », comme dans les Réglages.
   */
  async function apercuSauvegarde(texte: string) {
    const ici = resumerSauvegarde(await exporterSauvegarde(stockage!))
    const remplacer = !!(ici.passages || ici.enCours || ici.dossiers || ici.parcoursEnseignant || ajoutes.length)
    return { remplacer, fusion: remplacer ? await apercuFusion(stockage!, texte).catch(() => null) : null }
  }

  /** Annule la dernière restauration : l'état remplacé revient */
  async function annulerRestauration() {
    const copie = await stockage!.lire<string>(CLE_AVANT_RESTAURATION)
    if (!copie) return 'Aucune restauration à annuler.'
    return restaurer(copie)
  }
  let restaurationAnnulable = $state(false)

  async function retirerClasse(lien: string) {
    // Les résultats restent : seuls les parcours téléchargés sont retirés
    classes = classes.filter((c) => c.lien !== lien)
    await ecrireClasses(stockage!, classes)
  }

  /** Bibliothèque d'un enseignant d'avant la 0.6 : le fichier que la page Parcours du site sait ouvrir */
  async function exporterBibliotheque(): Promise<string> {
    const b = await lireBibliotheque(stockage!)
    const objectifs = (await stockage!.lire<Objectif[]>('objectifs')) ?? []
    const nom = nomHorodate('bibliotheque-mathalea')
    const envoi = await enregistrerFichier(nom, exporter(b, objectifs))
    return !envoi ? 'Export annulé.' : envoi === 'partage' ? 'Bibliothèque envoyée.' : `${nom} enregistré.`
  }
</script>

{#snippet chapitresEntrainement()}
  <Entrainement
    etat={entrainement}
    onouvrir={(c) => {
      entrainement.chapitreId = c.id
      aller('chapitre')
    }}
  />
{/snippet}

<svelte:head>
  <title>MathALÉA</title>
</svelte:head>

<div class="colonne" aria-busy={travaux > 0}>
  {#if erreurMoteur}
    <p class="p-4 font-bold text-coopmaths-action" role="alert">Moteur MathALÉA indisponible : {erreurMoteur}</p>
  {/if}

  {#key vue}
  <div class="ecran ecran-{sens}">
  {#if !infoChoisi || !pret}
    <!-- rien tant que la feuille de style du moteur n'est pas chargée (dé du lancement) -->
  {:else if attenteMoteur}
    <!-- Action qui attend le chargement du moteur -->
    <Chargement texte={attenteMoteur} />
  {:else if profil === null}
    <ChoixProfil
      onchoisir={async (pa) => {
        await changerPays(pa)
        profil = 'eleve'
        await stockage!.ecrire('profil', 'eleve')
        accueil()
      }}
      onresumer={resumerSauvegarde}
      onrestaurer={restaurer}
    />
  {:else if vue === 'reglages'}
    <Reglages
      bind:pays={() => pays, (p) => void changerPays(p)}
      {classes}
      onretour={accueil}
      onajouter={ajouterClasse}
      onsynchroniser={synchroniserClasses}
      onretirer={retirerClasse}
      onchoisirClasse={choisirClasse}
      onexporterBibliotheque={bibliothequeExportable ? exporterBibliotheque : null}
      onexporterSauvegarde={sauvegarder}
      onrestaurer={restaurer}
      onresumer={resumerSauvegarde}
      onfusionner={fusionner}
      onapercuFusion={(texte) => apercuFusion(stockage!, texte)}
      onannulerRestauration={restaurationAnnulable ? annulerRestauration : null}
      moteur={infoChoisi}
      {miseAJourMoteur}
      onchercherMoteur={moteurMisAJour ? chercherMoteur : null}
      entrainement={(pays as Pays) === 'CH' ? entrainement.reglage.actif : null}
      onentrainement={(v) => void entrainement.regler({ actif: v })}
    />
  {:else if vue === 'accueil'}
    <Accueil
      miseAJourMoteur={majMoteur}
      onmettreAJourMoteur={mettreAJourMoteur}
      {sources}
      {explorer}
      {etatExplorer}
      catalogueRecu={catalogue !== null}
      onrelireExplorer={() => void synchroniserExplorer()}
      bind:niveau={explorerNiveau}
      {ajoutes}
      {aChoisir}
      {organisations}
      {resumes}
      {epingles}
      bind:onglet
      onouvrir={ouvrir}
      onouvrirFiche={ouvrirFiche}
      oncontinuer={commencer}
      onreglages={() => aller('reglages')}
      onscanner={() => (scanSession = true)}
      revisions={resumeRevisions}
      onrevisions={() => aller('revisions')}
      action={actionProposee}
      ontest={testPropose ? ouvrirTest : undefined}
      {resumeTest}
      onajouter={ajouterClasse}
      onchoisirClasse={choisirClasse}
      onepingler={basculerEpingle}
      {caches}
      oncacher={basculerCache}
      dejaAjoute={(p) => dansSources(p.id) || ajoutes.some((a) => a.id === p.id)}
      onajouterPlusieurs={ajouterPlusieurs}
      retirable={(p) => !dansSources(p.id) && ajoutes.some((a) => a.id === p.id)}
      onretirerPlusieurs={retirerPlusieurs}
      {sansLien}
      onresumer={resumerSauvegarde}
      onapercuSauvegarde={apercuSauvegarde}
      onrestaurer={restaurer}
      onfusionner={fusionner}
      onsansLien={async (v) => {
        sansLien = v
        await stockage!.ecrire('sans-lien', v)
      }}
      onorganiser={async (source, o) => {
        organisations = { ...organisations, [source]: o }
        await stockage!.ecrire('chapitres', $state.snapshot(organisations))
      }}
      entrainement={entrainementPropose ? chapitresEntrainement : undefined}
    >
      {#snippet suivi()}
        <Suivi
          parcours={parcoursSuivis}
          {historiques}
          enCours={seances}
          ceinturesTest={testPropose ? ceinturesTest : []}
          onouvrir={(p) => (estTest(p.id) ? void ouvrirTest() : ouvrir(p))}
          ontest={ouvrirTest}
          {revisions}
          passagesRevision={historiques[ID_REVISIONS] ?? []}
          bind:vue={vueSuivi}
          onrelire={(s) => {
            relue = s
            relueDepuis = 'suivi'
            aller('relecture')
          }}
          entrainements={entrainement.seances}
          formule={entrainement.formule}
          onrelireEntrainement={(s) => {
            entrainementRelu = s
            aller('relecture-entrainement')
          }}
        />
      {/snippet}
      {#snippet fiches()}
        <Fiches
          parcours={tous}
          enregistrees={fichesEnregistrees}
          onenregistrer={async (liste) => {
            fichesEnregistrees = liste
            await stockage!.ecrire(CLE_FICHES, $state.snapshot(liste))
          }}
          onouvrir={ouvrirFiche}
          bind:ouverts={fichesOuvertes}
          bind:recherche={rechercheFiches}
        />
      {/snippet}
    </Accueil>
  {:else if vue === 'chapitre' && entrainement.chapitre}
    <Chapitre
      etat={entrainement}
      chapitre={entrainement.chapitre}
      onretour={accueil}
      onpoint={() => void lancerEntrainement(() => entrainement.faireLePoint(entrainement.chapitre!))}
      onentrainer={entrainer}
      onvalider={(b) => void lancerEntrainement(() => entrainement.valider(entrainement.chapitre!, b))}
    />
  {:else if vue === 'bilan-entrainement'}
    <BilanEntrainement etat={entrainement} onretour={() => aller('chapitre')} onentrainer={entrainer} />
  {:else if vue === 'parcours' && actif}
    <DetailParcours
      parcours={actif}
      resultats={resultats[actif.id] ?? {}}
      enCours={resumes[actif.id]?.enCours ?? false}
      reponsesEnCours={resumes[actif.id]?.enCours ? resumes[actif.id].fait : 0}
      etapesEnCours={seances[actif.id] && !seances[actif.id]!.fin ? seances[actif.id]!.etapes : null}
      aAmeliorer={etapesAAmeliorer(actif, resultats[actif.id] ?? {})}
      epingle={dansSources(actif.id) ? epingles.includes(actif.id) : ajoutes.some((a) => a.id === actif!.id)}
      passages={historiques[actif.id] ?? []}
      {revisions}
      explorer={!dansSources(actif.id)}
      onepingler={() => (dansSources(actif!.id) ? basculerEpingle(actif!) : basculerAjout(actif!))}
      onrelire={(s) => {
        relue = s
        relueDepuis = 'parcours'
        aller('relecture')
      }}
      onretour={() => aller('accueil')}
      oncommencer={(etapes) => commencer(actif!, etapes)}
      onrefaire={refaire}
      onameliorer={ameliorer}
      onsession={session}
      onsupprimer={() => supprimerTentative(actif!.id)}
      onfiche={(f) => ouvrirCours(f)}
      lienSession={lienDuParcours(actif.id)}
      versionMoteur={infoChoisi?.version}
      source={sourceDuParcours(actif.id)}
      oncacher={dansSources(actif.id) && !caches.includes(actif.id)
        ? () => {
            void basculerCache(actif!)
            aller('accueil')
          }
        : undefined}
    />
  {:else if vue === 'revisions'}
    <EcranRevisions
      {revisions}
      enCours={revisionEnCours}
      mesParcours={parcoursPourEvaluation}
      parcoursEvaluation={tous}
      {annonce}
      onannonce={preparerEvaluationAnnoncee}
      onlancer={lancerRevision}
      onchapitres={choisirChapitres}
      ontaille={choisirTaille}
      onevaluation={choisirEvaluation}
      onouvrir={ouvrirDepuisRevisions}
      onretour={accueil}
    />
  {:else if vue === 'test'}
    <TestNiveau
      etat={etatTest}
      disponibles={disponiblesTest}
      enCours={enCoursTest}
      oncommencer={(rang) => void lancerTest(rang)}
      onreprendre={reprendreTest}
      onretour={accueil}
    />
  {:else if !moteur && (vue === 'relecture' || vue === 'seance' || vue === 'bilan' || vue === 'cours' || vue === 'entrainement' || vue === 'relecture-entrainement')}
    <!-- Écran du moteur ouvert sans lui (relecture) : il se charge -->
    <Chargement texte="Préparation des questions…" />
  {:else if vue === 'entrainement' && entrainement.seance && moteur}
    <SeanceEntrainement
      etat={entrainement}
      {moteur}
      onquitter={() => aller('chapitre')}
      onfin={() => aller(entrainement.seance?.mode === 'diagnostic' ? 'bilan-entrainement' : 'chapitre')}
    />
  {:else if vue === 'relecture-entrainement' && entrainementRelu && moteur}
    <RelectureEntrainement seance={entrainementRelu} {moteur} formule={entrainement.formule} onretour={accueil} />
  {:else if vue === 'relecture' && relue && moteur}
    <Relecture
      parcours={estTest(relue.parcours) ? presenterTest(relue.contenu) : relue.contenu}
      seance={relue}
      {moteur}
      onretour={() => aller(relueDepuis === 'suivi' || !actif ? 'accueil' : 'parcours')}
    />
  {:else if vue === 'seance' && seance && moteur}
    {#key seance.debut}
      <Seance
        parcours={seance.contenu}
        bind:seance
        {moteur}
        onsauver={sauverSeance}
        bilanDirect={estTest(seance.parcours)}
        onquitter={quitterVersAccueil}
        onterminer={terminer}
        onsupprimer={() => supprimerTentative(seance!.parcours)}
      />
    {/key}
  {:else if vue === 'cours' && cours}
    <Cours
      fiche={cours.fiche}
      {formule}
      onretour={() => aller(cours!.depuis)}
      oncommencer={cours.ensuite}
      onparcours={cours.parcours ? () => ouvrir(cours!.parcours!) : undefined}
    />
  {:else if vue === 'bilan' && seance && actif && moteur}
    <Bilan
      parcours={seance.contenu}
      {seance}
      {moteur}
      nbAAmeliorer={etapesAAmeliorer(actif, resultats[actif.id] ?? {}).length}
      onrefaire={refaire}
      onameliorer={ameliorer}
      onpassees={revenirAuxPassees}
      onfermer={quitterSeance}
      palier={palierDuBilan}
      test={testDuBilan}
      revision={estRevision(seance.parcours) ? (issuesRevision ?? {}) : null}
      barrettes={barrettesGagnees}
      oncontinuer={palierDuBilan?.suite?.ouvert
        ? () => {
            const suite = palierDuBilan!.suite!
            // Ceinture suivante en parties : l'élève choisit la sienne sur la page du parcours
            if (suite.enParties) ouvrir(actif!)
            else commencer(actif!, suite.etapes)
          }
        : undefined}
      onpartie={(etapes) => commencer(actif!, etapes)}
      onfiche={(f) => ouvrirCours(f)}
    />
  {/if}
  </div>
  {/key}
  {#if scanSession}
    <Scanner onlu={lireInvitation} onfermer={() => (scanSession = false)} />
  {/if}
  {#if invitationAncienne}
    {@const { inv, p } = invitationAncienne}
    <Feuille onfermer={() => (invitationAncienne = null)}>
      <p role="alert" class="font-bold text-coopmaths-struct dark:text-coopmathsdark-struct">Exercices à mettre à jour</p>
      <p class="text-sm">Cet appareil a des exercices plus anciens que ceux de la personne qui a créé la session : certaines questions seront différentes. Pour avoir les mêmes : se connecter à internet, puis fermer et rouvrir MathALÉA (les exercices se mettent à jour à l’ouverture).</p>
      <div class="flex flex-row gap-3">
        <button type="button" class="{boutonInverse} flex-1" style="min-height: 44px" onclick={() => (invitationAncienne = null)}>Annuler</button>
        <button type="button" class="{boutonAction} flex-1" style="min-height: 44px" onclick={() => rejoindreSession(inv, p)}>Continuer quand même</button>
      </div>
    </Feuille>
  {/if}
</div>

<ChoixEnregistrement />
