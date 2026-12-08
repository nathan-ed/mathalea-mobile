// Esquisse de courbe (élément Sketch d'ApiGeom, 3mA3-2) au doigt, sur
// téléphone, et à la souris sur ordinateur. Nathan, 8 décembre 2026 : « je ne
// peux plus recoller la courbe et l'éditeur est vraiment pas friendly sur
// mobile, impossible de le bouger, trop petit, deux doigts pas très réactif,
// zone trop petite ». Corrigé dans ApiGeom (Sketch, TextByPosition), MathALÉA
// (taille de la figure en plein écran), l'enveloppe du moteur (largeur) et
// l'app (src/app.css, bouton retour de Seance.svelte). Cette suite garde :
// - la figure prend la largeur du téléphone ;
// - un doigt posé à côté d'un point, du côté d'un rond « ? », ouvre le menu du
//   point : la courbe coupée se recolle (« Relier au point suivant ») ;
// - dans la page, un doigt sur le vide du repère fait défiler la page (aide
//   « Deux doigts… » affichée), deux doigts déplacent la vue et la zooment ;
//   un mouvement ne refait plus la mise en page de la séance pour chaque
//   étiquette des axes (au plus trois mises en page par mouvement) ;
// - plein écran (⤢) : le repère occupe l'écran, un doigt y déplace la vue,
//   on y pose des points, Annuler y reste ; le bouton retour le referme (sans
//   demander de quitter la séance), puis demande de quitter la séance ;
// - à la souris, un clic sur un point ouvre son menu, Échap ferme le plein
//   écran ;
// - en thème sombre, le repère est inversé (traits clairs), aussi en plein
//   écran, et « Point : », « À faire : » prennent la couleur du texte.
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
  // Autre exercice à esquisse : EXERCICE='{"uuid":"60d2c","id":"4mExpLog-8","sup":"1-0-0-0-0-0"}'
  etapes: [{ uuid: 'bcfb9', id: '3mA3-2', titre: 'Esquisser une fonction rationnelle', nbQuestions: 1, sup: '0-1-0-0*0', ...JSON.parse(process.env.EXERCICE ?? '{}') }],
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
    // L'app est en clair par défaut : le sombre se choisit dans les Réglages
    if (matchMedia('(prefers-color-scheme: dark)').matches) localStorage.setItem('theme', 'sombre')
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
  // Le repère de l'esquisse, dans la question ou en plein écran (sous body)
  const svg = page.locator('#divFigure > svg').first()
  await svg.waitFor({ timeout: 30_000 })
  // Le champ « Point » de l'esquisse peut avoir le focus (clavier ouvert)
  await page.evaluate(() => document.activeElement?.blur?.())
  await pagePrete(page)
  await svg.scrollIntoViewIfNeeded()
  await pagePrete(page)
  return { ctx, page, svg, toucher }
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
/** Abscisse à l'écran du premier point : elle bouge quand la vue bouge */
const premierX = async (svg) => (await points(svg)).sort((p, q) => p[0] - q[0])[0]?.[0]
/** Écart en pixels entre deux graduations voisines de l'axe des abscisses */
const ecartGraduations = (page) =>
  page.evaluate(() => {
    const g = [...document.querySelectorAll('#divFigure > div')]
      .filter((d) => d.style.position === 'absolute' && /^[−-]?\d+$/.test(d.textContent.trim()) && d.style.visibility !== 'hidden')
      .map((d) => d.getBoundingClientRect())
    const ligne = g.filter((r) => Math.abs(r.y - g[0]?.y) < 3).map((r) => r.x).sort((a, b) => a - b)
    return ligne.length > 1 ? ligne[1] - ligne[0] : 0
  })
const visible = (page, nom) => page.getByRole('button', { name: nom }).isVisible()
const defilement = (page) => page.evaluate(() => scrollY + (document.querySelector('main .contenu-mathalea')?.scrollTop ?? 0))
const pleinEcran = (page) => page.locator('[data-sketch-fullscreen]').count()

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
  const poser = async (u, v) => {
    const b = await svg.boundingBox()
    const avant = (await points(svg)).length
    for (let essai = 0; essai < 3 && (await points(svg)).length === avant; essai++) await toucher(b.x + b.width * u, b.y + b.height * v)
  }

  // Largeur : la figure occupe le téléphone
  let b = await svg.boundingBox()
  ok(b.x <= 44 && b.x + b.width <= 390 && b.width >= 330, 'téléphone : la figure prend la largeur de l’écran', JSON.stringify(b))

  // Deux points touchés dans le repère, reliés par la courbe
  await poser(0.55, 0.6)
  await poser(0.75, 0.35)
  ok((await points(svg)).length === 2, 'téléphone : deux points posés au doigt', `${(await points(svg)).length} point(s)`)
  if (CAPTURES) await page.screenshot({ path: `${CAPTURES}/esquisse-telephone-points.png` })

  // Couper la courbe après le premier point (menu du point)
  const premier = async () => (await points(svg)).sort((p, q) => p[0] - q[0])[0]
  let p = await premier()
  await toucher(p[0], p[1])
  ok(await visible(page, 'Couper la courbe après ce point'), 'téléphone : toucher le point ouvre son menu')
  await page.getByRole('button', { name: 'Couper la courbe après ce point' }).tap()
  await pagePrete(page)
  await page.getByRole('button', { name: 'OK' }).tap()
  await pagePrete(page)
  ok((await coupures(svg)) === 1, 'téléphone : courbe coupée (pointillés)')

  // Recoller : doigt à 12 pixels du point, du côté d'un rond « ? »
  for (const dx of [-12, 12]) {
    p = await premier()
    await toucher(p[0] + dx, p[1])
    ok(await visible(page, 'Relier au point suivant'), `téléphone : doigt à ${Math.abs(dx)} px ${dx < 0 ? 'à gauche' : 'à droite'} du point, menu du point (et non du rond « ? »)`)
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

  // Un doigt sur le vide du repère : la page défile, la vue ne bouge pas
  await page.evaluate(() => scrollTo(0, 0))
  // Repère au milieu de l'écran : le doigt part du repère, pas de la barre du bas
  await svg.evaluate((s) => s.scrollIntoView({ block: 'center' }))
  await pagePrete(page)
  b = await svg.boundingBox()
  let x0 = await premierX(svg)
  const pageAvant = await defilement(page)
  // L'aide ne reste que quelques secondes : son apparition est notée
  await page.evaluate(() => {
    window.__aide = ''
    new MutationObserver(() => {
      const aide = document.querySelector('.apigeom-sketch-hint')
      if (aide) window.__aide ||= aide.textContent
    }).observe(document.body, { childList: true, subtree: true })
  })
  // Doigt vers le bas : la page remonte (le repère est en bas de la question)
  await glisser([[b.x + b.width * 0.15, b.y + b.height * 0.1]], [[b.x + b.width * 0.18, b.y + b.height * 0.9]])
  ok((await defilement(page)) < pageAvant - 40, 'téléphone : un doigt sur le repère fait défiler la page', `${pageAvant} → ${await defilement(page)}`)
  ok(Math.abs((await premierX(svg)) - x0) < 2, 'téléphone : un doigt dans la page ne déplace pas la vue')
  const aide = await page.evaluate(() => window.__aide)
  ok(aide.startsWith('Deux doigts pour déplacer ou zoomer le repère'), 'téléphone : aide « Deux doigts… » affichée', aide)
  if (CAPTURES) await page.screenshot({ path: `${CAPTURES}/esquisse-telephone-aide.png` })

  // Deux doigts dans le même sens : la vue suit, sans recalculer la mise en
  // page de la séance à chaque étiquette des axes (compteur de Chromium)
  await svg.scrollIntoViewIfNeeded()
  await pagePrete(page)
  b = await svg.boundingBox()
  x0 = await premierX(svg)
  await cdp.send('Performance.enable')
  const mises = async () => (await cdp.send('Performance.getMetrics')).metrics.find((m) => m.name === 'LayoutCount').value
  const misesAvant = await mises()
  const mouvements = 12
  const y = b.y + b.height * 0.5
  await glisser([[b.x + b.width * 0.2, y], [b.x + b.width * 0.4, y]], [[b.x + b.width * 0.45, y], [b.x + b.width * 0.65, y]], mouvements)
  const misesGeste = (await mises()) - misesAvant
  ok((await premierX(svg)) - x0 > 40, 'téléphone : deux doigts déplacent la vue', `${x0} → ${await premierX(svg)}`)
  ok(misesGeste <= mouvements * 3, `téléphone : ${misesGeste} mises en page pour ${mouvements} mouvements (au plus ${mouvements * 3})`)

  // Pincer : les graduations s'écartent
  b = await svg.boundingBox()
  const avantPince = await ecartGraduations(page)
  const cx = b.x + b.width / 2
  const cy = b.y + b.height / 2
  await glisser([[cx - 20, cy], [cx + 20, cy]], [[cx - 80, cy], [cx + 80, cy]])
  await jusqua(async () => (await ecartGraduations(page)) !== avantPince, { timeout: 3_000, quoi: 'zoom' }).catch(() => {})
  const apresPince = await ecartGraduations(page)
  ok(apresPince > avantPince * 1.5 || apresPince === 0, 'téléphone : pincer agrandit le repère', `${avantPince} → ${apresPince}`)

  // Plein écran : le repère occupe l'écran
  const tailleAvant = await svg.boundingBox()
  await page.getByRole('button', { name: 'Agrandir le repère en plein écran' }).tap()
  await pagePrete(page)
  b = await svg.boundingBox()
  ok((await pleinEcran(page)) === 1 && b.width >= 360 && b.height >= 450, 'téléphone : plein écran, le repère occupe l’écran', JSON.stringify(b))
  ok(!(await page.locator('.apigeom-sketch-hint').isVisible()), 'téléphone : plus d’aide « Deux doigts… » en plein écran')
  // Un doigt y déplace la vue
  x0 = await premierX(svg)
  await glisser([[b.x + b.width * 0.15, b.y + b.height * 0.85]], [[b.x + b.width * 0.4, b.y + b.height * 0.85]])
  ok((await premierX(svg)) - x0 > 40, 'téléphone : en plein écran, un doigt déplace la vue', `${x0} → ${await premierX(svg)}`)
  // On y pose un point, Annuler le retire et reste en plein écran
  await poser(0.3, 0.3)
  ok((await points(svg)).length === 3, 'téléphone : point posé en plein écran')
  if (CAPTURES) await page.screenshot({ path: `${CAPTURES}/esquisse-telephone-plein-ecran.png` })
  await page.getByTitle('Annuler la dernière action').first().tap()
  await pagePrete(page)
  ok((await points(svg)).length === 2 && (await pleinEcran(page)) === 1, 'téléphone : Annuler en plein écran retire le point et y reste')

  // Bouton retour : referme le plein écran, puis demande de quitter la séance
  await page.goBack({ waitUntil: 'commit' }).catch(() => {})
  await pagePrete(page)
  const apres = await svg.boundingBox()
  ok(
    (await pleinEcran(page)) === 0 && !(await page.getByText('Quitter l’activité ?').isVisible()) && apres.width >= 330 && apres.x + apres.width <= 390 && apres.height < tailleAvant.height * 1.2,
    'téléphone : retour, le plein écran se referme (repère à sa taille, séance gardée)',
    JSON.stringify([tailleAvant, apres]),
  )
  ok((await points(svg)).length === 2, 'téléphone : les points sont toujours là')
  await page.goBack({ waitUntil: 'commit' }).catch(() => {})
  await pagePrete(page)
  ok(await page.getByText('Quitter l’activité ?').isVisible(), 'téléphone : second retour, confirmation de quitter la séance')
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
  ok(await visible(page, 'Couper la courbe après ce point'), 'bureau : clic sur le point, son menu')
  if (CAPTURES) await page.screenshot({ path: `${CAPTURES}/esquisse-bureau-sombre.png` })
  await page.keyboard.press('Escape')
  await pagePrete(page)
  const inverse = await svg.evaluate((s) => getComputedStyle(s).filter.includes('invert'))
  await page.getByRole('button', { name: 'Agrandir le repère en plein écran' }).click()
  await pagePrete(page)
  const plein = await svg.boundingBox()
  ok((await pleinEcran(page)) === 1 && plein.width >= 1100, 'bureau : plein écran', JSON.stringify(plein))
  ok(inverse && (await svg.evaluate((s) => getComputedStyle(s).filter.includes('invert'))), 'bureau sombre : repère inversé (traits clairs) dans la question et en plein écran')
  if (CAPTURES) await page.screenshot({ path: `${CAPTURES}/esquisse-bureau-plein-ecran.png` })
  await page.keyboard.press('Escape')
  await pagePrete(page)
  ok((await pleinEcran(page)) === 0 && (await points(svg)).length === 2, 'bureau : Échap referme le plein écran, points gardés')
  await ctx.close()
}

ok(!erreurs.length, 'aucune erreur de page', erreurs.join(' | '))
await nav.close()
console.log(echecs ? `${echecs} ÉCHEC(S)` : 'TOUT VERT')
process.exit(echecs ? 1 : 0)
