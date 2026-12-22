// Chaque exercice des parcours livrés (Explorer, démonstration) préparé par le
// moteur dans la vraie WebView d'un simulateur iPhone, avec ses réglages, comme
// e2e/catalogue-moteur.mjs dans Chromium : préparé sans erreur, bon nombre de
// questions, toutes interactives, énoncé présent. Sert surtout aux vieux iOS,
// dont Safari ne connaît pas tout (lookbehind avant 16.4).
//   APP=<.app> APPAREIL=<udid> DEPOT=<racine du dépôt> node appareil-ios-catalogue.mjs
import { readFileSync, readdirSync } from 'node:fs'
import { remote } from 'webdriverio'

const depot = process.env.DEPOT ?? '.'
const SUISSES = ['9e', '10e', '11e', 'Préqualifiant', '1re Collège', '2e Collège', '3e Collège', '4e Collège']
const parcours = [...readdirSync(`${depot}/explorer`).filter((f) => f.endsWith('.json')).map((f) => `explorer/${f}`), 'static/demo/parcours-demonstration.json'].flatMap((chemin) => {
  const d = JSON.parse(readFileSync(`${depot}/${chemin}`, 'utf8'))
  return [...d.classes.flatMap((c) => c.parcours), ...(d.bibliotheque?.parcours ?? [])]
})
const nav = await remote({
  hostname: '127.0.0.1', port: 4723, logLevel: 'warn', connectionRetryTimeout: 900_000,
  capabilities: {
    platformName: 'iOS', 'appium:automationName': 'XCUITest', 'appium:udid': process.env.APPAREIL, 'appium:app': process.env.APP,
    'appium:bundleId': 'fr.coopmaths.mathalea', 'appium:noReset': true, 'appium:wdaLaunchTimeout': 600_000, 'appium:newCommandTimeout': 600,
  },
})
await nav.setTimeout({ script: 240_000 })
for (let i = 0; ; i++) {
  const w = (await nav.getContexts()).map((c) => String(c.id ?? c)).find((c) => c.startsWith('WEBVIEW'))
  if (w) { await nav.switchContext(w); break }
  if (i > 60) throw new Error('WebView introuvable')
  await new Promise((r) => setTimeout(r, 2000))
}
console.log(`WebView : ${await nav.execute(() => navigator.userAgent)}`)
console.log(`Ce que ce Safari connaît : ${JSON.stringify(await nav.execute(() => {
  let lookbehind = true
  try { new RegExp('(?<=a)b') } catch { lookbehind = false }
  return { lookbehind, colorMix: CSS.supports('color', 'color-mix(in srgb, red, blue)'), couches: 'CSSLayerBlockRule' in window }
}))}`)
const pret = await nav.executeAsync((fini) => {
  ;(async () => {
    const man = await (await fetch('/moteur/manifest.json')).json()
    const m = await import('/moteur/' + man.entree)
    await m.initialiser()
    window.__moteur = m
    return 'ok'
  })().then(fini, (e) => fini('erreur : ' + (e?.stack ?? e)))
})
console.log(`moteur : ${pret}`)
let essais = 0
const defauts = new Map()
if (pret === 'ok')
  for (const p of parcours) {
    const res = await nav.executeAsync((etapes, langue, fini) => {
      ;(async () => {
        const m = window.__moteur
        m.definirLangue(langue)
        const s = []
        for (const [i, e] of etapes.entries())
          for (const alea of ['a1', 'b2', 'c3'])
            try {
              const ex = await m.preparerExercice({ uuid: e.uuid, id: e.id, nbQuestions: e.nbQuestions, sup: e.sup, sup2: e.sup2, sup3: e.sup3, sup4: e.sup4, sup5: e.sup5, alea }, i)
              const q = ex.questions
              s.push(q.length === e.nbQuestions && q.every((x) => x.interactive && x.enonce?.trim()) ? '' : `${q.length} questions, ${q.filter((x) => x.interactive).length} interactives`)
            } catch (err) { s.push(String(err?.message ?? err).slice(0, 200)) }
        return s
      })().then(fini, (e) => fini([String(e)]))
    }, p.etapes, SUISSES.includes(p.niveau) ? 'fr-CH' : 'fr-FR')
    essais += res.length
    res.forEach((r, k) => { if (r) defauts.set(`${p.etapes[Math.floor(k / 3)]?.id ?? '?'} : ${r}`, (defauts.get(`${p.etapes[Math.floor(k / 3)]?.id ?? '?'} : ${r}`) ?? 0) + 1) })
  }
for (const [d, n] of defauts) console.log(`✘ ${d} (${n} fois)`)
console.log(`${parcours.length} parcours, ${essais} préparations, ${defauts.size} défaut(s)`)
await nav.deleteSession()
process.exit(pret === 'ok' && essais > 0 && !defauts.size ? 0 : 1)
