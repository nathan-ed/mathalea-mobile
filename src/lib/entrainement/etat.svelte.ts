// S'entraîner : ce que les écrans partagent (chapitres, séances, écran ouvert)
// et les gestes de l'élève. Rien n'est affiché comme enregistré avant de l'être.
import type { ExercicePrepare, Moteur, ResultatVerification } from '../moteur'
import type { Stockage } from '../stockage'
import type { RenduFormule } from '../texteRiche'
import { contenuLivre, objectifsDe, validationDe, type GroupeChapitre, type Chapitre } from './contenu'
import { bilanDe, cranSuivant, depart, prochain, sansNoeuds, type Bilan } from './diagnostic'
import { evaluer, ExerciceIndisponible, questionsDuTirage, retrouver, tirer } from './exercices'
import { entrainement } from './genere/naviguer'
import { accessibles, index, type Noeud } from './genere/orienter'
import { allerA, anneeScolaire, garderBrouillon, Journal, ouvrirSeance, presenter, remplacer, repondre, tentativesDe, terminer, type Reponse } from './journal'
import { etatsSavoirs, resultatDe, type EtatSavoir } from './progression'
import type { QuestionPresentee, SeanceEntrainement } from './types'

/** Réglage de l'appareil : onglet affiché (essai) et année choisie, à part de l'Explorer */
export interface ReglageEntrainement {
  actif: boolean
  niveau?: string
}
export const CLE_REGLAGE = 'sentrainer'

export class EtatEntrainement {
  readonly contenu = contenuLivre()
  seances: SeanceEntrainement[] = $state.raw([])
  reglage: ReglageEntrainement = $state({ actif: false })
  /** Chapitre et séance ouverts */
  chapitreId: string | null = $state(null)
  seanceId: string | null = $state(null)
  /** Écriture refusée : la séance à enregistrer, avec la réponse */
  aReenregistrer: SeanceEntrainement | null = $state.raw(null)
  occupe = $state(false)
  /** KaTeX du moteur, pour les intitulés ; null tant qu'il n'est pas chargé */
  formule: RenduFormule | null = $state.raw(null)
  private exclus = new Set<string>()
  private journal: Journal | null = null
  private st: Stockage | null = null

  readonly etats = $derived(this.contenu ? etatsSavoirs(this.seances, this.contenu) : new Map<string, EtatSavoir>())
  readonly chapitre: Chapitre | null = $derived(this.contenu?.chapitres.find((c) => c.id === this.chapitreId) ?? null)
  /** Tant que l'écriture a échoué, la réponse gardée en mémoire reste à l'écran */
  readonly seance: SeanceEntrainement | null = $derived(this.aReenregistrer ?? this.seances.find((s) => s.id === this.seanceId) ?? null)
  readonly question: QuestionPresentee | null = $derived(this.seance?.questions.find((q) => q.id === this.seance!.courante) ?? null)

  async lire(st: Stockage) {
    this.st = st
    this.journal = new Journal(st)
    const [r, seances] = await Promise.all([st.lire<ReglageEntrainement>(CLE_REGLAGE), this.journal.lire()])
    if (r) this.reglage = r
    this.seances = seances
  }
  async regler(r: Partial<ReglageEntrainement>) {
    this.reglage = { ...this.reglage, ...r }
    await this.st?.ecrire(CLE_REGLAGE, $state.snapshot(this.reglage))
  }

  get graphe() {
    return sansNoeuds(this.contenu!.graphe, this.exclus)
  }
  titreSavoir(id: string) {
    return index(this.contenu!.graphe).savoirs.get(id)?.titre ?? id
  }

  private poser(s: SeanceEntrainement) {
    this.seances = this.seances.some((x) => x.id === s.id) ? this.seances.map((x) => (x.id === s.id ? s : x)) : [...this.seances, s]
  }
  /** Écrit, puis montre : faux si l'écriture a échoué (la séance attend dans aReenregistrer) */
  private async enregistrer(s: SeanceEntrainement): Promise<boolean> {
    try {
      await this.journal!.ecrire(s)
    } catch (e) {
      console.warn('Séance d’entraînement non enregistrée', e)
      this.aReenregistrer = s
      return false
    }
    this.aReenregistrer = null
    this.poser(s)
    return true
  }
  reenregistrer = async () => {
    if (this.aReenregistrer && !this.occupe) await this.seul(() => this.enregistrer(this.aReenregistrer!))
  }
  /** Un geste à la fois : un second toucher pendant le premier ne fait rien */
  private async seul<T>(travail: () => Promise<T>): Promise<T | null> {
    if (this.occupe) return null
    this.occupe = true
    try {
      return await travail()
    } finally {
      this.occupe = false
    }
  }

  /** Séances laissées en route cette année, la plus récente d'abord */
  enPause(ch: Chapitre, mode?: SeanceEntrainement['mode'], cible?: string) {
    const annee = anneeScolaire()
    return this.seances
      .filter((s) => !s.fin && s.annee === annee && s.chapitre === ch.id && (!mode || s.mode === mode) && (cible === undefined || s.cible === cible))
      .sort((a, b) => b.debut.localeCompare(a.debut))
  }
  /** Ouvre la séance en pause, ou une nouvelle ; elle n'est écrite qu'à sa première question */
  private ouvrir(ch: Chapitre, mode: SeanceEntrainement['mode'], cible?: string) {
    this.aReenregistrer = null
    const s = this.enPause(ch, mode, cible)[0] ?? ouvrirSeance(ch, mode, { cible, ...(mode === 'diagnostic' ? depart(this.contenu!, ch, this.seances, anneeScolaire()) : {}) })
    this.poser(s)
    this.seanceId = s.id
  }
  faireLePoint = (ch: Chapitre) => this.ouvrir(ch, 'diagnostic')
  /** L'exercice de validation d'un groupe, directement */
  valider = (ch: Chapitre, b: GroupeChapitre) => this.ouvrir(ch, 'validation', b.id)
  /** `noeud` : difficulté choisie par l'élève */
  sEntrainer = (ch: Chapitre, savoir: string, noeud?: string) => {
    this.ouvrir(ch, 'entrainement', savoir)
    this.choisi = noeud ?? null
    // Une autre difficulté que celle en pause : une nouvelle question de cette difficulté
    if (noeud && this.question && this.question.noeud !== noeud) this.poser(allerA(this.seance!, null))
  }
  private choisi: string | null = null

  /** Tous les exercices de ce savoir-faire que l'élève peut choisir */
  difficultes(ch: Chapitre, savoir: string): Noeud[] {
    return accessibles(this.graphe, ch.niveau)
      .filter((n) => n.savoir === savoir)
      .sort((a, b) => a.cran - b.cran)
  }

  /** Exercice suivant de la séance, ou null : elle est finie */
  private noeudSuivant(s: SeanceEntrainement): { n: Noeud; raison: string } | null {
    const g = this.graphe
    if (s.mode === 'diagnostic') {
      const p = prochain(g, s)
      return p && { n: index(g).noeuds.get(p.noeud)!, raison: p.raison }
    }
    if (s.mode === 'validation') {
      const b = this.contenu!.chapitres.flatMap((c) => c.groupes.map((x) => ({ c, x }))).find((y) => y.x.id === s.cible)
      const n = b && validationDe({ ...this.contenu!, graphe: g }, b.c, b.x)
      return n ? { n, raison: 'validation' } : null
    }
    const possibles = accessibles(g, s.niveau).filter((n) => n.savoir === s.cible)
    const dernier = s.questions.at(-1)?.noeud
    const n = possibles.find((x) => x.id === (this.choisi ?? dernier)) ?? entrainement(g, s.niveau, s.cible!) ?? possibles[0]
    return n ? { n, raison: 'entrainement' } : null
  }

  /** Question suivante déjà tirée avec celle-ci et sans réponse */
  private resteDuTirage(s: SeanceEntrainement) {
    const q = s.questions.find((x) => x.id === s.courante)
    if (!q || q.remplacee || (this.choisi && this.choisi !== q.noeud)) return null
    return s.questions.find((x) => x.tirage === q.tirage && x.indice > q.indice && !x.remplacee && !tentativesDe(s, x.id).length) ?? null
  }

  /** Reste-t-il une question à poser ? (diagnostic : trois au plus) */
  readonly aUneSuite = $derived.by(() => {
    const s = this.seance
    return !!s && !!this.contenu && (!!this.resteDuTirage(s) || !!this.noeudSuivant(s))
  })
  /** Un cran plus difficile, une fois l'exercice réussi dans la séance */
  readonly plusLoin: Noeud | null = $derived.by(() => {
    const s = this.seance
    const q = this.question
    if (!s || !q || !this.contenu || s.mode !== 'entrainement') return null
    const n = index(this.contenu.graphe).noeuds.get(q.noeud)
    const reussi = s.questions.some((x) => x.noeud === q.noeud && tentativesDe(s, x.id).some((t) => !t.aide && resultatDe(t) === 'reussi'))
    return n && reussi ? cranSuivant(this.graphe, s.niveau, n) : null
  })

  /**
   * Passe à la question suivante et la rend prête à afficher ; « fin » s'il n'y
   * en a plus. Un exercice que le moteur ne sait pas préparer est écarté sans
   * tentative : la question ne compte ni pour ni contre l'élève.
   */
  suivante = (moteur: Moteur, plusLoin?: Noeud) =>
    this.seul(async (): Promise<ExercicePrepare | 'fin' | 'indisponible' | 'refusee'> => {
      let s = this.seance!
      if (plusLoin) this.choisi = plusLoin.id
      const reste = this.resteDuTirage(s)
      if (reste) {
        const e = await retrouver(moteur, reste)
        s = e ? allerA(s, reste.id) : remplacer(s, reste.id)
        if (!(await this.enregistrer(s))) return 'refusee'
        if (e) return e
      }
      for (let k = 0; k < 40; k++) {
        const p = this.noeudSuivant(s)
        if (!p) return s.questions.some((q) => !q.remplacee) && s.mode === 'diagnostic' ? 'fin' : 'indisponible'
        const nb = s.mode === 'entrainement' ? (p.n.nbEntrainement ?? p.n.nbQuestions) : p.n.nbQuestions
        const dejaVus = new Set(this.seances.flatMap((x) => x.questions.filter((q) => q.uuid === p.n.uuid).map((q) => q.enonce)))
        try {
          const t = await tirer(moteur, p.n, nb, dejaVus)
          this.choisi = null
          s = presenter(s, questionsDuTirage(t, p.n, nb, p.raison, this.contenu!, moteur.VERSION_MOTEUR))
          return (await this.enregistrer(s)) ? t.exercice : 'refusee'
        } catch (e) {
          if (!(e instanceof ExerciceIndisponible)) throw e
          console.warn('Exercice indisponible', e.message)
          this.exclus.add(p.n.id)
          if (this.choisi === p.n.id) this.choisi = null
        }
      }
      return 'indisponible'
    })

  /** Question affichée, refaite à l'identique ; null si elle n'existe plus sous cette forme */
  reprendre = (moteur: Moteur) => (this.question ? retrouver(moteur, this.question) : Promise.resolve(null))
  remplacer = async () => {
    const s = this.seance
    if (s?.courante) await this.seul(() => this.enregistrer(remplacer(s, s.courante!)))
  }

  brouillon = (question: string, saisies: Record<string, string>) => {
    const s = this.seances.find((x) => x.id === this.seanceId)
    // Une réponse donnée, ou en cours d'enregistrement, remplace le brouillon
    if (!s || this.occupe || this.aReenregistrer || s.courante !== question || tentativesDe(s, question).length) return
    const suite = garderBrouillon(s, question, saisies)
    this.poser(suite)
    void this.journal!.ecrire(suite).catch((e) => console.warn('Brouillon non enregistré', e))
  }

  /** Réponse vérifiée par le moteur : analysée, puis écrite avec la reprise */
  repondre = (moteur: Moteur, e: ExercicePrepare, r: ResultatVerification) => {
    const q = this.question!
    const ordre = tentativesDe(this.seance!, q.id).length + 1
    return this.ajouter(q.id, ordre, () => evaluer(moteur, this.contenu!, q, e, r))
  }
  passer = () => {
    const q = this.question
    return q ? this.ajouter(q.id, 1, async () => null) : Promise.resolve(null)
  }
  private ajouter(question: string, ordre: number, reponse: () => Promise<Reponse | null>) {
    return this.seul(async () => {
      const r = await reponse()
      return this.enregistrer(repondre(this.seance!, question, ordre, r))
    })
  }

  terminer = () =>
    this.seul(async () => {
      const s = this.seance
      if (!s) return true
      if (!s.questions.length) {
        // Ouverte sans aucune question : rien à garder
        this.seances = this.seances.filter((x) => x.id !== s.id)
        return true
      }
      return this.enregistrer(terminer(s))
    })
  /** Quitte l'écran : la question sans réponse attend ; une séance libre déjà répondue est finie */
  quitter = async () => {
    const s = this.seance
    this.aReenregistrer = null
    if (!s) return
    const attend = !!s.courante && !tentativesDe(s, s.courante).length
    if (!s.questions.length || (s.mode !== 'diagnostic' && !attend) || (s.mode === 'diagnostic' && !attend && !this.aUneSuite)) await this.terminer()
  }

  readonly bilan: Bilan | null = $derived(this.seance?.mode === 'diagnostic' && this.contenu ? bilanDe(this.contenu.graphe, this.seance) : null)

  /** Savoir-faire que le chapitre propose de travailler maintenant */
  proposition(ch: Chapitre): string {
    const o = objectifsDe(ch)
    return o.find((id) => this.etats.get(id)?.aRevoir) ?? o.find((id) => !this.etats.get(id)?.premiere) ?? o[0]
  }
}
