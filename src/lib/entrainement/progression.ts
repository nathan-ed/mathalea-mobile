// Ce que les faits enregistrés disent de chaque savoir-faire.
// Une seule réussite directe suffit ; rien ne se perd : un échec ultérieur
// ajoute « À revoir », il ne retire pas la réussite.
import type { Chapitre, Contenu, Correspondance } from './contenu'
import { objectifsDe } from './contenu'
import { index, type Graphe } from './genere/orienter'
import type { QuestionPresentee, SeanceEntrainement, Tentative } from './types'

export interface Fait {
  question: QuestionPresentee
  tentative: Tentative
  seance: SeanceEntrainement
}
export type Resultat = 'reussi' | 'partiel' | 'echec' | 'passee'
export const resultatDe = (t: Tentative): Resultat => (t.statut === 'passee' ? 'passee' : t.total > 0 && t.points >= t.total ? 'reussi' : t.points > 0 ? 'partiel' : 'echec')

/** Toutes les tentatives, chacune une fois, dans l'ordre où elles ont eu lieu */
export function faitsDe(seances: SeanceEntrainement[]): Fait[] {
  const vus = new Map<string, Fait>()
  for (const seance of seances) {
    const questions = new Map(seance.questions.map((q) => [q.id, q]))
    for (const tentative of seance.tentatives) {
      const question = questions.get(tentative.question)
      if (question && !vus.has(tentative.id)) vus.set(tentative.id, { question, tentative, seance })
    }
  }
  return [...vus.values()].sort((a, b) => a.tentative.le.localeCompare(b.tentative.le) || a.tentative.ordre - b.tentative.ordre)
}

/**
 * Savoir-faire actuel d'une ancienne question : celui qu'elle visait ce jour-là.
 * Jamais celui de l'exercice d'aujourd'hui, qui peut avoir changé de méthode.
 * Retiré du graphe : seulement si une correspondance relue dit où il va.
 */
export function savoirActuel(q: Pick<QuestionPresentee, 'savoir' | 'noeud'>, g: Graphe, correspondances: Correspondance[]): string | null {
  let id = q.savoir
  for (let k = 0; k <= correspondances.length; k++) {
    if (index(g).savoirs.has(id)) return id
    const c = correspondances.filter((x) => x.de === id)
    if (c.length !== 1) return null
    const suite = c[0].noeuds?.[q.noeud] ?? (c[0].vers.length === 1 ? c[0].vers[0] : null)
    if (!suite) return null
    id = suite
  }
  return null
}

export interface EtatSavoir {
  /** Première réussite directe, sans aide */
  premiere?: string
  dernier?: Resultat
  dernierLe?: string
  aRevoir: boolean
  avecAide: boolean
  /** Exercice du dernier échec, tant qu'il n'est pas suivi d'une réussite */
  noeudARevoir?: string
  faits: Fait[]
}

/** Réussites qui valident leur savoir-faire : assez de réponses justes, sans aide, dans un même tirage */
export function validantes(faits: Fait[]): Set<string> {
  const justes = new Map<string, Set<string>>()
  const sortie = new Set<string>()
  for (const { question: q, tentative: t } of faits) {
    if (t.aide || resultatDe(t) !== 'reussi') continue
    const l = justes.get(q.tirage) ?? new Set()
    justes.set(q.tirage, l.add(q.id))
    if (l.size >= q.necessaires) sortie.add(t.id)
  }
  return sortie
}

export function etatsSavoirs(seances: SeanceEntrainement[], contenu: Contenu): Map<string, EtatSavoir> {
  const etats = new Map<string, EtatSavoir>()
  const faits = faitsDe(seances)
  const valides = validantes(faits)
  for (const f of faits) {
    const id = savoirActuel(f.question, contenu.graphe, contenu.correspondances)
    if (!id) continue
    const e = etats.get(id) ?? { aRevoir: false, avecAide: false, faits: [] }
    etats.set(id, e)
    e.faits.push(f)
    const t = f.tentative
    const r = resultatDe(t)
    if (r === 'passee') continue
    if (t.aide) {
      if (r === 'reussi') e.avecAide = true
      continue
    }
    e.dernier = r
    e.dernierLe = t.le
    if (valides.has(t.id)) {
      e.premiere ??= t.le
      e.aRevoir = false
      delete e.noeudARevoir
    } else if (r === 'echec') {
      e.aRevoir = true
      e.noeudARevoir = f.question.noeud
    }
  }
  return etats
}

export type Etat = 'reussi' | 'a-revoir' | 'aide' | 'partiel' | 'a-decouvrir'
export function resume(e: EtatSavoir | undefined): { etat: Etat; texte: string } {
  if (!e) return { etat: 'a-decouvrir', texte: 'À découvrir' }
  if (e.premiere) {
    const le = `Réussi le ${new Date(e.premiere).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }).replace(/^1 /, '1er ')}`
    return e.aRevoir ? { etat: 'a-revoir', texte: `${le} · À revoir` } : { etat: 'reussi', texte: le }
  }
  if (e.avecAide) return { etat: 'aide', texte: 'Réussi avec aide' }
  if (e.aRevoir) return { etat: 'a-revoir', texte: 'À revoir' }
  if (e.dernier === 'partiel') return { etat: 'partiel', texte: 'En partie réussi' }
  return { etat: 'a-decouvrir', texte: 'À découvrir' }
}

export const nbReussis = (ch: Chapitre, etats: Map<string, EtatSavoir>) => objectifsDe(ch).filter((id) => etats.get(id)?.premiere).length
