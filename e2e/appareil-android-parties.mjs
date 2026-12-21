// Ceintures en parties dans l'app installée sur un émulateur Android (APK de
// débogage) : les parties faites au doigt et au clavier de MathALÉA, dans le
// désordre, jusqu'à la ceinture suivante ; puis, si FICHIER est donné, ce
// parcours ouvert et sa première partie lancée (fiche de cours comprise).
//   [FICHIER=<parcours.json>] CAPTURES=captures node e2e/appareil-android-parties.mjs
import { mkdirSync, readFileSync } from 'node:fs'
import { _android as android } from 'playwright'

const PAQUET = 'fr.coopmaths.mathalea'
const captures = process.env.CAPTURES ?? 'captures'
mkdirSync(captures, { recursive: true })
let echecs = 0
const ok = (cond, msg) => (cond || echecs++, console.log(cond ? '✔' : '✘', msg))
const pause = (ms) => new Promise((r) => setTimeout(r, ms))
const [appareil] = await android.devices()
if (!appareil) throw new Error('aucun appareil adb')
let n = 0
const capture = async (nom) => (await pause(700), appareil.screenshot({ path: `${captures}/${String(++n).padStart(2, '0')}-${nom}.png` }))
const erreurs = []
async function lancer() {
  await appareil.shell(`am force-stop ${PAQUET}`)
  await appareil.shell(`am start -n ${PAQUET}/.MainActivity`)
  const page = await (await appareil.webView({ pkg: PAQUET }, { timeout: 60_000 })).page()
  page.setDefaultTimeout(30_000)
  page.on('pageerror', (e) => erreurs.push(e.message))
  await page.waitForLoadState('domcontentloaded')
  return page
}
const exo = (uuid, id, titre) => ({ uuid, id, titre, nbQuestions: 2 })
const relatifs = {
  id: 'relatifs-en-parties', version: 1, titre: 'Relatifs en parties', objectif: 'Additionner et soustraire des relatifs', niveau: '5e', theme: 'Nombres relatifs', difficulte: 1,
  presentation: 'une_question_par_page', correction: 'question', style: 'ceintures',
  etapes: [exo('cbc26', '5N2G', 'Additionner'), exo('36e2a', '5N2H', 'Enchaîner'), exo('b6982', '5N2I', 'Soustraire'), exo('cbc26', '5N2G', 'Encore')],
  paliers: [{ titre: 'Les bases', nb: 3, parties: [{ titre: 'Additionner', nb: 1 }, { titre: 'Enchaîner', nb: 1, seuil: 50 }, { titre: 'Soustraire', nb: 1 }] }, { titre: 'La suite', nb: 1, acces: 'seuil', seuil: 80 }],
}
const autre = process.env.FICHIER ? JSON.parse(readFileSync(process.env.FICHIER, 'utf8')).classes[0].parcours[0] : null
let page = await lancer()
await page.getByRole('button', { name: /France|Réglages|Mettre à jour Android/ }).first().waitFor({ timeout: 90_000 })
// État de départ : une classe déjà reçue
await page.evaluate(async (etat) => {
  const { invoke } = window.__TAURI_INTERNALS__
  const db = 'sqlite:parcours.db'
  await invoke('plugin:sql|load', { db })
  for (const [cle, v] of Object.entries(etat)) await invoke('plugin:sql|execute', { db, query: 'INSERT INTO copies (cle, valeur, maj) VALUES ($1, $2, $3) ON CONFLICT(cle) DO UPDATE SET valeur = $2, maj = $3', values: [cle, JSON.stringify(v), new Date().toISOString()] })
}, { profil: 'eleve', pays: 'FR', classes: [{ lien: 'http://127.0.0.1:9/indisponible/', nom: '5e A', disponibles: ['5e A'], parcours: [relatifs, ...(autre ? [autre] : [])] }] })
page = await lancer()

/** Vrai toucher au centre, l'élément amené à l'écran et immobile */
async function toucher(loc) {
  await loc.waitFor()
  await loc.scrollIntoViewIfNeeded()
  let b
  for (let i = 0; i < 40; i++) {
    const a = await loc.boundingBox()
    await pause(80)
    b = await loc.boundingBox()
    if (a && b && a.x === b.x && a.y === b.y) break
  }
  const point = { x: b.x + b.width / 2, y: b.y + b.height / 2 }
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await pause(350)
}
const caseDe = (nom) => page.getByRole('group', { name: 'Parties, dans l’ordre voulu' }).first().getByRole('button', { name: new RegExp(`^${nom}`) })
const texte = async () => (await page.locator('main').innerText()).replace(/\s+/g, ' ')
const seance = (id) => page.evaluate(async (cle) => {
  const [l] = await window.__TAURI_INTERNALS__.invoke('plugin:sql|select', { db: 'sqlite:parcours.db', query: 'SELECT valeur FROM copies WHERE cle = $1', values: [cle] })
  return JSON.parse(l.valeur)
}, `seance:${id}`)
async function taper(v) {
  for (const c of v) {
    const touches = page.locator('#mathalea-virtual-keyboard button:visible')
    const textes = await touches.evaluateAll((bs) => bs.map((b) => b.innerText.replace(/\s/g, '')))
    const i = textes.findIndex((t) => (c === '-' ? ['-', '−', '–', '\u2014'] : [c]).includes(t))
    if (i < 0) throw new Error(`touche ${c} absente`)
    await toucher(touches.nth(i))
  }
}
async function repondre(id, justes) {
  for (let i = 0; i < 2; i++) {
    const champ = page.locator('main math-field').first()
    await champ.waitFor({ timeout: 90_000 })
    await pause(700)
    const s = await seance(id)
    const [e, q] = (s.ordre?.[i] ?? `${s.etapes[0]}-${i}`).split('-').map(Number)
    const reponse = await page.evaluate(async ({ etape, graine, e, q }) => {
      const m = await import('/moteur/' + (await (await fetch('/moteur/manifest.json')).json()).entree)
      return String((await m.preparerExercice({ ...etape, alea: graine }, 90 + e)).interne.autoCorrection[q]?.valeur?.reponse?.value)
    }, { etape: s.contenu.etapes[e], graine: s.graines[e], e, q })
    await toucher(champ)
    await taper(i < justes ? reponse.replace(/\s|\{|\}/g, '') : '99')
    await toucher(page.getByRole('button', { name: 'Vérifier', exact: true }).last())
    await toucher(page.getByRole('button', { name: i ? 'Voir le bilan' : 'Question suivante' }))
  }
  await pause(1200)
}

await toucher(page.getByRole('button', { name: /^\s*Relatifs en parties/ }).first())
await caseDe('Additionner').waitFor()
ok((await texte()).includes('0 / 3'), 'trois parties à faire')
await capture('parties-debut')
await toucher(caseDe('Soustraire'))
await repondre(relatifs.id, 2)
let t = await texte()
ok(t.includes('Soustraire : réussi') && t.includes('1 / 3'), 'Soustraire faite en premier : une partie sur trois')
await capture('parties-bilan')
await toucher(caseDe('Enchaîner'))
await repondre(relatifs.id, 1)
ok((await texte()).includes('2 / 3'), 'Enchaîner réussie à 50 %, son seuil')
await toucher(caseDe('Additionner'))
await repondre(relatifs.id, 1)
ok((await texte()).includes('À refaire'), 'Additionner manquée : à refaire')
// L'app tuée puis relancée : les parties réussies restent
page = await lancer()
// Elle rouvre sur la page du parcours
await caseDe('Additionner').waitFor()
ok((await texte()).includes('2 / 3'), 'app fermée puis rouverte : les deux parties réussies sont gardées')
await toucher(caseDe('Additionner'))
await repondre(relatifs.id, 2)
t = await texte()
ok(t.includes('Ceinture blanche obtenue') && (await page.getByRole('button', { name: 'Continuer : ceinture jaune' }).isVisible()), 'ceinture blanche obtenue, la jaune s’ouvre')
await capture('parties-ceinture')
if (autre) {
  page = await lancer()
  // L'app rouvre sur la dernière page vue : retour à l'accueil
  await toucher(page.getByRole('button', { name: 'Revenir en arrière' }))
  await toucher(page.getByRole('button', { name: new RegExp(`^\\s*${autre.titre}`) }).first())
  await caseDe(autre.paliers[0].parties[0].titre).waitFor()
  await capture('autre-parcours')
  await toucher(caseDe(autre.paliers[0].parties.at(-1).titre))
  await page.getByRole('button', { name: 'Commencer les exercices' }).waitFor()
  await capture('autre-fiche')
  await toucher(page.getByRole('button', { name: 'Commencer les exercices' }))
  await page.locator('main .contenu-mathalea').first().waitFor({ timeout: 90_000 })
  await capture('autre-question')
  ok(true, `« ${autre.titre} » : ses parties, sa fiche et ses questions s’ouvrent`)
}
ok(erreurs.length === 0, `aucune erreur JavaScript ${erreurs.join(' | ')}`)
await appareil.close()
console.log(echecs ? `${echecs} ÉCHEC(S)` : 'TOUT VERT')
process.exit(echecs ? 1 : 0)
