// Lookbehind (« (?<=… », « (?<!… ») du moteur construit : Safari ne les connaît
// qu'à partir d'iOS 16.4. Le moteur est compilé pour safari15, mais esbuild ne
// sait pas les traduire : il les écrit en new RegExp("…"), si bien que le
// fichier se charge et que l'expression lève « Invalid group specifier name »
// quand elle est construite (au chargement pour une constante de module :
// l'app ne démarrait pas sur un iPad Air 2 en iPadOS 15.8, novembre 2026).
// Utilisé par tests/lookbehind-moteur.test.ts.
//   node scripts/moteur/lookbehind.mjs [dossier du moteur]
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const LOOKBEHIND = /\(\?<[=!]/g

/**
 * Motif stable d'une lookbehind : depuis « (?< » jusqu'à la fin de la chaîne
 * qui porte l'expression (guillemet non échappé), au plus 60 caractères,
 * coupé avant une interpolation (${…}) et une fin de ligne. Le code qui suit
 * (noms de variables minifiés) change d'une construction à l'autre.
 */
export function motif(texte, debut) {
  let i = debut
  const fin = Math.min(texte.length, debut + 60)
  while (i < fin) {
    const c = texte[i]
    if (c === '\\') i += 2
    else if (c === '"' || c === "'" || c === '`' || c === '\n' || texte.startsWith('${', i)) break
    else i++
  }
  return texte.slice(debut, Math.min(i, fin))
}

/** Lookbehind d'un texte (code JavaScript ou TypeScript) : un motif par occurrence */
export function lookbehinds(texte) {
  return [...texte.matchAll(LOOKBEHIND)].map((m) => motif(texte, m.index))
}

/** Fichiers d'un dossier, récursivement, qui finissent par une des extensions */
export function fichiers(dossier, extensions) {
  return readdirSync(dossier).flatMap((nom) => {
    const chemin = join(dossier, nom)
    if (statSync(chemin).isDirectory()) return fichiers(chemin, extensions)
    return extensions.some((e) => nom.endsWith(e)) ? [chemin] : []
  })
}

/**
 * Lookbehind du moteur construit : { fichier, motif }, fichier sans le
 * hachage de Vite (morceaux/index.js), qui change à chaque construction.
 */
export function lookbehindsDuMoteur(dossier) {
  return fichiers(dossier, ['.js', '.mjs']).flatMap((chemin) => {
    const fichier = relative(dossier, chemin).replace(/-[A-Za-z0-9_-]{8}(\.m?js)$/, '$1')
    return lookbehinds(readFileSync(chemin, 'utf8')).map((m) => ({ fichier, motif: m }))
  })
}

/**
 * Compare les lookbehind trouvées aux connues (liste de motifs, répétés autant
 * de fois qu'ils apparaissent) : nouvelles (à corriger) et disparues (à
 * retirer de la liste).
 */
export function comparer(trouvees, connues) {
  const reste = [...connues]
  const nouvelles = []
  for (const t of trouvees) {
    const i = reste.indexOf(t.motif)
    if (i >= 0) reste.splice(i, 1)
    else nouvelles.push(t)
  }
  return { nouvelles, disparues: reste }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dossier = process.argv[2] ?? 'static/moteur'
  for (const { fichier, motif: m } of lookbehindsDuMoteur(dossier)) console.log(`${fichier}\t${m}`)
}
