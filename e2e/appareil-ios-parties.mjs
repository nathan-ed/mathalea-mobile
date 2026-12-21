// Ceintures en parties dans l'app installée sur un simulateur iPhone (build de
// débogage), pilotée par Appium comme e2e/appareil-ios.mjs : parties faites
// dans le désordre au clavier de MathALÉA, app tuée puis relancée, ceinture
// suivante ouverte ; puis, si FICHIER est donné, ce parcours ouvert.
//   APP=<.app> APPAREIL=<udid> [FICHIER=<parcours.json>] CAPTURES=captures node appareil-ios-parties.mjs
import { mkdirSync, readFileSync, writeSync } from 'node:fs'
import { remote } from 'webdriverio'

const PAQUET = 'fr.coopmaths.mathalea'
const captures = process.env.CAPTURES ?? 'captures'
mkdirSync(captures, { recursive: true })
let echecs = 0
const ok = (cond, msg) => (cond || echecs++, writeSync(1, `${cond ? '✔' : '✘'} ${msg}\n`))
process.on('unhandledRejection', (e) => (writeSync(1, `✘ arrêt : ${e?.stack ?? e}\n`), process.exit(1)))
const pause = (ms) => new Promise((r) => setTimeout(r, ms))
const nav = await remote({
  hostname: '127.0.0.1', port: 4723, logLevel: 'warn', connectionRetryTimeout: 900_000,
  capabilities: {
    platformName: 'iOS', 'appium:automationName': 'XCUITest', 'appium:udid': process.env.APPAREIL, 'appium:app': process.env.APP, 'appium:bundleId': PAQUET,
    'appium:fullReset': false, 'appium:noReset': false, 'appium:wdaLaunchTimeout': 600_000, 'appium:newCommandTimeout': 600, 'appium:webviewConnectTimeout': 60_000,
  },
})
await nav.setTimeout({ script: 90_000 })
let n = 0
const capture = async (nom) => (await pause(700), nav.saveScreenshot(`${captures}/${String(++n).padStart(2, '0')}-${nom}.png`))
async function webview() {
  for (let i = 0; i < 60; i++) {
    const w = (await nav.getContexts()).map((c) => String(c.id ?? c)).find((c) => c.startsWith('WEBVIEW'))
    if (w) return nav.switchContext(w)
    await pause(1500)
  }
  throw new Error('WebView introuvable')
}
async function relancer() {
  await nav.switchContext('NATIVE_APP')
  await nav.execute('mobile: terminateApp', { bundleId: PAQUET })
  await nav.execute('mobile: activateApp', { bundleId: PAQUET })
  await pause(4000)
  await webview()
}
/** Premier bouton affiché dont le texte (ou l'étiquette) commence par `debut` */
async function bouton(debut, ms = 60_000) {
  const x = `//button[starts-with(normalize-space(.), ${JSON.stringify(debut)}) or starts-with(@aria-label, ${JSON.stringify(debut)})]`
  for (const fin = Date.now() + ms; Date.now() < fin; await pause(400)) for (const el of await nav.$$(x)) if (await el.isDisplayed().catch(() => false)) return el
  throw new Error(`bouton « ${debut} » introuvable : ${(await texte()).slice(0, 300)}`)
}
/** Vrai toucher du doigt (XCUITest) au centre de l'élément. Le clic d'Appium est
 * simulé en JavaScript : sous iOS 27, il n'ouvrait pas le clavier de MathALÉA. */
async function toucherNatif(el) {
  const centre = () =>
    nav.execute((e) => {
      const r = e.getBoundingClientRect()
      return [r.x + r.width / 2, r.y + r.height / 2]
    }, el)
  let point = await centre()
  for (let i = 0; i < 30; i++) {
    await pause(100)
    const suivant = await centre()
    const immobile = suivant[0] === point[0] && suivant[1] === point[1]
    point = suivant
    if (immobile) break
  }
  const page = await nav.getContext()
  await nav.switchContext('NATIVE_APP')
  await nav.execute('mobile: tap', { x: point[0], y: point[1] })
  await nav.switchContext(String(page.id ?? page))
}
async function toucher(el) {
  el = await el
  await el.scrollIntoView({ block: 'center' }).catch(() => {})
  await toucherNatif(el)
  await pause(500)
}
const texte = () => nav.execute(() => (document.querySelector('main') ?? document.body).innerText.replace(/\s+/g, ' '))
const attendreTexte = async (t, ms = 30_000) => {
  for (const fin = Date.now() + ms; Date.now() < fin; await pause(300)) if ((await texte()).includes(t)) return true
  return false
}
const exo = (uuid, id, titre) => ({ uuid, id, titre, nbQuestions: 2 })
const relatifs = {
  id: 'relatifs-en-parties', version: 1, titre: 'Relatifs en parties', objectif: 'Additionner et soustraire des relatifs', niveau: '5e', theme: 'Nombres relatifs', difficulte: 1,
  presentation: 'une_question_par_page', correction: 'question', style: 'ceintures',
  etapes: [exo('cbc26', '5N2G', 'Additionner'), exo('36e2a', '5N2H', 'Enchaîner'), exo('b6982', '5N2I', 'Soustraire'), exo('cbc26', '5N2G', 'Encore')],
  paliers: [{ titre: 'Les bases', nb: 3, parties: [{ titre: 'Additionner', nb: 1 }, { titre: 'Enchaîner', nb: 1, seuil: 50 }, { titre: 'Soustraire', nb: 1 }] }, { titre: 'La suite', nb: 1, acces: 'seuil', seuil: 80 }],
}
const autre = process.env.FICHIER ? JSON.parse(readFileSync(process.env.FICHIER, 'utf8')).classes[0].parcours[0] : null
await webview()
writeSync(1, `WebView : ${await nav.execute(() => navigator.userAgent)}\n`)
await bouton('France', 120_000)
// État de départ : une classe déjà reçue
const pose = await nav.executeAsync((etat, fini) => {
  ;(async () => {
    const { invoke } = window.__TAURI_INTERNALS__
    const db = 'sqlite:parcours.db'
    await invoke('plugin:sql|load', { db })
    for (const [cle, v] of Object.entries(etat)) await invoke('plugin:sql|execute', { db, query: 'INSERT INTO copies (cle, valeur, maj) VALUES ($1, $2, $3) ON CONFLICT(cle) DO UPDATE SET valeur = $2, maj = $3', values: [cle, JSON.stringify(v), new Date().toISOString()] })
  })().then(() => fini('ok'), (e) => fini(String(e)))
}, { profil: 'eleve', pays: 'FR', classes: [{ lien: 'http://127.0.0.1:9/indisponible/', nom: '5e A', disponibles: ['5e A'], parcours: [relatifs, ...(autre ? [autre] : [])] }] })
if (pose !== 'ok') throw new Error(pose)
await relancer()

async function repondre(id, justes) {
  for (let i = 0; i < 2; i++) {
    const champ = await nav.$('main math-field')
    await champ.waitForDisplayed({ timeout: 90_000 })
    await pause(900)
    const reponse = await nav.executeAsync((cle, i, fini) => {
      ;(async () => {
        const [l] = await window.__TAURI_INTERNALS__.invoke('plugin:sql|select', { db: 'sqlite:parcours.db', query: 'SELECT valeur FROM copies WHERE cle = $1', values: [cle] })
        const s = JSON.parse(l.valeur)
        const [e, q] = (s.ordre?.[i] ?? `${s.etapes[0]}-${i}`).split('-').map(Number)
        const m = await import('/moteur/' + (await (await fetch('/moteur/manifest.json')).json()).entree)
        return String((await m.preparerExercice({ ...s.contenu.etapes[e], alea: s.graines[e] }, 90 + e)).interne.autoCorrection[q]?.valeur?.reponse?.value)
      })().then(fini, (e) => fini('erreur ' + e))
    }, `seance:${id}`, i)
    if (reponse.startsWith('erreur')) throw new Error(reponse)
    await toucher(champ)
    await pause(600)
    for (const c of i < justes ? reponse.replace(/\s|\{|\}/g, '') : '99') {
      const k = await nav.execute((v) => [...document.querySelectorAll('#mathalea-virtual-keyboard button')].findIndex((b) => b.offsetParent && v.includes(b.innerText.replace(/\s/g, ''))), c === '-' ? ['-', '−', '–', '\u2014'] : [c])
      if (k < 0) throw new Error(`touche ${c} absente du clavier de MathALÉA`)
      await toucherNatif((await nav.$$('#mathalea-virtual-keyboard button'))[k])
      await pause(150)
    }
    await toucher(bouton('Vérifier'))
    await toucher(bouton(i ? 'Voir le bilan' : 'Question suivante'))
  }
  await pause(1200)
}
await toucher(bouton('Relatifs en parties'))
ok(await attendreTexte('0 / 3'), 'trois parties à faire')
await capture('parties-debut')
await toucher(bouton('Soustraire'))
await repondre(relatifs.id, 2)
ok((await attendreTexte('Soustraire : réussi')) && (await texte()).includes('1 / 3'), 'Soustraire faite en premier : une partie sur trois')
await capture('parties-bilan')
await toucher(bouton('Enchaîner'))
await repondre(relatifs.id, 1)
ok(await attendreTexte('2 / 3'), 'Enchaîner réussie à 50 %, son seuil')
await toucher(bouton('Additionner'))
await repondre(relatifs.id, 1)
ok(await attendreTexte('À refaire'), 'Additionner manquée : à refaire')
await relancer()
ok(await attendreTexte('2 / 3', 60_000), 'app fermée puis rouverte : les deux parties réussies sont gardées')
await capture('parties-relancee')
await toucher(bouton('Additionner'))
await repondre(relatifs.id, 2)
ok((await attendreTexte('Ceinture blanche obtenue')) && !!(await bouton('Continuer : ceinture jaune')), 'ceinture blanche obtenue, la jaune s’ouvre')
await capture('parties-ceinture')
if (autre) {
  await relancer()
  await toucher(bouton('Revenir en arrière'))
  await toucher(bouton(autre.titre))
  await bouton(autre.paliers[0].parties[0].titre)
  await capture('autre-parcours')
  await toucher(bouton(autre.paliers[0].parties.at(-1).titre))
  await toucher(bouton('Commencer les exercices'))
  await (await nav.$('main .contenu-mathalea')).waitForDisplayed({ timeout: 90_000 })
  await capture('autre-question')
  ok(true, `« ${autre.titre} » : ses parties, sa fiche et ses questions s’ouvrent`)
}
await nav.deleteSession()
writeSync(1, echecs ? `${echecs} ÉCHEC(S)\n` : 'TOUT VERT\n')
process.exit(echecs ? 1 : 0)
