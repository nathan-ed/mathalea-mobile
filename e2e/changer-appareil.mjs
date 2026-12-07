// Changement de téléphone, comme un élève (pnpm dev seulement). Sur l'ancien
// téléphone : un parcours terminé au clavier, un autre commencé puis laissé
// (« Reprendre plus tard »), puis « Exporter une sauvegarde ». Sur un
// téléphone neuf : « Récupérer mes données » dès le premier écran, aperçu,
// puis la séance en cours reprend à la bonne question et se termine ;
// suivi et parcours terminés retrouvés. Fichier invalide : rien ne change.
// Enfin, l'ancien téléphone fusionne la sauvegarde du nouveau (deux appareils
// pour un même élève) : rien de perdu, la séance terminée ailleurs compte.
//   CAPTURES=<dossier> node e2e/changer-appareil.mjs
// Autre serveur que celui de pnpm dev : BASE=http://localhost:1431/.
import { chromium } from 'playwright'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pagePrete, SANS_BRIDAGE } from './attente.mjs'

const base = process.env.BASE ?? 'http://localhost:1420/'
const captures = process.env.CAPTURES ?? '.'
const dossier = mkdtempSync(join(tmpdir(), 'changer-appareil-'))
let echecs = 0
const erreurs = []
const ok = (cond, msg) => {
  if (!cond) echecs++
  console.log(cond ? '✔' : '✘', msg)
}

const parcours = (id, titre, uuid, exo, objectif, nbQuestions) => ({
  id,
  version: 1,
  titre,
  objectif: '',
  niveau: '5e',
  theme: 'Nombres relatifs',
  difficulte: 1,
  icone: 'bx-math',
  presentation: 'une_question_par_page',
  correction: 'question',
  melanger: true,
  etapes: [{ uuid, id: exo, titre: `${exo} - ${objectif}`, nbQuestions, objectifs: [objectif] }],
})
const additions = parcours('ca-additions', 'Additions de relatifs', 'cbc26', '5N2G', 'Additionner des relatifs', 2)
const soustractions = parcours('ca-soustractions', 'Soustractions de relatifs', '36e2a', '5N2H', 'Soustraire des relatifs', 3)

const nav = await chromium.launch({ executablePath: '/usr/bin/chromium', args: SANS_BRIDAGE })
async function telephone(nom, avant, sombre = false) {
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, acceptDownloads: true, colorScheme: sombre ? 'dark' : 'light' })
  // Thème du contexte choisi dans l'app (clair par défaut depuis le 7 décembre 2026)
  await ctx.addInitScript(() => matchMedia('(prefers-color-scheme: dark)').matches && localStorage.setItem('theme', 'sombre'))
  await ctx.route('**/*', (r) => (['localhost', '127.0.0.1'].includes(new URL(r.request().url()).hostname) ? r.continue() : r.abort()))
  if (avant) await ctx.addInitScript(avant[0], avant[1])
  const page = await ctx.newPage()
  page.on('pageerror', (e) => erreurs.push(`${nom} : ${e.message}`))
  await page.goto(base)
  return page
}
const texte = async (p, sel = 'main') => (await p.locator(sel).first().innerText()).replace(/\s+/g, ' ')

/** Réponse attendue par MathALÉA pour la question affichée (rang dans l'ordre mélangé) */
const reponseAttendue = (page, id, rang) =>
  page.evaluate(
    async ({ id, rang }) => {
      const s = JSON.parse(localStorage.getItem(`copie:seance:${id}`))
      const [e, q] = s.ordre[rang].split('-').map(Number)
      const man = await (await fetch('/moteur/manifest.json')).json()
      const m = await import('/moteur/' + man.entree)
      const ex = await m.preparerExercice({ ...s.contenu.etapes[e], alea: s.graines[e] }, 90 + e)
      return String(ex.interne.autoCorrection[q]?.valeur?.reponse?.value)
    },
    { id, rang },
  )

async function saisir(page, latex) {
  await page
    .waitForFunction(() => document.querySelectorAll('main math-field').length === 1 && !!document.querySelector('main math-field[data-listener-added]'), null, { timeout: 15_000 })
    .catch(() => {})
  for (let essai = 0; essai < 20; essai++) {
    const pris = await page
      .locator('main math-field')
      .last()
      .evaluate((el, v) => {
        el.setValue(v)
        el.dispatchEvent(new Event('input', { bubbles: true }))
        return el.value === v
      }, latex)
      .catch(() => false)
    if (pris && (await pagePrete(page), await page.locator('main math-field').last().evaluate((el, v) => el.value === v, latex).catch(() => false))) return
    await pagePrete(page)
  }
  throw new Error(`saisie impossible : ${latex}`)
}

/** Répond aux questions de `debut` à `fin` (exclue) d'une séance de `total` questions */
async function repondre(page, id, debut, fin, total, faux = []) {
  await page.locator('main math-field').first().waitFor({ timeout: 60_000 })
  await pagePrete(page)
  for (let rang = debut; rang < fin; rang++) {
    await page.getByText(`Question ${rang + 1} sur ${total}`).waitFor({ timeout: 30_000 })
    await saisir(page, faux.includes(rang) ? '999' : await reponseAttendue(page, id, rang))
    await page.getByRole('button', { name: 'Vérifier' }).click()
    await pagePrete(page)
    if (rang < total - 1) {
      const btn = page.getByRole('button', { name: 'Question suivante' })
      for (let essai = 0; essai < 20 && !(await page.getByText(`Question ${rang + 2} sur ${total}`).isVisible().catch(() => false)); essai++) {
        if (await btn.isVisible().catch(() => false)) await btn.click().catch(() => {})
        await pagePrete(page)
      }
    } else await page.getByRole('button', { name: 'Voir le bilan' }).click()
  }
}

async function ouvrir(page, p) {
  await page.getByRole('tab', { name: 'Explorer' }).click({ timeout: 60_000 })
  await page.getByText('5e').first().click().catch(() => {})
  await page.getByRole('button', { name: new RegExp(`^${p.titre}`) }).first().click({ timeout: 30_000 })
}

// ---------- Ancien téléphone ----------
const a = await telephone('ancien', [
  (explorer) => {
    if (sessionStorage.getItem('pret')) return
    sessionStorage.setItem('pret', '1')
    localStorage.setItem('copie:profil', JSON.stringify('eleve'))
    localStorage.setItem('copie:pays', JSON.stringify('FR'))
    localStorage.setItem('copie:explorer', JSON.stringify(explorer))
  },
  [additions, soustractions],
])
await ouvrir(a, additions)
await a.getByRole('button', { name: 'Commencer' }).click()
await repondre(a, additions.id, 0, 2, 2, [1])
await a.getByText('1 / 2').first().waitFor({ timeout: 30_000 })
ok(true, 'ancien téléphone : additions terminées (1 / 2)')
await a.getByRole('button', { name: 'Retour à l’accueil' }).click()
await pagePrete(a)
// Soustractions : deux questions sur trois, puis « Reprendre plus tard »
await ouvrir(a, soustractions)
await a.getByRole('button', { name: 'Commencer' }).click()
await repondre(a, soustractions.id, 0, 2, 3)
await a.getByText('Question 3 sur 3').waitFor()
const ordreAncien = await a.evaluate((id) => JSON.parse(localStorage.getItem(`copie:seance:${id}`)).ordre, soustractions.id)
await a.getByRole('button', { name: 'Quitter', exact: true }).click()
await a.getByRole('button', { name: 'Reprendre plus tard' }).click()
await pagePrete(a)
for (let i = 0; i < 5 && !(await a.getByRole('button', { name: 'Réglages' }).isVisible().catch(() => false)); i++) {
  await a.getByRole('button', { name: 'Revenir en arrière' }).first().click().catch(() => {})
  await pagePrete(a)
}
await a.getByRole('button', { name: 'Réglages' }).click()
ok((await texte(a)).includes('Pour changer d’appareil : exporter une sauvegarde'), 'réglages : la marche à suivre pour changer d’appareil')
await a.getByRole('heading', { name: 'Sauvegarde' }).scrollIntoViewIfNeeded()
await a.screenshot({ path: `${captures}/changer-1-reglages.png` })
const [dl] = await Promise.all([a.waitForEvent('download'), a.getByRole('button', { name: 'Exporter une sauvegarde' }).click()])
const fichier = join(dossier, dl.suggestedFilename())
await dl.saveAs(fichier)
ok(/^sauvegarde-mathalea-\d{4}-\d{2}-\d{2}\.json$/.test(dl.suggestedFilename()), `sauvegarde exportée (${dl.suggestedFilename()})`)
ok((await a.getByRole('status').first().innerText()).includes('enregistré'), 'export : confirmation affichée')

// ---------- Téléphone neuf : fichier invalide d'abord ----------
const b = await telephone('neuf')
await b.getByRole('button', { name: /France/ }).waitFor({ timeout: 60_000 })
ok(await b.getByRole('button', { name: /Récupérer mes données/ }).isVisible(), 'premier lancement : « Récupérer mes données » proposé')
await b.screenshot({ path: `${captures}/changer-2-premier-lancement.png` })
const faux = join(dossier, 'pas-une-sauvegarde.json')
writeFileSync(faux, JSON.stringify({ format: 'parcours-mathalea/1' }))
let [choix] = await Promise.all([b.waitForEvent('filechooser'), b.getByRole('button', { name: /Récupérer mes données/ }).click()])
await choix.setFiles(faux)
await b.getByRole('alert').waitFor()
ok((await b.getByRole('alert').innerText()).includes('n’est pas une sauvegarde MathALÉA') && (await b.getByRole('button', { name: /France/ }).isVisible()), 'fichier invalide : message, on reste au premier écran')
const abime = join(dossier, 'abimee.json')
writeFileSync(abime, JSON.stringify({ format: 'sauvegarde-mathalea/1', creeeLe: '2026-10-27T10:00:00Z', donnees: { profil: 'eleve', 'seance:x': { contenu: 1 } } }))
;[choix] = await Promise.all([b.waitForEvent('filechooser'), b.getByRole('button', { name: /Récupérer mes données/ }).click()])
await choix.setFiles(abime)
await pagePrete(b)
ok((await b.getByRole('alert').innerText()).includes('Sauvegarde endommagée') && !(await b.getByRole('dialog').count()), 'sauvegarde endommagée : refusée avant tout aperçu')
// Vraie sauvegarde : aperçu, puis Annuler, puis Récupérer
;[choix] = await Promise.all([b.waitForEvent('filechooser'), b.getByRole('button', { name: /Récupérer mes données/ }).click()])
await choix.setFiles(fichier)
await b.getByText('Récupérer ces données ?').waitFor()
const apercu = await texte(b, '[role=dialog]')
ok(/Sauvegarde du .* : 1 essai terminé, 1 essai en cours\./.test(apercu) && !apercu.includes('0 dossier') && !apercu.includes('remplacé'), `aperçu : passages et séance en cours, rien à remplacer (${apercu})`)
ok(!(await b.getByRole('alert').count()), 'aperçu : ancien message d’erreur effacé')
await b.screenshot({ path: `${captures}/changer-3-apercu.png` })
await b.getByRole('button', { name: 'Annuler', exact: true }).click()
ok(await b.getByRole('button', { name: /France/ }).isVisible(), 'annuler : rien ne change')
;[choix] = await Promise.all([b.waitForEvent('filechooser'), b.getByRole('button', { name: /Récupérer mes données/ }).click()])
await choix.setFiles(fichier)
await b.getByRole('button', { name: 'Récupérer', exact: true }).click()
await b.getByRole('tab', { name: 'Mes parcours' }).waitFor({ timeout: 60_000 })
ok(true, 'récupéré : l’accueil de l’élève s’ouvre')

// La séance en cours reprend où elle en était, avec les mêmes questions
await ouvrir(b, soustractions)
// Page du parcours en cours : « Continuer » rouvre sa séance
await b.getByRole('button', { name: 'Continuer', exact: true }).click({ timeout: 30_000 })
await b.getByText('Question 3 sur 3').waitFor({ timeout: 60_000 })
// Le score n'est plus affiché pendant la séance (score au bilan) : réponses lues dans la séance enregistrée
const faites = await b.evaluate((id) => new Set((JSON.parse(localStorage.getItem(`copie:seance:${id}`))?.essais ?? []).map((e) => `${e.etape}-${e.question}`)).size, soustractions.id)
ok(faites === 2, `soustractions : la séance reprend à la question 3, deux réponses déjà faites (${faites})`)
await b.screenshot({ path: `${captures}/changer-4-reprise.png` })
const ordreNeuf = await b.evaluate((id) => JSON.parse(localStorage.getItem(`copie:seance:${id}`)).ordre, soustractions.id)
ok(JSON.stringify(ordreNeuf) === JSON.stringify(ordreAncien), 'mêmes questions dans le même ordre que sur l’ancien téléphone')
await repondre(b, soustractions.id, 2, 3, 3)
await b.getByText('3 / 3').first().waitFor({ timeout: 30_000 })
ok(true, 'séance terminée sur le nouveau téléphone (3 / 3)')
await b.getByRole('button', { name: 'Retour à l’accueil' }).click()
await pagePrete(b)
// Parcours terminé sur l'ancien téléphone : retrouvé
await ouvrir(b, additions)
ok((await texte(b)).includes('50 %') || (await texte(b)).includes('1 / 2'), `additions : résultat de l’ancien téléphone retrouvé (${(await texte(b)).slice(0, 160)})`)
for (let i = 0; i < 5 && !(await b.getByRole('tab', { name: 'Suivi' }).isVisible().catch(() => false)); i++) {
  await b.getByRole('button', { name: 'Revenir en arrière' }).first().click().catch(() => {})
  await pagePrete(b)
}
await b.getByRole('tab', { name: 'Suivi' }).click()
await pagePrete(b)
const suivi = await texte(b)
ok(suivi.includes('Additions de relatifs') && suivi.includes('Soustractions de relatifs'), 'suivi : les deux parcours')
await b.screenshot({ path: `${captures}/changer-5-suivi.png` })

// ---------- Deux appareils : l'ancien téléphone fusionne la sauvegarde du nouveau ----------
// Sur l'ancien, les soustractions sont encore en cours ; le nouveau les a terminées.
for (let i = 0; i < 5 && !(await b.getByRole('button', { name: 'Réglages' }).isVisible().catch(() => false)); i++) {
  await b.getByRole('button', { name: 'Revenir en arrière' }).first().click().catch(() => {})
  await pagePrete(b)
}
await b.getByRole('button', { name: 'Réglages' }).click()
const [dlNeuf] = await Promise.all([b.waitForEvent('download'), b.getByRole('button', { name: 'Exporter une sauvegarde' }).click()])
const fichierNeuf = join(dossier, `neuf-${dlNeuf.suggestedFilename()}`)
await dlNeuf.saveAs(fichierNeuf)
await a.locator('input[type=file]').setInputFiles(fichierNeuf)
await a.getByText('Ajouter cette sauvegarde à cet appareil ?').waitFor()
const apercuFusion = await texte(a, '[role=dialog]')
ok(apercuFusion.includes('1 essai terminé de l’autre appareil s’ajoute'), `fusion : aperçu de ce qui s'ajoute (${apercuFusion.slice(0, 200)})`)
await a.screenshot({ path: `${captures}/changer-6-fusion.png` })
await a.getByRole('button', { name: 'Fusionner', exact: true }).click()
await a.getByRole('tab', { name: 'Suivi' }).waitFor({ timeout: 30_000 })
await ouvrir(a, soustractions)
ok((await texte(a)).includes('100 %') || (await texte(a)).includes('3 / 3'), `fusion : soustractions terminées sur l'autre téléphone (${(await texte(a)).slice(0, 160)})`)
for (let i = 0; i < 5 && !(await a.getByRole('tab', { name: 'Explorer' }).isVisible().catch(() => false)); i++) {
  await a.getByRole('button', { name: 'Revenir en arrière' }).first().click().catch(() => {})
  await pagePrete(a)
}
await ouvrir(a, additions)
ok((await texte(a)).includes('50 %') || (await texte(a)).includes('1 / 2'), 'fusion : additions de cet appareil gardées')

// Accueil sans classe d'un appareil qui a déjà des parcours : « Récupérer une
// sauvegarde » propose la fusion et avertit avant de tout remplacer, comme les
// Réglages (Nathan, 19 novembre 2026), jamais un remplacement sans le dire.
for (let i = 0; i < 5 && !(await a.getByRole('tab', { name: 'Mes parcours' }).isVisible().catch(() => false)); i++) {
  await a.getByRole('button', { name: 'Revenir en arrière' }).first().click().catch(() => {})
  await pagePrete(a)
}
await a.getByRole('tab', { name: 'Mes parcours' }).click()
await pagePrete(a)
const donneesAvant = await a.evaluate(() => JSON.stringify(Object.keys(localStorage).sort().map((k) => [k, localStorage.getItem(k)])))
const recuperer = a.getByRole('button', { name: 'Récupérer une sauvegarde' })
await recuperer.scrollIntoViewIfNeeded()
;[choix] = await Promise.all([a.waitForEvent('filechooser'), recuperer.click()])
await choix.setFiles(fichierNeuf)
await a.getByText('Ajouter cette sauvegarde à cet appareil ?').waitFor()
const dialogueAccueil = await texte(a, '[role=dialog]')
ok(
  (await a.getByRole('button', { name: 'Fusionner', exact: true }).isVisible()) && dialogueAccueil.includes('« Tout remplacer » efface ce qui est sur cet appareil'),
  `accueil avec des parcours : fusion proposée, remplacement annoncé (${dialogueAccueil.slice(0, 160)})`,
)
await a.screenshot({ path: `${captures}/changer-7-accueil-fusion.png` })
await a.getByRole('button', { name: 'Annuler', exact: true }).click()
await a.getByRole('dialog').waitFor({ state: 'detached' })
const donneesApres = await a.evaluate(() => JSON.stringify(Object.keys(localStorage).sort().map((k) => [k, localStorage.getItem(k)])))
ok(donneesAvant === donneesApres, 'accueil : Annuler ne change rien')

// ---------- Accueil sans classe : lien ou sauvegarde, d'emblée ----------
// Nathan, 19 novembre 2026 : « j'ai un lien ou une sauvegarde, on devrait avoir
// les deux directement » ; une restauration ne doit pas aller chercher le moteur
// (le rechargement pose le drapeau lu par chargerMoteur dans l'app Tauri).
const v = await telephone('accueil-vide', [
  () => {
    if (sessionStorage.getItem('pret')) return
    sessionStorage.setItem('pret', '1')
    localStorage.setItem('copie:profil', JSON.stringify('eleve'))
    localStorage.setItem('copie:pays', JSON.stringify('FR'))
  },
])
await v.getByRole('button', { name: 'Ajouter le lien' }).waitFor({ timeout: 60_000 })
ok(await v.getByRole('button', { name: 'Récupérer une sauvegarde' }).isVisible(), 'accueil sans classe : « Récupérer une sauvegarde » à côté du lien')
await v.screenshot({ path: `${captures}/changer-5-accueil-vide.png` })
;[choix] = await Promise.all([v.waitForEvent('filechooser'), v.getByRole('button', { name: 'Récupérer une sauvegarde' }).click()])
await choix.setFiles(faux)
await v.getByRole('alert').waitFor()
ok((await v.getByRole('alert').innerText()).includes('n’est pas une sauvegarde MathALÉA'), 'accueil : fichier invalide refusé avec un message')
;[choix] = await Promise.all([v.waitForEvent('filechooser'), v.getByRole('button', { name: 'Récupérer une sauvegarde' }).click()])
await choix.setFiles(fichier)
await v.getByText('Récupérer ces données ?').waitFor()
await v.getByRole('button', { name: 'Récupérer', exact: true }).click()
await v.getByRole('tab', { name: 'Mes parcours' }).waitFor({ timeout: 60_000 })
ok(await v.evaluate(() => sessionStorage.getItem('moteur-rechargement') === '1'), 'accueil : la restauration recharge sans chercher de nouveau moteur')
const vide = await v.evaluate(() => !!localStorage.getItem('copie:seance:ca-soustractions'))
ok(vide, 'accueil : séance en cours reprise depuis la sauvegarde')

// Sombre : premier écran et aperçu
const s = await telephone('sombre', null, true)
await s.getByRole('button', { name: /France/ }).waitFor({ timeout: 60_000 })
await s.screenshot({ path: `${captures}/changer-2-premier-lancement-sombre.png` })
;[choix] = await Promise.all([s.waitForEvent('filechooser'), s.getByRole('button', { name: /Récupérer mes données/ }).click()])
await choix.setFiles(fichier)
await s.getByText('Récupérer ces données ?').waitFor()
await s.screenshot({ path: `${captures}/changer-3-apercu-sombre.png` })

ok(!erreurs.length, `aucune erreur JS ${erreurs.join(' | ')}`)
await nav.close()
console.log(echecs ? `${echecs} ÉCHEC(S)` : 'TOUT VERT')
process.exit(echecs ? 1 : 0)
