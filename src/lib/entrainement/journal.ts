// Séances d'entraînement : changements (fonctions pures, une nouvelle séance à
// chaque fois) et écriture, une à la fois, dans le stockage de l'app.
import type { Stockage } from '../stockage'
import type { Chapitre } from './contenu'
import { estSeanceEntrainement, FORMAT_SEANCE, PREFIXE, type Mode, type QuestionPresentee, type SeanceEntrainement, type Tentative } from './types'

/** Tiré par crypto : le moteur fixe la graine de Math.random à chaque exercice */
export const identifiant = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), (o) => (o % 36).toString(36)).join('')

/** Année scolaire d'un jour : elle commence en août */
export function anneeScolaire(d = new Date()): string {
  const a = d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1
  return `${a}-${a + 1}`
}

export function ouvrirSeance(ch: Chapitre, mode: Mode, o: { cible?: string; pistes?: string[]; dejaVus?: string[] } = {}, le = new Date()): SeanceEntrainement {
  return {
    format: FORMAT_SEANCE,
    id: identifiant(),
    annee: anneeScolaire(le),
    niveau: ch.niveau,
    chapitre: ch.id,
    titre: ch.titre,
    mode,
    ...(o.cible ? { cible: o.cible } : {}),
    debut: le.toISOString(),
    courante: null,
    pistes: o.pistes ?? [],
    dejaVus: o.dejaVus ?? [],
    questions: [],
    tentatives: [],
    brouillons: {},
  }
}

export const presenter = (s: SeanceEntrainement, questions: QuestionPresentee[]): SeanceEntrainement => ({ ...s, questions: [...s.questions, ...questions], courante: questions[0].id })
export const garderBrouillon = (s: SeanceEntrainement, question: string, saisies: Record<string, string>): SeanceEntrainement => ({ ...s, brouillons: { ...s.brouillons, [question]: saisies } })
export const allerA = (s: SeanceEntrainement, question: string | null): SeanceEntrainement => ({ ...s, courante: question })
export const terminer = (s: SeanceEntrainement, le = new Date()): SeanceEntrainement => (s.fin ? s : { ...s, fin: le.toISOString(), courante: null })
/** L'exercice en pause n'existe plus : ni faute, ni place prise dans la séance ; son énoncé et la saisie restent */
export const remplacer = (s: SeanceEntrainement, question: string): SeanceEntrainement => {
  const tirage = s.questions.find((q) => q.id === question)?.tirage
  const repondues = new Set(s.tentatives.map((t) => t.question))
  return { ...s, courante: null, questions: s.questions.map((q) => (q.tirage === tirage && !repondues.has(q.id) ? { ...q, remplacee: true } : q)) }
}

export type Reponse = Pick<Tentative, 'points' | 'total' | 'reponses'> & Partial<Pick<Tentative, 'detaillee' | 'observations'>>
/**
 * Ajoute une réponse (ou un passage, `r` null). `ordre` : rang attendu de la
 * tentative ; s'il est déjà pris (double appui), rien ne change.
 */
export function repondre(s: SeanceEntrainement, question: string, ordre: number, r: Reponse | null, le = new Date()): SeanceEntrainement {
  if (!s.questions.some((q) => q.id === question)) return s
  const deja = s.tentatives.filter((t) => t.question === question)
  if (deja.length !== ordre - 1) return s
  const t: Tentative = {
    id: identifiant(),
    question,
    ordre,
    le: le.toISOString(),
    origine: s.mode,
    statut: r ? 'repondue' : 'passee',
    // La solution s'affiche après la première réponse
    aide: deja.some((x) => x.statut === 'repondue'),
    points: r?.points ?? 0,
    total: r?.total ?? 0,
    ...(r?.detaillee ? { detaillee: true } : {}),
    observations: r?.observations ?? [],
    reponses: r?.reponses ?? {},
  }
  const { [question]: _fait, ...brouillons } = s.brouillons
  return { ...s, tentatives: [...s.tentatives, t], brouillons }
}

export const tentativesDe = (s: SeanceEntrainement, question: string) => s.tentatives.filter((t) => t.question === question)

export class Journal {
  private file: Promise<unknown> = Promise.resolve()
  constructor(private st: Stockage) {}

  /** Séances lisibles ; une séance abîmée est laissée de côté, jamais effacée */
  async lire(): Promise<SeanceEntrainement[]> {
    const cles = (await this.st.cles()).filter((c) => c.startsWith(PREFIXE))
    const lues = await Promise.all(cles.map(async (c) => ({ c, v: await this.st.lire<unknown>(c).catch(() => null) })))
    return lues.flatMap(({ c, v }) => {
      if (estSeanceEntrainement(v, c.slice(PREFIXE.length))) return [v]
      console.warn('Séance d’entraînement illisible', c)
      return []
    })
  }

  /** Une écriture après l'autre, dans l'ordre des appels ; un échec est rendu à l'appelant */
  ecrire(s: SeanceEntrainement): Promise<void> {
    const id = s.id
    const tache = this.file.then(() => this.st.ecrire(`entrainement:${id}`, s))
    this.file = tache.catch(() => {})
    return tache
  }
}
