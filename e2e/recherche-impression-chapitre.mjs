// Tickets #2 et #3 de la forge, joués au doigt sur l'app construite (1420) :
// - #3 : la recherche de l'accueil trouve aussi les parcours de l'Explorer et
//   les fiches de cours (titre et contenu), résultats groupés par type ; un
//   toucher mène à la fiche ou au parcours ;
// - #2 : onglet Fiches, « Imprimer les exercices du chapitre » : les exercices
//   de tous les parcours du chapitre, chacun une fois, sans fiche de cours,
//   corrections à la fin et 1 à 4 versions, PDF compilé (Typst de l'ordinateur,
//   paquets et polices de l'app, comme e2e/impression.mjs).
// Téléphone (clair) et bureau (sombre).
//   CAPTURES=<dossier> node e2e/recherche-impression-chapitre.mjs
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { pagePrete, pointStable, SANS_BRIDAGE } from './attente.mjs'

const racine = join(dirname(fileURLToPath(import.meta.url)), '..')
const base = process.env.BASE ?? 'http://localhost:1420/'
const captures = process.env.CAPTURES ?? '.'
let echecs = 0
const erreurs = []
const ok = (cond, msg, detail = '') => {
  if (!cond) echecs++
  console.log(cond ? '✔' : '✘', msg, cond ? '' : detail)
}

const SANS_RESEAU = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/_proxy$/i.test(k)).concat(['HTTPS_PROXY', 'HTTP_PROXY', 'https_proxy', 'http_proxy', 'ALL_PROXY', 'all_proxy'].map((k) => [k, 'http://127.0.0.1:9'])))
function compiler(source, fichiers) {
  const dossier = mkdtempSync(join(process.env.TMPDIR_E2E ?? tmpdir(), 'impression-chapitre-'))
  writeFileSync(join(dossier, 'fiche.typ'), source)
  for (const [nom, b64] of Object.entries(fichiers)) {
    mkdirSync(dirname(join(dossier, nom)), { recursive: true })
    writeFileSync(join(dossier, nom), Buffer.from(b64, 'base64'))
  }
  const vide = join(dossier, 'cache-vide')
  mkdirSync(vide)
  execFileSync('typst', ['compile', '--root', dossier, '--ignore-system-fonts', '--ignore-embedded-fonts',
    '--font-path', join(racine, 'src-tauri/typst/polices'),
    '--package-path', join(racine, 'src-tauri/typst/paquets'), '--package-cache-path', vide,
    join(dossier, 'fiche.typ'), join(dossier, 'fiche.pdf')], { stdio: ['ignore', 'ignore', 'pipe'], env: SANS_RESEAU })
  if (readdirSync(vide).length) throw new Error('paquet absent de l’app, téléchargé par Typst')
  return readFileSync(join(dossier, 'fiche.pdf')).toString('base64')
}

const parcours = (id, titre, theme, etapes, fiche) => ({
  id, version: 1, titre, objectif: '', niveau: '5e', theme, difficulte: 1, icone: 'bx-math',
  presentation: 'une_question_par_page', correction: 'question', etapes, ...(fiche ? { fiche } : {}),
})
const relatifs = { uuid: 'cbc26', id: '5R20', titre: 'Additionner deux relatifs', nbQuestions: 2 }
const fraction = { uuid: 'f8f4e', id: '5N13', titre: 'Simplifier une fraction', nbQuestions: 2 }
// Mot rare dans le contenu de la fiche seulement (pas dans son titre) : la recherche lit le contenu
const ficheA = { titre: 'Additionner des relatifs', blocs: [{ type: 'retenir', texte: 'Deux nombres de même signe : on garde le signe, comme une zébrure qui se prolonge.' }] }
const ficheB = { titre: 'Relatifs et fractions', blocs: [{ type: 'texte', texte: 'On simplifie avant de comparer.' }] }
const A = parcours('chap-a', 'Relatifs, première partie', 'Nombres relatifs', [relatifs], ficheA)
const B = parcours('chap-b', 'Relatifs, seconde partie', 'Nombres relatifs', [{ ...relatifs }, fraction], ficheB)
// Cinq autres parcours : la recherche de l'accueil s'affiche à partir de 7
const autres = [1, 2, 3, 4, 5].map((n) => parcours(`autre-${n}`, `Géométrie ${n}`, 'Géométrie', [{ uuid: 'e8f0b', id: '6G0-3', titre: 'Codage', nbQuestions: 1 }]))
// Dans l'Explorer seulement
const explorer = parcours('explorer-puissances', 'Puissances de dix', 'Puissances', [{ uuid: 'f8f4e', id: '4C30', titre: 'Puissances', nbQuestions: 1 }])

const nav = await chromium.launch({ executablePath: '/usr/bin/chromium', args: SANS_BRIDAGE })
const appareils = [
  { nom: 'téléphone', theme: 'clair', options: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } },
  { nom: 'bureau', theme: 'sombre', options: { viewport: { width: 1280, height: 800 } } },
]
async function toucher(page, cible) {
  await pagePrete(page)
  await cible.first().scrollIntoViewIfNeeded()
  await pointStable(cible.first())
  await cible.first().click()
  await pagePrete(page)
}

for (const a of appareils) {
  const ctx = await nav.newContext({ locale: 'fr-FR', acceptDownloads: true, ...a.options })
  await ctx.route('**/*', (r) => (['localhost', '127.0.0.1'].includes(new URL(r.request().url()).hostname) ? r.continue() : r.abort()))
  await ctx.addInitScript(([theme, ajoutes, catalogue]) => {
    if (sessionStorage.getItem('pret')) return
    sessionStorage.setItem('pret', '1')
    localStorage.setItem('theme', theme)
    for (const [k, v] of Object.entries({ profil: 'eleve', pays: 'FR', ajoutes, explorer: catalogue })) localStorage.setItem(`copie:${k}`, JSON.stringify(v))
  }, [a.theme, [A, B, ...autres], [explorer, A]])
  const page = await ctx.newPage()
  page.on('pageerror', (e) => erreurs.push(`${a.nom} : ${e.message}`))
  await page.exposeFunction('__compilerPdf', (source, fichiers) => compiler(source, fichiers))
  await page.goto(base)
  await page.getByRole('button', { name: /^\s*Relatifs, première partie/ }).first().waitFor({ timeout: 60_000 })

  // #3 : recherche de l'accueil
  const champ = page.getByLabel('Rechercher un parcours ou une fiche')
  const chercher = async (t) => {
    await champ.scrollIntoViewIfNeeded()
    await champ.fill(t)
    await pagePrete(page)
  }
  const intertitres = async () => (await page.locator('main h2').allInnerTexts()).map((t) => t.trim().toLowerCase())
  await chercher('zebrure')
  ok((await intertitres()).join('|') === 'fiches' && (await page.getByRole('button', { name: /Additionner des relatifs/ }).count()) === 1, `${a.nom} : « zebrure » trouve la fiche par son contenu, sous « Fiches »`, (await intertitres()).join('|'))
  await page.screenshot({ path: `${captures}/recherche-fiche-${a.theme}.png` })
  await toucher(page, page.getByRole('button', { name: /Additionner des relatifs/ }))
  ok(await page.getByRole('heading', { name: 'Additionner des relatifs' }).first().isVisible(), `${a.nom} : un toucher ouvre la fiche`)
  await page.goBack({ waitUntil: 'commit' }).catch(() => {})
  await pagePrete(page)
  await chercher('relatifs')
  const groupes = await intertitres()
  ok(groupes.join('|') === 'mes parcours|fiches', `${a.nom} : « relatifs » : Mes parcours puis Fiches (A est aussi dans l'Explorer, pas en double)`, groupes.join('|'))
  await chercher('puissances')
  ok((await intertitres()).join('|') === 'explorer', `${a.nom} : « puissances » trouve le parcours de l'Explorer`, (await intertitres()).join('|'))
  await page.screenshot({ path: `${captures}/recherche-explorer-${a.theme}.png` })
  await toucher(page, page.getByRole('button', { name: /^\s*Puissances de dix/ }))
  ok((await page.locator('main').innerText()).includes('Puissances de dix') && (await page.getByRole('button', { name: 'Autres actions' }).isVisible()), `${a.nom} : un toucher ouvre la page du parcours de l'Explorer`)
  await page.goBack({ waitUntil: 'commit' }).catch(() => {})
  await pagePrete(page)
  await chercher('introuvable')
  ok(await page.getByText('Aucun parcours ni aucune fiche ne correspond.').isVisible(), `${a.nom} : rien trouvé, dit en une phrase`)
  await chercher('')
  // Clavier refermé (la barre des onglets se cache tant que le champ a le focus)
  await champ.blur()
  await pagePrete(page)

  // #2 : imprimer les exercices d'un chapitre depuis l'onglet Fiches
  await toucher(page, page.getByRole('tab', { name: 'Fiches' }))
  const chapitre = page.locator('button[aria-expanded]').filter({ hasText: 'Nombres relatifs' }).first()
  if ((await chapitre.getAttribute('aria-expanded')) !== 'true') await toucher(page, chapitre)
  const imprimer = page.getByRole('button', { name: 'Imprimer les exercices du chapitre' })
  ok(await imprimer.isVisible(), `${a.nom} : « Imprimer les exercices du chapitre » sous le chapitre ouvert`)
  await page.screenshot({ path: `${captures}/fiches-chapitre-${a.theme}.png` })
  await toucher(page, imprimer)
  const panneau = page.getByRole('dialog')
  await panneau.getByText('Corrections à la fin').waitFor()
  const exercices = await panneau.getByRole('list', { name: 'Exercices à imprimer' }).getByRole('listitem').count()
  ok(exercices === 2, `${a.nom} : deux exercices (le même exercice des deux parcours une seule fois)`, String(exercices))
  ok(!(await panneau.getByText('Fiches de cours').count()), `${a.nom} : pas de fiche de cours proposée`)
  ok((await panneau.innerText()).includes('Nombres relatifs'), `${a.nom} : titre du chapitre dans le panneau`)
  await panneau.getByRole('radio', { name: '2' }).click()
  await page.screenshot({ path: `${captures}/fiches-chapitre-panneau-${a.theme}.png` })
  const telechargement = page.waitForEvent('download', { timeout: 120_000 })
  await panneau.getByRole('button', { name: 'Créer le PDF' }).click()
  const fichier = await telechargement
  ok(fichier.suggestedFilename() === 'nombres-relatifs.pdf', `${a.nom} : nom du fichier (${fichier.suggestedFilename()})`)
  const chemin = join(captures, `impression-chapitre-${a.nom}.pdf`)
  await fichier.saveAs(chemin)
  const texte = execFileSync('pdftotext', ['-layout', chemin, '-'], { encoding: 'utf8' })
  ok(texte.includes('Nombres relatifs') && texte.includes('Sujet A') && texte.includes('Sujet B') && texte.includes('Corrections'), `${a.nom} : PDF du chapitre, deux sujets, corrections à la fin`)
  ok(/fraction/i.test(texte) && !texte.includes('zébrure') && !texte.includes('simplifie avant de comparer'), `${a.nom} : exercices des deux parcours, sans les fiches de cours`)
  ok(!(await panneau.count()), `${a.nom} : panneau refermé après l'enregistrement`)
  await ctx.close()
}

ok(!erreurs.length, 'aucune erreur de page', erreurs.join(' | '))
await nav.close()
console.log(echecs ? `${echecs} ÉCHEC(S)` : 'TOUT VERT')
process.exit(echecs ? 1 : 0)
