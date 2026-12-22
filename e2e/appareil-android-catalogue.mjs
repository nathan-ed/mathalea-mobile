// Chaque exercice des parcours livrés (Explorer, démonstration) préparé par le
// moteur dans la vraie WebView d'un émulateur Android, comme
// e2e/appareil-ios-catalogue.mjs sur iPhone : préparé sans erreur, bon nombre
// de questions, toutes interactives, énoncé présent, sous trois graines.
//   DEPOT=<racine du dépôt> node e2e/appareil-android-catalogue.mjs
import { readFileSync, readdirSync } from 'node:fs'
import { _android as android } from 'playwright'

const PAQUET = 'fr.coopmaths.mathalea'
const depot = process.env.DEPOT ?? '.'
const SUISSES = ['9e', '10e', '11e', 'Préqualifiant', '1re Collège', '2e Collège', '3e Collège', '4e Collège']
const parcours = [...readdirSync(`${depot}/explorer`).filter((f) => f.endsWith('.json')).map((f) => `explorer/${f}`), 'static/demo/parcours-demonstration.json'].flatMap((chemin) => {
  const d = JSON.parse(readFileSync(`${depot}/${chemin}`, 'utf8'))
  return [...d.classes.flatMap((c) => c.parcours), ...(d.bibliotheque?.parcours ?? [])]
})
const [appareil] = await android.devices()
if (!appareil) throw new Error('aucun appareil adb')
await appareil.shell(`am force-stop ${PAQUET}`)
await appareil.shell(`am start -n ${PAQUET}/.MainActivity`)
const page = await (await appareil.webView({ pkg: PAQUET }, { timeout: 60_000 })).page()
await page.waitForLoadState('domcontentloaded')
console.log(`WebView : ${await page.evaluate(() => navigator.userAgent)}`)
await page.evaluate(async () => {
  const m = await import('/moteur/' + (await (await fetch('/moteur/manifest.json')).json()).entree)
  await m.initialiser()
  window.__moteur = m
})
let essais = 0
const defauts = new Map()
for (const p of parcours) {
  const res = await page.evaluate(async ({ etapes, langue }) => {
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
  }, { etapes: p.etapes, langue: SUISSES.includes(p.niveau) ? 'fr-CH' : 'fr-FR' })
  essais += res.length
  res.forEach((r, k) => {
    if (!r) return
    const cle = `${p.etapes[Math.floor(k / 3)].id} : ${r}`
    defauts.set(cle, (defauts.get(cle) ?? 0) + 1)
  })
}
for (const [d, n] of defauts) console.log(`✘ ${d} (${n} fois)`)
console.log(`${parcours.length} parcours, ${essais} préparations, ${defauts.size} défaut(s)`)
await appareil.close()
console.log(essais > 0 && !defauts.size ? 'TOUT VERT' : 'ÉCHEC')
process.exit(essais > 0 && !defauts.size ? 0 : 1)
