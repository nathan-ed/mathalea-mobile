// Esquisse de courbe (élément Sketch d'ApiGeom, 3mA3-2) au doigt, sur
// téléphone, et à la souris sur ordinateur. Nathan, 8 décembre 2026 : « je ne
// peux plus recoller la courbe et l'éditeur est vraiment pas friendly sur
// mobile, impossible de le bouger, trop petit, deux doigts pas très réactif,
// zone trop petite ». Corrections dans le moteur (moteur/fichiers/src/moteur/
// index.ts) et src/app.css ; cette suite les garde :
// - la figure prend la largeur du téléphone (marges m-6 retirées, zoom calculé
//   depuis son bord gauche réel) ;
// - un doigt posé à côté d'un point, du côté d'un rond « ? », ouvre le menu du
//   point : la courbe coupée se recolle (« Relier au point suivant ») ;
// - glisser à un doigt déplace la vue sans faire défiler la page, pincer
//   zoome ; un mouvement ne refait plus la mise en page de la séance pour
//   chaque étiquette des axes (au plus trois mises en page par mouvement) ;
// - à la souris, un clic sur un point ouvre toujours son menu ;
// - le bouton retour demande de quitter la séance, l'esquisse est gardée.
//   CAPTURES=<dossier> node e2e/esquisse-doigt.mjs
import { chromium } from 'playwright'
import { jusqua, pagePrete, SANS_BRIDAGE } from './attente.mjs'

const base = process.env.BASE ?? 'http://localhost:1420/'
const CAPTURES = process.env.CAPTURES
let echecs = 0
const ok = (cond, msg, detail = '') => {
  if (!cond) echecs++
  console.log(cond ? '✔' : '✘', msg, cond ? '' : detail)
}
const erreurs = []

// Une question : l'esquisse seule de 3mA3-2 (fonction rationnelle)
const parcours = {
  id: 'esquisse-doigt',
  version: 1,
  titre: 'Esquisse au doigt',
  objectif: '',
  niveau: '3M',
  theme: 'Fonctions',
  difficulte: 1,
  icone: 'bx-line-chart',
  presentation: 'une_question_par_page',
  correction: 'question',
  etapes: [{ uuid: 'bcfb9', id: '3mA3-2', titre: 'Esquisser une fonction rationnelle', nbQuestions: 1, sup: '0-1-0-0*0' }],
}

const nav = await chromium.launch({ executablePath: '/usr/bin/chromium', args: SANS_BRIDAGE })

async function ouvrir(options) {
  const ctx = await nav.newContext(options)
  await ctx.route('**/*', (r) => (['localhost', '127.0.0.1'].includes(new URL(r.request().url()).hostname) ? r.continue() : r.abort()))
  const donnees = { profil: 'eleve', pays: 'CH', classes: [{ lien: 'http://127.0.0.1:9/esquisse/', nom: '3M2', disponibles: ['3M2'], parcours: [parcours] }] }
  await ctx.addInitScript((d) => {
    if (sessionStorage.getItem('pret')) return
    sessionStorage.setItem('pret', '1')
    for (const [cle, valeur] of Object.entries(d)) localStorage.setItem(`copie:${cle}`, JSON.stringify(valeur))
  }, donnees)
  const page = await ctx.newPage()
  page.on('pageerror', (e) => erreurs.push(e.message))
  await page.goto(base)
  await pagePrete(page)
  const toucher = (loc) => (options.hasTouch ? loc.tap() : loc.click())
  await toucher(page.getByRole('button', { name: /^\s*Esquisse au doigt/ }).first())
  await pagePrete(page)
  await toucher(page.getByRole('button', { name: /^Commencer/ }).first())
  await page.locator('main .contenu-mathalea').first().waitFor({ timeout: 30_000 })
  await pagePrete(page)
  const svg = page.locator('[id^="apigeomEx"] svg').first()
  await svg.waitFor({ timeout: 30_000 })
  // Le champ « Point » de l'esquisse peut avoir le focus (clavier ouvert)
  await page.evaluate(() => document.activeElement?.blur?.())
  await pagePrete(page)
  await svg.scrollIntoViewIfNeeded()
  return { ctx, page, svg }
}

/** Points pleins de l'esquisse, en coordonnées de l'écran */
const points = (svg) =>
  svg.evaluate((s) =>
    [...s.querySelectorAll('circle')]
      .filter((c) => !['white', 'none', null].includes(c.getAttribute('fill')))
      .map((c) => {
        const r = c.getBoundingClientRect()
        return [r.x + r.width / 2, r.y + r.height / 2]
      }),
  )
/** Pointillés d'une courbe coupée */
const coupures = (svg) => svg.evaluate((s) => s.querySelectorAll('line[stroke-dasharray="2 5"]').length)
/** Position à l'écran des étiquettes de graduation (texte et abscisse) */
const graduations = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('[id^="apigeomEx"] div')]
      .filter((d) => d.style.position === 'absolute' && /^[−-]?\d+([,.]\d+)?$/.test(d.textContent.trim()) && d.style.visibility !== 'hidden')
      .map((d) => {
        const r = d.getBoundingClientRect()
        return { t: d.textContent.trim(), x: Math.round(r.x), y: Math.round(r.y) }
      }),
  )
const menuVisible = async (page, nom) => page.getByRole('button', { name: nom }).isVisible()

// ---------------------------------------------------------------- téléphone
{
  const { ctx, page, svg } = await ouvrir({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, colorScheme: 'light' })
  const cdp = await ctx.newCDPSession(page)
  const doigts = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) })
  const toucher = async (x, y) => {
    await doigts('touchStart', [[x, y]])
    await doigts('touchEnd', [])
    await pagePrete(page)
  }
  const glisser = async (de, vers, pas = 12) => {
    await doigts('touchStart', de)
    for (let k = 1; k <= pas; k++) await doigts('touchMove', de.map(([x, y], i) => [x + ((vers[i][0] - x) * k) / pas, y + ((vers[i][1] - y) * k) / pas]))
    await doigts('touchEnd', [])
    await pagePrete(page)
  }

  // Largeur : la figure occupe le téléphone
  let b = await svg.boundingBox()
  ok(b.x <= 32 && b.x + b.width <= 390 && b.width >= 330, 'téléphone : la figure prend la largeur de l’écran', JSON.stringify(b))

  // Deux points touchés dans le repère, reliés par la courbe
  for (const [u, v] of [[0.55, 0.6], [0.75, 0.35]]) {
    const avant = (await points(svg)).length
    for (let essai = 0; essai < 3 && (await points(svg)).length === avant; essai++) await toucher(b.x + b.width * u, b.y + b.height * v)
  }
  ok((await points(svg)).length === 2, 'téléphone : deux points posés au doigt', `${(await points(svg)).length} point(s)`)
  if (CAPTURES) await page.screenshot({ path: `${CAPTURES}/esquisse-telephone-points.png` })

  // Couper la courbe après le premier point (menu du point)
  const premier = async () => (await points(svg)).sort((p, q) => p[0] - q[0])[0]
  let p = await premier()
  await toucher(p[0], p[1])
  ok(await menuVisible(page, 'Couper la courbe après ce point'), 'téléphone : toucher le point ouvre son menu')
  await page.getByRole('button', { name: 'Couper la courbe après ce point' }).tap()
  await pagePrete(page)
  await page.getByRole('button', { name: 'OK' }).tap()
  await pagePrete(page)
  ok((await coupures(svg)) === 1, 'téléphone : courbe coupée (pointillés)')

  // Recoller : doigt à 12 pixels du point, du côté d'un rond « ? »
  for (const dx of [-12, 12]) {
    p = await premier()
    await toucher(p[0] + dx, p[1])
    ok(await menuVisible(page, 'Relier au point suivant'), `téléphone : doigt à ${Math.abs(dx)} px ${dx < 0 ? 'à gauche' : 'à droite'} du point, menu du point (et non du rond « ? »)`)
    if (dx < 0) {
      await page.getByRole('button', { name: 'OK' }).tap()
      await pagePrete(page)
    }
  }
  if (CAPTURES) await page.screenshot({ path: `${CAPTURES}/esquisse-telephone-relier.png` })
  await page.getByRole('button', { name: 'Relier au point suivant' }).tap()
  await pagePrete(page)
  await page.getByRole('button', { name: 'OK' }).tap()
  await pagePrete(page)
  ok((await coupures(svg)) === 0, 'téléphone : courbe recollée')

  // Glisser à un doigt dans le vide : la vue suit le doigt, la page ne défile pas
  b = await svg.boundingBox()
  const defilementAvant = await page.evaluate(() => document.querySelector('main .contenu-mathalea').scrollTop + scrollY)
  const avant = await graduations(page)
  // Mises en page recalculées pendant le geste (compteur de Chromium)
  await cdp.send('Performance.enable')
  const mises = async () => (await cdp.send('Performance.getMetrics')).metrics.find((m) => m.name === 'LayoutCount').value
  const misesAvant = await mises()
  const mouvements = 12
  await glisser([[b.x + b.width * 0.15, b.y + b.height * 0.85]], [[b.x + b.width * 0.4, b.y + b.height * 0.6]], mouvements)
  const misesGeste = (await mises()) - misesAvant
  const apres = await graduations(page)
  const deplace = avant.some((g) => apres.some((h) => h.t === g.t && Math.abs(h.x - g.x) > 30))
  ok(deplace, 'téléphone : glisser à un doigt déplace la vue', JSON.stringify(apres.slice(0, 4)))
  ok((await page.evaluate(() => document.querySelector('main .contenu-mathalea').scrollTop + scrollY)) === defilementAvant, 'téléphone : la page ne défile pas pendant le glissé')
  ok(misesGeste <= mouvements * 3, `téléphone : ${misesGeste} mises en page pour ${mouvements} mouvements (au plus ${mouvements * 3})`)

  // Pincer : les graduations s'écartent
  b = await svg.boundingBox()
  const ecart = (g) => {
    const xs = g.filter((x) => Math.abs(x.y - g[0].y) < 3).map((x) => x.x).sort((a, c) => a - c)
    return xs.length > 1 ? xs[1] - xs[0] : 0
  }
  const avantPince = ecart(await graduations(page))
  const cx = b.x + b.width / 2
  const cy = b.y + b.height / 2
  await glisser([[cx - 20, cy], [cx + 20, cy]], [[cx - 80, cy], [cx + 80, cy]])
  await jusqua(async () => ecart(await graduations(page)) !== avantPince, { timeout: 3_000, quoi: 'zoom' }).catch(() => {})
  const apresPince = ecart(await graduations(page))
  ok(apresPince > avantPince * 1.5 || apresPince === 0, 'téléphone : pincer agrandit le repère', `${avantPince} → ${apresPince}`)
  if (CAPTURES) await page.screenshot({ path: `${CAPTURES}/esquisse-telephone-pince.png` })

  // Bouton retour : la séance demande confirmation, l'esquisse reste
  await page.goBack({ waitUntil: 'commit' }).catch(() => {})
  await pagePrete(page)
  ok(await page.getByText('Quitter l’activité ?').isVisible(), 'téléphone : retour, confirmation de quitter la séance')
  await page.goBack({ waitUntil: 'commit' }).catch(() => {})
  await pagePrete(page)
  ok(!(await page.getByText('Quitter l’activité ?').isVisible()) && (await points(svg)).length === 2, 'téléphone : second retour, on reste, les points sont là')
  await ctx.close()
}

// ---------------------------------------------------------------- bureau (sombre)
{
  const { ctx, page, svg } = await ouvrir({ viewport: { width: 1280, height: 800 }, colorScheme: 'dark' })
  const b = await svg.boundingBox()
  for (const [u, v] of [[0.55, 0.6], [0.75, 0.35]]) {
    const avant = (await points(svg)).length
    for (let essai = 0; essai < 3 && (await points(svg)).length === avant; essai++) {
      await page.mouse.click(b.x + b.width * u, b.y + b.height * v)
      await pagePrete(page)
    }
  }
  ok((await points(svg)).length === 2, 'bureau : deux points posés à la souris')
  const [p] = (await points(svg)).sort((a, c) => a[0] - c[0])
  await page.mouse.click(p[0], p[1])
  await pagePrete(page)
  ok(await menuVisible(page, 'Couper la courbe après ce point'), 'bureau : clic sur le point, son menu')
  if (CAPTURES) await page.screenshot({ path: `${CAPTURES}/esquisse-bureau-sombre.png` })
  await ctx.close()
}

ok(!erreurs.length, 'aucune erreur de page', erreurs.join(' | '))
await nav.close()
console.log(echecs ? `${echecs} ÉCHEC(S)` : 'TOUT VERT')
process.exit(echecs ? 1 : 0)
