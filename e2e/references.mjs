// Référence d'un exercice lue dans le référentiel du moteur (ticket #4 de la
// forge) : le fichier du parcours garde la référence du jour où il a été écrit,
// MathALÉA reclasse ses exercices (référentiel suisse du 5 novembre 2026). Le
// mail « Signaler un problème » montre la référence actuelle, et en programme
// suisse la référence suisse (Nathan, 1er décembre 2026 : « si on est en CH on
// a les notations CH, il faut s'assurer de cela avec un test ») :
// - exercice des deux référentiels : CM1N1G en France, 6PNO2A-1 en Suisse ;
// - plusieurs références suisses : celle du niveau du parcours (10LC) ;
// - exercice absent du référentiel suisse : la référence française.
// Téléphone (clair, France) et bureau (sombre, Suisse). App construite sur 1420.
//   CAPTURES=<dossier> node e2e/references.mjs
import { chromium } from 'playwright'
import { pagePrete, pointStable, SANS_BRIDAGE } from './attente.mjs'

const base = process.env.BASE ?? 'http://localhost:1420/'
const captures = process.env.CAPTURES ?? '.'
let echecs = 0
const erreurs = []
const ok = (cond, msg, detail = '') => {
  if (!cond) echecs++
  console.log(cond ? '✔' : '✘', msg, cond ? '' : detail)
}
const parcours = {
  id: 'references-essai', version: 1, titre: 'Références à jour', objectif: 'Relire les références.', niveau: '10LC', theme: 'Nombres', difficulte: 1, icone: 'bx-math',
  presentation: 'une_question_par_page', correction: 'question', titresVisibles: true,
  etapes: [
    { uuid: 'a339d', id: 'ANCIEN-1', titre: 'Exercice A', nbQuestions: 1 },
    { uuid: '125bd', id: '10NO3D-5', titre: 'Exercice B', nbQuestions: 1 },
    { uuid: 'bae57', id: '10NO3D-9', titre: 'Exercice C', nbQuestions: 1 },
  ],
}
const LIEN = 'https://kdrive.infomaniak.com/app/share/1/essai'
const cas = [
  {
    nom: 'téléphone clair, France', theme: 'clair', pays: 'FR', options: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
    attendu: ['Exercice A (CM1N1G)', 'Exercice C (4C33-1)'],
  },
  {
    nom: 'bureau sombre, Suisse', theme: 'sombre', pays: 'CH', options: { viewport: { width: 1280, height: 800 } },
    attendu: ['Exercice A (6PNO2A-1)', 'Exercice B (10LCNO4A-2)', 'Exercice C (4C33-1)'],
  },
]
const nav = await chromium.launch({ executablePath: '/usr/bin/chromium', args: SANS_BRIDAGE })
async function toucher(page, cible) {
  await pagePrete(page)
  await cible.first().scrollIntoViewIfNeeded()
  await pointStable(cible.first())
  await cible.first().click()
  await pagePrete(page)
}

for (const c of cas) {
  const ctx = await nav.newContext({ locale: 'fr-FR', ...c.options })
  await ctx.route('**/*', (r) => (['localhost', '127.0.0.1'].includes(new URL(r.request().url()).hostname) ? r.continue() : r.abort()))
  await ctx.addInitScript(
    ([theme, pays, classe]) => {
      window.__ouverts = []
      window.open = (url) => (window.__ouverts.push(String(url)), null)
      if (sessionStorage.getItem('pret')) return
      sessionStorage.setItem('pret', '1')
      localStorage.setItem('theme', theme)
      for (const [k, v] of Object.entries({ profil: 'eleve', pays, explorer: [], classes: [classe] })) localStorage.setItem(`copie:${k}`, JSON.stringify(v))
    },
    [c.theme, c.pays, { lien: LIEN, nom: 'Classe', disponibles: ['Classe'], parcours: [parcours] }],
  )
  const page = await ctx.newPage()
  page.on('pageerror', (e) => erreurs.push(`${c.nom} : ${e.message}`))
  await page.goto(base)
  const tuile = page.getByRole('button', { name: /^\s*Références à jour/ })
  await tuile.first().waitFor({ timeout: 60_000 })
  await toucher(page, tuile)
  await toucher(page, page.getByRole('button', { name: 'Autres actions' }))
  await toucher(page, page.getByRole('button', { name: 'Signaler un problème' }))
  await toucher(page, page.getByRole('button', { name: 'Écrire le signalement' }))
  const mail = (await page.evaluate(() => window.__ouverts)).find((u) => u.startsWith('mailto:')) ?? ''
  const corps = new URLSearchParams(mail.slice(mail.indexOf('?') + 1)).get('body') ?? ''
  for (const a of c.attendu) ok(corps.includes(a), `${c.nom} : « ${a} » dans le mail`, corps.slice(corps.indexOf('Exercices :'), corps.indexOf('Exercices :') + 200))
  ok(!corps.includes('ANCIEN-1'), `${c.nom} : la référence périmée du fichier n'est plus montrée`)
  await page.screenshot({ path: `${captures}/references-${c.pays}-${c.theme}.png` })
  await ctx.close()
}
ok(!erreurs.length, 'aucune erreur de page', erreurs.join(' | '))
await nav.close()
console.log(echecs ? `${echecs} échec(s)` : 'TOUT VERT')
process.exit(echecs ? 1 : 0)
