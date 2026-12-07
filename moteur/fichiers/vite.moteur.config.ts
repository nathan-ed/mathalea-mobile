// Build du moteur embarquable (src/moteur/index.ts) : un module ES et ses
// morceaux, à charger par une application hôte (voir documentation/
// developpement/maintenance-moteur/moteur-embarquable.md). Les noms de
// fichiers dépendent de leur contenu : une mise à jour quotidienne ne fait
// retélécharger que les morceaux modifiés.
import { svelte } from '@sveltejs/vite-plugin-svelte'
import tailwindcss from '@tailwindcss/vite'
import { execSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  cpSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { defineConfig } from 'vite'
import { EXERCICES_HORS_MOTEUR } from './src/moteur/horsMoteur'

const commit = (() => {
  try {
    return execSync('git rev-parse --short HEAD').toString().trim()
  } catch {
    return 'inconnu'
  }
})()
// MOTEUR_VERSION : fixée par l'hôte qui construit le moteur (date, commit, empreinte de ses fichiers)
const version =
  process.env.MOTEUR_VERSION ??
  `${new Date().toISOString().slice(0, 10)}+${commit}`
const API_MOTEUR = 1
const sortie = 'dist-moteur'

function* fichiers(dossier: string): Generator<string> {
  for (const nom of readdirSync(dossier)) {
    const chemin = join(dossier, nom)
    if (statSync(chemin).isDirectory()) yield* fichiers(chemin)
    else yield chemin
  }
}

/**
 * Après le build : polices copiées et référencées en relatif, puis manifeste
 * listant chaque fichier avec son empreinte. L'hôte compare deux manifestes
 * pour ne télécharger que ce qui a changé.
 */
/**
 * Ordre d'exécution des morceaux que l'entrée importe (dépendances d'abord),
 * relevé à la génération : l'hôte peut les exécuter un à un, une tâche
 * courte chacun, avant d'importer l'entrée (manifeste, `etapes`).
 */
let etapes: string[] = []
const finaliserMoteur = {
  name: 'finaliser-moteur',
  apply: 'build' as const,
  generateBundle(_: unknown, bundle: Record<string, { type: string; isEntry?: boolean; imports?: string[] }>) {
    const vus = new Set<string>()
    const ordre: string[] = []
    const visiter = (nom: string) => {
      if (vus.has(nom)) return
      vus.add(nom)
      for (const i of bundle[nom]?.imports ?? []) visiter(i)
      ordre.push(nom)
    }
    const entree = Object.keys(bundle).find((n) => bundle[n].type === 'chunk' && bundle[n].isEntry)
    if (!entree) throw new Error('Entrée du moteur introuvable')
    visiter(entree)
    etapes = ordre.filter((n) => n !== entree)
  },
  closeBundle() {
    cpSync('public/fonts', join(sortie, 'fonts'), { recursive: true })
    const css = join(sortie, 'moteur.css')
    writeFileSync(
      css,
      readFileSync(css, 'utf8').replace(
        /url\((['"]?)\/fonts\//g,
        'url($1fonts/',
      ),
    )
    const liste: Record<string, { sha256: string; taille: number }> = {}
    for (const chemin of fichiers(sortie)) {
      const octets = readFileSync(chemin)
      liste[relative(sortie, chemin)] = {
        sha256: createHash('sha256').update(octets).digest('hex'),
        taille: octets.length,
      }
    }
    writeFileSync(
      join(sortie, 'manifest.json'),
      JSON.stringify({
        version,
        api: API_MOTEUR,
        entree: 'moteur.js',
        etapes,
        css: 'moteur.css',
        fichiers: liste,
      }),
    )
  },
}

/**
 * Paquets Typst : l'app les embarque (src-tauri/typst/paquets) et ne peut pas
 * les télécharger. Un moteur téléchargé qui demande une version absente des
 * apps installées casse l'impression chez tous les élèves. Le moteur garde
 * donc les versions embarquées par la dernière app publiée (v0.8.3), même
 * quand MathALÉA monte un paquet (!10639, décembre 2026). À ajuster après
 * chaque version de l'app qui embarque des paquets plus récents.
 */
const PAQUETS_TYPST_DE_L_APP: Record<string, string> = {
  'exercise-bank': '0.8.0',
  taskize: '0.2.12',
  vartable: '0.2.4',
  'simple-plot': '1.1.1',
  tiaoma: '0.3.0',
}
const paquetsTypstDeLApp = {
  name: 'paquets-typst-de-l-app',
  enforce: 'pre' as const,
  transform(code: string, id: string) {
    if (!id.endsWith('src/components/setup/typst/typstPackages.ts')) return
    let sortieCode = code
    for (const [nom, versionApp] of Object.entries(PAQUETS_TYPST_DE_L_APP)) {
      const cle = new RegExp(`(['"]?${nom}['"]?\\s*:\\s*)'\\d+\\.\\d+\\.\\d+'`)
      if (!cle.test(sortieCode))
        throw new Error(`typstPackages.ts : version de ${nom} introuvable`)
      sortieCode = sortieCode.replace(cle, `$1'${versionApp}'`)
    }
    return { code: sortieCode, map: null }
  },
}

/**
 * Exercices hors du moteur (src/moteur/horsMoteur.ts) : retirés des listes
 * import.meta.glob du catalogue (exerciseModules.ts, exerciseLoader.ts), si
 * bien qu'aucun de leurs morceaux n'est construit.
 */
const exclusionsGlob = EXERCICES_HORS_MOTEUR.map(
  (e) => `'!../exercices/${e.endsWith('/') ? `${e}**` : e}',`,
).join(' ')
const exercicesHorsMoteur = {
  name: 'exercices-hors-moteur',
  enforce: 'pre' as const,
  transform(code: string, id: string) {
    if (!/src\/lib\/exercise(Modules|Loader)\.ts$/.test(id)) return
    const ancre = "'!../exercices/**/*.test.{ts,js}',"
    if (!code.includes(ancre))
      throw new Error(`${id} : liste d'exercices introuvable (${ancre})`)
    return {
      code: code.replaceAll(ancre, `${ancre} ${exclusionsGlob}`),
      map: null,
    }
  },
}

/**
 * Moteurs de calcul créés au premier usage (src/moteur/aLaDemande.ts) : les
 * `const x = new ComputeEngine()` des modules communs de MathALÉA (pas des
 * exercices, chargés à part) en deviennent un intermédiaire.
 */
const calculALaDemande = {
  name: 'calcul-a-la-demande',
  enforce: 'pre' as const,
  transform(code: string, id: string) {
    if (!/\/src\/lib\/.*\.ts$/.test(id)) return
    const creation = /^(export )?const (\w+) = new ComputeEngine\(\)$/gm
    if (!creation.test(code)) return
    const aide = relative(dirname(id), resolve('src/moteur/aLaDemande')).replace(/^(?!\.)/, './')
    return {
      code: `import { aLaDemande as __aLaDemande } from '${aide}';\n${code.replace(creation, '$1const $2 = __aLaDemande(() => new ComputeEngine())')}`,
      map: null,
    }
  },
}

/**
 * Un morceau par paquet de node_modules et par fichier de données : chacun
 * s'exécute dans sa propre tâche quand l'hôte suit les `etapes` du
 * manifeste. Un paquet n'importe que d'autres paquets, un fichier de données
 * rien, jamais le code de MathALÉA : aucun cycle entre morceaux.
 * Les aides de Rollup et de Vite (modules virtuels) et compat.ts (à exécuter
 * en premier) ont aussi le leur.
 */
const PAQUET = /node_modules\/(?:\.pnpm\/[^/]+\/node_modules\/)?((?:@[^/]+\/)?[^/]+)\//
function morceau(id: string): string | undefined {
  if (id.endsWith('.css')) return
  if (id.includes('/src/moteur/compat')) return 'compat'
  // Données de MathALÉA (2 Mo lus par JSON.parse au chargement) : sans import, un morceau chacune
  const donnees = /\/src\/json\/(.+)\.json$/.exec(id)
  if (donnees) return `donnees-${donnees[1].replaceAll('/', '-')}`
  const paquet = PAQUET.exec(id)
  if (paquet) return `paquet-${paquet[1].replace(/^@/, '').replace('/', '-')}`
  if (id.startsWith('\0')) return 'aides'
}

export default defineConfig({
  // Chemins relatifs : le moteur est servi depuis un dossier quelconque de l'hôte
  base: './',
  publicDir: false,
  json: { stringify: true, namedExports: false },
  define: {
    __MOTEUR_VERSION__: JSON.stringify(version),
    'import.meta.env.VITE_MOTEUR_EMBARQUE': JSON.stringify('1'),
    APP_VERSION: JSON.stringify(process.env.npm_package_version),
    __REACT_DEVTOOLS_GLOBAL_HOOK__: JSON.stringify({ isDisabled: true }),
  },
  worker: { format: 'es' },
  build: {
    outDir: sortie,
    emptyOutDir: true,
    target: ['es2020', 'safari15'],
    sourcemap: false,
    reportCompressedSize: false,
    cssCodeSplit: false,
    lib: {
      entry: 'src/moteur/index.ts',
      formats: ['es'],
      fileName: () => 'moteur.js',
    },
    rollupOptions: {
      onwarn(warning, warn) {
        if (warning.code === 'EVAL') return
        if (warning.code === 'SOURCEMAP_BROKEN') return
        warn(warning)
      },
      output: {
        chunkFileNames: 'morceaux/[name]-[hash].js',
        manualChunks: morceau,
        assetFileNames: (info) =>
          info.names?.some((n) => n.endsWith('.css'))
            ? 'moteur.css'
            : 'ressources/[name]-[hash][extname]',
      },
    },
  },
  plugins: [
    {
      name: 'exclude-test-files',
      apply: 'build',
      enforce: 'pre',
      resolveId(id: string) {
        if (/\.test\.(ts|js|svelte)$/.test(id)) return '\0empty-test-module'
      },
      load(id: string) {
        if (id === '\0empty-test-module') return ''
      },
    },
    paquetsTypstDeLApp,
    exercicesHorsMoteur,
    calculALaDemande,
    tailwindcss(),
    svelte(),
    finaliserMoteur,
  ],
})
