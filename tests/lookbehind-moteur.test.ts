// Compatibilité iOS 15 : aucune lookbehind (« (?<=… », « (?<!… ») nouvelle.
// Safari ne les connaît qu'à partir d'iOS 16.4 ; dans le moteur, esbuild les
// laisse en new RegExp("…"), qui lève « Invalid group specifier name » à
// l'exécution (voir scripts/moteur/lookbehind.mjs).
// - Code de l'app et fichiers de moteur/ : aucune.
// - Moteur construit : seulement celles de scripts/moteur/lookbehind-connus.json
//   (code de MathALÉA, d'apigeom, de compute-engine, à corriger à la source).
//   Une nouvelle fait échouer le test ; une disparue est signalée, à retirer
//   de la liste. Sans static/moteur (pnpm moteur), cette partie est sautée ;
//   verifier-release.sh la joue toujours.
// - Exercices hors du moteur (moteur/fichiers/src/moteur/horsMoteur.ts) :
//   absents du moteur construit.
import { describe, expect, it } from 'vitest'

// Modules de Node chargés à l'exécution (comme paquets-typst.test.ts) : le
// contrôle des types de l'app ne connaît pas Node
const { existsSync, readFileSync } = await import(/* @vite-ignore */ 'node:' + 'fs')
const { join, relative } = await import(/* @vite-ignore */ 'node:' + 'path')
const outil = '../scripts/moteur/lookbehind.mjs'
const { comparer, fichiers, lookbehinds, lookbehindsDuMoteur } = await import(/* @vite-ignore */ outil)

type Trouvee = { fichier: string; motif: string }
type Connue = { motif: string; source: string }

const racine: string = decodeURIComponent(new URL('..', import.meta.url).pathname)
const moteur: string = join(racine, 'static/moteur')
const connues: Connue[] = JSON.parse(readFileSync(join(racine, 'scripts/moteur/lookbehind-connus.json'), 'utf8'))
const moteurConstruit: boolean = existsSync(join(moteur, 'manifest.json'))

describe('lookbehind (iOS 15)', () => {
  it('aucune dans le code de l’app ni dans les fichiers de moteur/', () => {
    // src/app.html en construit une exprès, dans un try, pour détecter un
    // navigateur trop ancien : il n'est pas dans ces dossiers
    const sources: string[] = [
      ...fichiers(join(racine, 'src/lib'), ['.ts', '.js', '.svelte']),
      ...fichiers(join(racine, 'src/routes'), ['.ts', '.js', '.svelte']),
      ...fichiers(join(racine, 'moteur/fichiers/src'), ['.ts', '.js', '.svelte']),
    ]
    expect(sources.length).toBeGreaterThan(0)
    const trouvees = sources.flatMap((f) =>
      (lookbehinds(readFileSync(f, 'utf8')) as string[]).map((m) => `${relative(racine, f)} : ${m}`),
    )
    expect(trouvees).toEqual([])
  })

  it('l’outil les reconnaît (littérale, new RegExp, gabarit) sans prendre un groupe nommé', () => {
    const js = 'a=/(?<!\\\\),/g;b=new RegExp("(?<=[^\\\\s])x");c=new RegExp(`(?<![\\\\w$])${o}(?!x)`);d=/(?<nom>x)/'
    expect(lookbehinds(js)).toEqual(['(?<!\\\\),/g;b=new RegExp(', '(?<=[^\\\\s])x', '(?<![\\\\w$])'])
  })

  it.skipIf(!moteurConstruit)('moteur construit : aucune autre que les connues', () => {
    const trouvees: Trouvee[] = lookbehindsDuMoteur(moteur)
    const { nouvelles, disparues } = comparer(trouvees, connues.map((c) => c.motif)) as {
      nouvelles: Trouvee[]
      disparues: string[]
    }
    if (disparues.length)
      console.warn(`Lookbehind disparues du moteur, à retirer de scripts/moteur/lookbehind-connus.json :\n${disparues.join('\n')}`)
    // Une nouvelle : la réécrire sans lookbehind dans MathALÉA (ou la
    // dépendance), ou, en attendant, l'ajouter à la liste avec sa source
    expect(nouvelles.map((n) => `${n.fichier} : ${n.motif}`)).toEqual([])
  })

  it.skipIf(!moteurConstruit)('moteur construit : exercices hors du moteur absents (applications externes, 5N1E-5)', () => {
    const js: string[] = fichiers(moteur, ['.js'])
    const contient = (texte: string) => js.filter((f) => (readFileSync(f, 'utf8') as string).includes(texte)).map((f) => relative(moteur, f))
    // Clés des listes import.meta.glob du catalogue d'exercices
    expect(contient('"../exercices/apps/')).toEqual([])
    expect(contient('"../exercices/5e/5N1E-5.ts"')).toEqual([])
    // Le catalogue est bien là (la vérification ne passe pas à vide)
    expect(contient('"../exercices/5e/5N1E-4.ts"').length).toBeGreaterThan(0)
  })
})
