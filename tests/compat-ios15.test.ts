// Compatibilité iOS 15 (Safari 15.4) du JavaScript : voir scripts/compat-ios15.mjs.
// - Code de l'app et fichiers de moteur/ : aucune lookbehind.
// - Outil : reconnaît chaque défaut, sans faux positif sur les cas voisins.
// - moteur/fichiers/src/moteur/compat.ts : se comporte comme les vraies
//   fonctions (toSorted…).
// - Moteur construit : seulement les constats de scripts/compat-ios15-connus.json
//   (code de MathALÉA, d'apigeom, de compute-engine, à corriger à la source).
//   Un nouveau fait échouer le test ; un disparu est signalé, à retirer de la
//   liste. Sans static/moteur (pnpm moteur), cette partie est sautée ;
//   verifier-release.sh la joue toujours, et contrôle aussi l'app construite.
// - Exercices hors du moteur (moteur/fichiers/src/moteur/horsMoteur.ts) :
//   absents du moteur construit.
import { describe, expect, it } from 'vitest'

// Modules de Node chargés à l'exécution (comme paquets-typst.test.ts) : le
// contrôle des types de l'app ne connaît pas Node
const { existsSync, readFileSync } = await import(/* @vite-ignore */ 'node:' + 'fs')
const { join, relative } = await import(/* @vite-ignore */ 'node:' + 'path')
const outil = '../scripts/compat-ios15.mjs'
const { comparer, constats, constatsDuDossier, fichiers } = await import(/* @vite-ignore */ outil)

type Constat = { fichier?: string; regle: string; detail: string }

const racine: string = decodeURIComponent(new URL('..', import.meta.url).pathname)
const moteur: string = join(racine, 'static/moteur')
const connus: Constat[] = JSON.parse(readFileSync(join(racine, 'scripts/compat-ios15-connus.json'), 'utf8'))
const moteurConstruit: boolean = existsSync(join(moteur, 'manifest.json'))
// Écrite par morceaux pour que ce fichier ne contienne pas la séquence
const LOOKBEHIND = new RegExp(['\\(', '\\?', '<', '[=!]'].join(''))
const regles = (code: string, options?: object) => (constats(code, options) as Constat[]).map((c) => c.regle)

describe('compatibilité iOS 15 (Safari 15.4)', () => {
  it('aucune lookbehind dans le code de l’app ni dans les fichiers de moteur/', () => {
    // src/app.html en construit une exprès, dans un try, pour détecter un
    // navigateur trop ancien : il n'est pas dans ces dossiers
    const sources: string[] = [
      ...fichiers(join(racine, 'src/lib'), ['.ts', '.js', '.svelte']),
      ...fichiers(join(racine, 'src/routes'), ['.ts', '.js', '.svelte']),
      ...fichiers(join(racine, 'moteur/fichiers/src'), ['.ts', '.js', '.svelte']),
    ]
    expect(sources.length).toBeGreaterThan(0)
    const trouvees = sources.flatMap((f) =>
      (readFileSync(f, 'utf8') as string)
        .split('\n')
        .flatMap((ligne, i) => (LOOKBEHIND.test(ligne) ? [`${relative(racine, f)}:${i + 1}`] : [])),
    )
    expect(trouvees).toEqual([])
  })

  it('l’outil reconnaît les expressions régulières incompatibles', () => {
    const lb = '(?<' + '!'
    expect(regles(`a = /${lb}\\\\),/g`)).toEqual(['lookbehind'])
    expect(regles(`a = new RegExp("${lb}x)y", "g")`)).toEqual(['lookbehind'])
    expect(regles(`a = RegExp(\`${lb}[\\\\w$])\${o}(?!x)\`)`)).toEqual(['lookbehind'])
    // Morceau de motif rangé dans une chaîne (String.raw`…` de latexToTypst)
    expect(regles(`const B = String.raw\`(?:\\\\ldots|${lb}\\.)x)\`; new RegExp(B + "y")`)).toEqual(['lookbehind'])
    expect(regles('a = /x/v')).toEqual(['drapeau v'])
    expect(regles('a = /(?<n>a)|(?<n>b)/')).toEqual(['groupe nommé en double'])
    expect(regles('a = /(?i:a)b/')).toEqual(['modificateur'])
    // Voisins compatibles : groupe nommé, classe, parenthèse échappée, (?:…)
    expect(regles('a = /(?<nom>x)\\k<nom>/; b = /[(?<=]/; c = /\\(?<=/; d = /(?:a)(?=b)(?!c)/su')).toEqual([])
  })

  it('l’outil reconnaît la syntaxe et les fonctions absentes', () => {
    expect(regles('class A { static { x() } }')).toEqual(['bloc static de classe'])
    expect(regles('import d from "./d.json" with { type: "json" }')).toEqual(["attributs d'import"])
    expect(regles('t = l.toSorted((a, b) => a - b)')).toEqual(['fonction absente'])
    expect(regles('g = Object.groupBy(l, f); p = Promise.withResolvers()')).toEqual(['fonction absente', 'fonction absente'])
    // Comblée dans le moteur, protégée, ou méthode homonyme d'une bibliothèque
    expect(regles('t = l.toSorted()', { comblees: ['toSorted'] })).toEqual([])
    expect(regles('s = e.toWellFormed?.() ?? e; if (typeof Object.groupBy == "function") 1')).toEqual([])
    expect(regles('b.union(c); p.difference(q); class A { static x = 1 }; y = l.at(-1)')).toEqual([])
  })

  it('compat.ts : toSorted, toReversed et toSpliced comme les vraies', async () => {
    const proto = Array.prototype as unknown as Record<string, unknown>
    const noms = ['toSorted', 'toReversed', 'toSpliced']
    const vraies = Object.fromEntries(noms.map((n) => [n, proto[n]]))
    for (const n of noms) delete proto[n]
    try {
      await import('../moteur/fichiers/src/moteur/compat')
      for (const n of noms) expect(proto[n]).not.toBe(vraies[n])
      const cas: [string, unknown[]][] = [
        ['toSorted', []],
        ['toSorted', [(a: number, b: number) => b - a]],
        ['toReversed', []],
        ['toSpliced', []],
        ['toSpliced', [1]],
        ['toSpliced', [-2, 1]],
        ['toSpliced', [1, undefined, 'x', 'y']],
        ['toSpliced', [0, 2, 'z']],
      ]
      for (const [n, args] of cas) {
        const l = [3, 1, 10, 2]
        const comblee = (proto[n] as (...a: unknown[]) => unknown).apply(l, args)
        expect(comblee, `${n}(${args.join(', ')})`).toEqual((vraies[n] as (...a: unknown[]) => unknown).apply(l, args))
        expect(l).toEqual([3, 1, 10, 2])
      }
    } finally {
      for (const n of noms) Object.defineProperty(proto, n, { value: vraies[n], writable: true, configurable: true })
    }
  })

  it.skipIf(!moteurConstruit)(
    'moteur construit : aucun constat autre que les connus',
    () => {
      const trouves: Constat[] = constatsDuDossier(moteur)
      const { nouveaux, disparus } = comparer(trouves, connus) as { nouveaux: Constat[]; disparus: string[] }
      if (disparus.length)
        console.warn(`Constats disparus du moteur, à retirer de scripts/compat-ios15-connus.json :\n${disparus.join('\n')}`)
      // Un nouveau : le corriger dans MathALÉA (ou la dépendance), le combler
      // dans moteur/fichiers/src/moteur/compat.ts pour une fonction, ou, en
      // attendant, l'ajouter à la liste avec sa source
      expect(nouveaux.map((n) => `${n.fichier} : ${n.regle} : ${n.detail}`)).toEqual([])
    },
    180_000,
  )

  it.skipIf(!moteurConstruit)('moteur construit : exercices hors du moteur absents (applications externes, 5N1E-5)', () => {
    const js: string[] = fichiers(moteur, ['.js'])
    const contient = (texte: string) =>
      js.filter((f) => (readFileSync(f, 'utf8') as string).includes(texte)).map((f) => relative(moteur, f))
    // Clés des listes import.meta.glob du catalogue d'exercices
    expect(contient('"../exercices/apps/')).toEqual([])
    expect(contient('"../exercices/5e/5N1E-5.ts"')).toEqual([])
    // Le catalogue est bien là (la vérification ne passe pas à vide)
    expect(contient('"../exercices/5e/5N1E-4.ts"').length).toBeGreaterThan(0)
  })

  it.skipIf(!moteurConstruit)('moteur construit : compat.ts embarqué (méthodes comblées)', () => {
    const js: string[] = fichiers(moteur, ['.js'])
    const code = js.map((f) => readFileSync(f, 'utf8') as string).join('\n')
    // Le nom en chaîne n'apparaît que dans compat.ts (absent du moteur d'avant)
    for (const nom of ['toSorted', 'toReversed', 'toSpliced']) expect(code.includes(`"${nom}"`), `${nom} absent du moteur`).toBe(true)
  })
})
