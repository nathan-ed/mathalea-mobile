// Référence actuelle d'un exercice (ticket #4 de la forge). La référence
// d'une étape (10NO3D-9) est celle écrite dans le fichier du parcours ; si
// MathALÉA reclasse l'exercice, elle vieillit. L'exercice et les résultats
// suivent l'uuid et restent justes ; seule la référence montrée (impression,
// signalements, recherche) est relue dans le référentiel du moteur embarqué.
import type { Etape } from './catalogue'
import { cle, degreSuisse } from './explorer'
import type { ExerciceDuReferentiel, Pays } from './moteur'

/** Références d'un exercice dans le référentiel d'un pays, avec les niveaux où chacune est rangée */
export type IndexReferences = Map<string, { id: string; niveaux: string[] }[]>

/** Index uuid → références, dans l'ordre du menu du site */
export function indexerReferences(liste: ExerciceDuReferentiel[]): IndexReferences {
  const index: IndexReferences = new Map()
  for (const brut of liste) {
    if (!brut.uuid || !brut.id) continue
    const e = degreSuisse(brut)
    // Niveau sous tous ses noms : code (4e, 9R1) et libellé du menu (Quatrième)
    const niveaux = [brut.niveau, e.niveau, brut.chemin?.[0]?.titre, e.chemin?.[0]?.titre].filter((n): n is string => !!n).map(cle)
    const refs = index.get(brut.uuid) ?? []
    const deja = refs.find((r) => r.id === brut.id)
    if (deja) deja.niveaux.push(...niveaux)
    else refs.push({ id: brut.id, niveaux })
    index.set(brut.uuid, refs)
  }
  return index
}

/**
 * Référence à montrer : celle du niveau du parcours s'il y en a plusieurs dans
 * le pays ; sinon celle du fichier si elle y existe encore ; sinon la première
 * du pays ; sinon la référence française ; en dernier recours, celle du fichier.
 */
export function referenceActuelle(e: Pick<Etape, 'uuid' | 'id'>, niveau: string, pays?: IndexReferences, fr?: IndexReferences): string | undefined {
  const refs = pays?.get(e.uuid)
  if (refs?.length) {
    const n = cle(niveau)
    return (refs.find((r) => r.niveaux.includes(n)) ?? refs.find((r) => r.id === e.id) ?? refs[0]).id
  }
  return fr?.get(e.uuid)?.[0]?.id ?? e.id
}

// Référentiels lus par l'app (+page.svelte) : celui du pays choisi, et le
// français pour les exercices absents du référentiel suisse
const etat = $state<{ pays: Pays; index: Partial<Record<Pays, IndexReferences>> }>({ pays: 'FR', index: {} })

export function poserReferentiel(pays: Pays, liste: ExerciceDuReferentiel[]) {
  etat.index = { ...etat.index, [pays]: indexerReferences(liste) }
}

/** Index d'un pays en tableau, pour en garder une copie sur l'appareil */
export type IndexEnTableau = [string, { id: string; niveaux: string[] }[]][]
export const indexEnTableau = (pays: Pays): IndexEnTableau | undefined => {
  const i = etat.index[pays]
  return i ? [...i.entries()] : undefined
}
export function poserIndex(pays: Pays, entrees: IndexEnTableau) {
  etat.index = { ...etat.index, [pays]: new Map(entrees) }
}

export function choisirPaysReferences(pays: Pays) {
  etat.pays = pays
}

/** Le référentiel français manque encore (programme suisse) */
export const sansReferentielFrancais = () => !etat.index.FR

// Référentiel pas encore lu (premier lancement, ou programme changé, avant le
// chargement du moteur) : ce qui montre une référence à l'équipe ou sur papier
// (signalement, impression) l'attend. La lecture est fournie par l'accueil.
let lecture: (() => Promise<unknown>) | undefined
export function lireReferentielAvec(f: () => Promise<unknown>) {
  lecture = f
}
/** Référentiel du programme choisi lu (ou sa copie gardée sur l'appareil) */
export async function referentielPret(): Promise<void> {
  if (!etat.index[etat.pays]) await lecture?.().catch((e) => console.warn('Référentiel', e))
}

/** Référence actuelle d'une étape d'un parcours de ce niveau (celle du fichier tant que le référentiel n'est pas lu) */
export const referenceDe = (e: Pick<Etape, 'uuid' | 'id'>, niveau: string) =>
  etat.index[etat.pays] ? referenceActuelle(e, niveau, etat.index[etat.pays], etat.index.FR) : e.id
