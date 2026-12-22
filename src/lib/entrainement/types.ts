// Données de l'élève pour l'onglet S'entraîner : des faits datés, avec leur
// contexte, jamais recalculés. Tout le reste (savoir-faire réussis, à revoir,
// en pause) s'en déduit dans progression.ts. Une séance = une clé du stockage :
// la réponse et le point de reprise s'écrivent ensemble. Pas de ceintures ici :
// elles sont réservées aux parcours des enseignants (Nathan, 22 décembre 2026).
import { dictionnaireDe, estEntier, estNombre, estObjet, estTexte, listeDe, optionnel, sansDoublon, textesUniques } from '../validation'
import type { Reglages } from './genere/orienter'

/** Forme des données de l'élève, sans rapport avec la version du graphe */
export const FORMAT_SEANCE = 1
export const PREFIXE = 'entrainement:'

export type Mode = 'diagnostic' | 'entrainement' | 'validation'

export interface QuestionPresentee {
  id: string
  /** Questions tirées ensemble : même exercice, même graine */
  tirage: string
  /** Version du graphe et du moteur qui ont choisi et fabriqué la question */
  contenu: string
  moteur: string
  noeud: string
  revision?: number
  savoir: string
  /** Réponses justes à donner dans le tirage pour réussir le savoir-faire (1, ou 2 si un tirage peut éviter la difficulté) */
  necessaires: number
  uuid: string
  ref: string
  reglages: Reglages
  nbQuestions: number
  graine: string
  indice: number
  raison: string
  /** Libellés du jour : ils restent lisibles si le graphe change */
  libelles: { savoir: string; noeud: string }
  /** En texte simple (formules entre $), jamais en HTML : de quoi relire sans le moteur */
  enonce: string
  correction: string
  le: string
  /** Exercice retiré pendant une pause : remplacé sans faute */
  remplacee?: boolean
}

export interface Tentative {
  id: string
  question: string
  ordre: number
  le: string
  origine: Mode
  statut: 'repondue' | 'passee'
  /** La solution avait déjà été montrée */
  aide: boolean
  points: number
  total: number
  detaillee?: boolean
  observations: { cle: string; reussi: boolean }[]
  reponses: Record<string, string>
}

export interface SeanceEntrainement {
  format: typeof FORMAT_SEANCE
  id: string
  annee: string
  niveau: string
  chapitre: string
  titre: string
  mode: Mode
  /** Savoir-faire entraîné ou groupe à valider */
  cible?: string
  debut: string
  fin?: string
  /** Question affichée : point de reprise */
  courante: string | null
  /** Exercices par où commencer, fixés à l'ouverture (diagnostic) */
  pistes: string[]
  dejaVus: string[]
  questions: QuestionPresentee[]
  tentatives: Tentative[]
  brouillons: Record<string, Record<string, string>>
}

const MODES = ['diagnostic', 'entrainement', 'validation']
const estBooleen = (v: unknown) => typeof v === 'boolean'
const estDate = (v: unknown) => estTexte(v) && !Number.isNaN(Date.parse(v))
const naturel = (v: unknown) => estEntier(v) && v >= 0

const estQuestion = (v: unknown) =>
  estObjet(v) &&
  [v.id, v.tirage, v.contenu, v.moteur, v.noeud, v.savoir, v.uuid, v.ref, v.graine, v.raison, v.enonce, v.correction].every(estTexte) &&
  optionnel(v.revision, naturel) &&
  naturel(v.necessaires) &&
  (v.necessaires as number) > 0 &&
  dictionnaireDe(v.reglages, estTexte) &&
  estEntier(v.nbQuestions) &&
  v.nbQuestions > 0 &&
  v.nbQuestions <= 100 &&
  naturel(v.indice) &&
  estObjet(v.libelles) &&
  estTexte(v.libelles.savoir) &&
  estTexte(v.libelles.noeud) &&
  estDate(v.le) &&
  optionnel(v.remplacee, estBooleen)

const estTentative = (v: unknown) =>
  estObjet(v) &&
  estTexte(v.id) &&
  estTexte(v.question) &&
  naturel(v.ordre) &&
  estDate(v.le) &&
  MODES.includes(v.origine as string) &&
  (v.statut === 'repondue' || v.statut === 'passee') &&
  estBooleen(v.aide) &&
  estNombre(v.points) &&
  estNombre(v.total) &&
  optionnel(v.detaillee, estBooleen) &&
  listeDe(v.observations, (o) => estObjet(o) && estTexte(o.cle) && estBooleen(o.reussi)) &&
  dictionnaireDe(v.reponses, estTexte)

/** Séance bien formée, y compris les renvois d'une partie à l'autre (sauvegarde, stockage) */
export function estSeanceEntrainement(v: unknown, id?: string): v is SeanceEntrainement {
  const s = v as SeanceEntrainement
  if (
    !estObjet(s) ||
    s.format !== FORMAT_SEANCE ||
    ![s.id, s.annee, s.niveau, s.chapitre, s.titre].every(estTexte) ||
    (id !== undefined && s.id !== id) ||
    !MODES.includes(s.mode) ||
    !optionnel(s.cible, estTexte) ||
    !estDate(s.debut) ||
    !optionnel(s.fin, estDate) ||
    !(s.courante === null || estTexte(s.courante)) ||
    !textesUniques(s.pistes) ||
    !textesUniques(s.dejaVus) ||
    !listeDe(s.questions, estQuestion) ||
    !listeDe(s.tentatives, estTentative) ||
    !dictionnaireDe(s.brouillons, (b) => dictionnaireDe(b, estTexte))
  )
    return false
  const questions = new Set(s.questions.map((q) => q.id))
  return (
    questions.size === s.questions.length &&
    sansDoublon(s.tentatives.map((t) => t.id)) &&
    s.tentatives.every((t) => questions.has(t.question)) &&
    Object.keys(s.brouillons).every((q) => questions.has(q)) &&
    (s.courante === null || questions.has(s.courante))
  )
}
