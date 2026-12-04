/**
 * Exercices de MathALÉA laissés hors du moteur de l'app (chemins relatifs à
 * src/exercices, un chemin finissant par « / » vaut pour tout le dossier).
 * vite.moteur.config.ts les retire des listes d'exercices construites, et le
 * moteur les traite comme des exercices absents (aucune question).
 *
 * - apps/ : applications externes (iframes vers d'autres sites, défis), sans
 *   sens hors connexion ni place dans un parcours.
 * - 5e/5N1E-5.ts : corrigé par @millesimaths/engine, qui embarque sa propre
 *   compute-engine (0.173) : 7 Mo et 28 lookbehind, que Safari ne connaît
 *   qu'à partir d'iOS 16.4 (décembre 2026, compatibilité iOS 15).
 */
export const EXERCICES_HORS_MOTEUR: readonly string[] = ['apps/', '5e/5N1E-5.ts']

export function estHorsMoteur(chemin: string): boolean {
  const c = chemin.replaceAll('\\', '/').replace(/^(\.\.\/exercices\/)/, '')
  return EXERCICES_HORS_MOTEUR.some((e) => (e.endsWith('/') ? c.startsWith(e) : c === e))
}
