// Compatibilité iOS 15 du JavaScript construit (moteur et app) : ce qui
// n'existe pas dans Safari 15.4, la version minimale visée (les appareils
// bloqués en iOS 15, iPad Air 2 ou iPhone 6s, montent tous en 15.8).
//
// Analyse l'arbre syntaxique de chaque fichier (acorn), pas son texte :
// - expressions régulières (littérales, et new RegExp / RegExp() dont le motif
//   est écrit dans le code, gabarits compris) : lookbehind (Safari 16.4),
//   drapeau v (17), groupe nommé en double (17), modificateurs (?i:…) ;
//   esbuild ne sait pas les traduire et les laisse en new RegExp("…"), qui
//   lève « Invalid group specifier name » quand l'expression est construite
//   (au chargement pour une constante de module : l'app ne démarrait pas sur
//   un iPad Air 2 en iPadOS 15.8, novembre 2026) ;
// - syntaxe : bloc static de classe (16.4), attributs d'import (17.2) ;
// - fonctions de JavaScript plus récentes que Safari 15.4 (toSorted,
//   Object.groupBy, méthodes de Set…) : TypeError quand elles sont appelées,
//   esbuild ne les remplace pas.
// Ne voit pas le CSS ni le code construit à l'exécution (eval, new Function,
// motif d'expression régulière calculé).
//
// Utilisé par tests/compat-ios15.test.ts (moteur, à chaque pnpm test) et par
// scripts/verifier-release.sh (moteur et app construite, avant chaque release).
// Les constats déjà connus (code de MathALÉA, d'apigeom, de compute-engine, à
// corriger à la source) sont dans scripts/compat-ios15-connus.json.
//   node scripts/compat-ios15.mjs [dossier…]   liste les constats
//   node scripts/compat-ios15.mjs --verifier [dossier…]   échoue sur un nouveau
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, join, relative } from 'node:path'
import { parse } from 'acorn'

/** Fonctions statiques absentes de Safari 15.4 : objet → propriétés */
const STATIQUES = {
  Object: ['groupBy'],
  Map: ['groupBy'],
  Promise: ['withResolvers', 'try'],
  Array: ['fromAsync'],
  RegExp: ['escape'],
  Math: ['sumPrecise'],
  Iterator: ['from'],
  Error: ['isError'],
  Atomics: ['waitAsync'],
  Intl: ['DurationFormat'],
}

/**
 * Méthodes absentes de Safari 15.4, appelées sur n'importe quel objet. Les
 * méthodes de Set de Safari 17 (union, difference, intersection…) n'y sont
 * pas : MathALÉA (polynômes), Three.js et Blockly ont les leurs, du même nom.
 */
const METHODES = [
  'toSorted', // Array, Safari 16
  'toReversed', // Array, Safari 16
  'toSpliced', // Array, Safari 16
  'isWellFormed', // String, Safari 16.4
  'toWellFormed', // String, Safari 16.4
]

/**
 * Méthodes comblées dans le moteur par moteur/fichiers/src/moteur/compat.ts,
 * chargé avant tout le reste : pas un défaut dans un dossier nommé moteur.
 */
export const COMBLEES = ['toSorted', 'toReversed', 'toSpliced']

/** Fichiers d'un dossier, récursivement, qui finissent par une des extensions */
export function fichiers(dossier, extensions) {
  return readdirSync(dossier).flatMap((nom) => {
    const chemin = join(dossier, nom)
    if (statSync(chemin).isDirectory()) return fichiers(chemin, extensions)
    return extensions.some((e) => nom.endsWith(e)) ? [chemin] : []
  })
}

/**
 * Défauts d'un motif d'expression régulière pour Safari 15.4. Parcourt le
 * motif en sautant les caractères échappés et les classes [...], où « (?<= »
 * n'ouvre pas de groupe.
 */
export function defautsDuMotif(motif, drapeaux = '') {
  const defauts = []
  if (drapeaux.includes('v')) defauts.push('drapeau v')
  const noms = new Set()
  let classe = false
  for (let i = 0; i < motif.length; i++) {
    const c = motif[i]
    if (c === '\\') {
      i++
      continue
    }
    if (classe) {
      if (c === ']') classe = false
      continue
    }
    if (c === '[') {
      classe = true
      continue
    }
    if (c !== '(' || motif[i + 1] !== '?') continue
    const suite = motif.slice(i + 2)
    if (suite.startsWith('<=') || suite.startsWith('<!')) defauts.push('lookbehind')
    else if (/^[imsx]*-?[imsx]*:/.test(suite) && !suite.startsWith(':')) defauts.push('modificateur')
    else {
      const nom = /^<([A-Za-z_$][\w$]*)>/.exec(suite)?.[1]
      if (nom !== undefined) {
        if (noms.has(nom)) defauts.push('groupe nommé en double')
        noms.add(nom)
      }
    }
  }
  return defauts
}

/**
 * Texte d'un motif écrit dans le code : chaîne, gabarit (chaque ${…} devient
 * « x ») ou concaténation de ceux-ci ; null s'il est calculé.
 */
function texteStatique(noeud) {
  if (noeud?.type === 'Literal' && typeof noeud.value === 'string') return noeud.value
  if (noeud?.type === 'TemplateLiteral') return noeud.quasis.map((q) => q.value.cooked ?? q.value.raw).join('x')
  if (noeud?.type === 'BinaryExpression' && noeud.operator === '+') {
    const a = texteStatique(noeud.left)
    const b = texteStatique(noeud.right)
    if (a !== null || b !== null) return (a ?? 'x') + (b ?? 'x')
  }
  return null
}

/** Nom d'une propriété non calculée (a.b, a?.b, a["b"]), sinon null */
function nomDePropriete(noeud) {
  if (noeud.type !== 'MemberExpression') return null
  if (!noeud.computed && noeud.property.type === 'Identifier') return noeud.property.name
  if (noeud.computed && noeud.property.type === 'Literal' && typeof noeud.property.value === 'string')
    return noeud.property.value
  return null
}

function parcourir(noeud, visite, parent = null) {
  if (noeud === null || typeof noeud !== 'object') return
  if (Array.isArray(noeud)) {
    for (const n of noeud) parcourir(n, visite, parent)
    return
  }
  const type = typeof noeud.type === 'string'
  if (type) visite(noeud, parent)
  for (const cle in noeud) {
    if (cle === 'loc' || cle === 'start' || cle === 'end') continue
    const v = noeud[cle]
    if (v !== null && typeof v === 'object') parcourir(v, visite, type ? noeud : parent)
  }
}

/**
 * Accès protégé : typeof a.b, « b » in a, ou appel a.b?.() (la fonction
 * n'est appelée que si elle existe).
 */
function protege(membre, parent) {
  if (parent?.type === 'UnaryExpression' && parent.operator === 'typeof') return true
  if (parent?.type === 'CallExpression' && parent.callee === membre && parent.optional) return true
  return false
}

/**
 * Constats d'un code JavaScript : { regle, detail }. Le détail est le motif de
 * l'expression régulière ou le nom de la fonction, stable d'une construction
 * à l'autre (les noms minifiés n'y entrent pas).
 */
export function constats(code, { comblees = [] } = {}) {
  const ast = parse(code, { ecmaVersion: 'latest', sourceType: 'module', allowHashBang: true })
  const trouves = []
  const ajouter = (regle, detail) => trouves.push({ regle, detail: detail.slice(0, 120) })
  // Motifs déjà examinés comme argument de RegExp : leurs chaînes ne sont pas
  // reprises une à une
  const examines = new WeakSet()
  const marquer = (noeud) => parcourir(noeud, (m) => examines.add(m))
  parcourir(ast, (n, parent) => {
    if (examines.has(n)) return
    if (n.type === 'Literal' && n.regex) {
      for (const d of defautsDuMotif(n.regex.pattern, n.regex.flags)) ajouter(d, n.regex.pattern)
    } else if (
      (n.type === 'NewExpression' || n.type === 'CallExpression') &&
      n.callee.type === 'Identifier' &&
      n.callee.name === 'RegExp'
    ) {
      const motif = texteStatique(n.arguments[0])
      const drapeaux = texteStatique(n.arguments[1]) ?? ''
      if (n.arguments[0]) marquer(n.arguments[0])
      if (motif !== null) for (const d of defautsDuMotif(motif, drapeaux)) ajouter(d, motif)
      else if (drapeaux.includes('v')) ajouter('drapeau v', '(motif calculé)')
    } else if ((n.type === 'Literal' && typeof n.value === 'string') || n.type === 'TemplateLiteral') {
      // Morceau de motif rangé dans une chaîne avant de servir à un RegExp
      // (String.raw`…` de latexToTypst) : seule la lookbehind y est sûre
      const brut = parent?.type === 'TaggedTemplateExpression'
      const texte =
        n.type === 'Literal' ? n.value : n.quasis.map((q) => (brut ? q.value.raw : (q.value.cooked ?? q.value.raw))).join('x')
      if (texte.includes('(?<') && defautsDuMotif(texte).includes('lookbehind')) ajouter('lookbehind', texte)
    } else if (n.type === 'StaticBlock') {
      ajouter('bloc static de classe', 'static {…}')
    } else if (
      (n.type === 'ImportDeclaration' || n.type === 'ExportNamedDeclaration' || n.type === 'ExportAllDeclaration') &&
      n.attributes?.length
    ) {
      ajouter("attributs d'import", n.source?.value ?? '')
    } else if (n.type === 'ImportExpression' && n.options) {
      ajouter("attributs d'import", texteStatique(n.source) ?? '(import calculé)')
    } else if (n.type === 'MemberExpression') {
      const nom = nomDePropriete(n)
      if (nom === null || protege(n, parent)) return
      if (n.object.type === 'Identifier' && STATIQUES[n.object.name]?.includes(nom))
        ajouter('fonction absente', `${n.object.name}.${nom}`)
      else if (METHODES.includes(nom) && !comblees.includes(nom)) ajouter('fonction absente', `.${nom}`)
    }
  })
  return trouves
}

/** Nom stable d'un fichier construit : sans le hachage de Vite (morceaux/index.js) */
export function nomStable(dossier, chemin) {
  return relative(join(dossier, '..'), chemin).replace(/-[A-Za-z0-9_-]{8}(\.m?js)$/, '$1')
}

/**
 * Constats des fichiers .js et .mjs d'un dossier construit : { fichier,
 * regle, detail }. Dans le moteur (dossier nommé moteur), les méthodes de
 * COMBLEES ne sont pas des défauts.
 */
export function constatsDuDossier(dossier) {
  const comblees = basename(dossier) === 'moteur' ? COMBLEES : []
  return fichiers(dossier, ['.js', '.mjs']).flatMap((chemin) => {
    try {
      return constats(readFileSync(chemin, 'utf8'), { comblees }).map((c) => ({ fichier: nomStable(dossier, chemin), ...c }))
    } catch (e) {
      // Syntaxe que même la dernière version de JavaScript refuse : à regarder
      return [{ fichier: nomStable(dossier, chemin), regle: 'illisible', detail: String(e.message) }]
    }
  })
}

/** Clé de comparaison d'un constat avec les connus */
const cle = (c) => `${c.regle}\t${c.detail}`

/**
 * Compare les constats aux connus (répétés autant de fois qu'ils
 * apparaissent) : nouveaux (à corriger) et disparus (à retirer de la liste).
 */
export function comparer(trouves, connus) {
  const reste = connus.map(cle)
  const nouveaux = []
  for (const t of trouves) {
    const i = reste.indexOf(cle(t))
    if (i >= 0) reste.splice(i, 1)
    else nouveaux.push(t)
  }
  return { nouveaux, disparus: reste }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2)
  const verifier = args.includes('--verifier')
  const dossiers = args.filter((a) => a !== '--verifier')
  if (dossiers.length === 0) dossiers.push('static/moteur')
  const trouves = dossiers.flatMap((d) => constatsDuDossier(d))
  if (!verifier) {
    for (const t of trouves) console.log(`${t.fichier}\t${t.regle}\t${t.detail}`)
  } else {
    const racine = join(import.meta.dirname, '..')
    const connus = JSON.parse(readFileSync(join(racine, 'scripts/compat-ios15-connus.json'), 'utf8'))
    const { nouveaux, disparus } = comparer(trouves, connus)
    console.log(`${trouves.length} constat(s) dans ${dossiers.map((d) => basename(d)).join(', ')}, dont ${trouves.length - nouveaux.length} connu(s)`)
    if (disparus.length) console.log(`Disparus, à retirer de scripts/compat-ios15-connus.json :\n${disparus.join('\n')}`)
    if (nouveaux.length) {
      console.log(`Nouveaux, incompatibles avec iOS 15 (Safari 15.4) :`)
      for (const n of nouveaux) console.log(`  ${n.fichier}\t${n.regle}\t${n.detail}`)
      process.exit(1)
    }
  }
}
