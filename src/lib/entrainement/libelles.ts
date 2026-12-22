// Mots montrés à l'élève pour les faits enregistrés
import { LIBELLES } from './genere/erreurs'
import type { Mode, Tentative } from './types'
import type { Resultat } from './progression'

export const ORIGINES: Record<Mode, string> = { diagnostic: 'Diagnostic', entrainement: 'Entraînement', validation: 'Validation' }
export const RESULTATS: Record<Resultat, string> = { reussi: 'Réussi', partiel: 'En partie réussi', echec: 'À revoir', passee: 'Question passée' }

/** Ce que le vérificateur a reconnu à coup sûr, sinon rien : jamais une cause devinée d'un score */
export function remarque(t: Tentative): string | null {
  const l = t.observations.flatMap((o) => (!o.reussi && LIBELLES[o.cle] ? [LIBELLES[o.cle]] : []))
  if (!l.length) return null
  const texte = l.join(' ; ')
  return estNotation(t) ? `Bonne réponse. Écriture à corriger : ${texte}.` : `Presque : ${texte}.`
}
export const estNotation = (t: Tentative) => t.points >= t.total && t.observations.some((o) => o.cle.startsWith('notation:'))
