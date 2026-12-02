// Un seul toucher valide, même avec le clavier ouvert (pnpm dev seulement).
// Toucher lent (appui, 250 ms, relâchement) comme un doigt réel : avant la
// correction (barreDuBas.ts), le premier toucher ne faisait que fermer le clavier.
//   node e2e/un-toucher.mjs
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright'
import { pagePrete, SANS_BRIDAGE, taperDans, pointStable } from './attente.mjs'

const demo = JSON.parse(readFileSync('static/demo/parcours-demonstration.json', 'utf8'))
const classe = { lien: 'https://kdrive.infomaniak.com/app/share/1/demo', nom: '5e A', disponibles: ['5e A'], parcours: demo.classes.flatMap((c) => c.parcours) }
let echecs = 0
const ok = (cond, msg) => {
  if (!cond) echecs++
  console.log(cond ? '✔' : '✘', msg)
}
const nav = await chromium.launch({ executablePath: '/usr/bin/chromium', args: SANS_BRIDAGE })
const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
await ctx.addInitScript((classe) => {
  localStorage.setItem('copie:profil', '"eleve"')
  localStorage.setItem('copie:pays', '"FR"')
  localStorage.setItem('copie:classes', JSON.stringify([classe]))
}, classe)
const page = await ctx.newPage()
const cdp = await ctx.newCDPSession(page)
async function toucherLent(locator) {
  // Bouton immobile et découvert : la barre du bas remonte au-dessus du clavier
  // qui s'ouvre ; le doigt relevé ailleurs annulerait le toucher
  const point = await pointStable(locator)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
  await page.waitForTimeout(250) // doigt posé un quart de seconde : c'est le geste testé
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await pagePrete(page)
}

await page.goto(process.env.BASE ?? 'http://localhost:1420/')
await page.getByRole('button', { name: /^Nombres relatifs/ }).first().click()
await page.getByRole('button', { name: 'Commencer', exact: true }).click()
const champ = page.locator('main math-field').first()
await champ.waitFor({ timeout: 20000 })
await champ.evaluate((el) => {
  el.focus()
  el.setValue('3')
  el.dispatchEvent(new Event('input', { bubbles: true }))
})
await pagePrete(page)
const clavier = await page.evaluate(() => {
  const k = document.getElementById('mathalea-virtual-keyboard')
  return !!k && k.getBoundingClientRect().height > 0 && getComputedStyle(k).display !== 'none'
})
console.log('clavier MathALÉA ouvert :', clavier)
await toucherLent(page.getByRole('button', { name: 'Vérifier' }))
ok(await page.getByRole('button', { name: /Question suivante|Voir le bilan/ }).isVisible(), 'séance : un toucher sur Vérifier corrige la question')
ok(!(await page.evaluate(() => document.activeElement?.closest('math-field'))), 'séance : clavier refermé après la correction')

// Page de plusieurs questions : une réponse tapée, puis « Vérifier l’exercice » ; le
// panneau « Vérifier quand même ? » doit rester ouvert (il se refermait quand
// le champ, en perdant le focus, signalait la fin de sa saisie)
// Relancement : la séance reprend à sa question ; on la quitte pour l'accueil
await page.goto(process.env.BASE ?? 'http://localhost:1420/')
await page.getByText(/Question 1 sur 9/).waitFor({ timeout: 60_000 })
await page.goBack()
await page.getByRole('button', { name: 'Reprendre plus tard' }).click()
await page.getByRole('button', { name: /^Fractions/ }).first().click()
await page.getByRole('button', { name: /^(Commencer|Reprendre)/ }).first().click()
const premier = page.locator('main math-field').first()
await premier.waitFor({ timeout: 20000 })
await taperDans(page, premier, '12')
await pagePrete(page)
await toucherLent(page.getByRole('button', { name: /^Vérifier (l’exercice|les réponses)/ }).first())
ok(await page.getByRole('dialog').getByText('Vérifier quand même ?').isVisible(), 'page : un toucher sur Vérifier ouvre le panneau, qui reste ouvert')
await nav.close()
console.log(echecs ? `${echecs} ÉCHEC(S)` : 'TOUT VERT')
process.exit(echecs ? 1 : 0)
