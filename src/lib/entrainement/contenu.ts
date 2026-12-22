// Chapitres et graphe livrés avec l'app (genere/, écrit par mathalea-graphe).
// Export vide ou incompatible : null, l'onglet le dit et le Suivi reste entier.
import { API_ATTENDUE } from '../moteur'
import { estObjet, estTexte, listeDe } from '../validation'
import chapitresJson from './genere/chapitres.json'
import grapheJson from './genere/graphe.json'
import manifesteJson from './genere/manifeste.json'
import { accessibles, type Graphe } from './genere/orienter'

export interface GroupeChapitre {
  id: string
  titre: string
  savoirs: string[]
  validationNoeud: string
}
export interface Chapitre {
  id: string
  niveau: string
  titre: string
  entree: string
  groupes: GroupeChapitre[]
}
/** Savoir-faire retiré du graphe : où vont ses anciennes réussites. Scission : seulement les exercices nommés. */
export interface Correspondance {
  de: string
  vers: string[]
  noeuds?: Record<string, string>
}
export interface Contenu {
  version: string
  niveaux: Record<string, string>
  chapitres: Chapitre[]
  correspondances: Correspondance[]
  graphe: Graphe
}

export const FORMAT_EXPORT = 'entrainement-mathalea/1'
const REGLAGES = ['sup', 'sup2', 'sup3', 'sup4', 'sup5']

export function lireContenu(manifeste: unknown, chapitres: unknown, graphe: unknown): Contenu | null {
  const m = manifeste as { format: string; contenu: string; moteur: { api: number; reglages: string[] } }
  const c = chapitres as Pick<Contenu, 'niveaux' | 'chapitres' | 'correspondances'>
  const g = graphe as Graphe
  if (!estObjet(m) || m.format !== FORMAT_EXPORT || !estTexte(m.contenu) || !estObjet(m.moteur)) return null
  // Capacités demandées au moteur : même API, réglages que l'app sait transmettre
  if (m.moteur.api !== API_ATTENDUE || !listeDe(m.moteur.reglages, (r) => REGLAGES.includes(r as string))) return null
  if (!estObjet(c) || !Array.isArray(c.chapitres) || !c.chapitres.length || !estObjet(g) || !Array.isArray(g.noeuds) || !g.noeuds.length || !Array.isArray(g.savoirs)) return null
  return { version: m.contenu, niveaux: c.niveaux ?? {}, chapitres: c.chapitres, correspondances: c.correspondances ?? [], graphe: g }
}

export const contenuLivre = () => lireContenu(manifesteJson, chapitresJson, grapheJson)

export const objectifsDe = (c: Chapitre) => c.groupes.flatMap((b) => b.savoirs)
/** L'exercice de validation existe encore à ce niveau ; sinon seule cette validation est fermée */
export const validationDe = (c: Contenu, ch: Chapitre, b: GroupeChapitre) => accessibles(c.graphe, ch.niveau).find((n) => n.id === b.validationNoeud) ?? null
