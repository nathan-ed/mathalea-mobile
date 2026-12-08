/**
 * Une réponse LaTeX se tape-t-elle avec les touches d'un clavier de MathALÉA ?
 * Partagé par le contrôle des claviers (claviers.test.ts : exercices générés,
 * clavier lu dans leur HTML) et par les suites de l'app (parcours-az.mjs :
 * clavier réellement affiché pour le champ que l'élève touche).
 */

/** Atomes d'une chaîne LaTeX : commandes, lettres, chiffres, symboles */
export function atomes(s) {
  const t = String(s)
    .replace(/\\(dfrac|tfrac)/g, '\\frac')
    .replace(/\{,\}/g, ',')
    .replace(/\\(,|;|:|!| )|~/g, '')
    .replace(/\\(left|right|displaystyle)/g, '')
    .replace(/#[@?0-9]/g, '')
    .replace(/\\(text|mathrm|textrm|operatorname)\{([^}]*)\}/g, '$2')
  // Habillage des unités (\operatorname{\mathrm{cm}} comme \operatorname{ cm})
  return (t.match(/\\[a-zA-Z]+|\\.|[^\s{}]/g) ?? []).filter((a) => !['\\operatorname', '\\mathrm', '\\text', '\\textrm'].includes(a))
}

// Jamais bloquants : parenthèses (la touche en insère une paire), point
// décimal (réponse numérique écrite 2.5, la virgule est acceptée)
export const NEUTRES = new Set(['(', ')', '[', ']', '.'])

/** Atomes qu'on peut taper avec des touches qui insèrent `inserts` */
export function disponibles(inserts) {
  const dispo = new Set(inserts.flatMap(atomes))
  // Une barre de fraction se tape avec la touche fraction
  if (dispo.has('\\frac')) dispo.add('/')
  // « \ » (privé de) : les corrections acceptent \backslash comme \setminus
  if (dispo.has('\\backslash')) dispo.add('\\setminus')
  return dispo
}

const pgcd = (a, b) => (b ? pgcd(b, a % b) : a)

/** Fraction de deux entiers à écriture décimale finie : on peut taper le décimal */
export function decimalFini(f) {
  const m = /^-?\\[dt]?frac\{(\d+)\}\{(\d+)\}$/.exec(String(f).replace(/\s/g, ''))
  if (!m) return false
  let d = Number(m[2]) / pgcd(Number(m[1]), Number(m[2]))
  for (const p of [2, 5]) while (d % p === 0) d /= p
  return d === 1
}

/**
 * Atomes absents de `dispo` pour écrire la réponse : une des `formes`
 * acceptées suffit (on garde celle à qui il manque le moins). `sansCasse` :
 * majuscule ou minuscule indifférente.
 */
export function manquants(formes, dispo, sansCasse = false) {
  if (!formes.length) return []
  if (formes.some((f) => decimalFini(f) && dispo.has(','))) return []
  const tapable = (a) => dispo.has(a) || (sansCasse && (dispo.has(a.toLowerCase()) || dispo.has(a.toUpperCase())))
  const manques = formes.map((f) => atomes(f).filter((a) => !NEUTRES.has(a) && !tapable(a)))
  return manques.reduce((p, c) => (c.length < p.length ? c : p))
}
