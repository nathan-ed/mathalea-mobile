// Ceinture en plusieurs parties, côté élève : les cases et la ceinture qu'elles
// remplissent, les parties faites pour de vrai dans le désordre, une partie
// manquée puis refaite, la ceinture obtenue, la suivante ouverte, le suivi.
// Captures à 390 px (et 320 px), en clair et en sombre.
//   CAPTURES=<dossier> [THEME=clair|sombre] node e2e/parties.mjs
import { chromium } from 'playwright'
import { pagePrete, SANS_BRIDAGE } from './attente.mjs'

const base = process.env.BASE ?? 'http://localhost:1420/'
const captures = process.env.CAPTURES ?? '.'
let echecs = 0
const erreurs = []
const ok = (cond, msg) => {
  if (!cond) echecs++
  console.log(cond ? '✔' : '✘', msg)
}
const nav = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/usr/bin/chromium', args: SANS_BRIDAGE })
const id = 'relatifs-en-parties'
const exo = (uuid, code, titre) => ({ uuid, id: code, titre, nbQuestions: 2 })
const parcours = {
  id,
  version: 1,
  titre: 'Relatifs en parties',
  objectif: 'Additionner et soustraire des nombres relatifs',
  niveau: '5e',
  theme: 'Nombres relatifs',
  difficulte: 1,
  icone: 'bx-math',
  presentation: 'une_question_par_page',
  correction: 'question',
  etapes: [exo('cbc26', '5N2G', 'Additionner'), exo('36e2a', '5N2H', 'Soustraire'), exo('b6982', '5N2I', 'Enchaîner'), exo('cbc26', '5N2G', 'Additionner encore')],
  style: 'ceintures',
  paliers: [
    { titre: 'Les bases', nb: 3, parties: [{ titre: 'Additionner deux relatifs', nb: 1 }, { titre: 'Soustraire', nb: 1, seuil: 50 }, { titre: 'Enchaîner', nb: 1 }], pause: { texte: 'On met en commun.' } },
    { titre: 'Pour aller plus loin', nb: 1, acces: 'seuil', seuil: 80 },
  ],
}

async function appareil(theme, largeur, stockage = {}) {
  const ctx = await nav.newContext({ viewport: { width: largeur, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  await ctx.route('**/*', (r) => (['localhost', '127.0.0.1'].includes(new URL(r.request().url()).hostname) ? r.continue() : r.abort()))
  await ctx.addInitScript(
    ({ theme, stockage }) => {
      if (sessionStorage.getItem('pret')) return
      sessionStorage.setItem('pret', '1')
      localStorage.setItem('theme', theme)
      for (const [c, v] of Object.entries(stockage)) localStorage.setItem(`copie:${c}`, JSON.stringify(v))
    },
    { theme, stockage: { profil: 'eleve', pays: 'FR', classes: [{ lien: 'http://127.0.0.1:9/indisponible/', nom: '5e A', disponibles: ['5e A'], parcours: [parcours] }], ...stockage } },
  )
  const page = await ctx.newPage()
  page.on('pageerror', (e) => erreurs.push(e.message))
  await page.goto(base)
  await page.getByRole('button', { name: /^Relatifs en parties/ }).first().click()
  await pagePrete(page)
  return page
}
const texte = async (page) => (await page.locator('main').innerText()).replace(/\s+/g, ' ')
const cap = async (page, nom) => (await pagePrete(page), page.screenshot({ path: `${captures}/parties-${nom}.png`, fullPage: true }))
const seance = (page) => page.evaluate((id) => JSON.parse(localStorage.getItem(`copie:seance:${id}`)), id)
const caseDe = (page, nom) => page.getByRole('group', { name: 'Parties, dans l’ordre voulu' }).first().getByRole('button', { name: new RegExp(`^${nom}`) })
const entree = (page) => page.locator('main math-field').first().waitFor({ timeout: 20000 })

/** Répond à toute la séance commencée : `justes` premières questions justes, 0 ensuite */
async function repondre(page, justes) {
  await entree(page)
  const n = 2
  for (let i = 0; i < n; i++) {
    await entree(page)
    await pagePrete(page)
    const reponse = await page.evaluate(
      async ({ id, i }) => {
        const s = JSON.parse(localStorage.getItem(`copie:seance:${id}`))
        const [e, q] = (s.ordre?.[i] ?? `${s.etapes[0]}-${i}`).split('-').map(Number)
        const m = await import('/moteur/' + (await (await fetch('/moteur/manifest.json')).json()).entree)
        const ex = await m.preparerExercice({ ...s.contenu.etapes[e], alea: s.graines[e] }, 90 + e)
        return String(ex.interne.autoCorrection[q]?.valeur?.reponse?.value)
      },
      { id, i },
    )
    await page.locator('main math-field').first().evaluate((el, v) => {
      el.setValue(v)
      el.dispatchEvent(new Event('input', { bubbles: true }))
    }, i < justes ? reponse : '0,123')
    await page.getByRole('button', { name: 'Vérifier' }).click()
    await pagePrete(page)
    await page.getByRole('button', { name: i < n - 1 ? 'Question suivante' : 'Voir le bilan' }).click()
    await pagePrete(page)
  }
}

// THEME : une seule des deux apparences, pour jouer la suite en deux moitiés
for (const theme of process.env.THEME ? [process.env.THEME] : ['clair', 'sombre']) {
  const p = await appareil(theme, 390)
  let t = await texte(p)
  ok(t.includes('0 / 3') && t.includes('Après les 3 parties de la ceinture blanche'), `${theme} : trois parties à faire, ceinture jaune fermée et pourquoi`)
  ok((await caseDe(p, 'Enchaîner').isEnabled()) && (await caseDe(p, 'Soustraire').isEnabled()), `${theme} : toutes les parties sont ouvertes`)
  await cap(p, `1-debut-${theme}`)

  // La troisième d'abord, réussie
  await caseDe(p, 'Enchaîner').click()
  await entree(p)
  ok((await seance(p)).etapes.join() === '2', `${theme} : la séance ne porte que sur la partie touchée`)
  ok((await p.locator('header').first().innerText()).includes('Enchaîner'), `${theme} : la séance dit la partie`)
  await repondre(p, 2)
  t = await texte(p)
  ok(t.includes('Enchaîner : réussi') && t.includes('1 / 3') && !t.includes('On met en commun'), `${theme} : bilan de la partie, une sur trois, pause gardée pour la fin`)
  await cap(p, `2-bilan-partie-${theme}`)

  // Une autre, directement depuis le bilan : 1 sur 2, son seuil est à 50 %
  await caseDe(p, 'Soustraire').click()
  await repondre(p, 1)
  t = await texte(p)
  ok(t.includes('Soustraire : réussi') && t.includes('2 / 3'), `${theme} : réussie à 50 %, le seuil de cette partie`)

  // La dernière, manquée à 50 % (80 % attendus)
  await caseDe(p, 'Additionner').click()
  await repondre(p, 1)
  t = await texte(p)
  ok(t.includes('Additionner deux relatifs : pas encore réussi') && t.includes('Réussi dès 2 sur 2') && t.includes('À refaire') && t.includes('2 / 3'), `${theme} : partie manquée, à refaire`)
  await cap(p, `3-bilan-manque-${theme}`)
  await p.getByRole('button', { name: 'Revenir au parcours' }).click()
  await pagePrete(p)
  ok((await texte(p)).includes('Après les 3 parties'), `${theme} : la suivante reste fermée`)
  await cap(p, `4-parcours-${theme}`)

  // Une partie réussie touchée par mégarde : demandée, rien ne se lance
  await caseDe(p, 'Enchaîner').click()
  ok((await p.getByRole('dialog').innerText()).includes('déjà réussie et le restera'), `${theme} : refaire une partie réussie se confirme`)
  await p.getByRole('button', { name: 'Annuler' }).click()
  await pagePrete(p)

  // Refaite, réussie : ceinture obtenue
  await caseDe(p, 'Additionner').click()
  await repondre(p, 2)
  t = await texte(p)
  ok(t.includes('Ceinture blanche obtenue') && t.includes('On met en commun'), `${theme} : troisième partie réussie, ceinture obtenue, pause affichée`)
  ok(await p.getByRole('button', { name: 'Continuer : ceinture jaune' }).isVisible(), `${theme} : la suivante est ouverte`)
  await cap(p, `5-bilan-ceinture-${theme}`)
  await p.getByRole('button', { name: 'Revenir au parcours' }).click()
  await pagePrete(p)
  t = await texte(p)
  ok(t.includes('Obtenue') && !t.includes('Après les 3 parties'), `${theme} : parcours, ceinture pleine et la suivante ouverte`)
  await cap(p, `6-parcours-obtenue-${theme}`)

  // Commencée puis quittée après une réponse : une autre partie prévient avant d'effacer
  await caseDe(p, 'Enchaîner').click()
  await p.getByRole('button', { name: 'Refaire', exact: true }).click()
  await entree(p)
  await pagePrete(p)
  await p.locator('main math-field').first().evaluate((el) => (el.setValue('0'), el.dispatchEvent(new Event('input', { bubbles: true }))))
  await p.getByRole('button', { name: 'Vérifier' }).click()
  await pagePrete(p)
  await p.getByRole('button', { name: 'Quitter', exact: true }).click()
  await p.getByRole('button', { name: 'Reprendre plus tard' }).click()
  await pagePrete(p)
  await p.getByRole('button', { name: /^Relatifs en parties/ }).last().click()
  await pagePrete(p)
  ok((await texte(p)).includes('En cours'), `${theme} : la partie commencée se voit`)
  await caseDe(p, 'Soustraire').click()
  ok((await p.getByRole('dialog').innerText()).includes('ses réponses seront effacées'), `${theme} : une autre partie prévient avant d’effacer`)
  await p.getByRole('button', { name: 'Annuler' }).click()
  await pagePrete(p)

  await p.getByRole('button', { name: 'Revenir en arrière' }).click()
  await p.getByRole('tab', { name: 'Suivi' }).click()
  await pagePrete(p)
  await p.getByRole('tab', { name: 'Essais', exact: true }).click()
  await pagePrete(p)
  t = await texte(p)
  ok(t.includes('Ceinture blanche, Enchaîner : réussi') && t.includes('Ceinture blanche, Additionner deux relatifs : pas réussi'), `${theme} : le suivi nomme chaque partie`)
  await p.context().close()
}

// Petit téléphone, quatre parties, titres longs : rien ne déborde ni ne se coupe
parcours.paliers[0].parties = undefined
parcours.etapes.push(exo('cbc26', '5N2G', 'Encore'))
parcours.paliers = [{ titre: 'Les bases', nb: 4, parties: ['Identités remarquables', 'Distributivité', 'Additionner et soustraire', 'Proportionnalité'].map((titre) => ({ titre, nb: 1 })) }, { titre: 'Suite', nb: 1, acces: 'seuil' }]
const petit = await appareil('clair', 320)
ok(!(await petit.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), '320 px : aucun débordement')
ok(await petit.evaluate(() => [...document.querySelectorAll('.case')].every((c) => c.scrollWidth <= c.clientWidth + 1 && c.offsetHeight >= 44)), '320 px : quatre cases lisibles, rien de coupé')
await cap(petit, '7-petit')

console.log(erreurs.length ? `✘ erreurs JS : ${erreurs.join(' | ')}` : '✔ aucune erreur JS')
await nav.close()
if (echecs || erreurs.length) {
  console.log(`${echecs} ÉCHEC(S)`)
  process.exit(1)
}
