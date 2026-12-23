// QR code de classe : le lien du dossier partagé de l'enseignant (avec
// « ?classe=… »), préparé sur le site MathALÉA. Un élève qui n'a rien ajouté le
// scanne depuis l'accueil (fausse caméra de Chromium) : le dossier est ajouté,
// sa classe déjà choisie. Sans classe dans le lien, l'élève choisit. L'ancien
// format MACLA1. (QR codes de l'app enseignant jusqu'à la 0.5) est encore lu.
// Une classe absente du drive est signalée sans rien ajouter. Le lien ajouté se
// retrouve dans les Réglages et se copie (Nathan, 2 décembre 2026 : « pour
// l'instant il disparaît »). Un lien muet au premier essai est relu seul.
// Rien ne se passe sans le dire (23 décembre 2026 : « on avait l'impression que
// rien ne se passait ») : l'accueil confirme la classe, et le scanner qui ne lit
// rien propose de coller le lien.
//   CAPTURES=<dossier> node e2e/classe-qr.mjs
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import qrcode from 'qrcode-generator'
import { pagePrete } from './attente.mjs'
import { appareil, imageQr, lienKdrive, lireStockage, SCANNER, videoDe } from './camera-qr.mjs'

const captures = process.env.CAPTURES ?? '.'
const dossier = mkdtempSync(join(process.env.TMPDIR_E2E ?? tmpdir(), 'classe-qr-'))
let echecs = 0
const erreurs = []
const ok = (cond, msg) => {
  if (!cond) echecs++
  console.log(cond ? '✔' : '✘', msg)
}

const parcoursDe = (id, titre) => ({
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
  etapes: [{ uuid: 'cbc26', id: '5N2G', titre: 'Additionner des relatifs', nbQuestions: 2 }],
})
// Dossier partagé de l'enseignant : deux classes dans le même fichier
const UUID = '2b7e1d4c-5a3f-4e9b-8c21-6f0d9a7b3e52'
const lien = lienKdrive(UUID)
const contenus = {
  [UUID]: () =>
    JSON.stringify({
      format: 'classes-mathalea/1',
      exporteLe: new Date().toISOString(),
      classes: [
        { nom: '5A', parcours: [parcoursDe('classe-qr-a', 'Relatifs de la 5A')] },
        { nom: '5B', parcours: [parcoursDe('classe-qr-b', 'Relatifs de la 5B')] },
      ],
    }),
}
const ancien = (o) => 'MACLA1.' + Buffer.from(JSON.stringify(o)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const camera = (texte, nom) => videoDe(imageQr(texte, join(dossier, `${nom}.gif`)), dossier, nom)
/** QR code sans marge, en data URL (dessiné par la page dans une vidéo en hauteur) */
function qrEnImage(texte) {
  const q = qrcode(0, 'L')
  q.addData(texte, 'Byte')
  q.make()
  return q.createDataURL(8, 0)
}
const navs = []
async function eleve(nom, texte, options = {}) {
  const r = await appareil({ nom, video: camera(texte, nom), contenus, erreurs, ...options })
  navs.push(r.nav)
  return r.page
}
const classes = (page) => lireStockage(page, 'classes', [])
// Réglages : le lien du dossier (avec la classe choisie) est affiché et se copie
async function lienDansReglages(page, attendu, capture) {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(page.url()).origin })
  await page.getByRole('button', { name: 'Réglages' }).click()
  await page.getByRole('heading', { name: 'Classes', exact: true }).waitFor({ timeout: 30_000 })
  await pagePrete(page)
  const affiche = await page.locator('[data-lien]').first().innerText()
  ok(affiche === attendu, `Réglages : le lien du dossier est affiché (${affiche})`)
  const selection = await page.locator('[data-lien]').first().evaluate((e) => getComputedStyle(e).userSelect)
  ok(selection === 'text', `le lien se sélectionne pour le copier à la main (user-select : ${selection})`)
  const copier = page.getByRole('button', { name: 'Copier le lien' }).first()
  await copier.scrollIntoViewIfNeeded()
  await copier.click()
  await page.getByRole('button', { name: 'Lien copié' }).waitFor({ timeout: 5_000 })
  const presse = await page.evaluate(() => navigator.clipboard.readText())
  ok(presse === attendu, `« Copier le lien » met le lien dans le presse-papiers (${presse})`)
  await page.locator('[data-lien]').first().scrollIntoViewIfNeeded()
  await page.screenshot({ path: `${captures}/${capture}` })
  await page.goBack()
  await page.getByRole('button', { name: SCANNER }).waitFor({ timeout: 30_000 })
  await pagePrete(page)
}

/** Confirmation affichée sur l'accueil, scanner refermé */
const confirme = (page, texte) =>
  page.locator('[data-confirmation]').filter({ hasText: texte }).waitFor({ timeout: 30_000 }).then(
    async () => !(await page.getByRole('dialog').count()),
    () => false,
  )

// ---------- Lien du dossier avec ?classe=5B : directement la 5B ----------
const a = await eleve('a', `${lien}?classe=5B`)
await a.screenshot({ path: `${captures}/classe-qr-1-accueil.png` })
await a.getByRole('button', { name: SCANNER }).click()
await a.getByText('Relatifs de la 5B').first().waitFor({ timeout: 30_000 })
let ca = await classes(a)
ok(ca.length === 1 && ca[0].lien === lien && ca[0].nom === '5B', `lien avec classe : dossier ajouté, classe ${ca[0]?.nom} choisie`)
ok(await confirme(a, 'Classe 5B ajoutée.'), 'l’accueil confirme : « Classe 5B ajoutée. »')
ok(!(await a.getByText('Relatifs de la 5A').count()) && !(await a.getByRole('dialog').count()), 'seulement les parcours de sa classe, scanner refermé')
await pagePrete(a)
await a.screenshot({ path: `${captures}/classe-qr-2-classe-ajoutee.png` })
await a.reload()
await a.getByText('Relatifs de la 5B').first().waitFor({ timeout: 30_000 })
ok(true, 'la classe reste après un nouveau lancement')
// Le même QR code scanné à nouveau : rien en double
await a.getByRole('button', { name: SCANNER }).click()
await a.getByRole('dialog').waitFor({ state: 'detached', timeout: 30_000 }).catch(() => {})
await pagePrete(a)
ca = await classes(a)
ok(ca.length === 1 && ca[0].nom === '5B', 'scanné une seconde fois : toujours une seule classe')
ok(await confirme(a, 'Classe 5B à jour.'), 'scanné une seconde fois : « Classe 5B à jour. »')
await a.screenshot({ path: `${captures}/classe-qr-8-a-jour.png` })
// Depuis l'Explorer : retour à « Mes parcours », où la confirmation s'affiche ; elle part au changement d'onglet
await a.getByRole('tab', { name: 'Explorer', exact: true }).click()
await a.locator('[data-confirmation]').waitFor({ state: 'detached' })
await a.getByRole('button', { name: SCANNER }).click()
ok(await confirme(a, 'Classe 5B à jour.'), 'scanné depuis l’Explorer : retour à « Mes parcours » avec la confirmation')
await lienDansReglages(a, `${lien}?classe=5B`, 'classe-qr-6-lien-reglages-clair.png')

// ---------- Lien du dossier sans classe : l'élève choisit ----------
// Depuis le bouton de l'écran vide, sous le champ du lien
const d = await eleve('d', lien)
await d.getByRole('button', { name: 'Scanner le QR code de ma classe' }).click()
await d.getByRole('button', { name: '5A', exact: true }).first().waitFor({ timeout: 30_000 })
let cd = await classes(d)
ok(cd.length === 1 && cd[0].lien === lien && cd[0].nom === '' && cd[0].disponibles.join() === '5A,5B', 'dossier sans classe : ajouté, l’élève choisit sa classe')
await pagePrete(d)
await d.screenshot({ path: `${captures}/classe-qr-3-choix.png` })
await d.getByRole('button', { name: '5A', exact: true }).first().click()
await d.getByText('Relatifs de la 5A').first().waitFor({ timeout: 30_000 })
cd = await classes(d)
ok(cd[0]?.nom === '5A' && !(await d.getByText('Relatifs de la 5B').count()), 'classe 5A choisie, ses parcours seulement')

// ---------- Ancien QR code (MACLA1.), bureau en sombre ----------
const m = await eleve('m', ancien({ l: lien, c: '5A' }), { bureau: true })
await m.getByRole('button', { name: SCANNER }).click()
await m.getByText('Relatifs de la 5A').first().waitFor({ timeout: 30_000 })
const cm = await classes(m)
ok(cm.length === 1 && cm[0].lien === lien && cm[0].nom === '5A', 'ancien QR code de classe (MACLA1.) : classe 5A ajoutée')
await pagePrete(m)
await m.screenshot({ path: `${captures}/classe-qr-4-ancien-bureau-sombre.png` })
await lienDansReglages(m, `${lien}?classe=5A`, 'classe-qr-7-lien-reglages-sombre.png')

// ---------- Classe pas encore sur le drive ----------
const c = await eleve('c', `${lien}?classe=5C`)
await c.getByRole('button', { name: SCANNER }).click()
await c.getByText('La classe 5C n’est pas encore sur le drive de l’enseignant.').waitFor({ timeout: 30_000 })
await c.screenshot({ path: `${captures}/classe-qr-5-absente.png` })
// Scanner à nouveau : la caméra se rouvre et relit le même QR code
await c.getByRole('button', { name: 'Scanner à nouveau' }).click()
await c.locator('video').waitFor()
ok(true, 'Scanner à nouveau : la caméra se rouvre')
await c.getByText('La classe 5C n’est pas encore sur le drive de l’enseignant.').waitFor({ timeout: 30_000 })
await c.goBack()
await c.getByRole('dialog').waitFor({ state: 'detached' })
ok(!(await classes(c)).length, 'classe absente du drive : l’élève est prévenu, rien n’est ajouté ; retour referme le scanner')

// ---------- Lien muet un instant (publication en cours) ----------
// Nathan, 4 décembre 2026 : « Lien introuvable ou expiré » au scan, alors que
// le fichier répondait quelques minutes plus tard. Le dossier ne répond pas au
// premier essai : l'app réessaie seule et la classe arrive, sans message.
const pm = await eleve('pm', `${lien}?classe=5A`)
let muets = 0
await pm.context().route('**/__telecharger?**', (route) => (muets++ === 0 ? route.fulfill({ status: 404, body: '' }) : route.fallback()))
await pm.getByRole('button', { name: SCANNER }).click()
await pm.getByText('Relatifs de la 5A').first().waitFor({ timeout: 30_000 })
const cpm = await classes(pm)
ok(muets >= 2 && cpm.length === 1 && cpm[0].nom === '5A' && !cpm[0].erreur, `lien muet au premier essai : second essai seul, classe 5A ajoutée sans erreur (${muets} requêtes)`)
ok(!(await pm.getByText('ne répond pas pour l’instant').count()), 'aucun message d’erreur affiché')

// ---------- Rien de lisible devant la caméra : aide, puis lien collé ----------
// L'élève a déjà la 5A du même dossier : la 5B la remplace, et l'accueil le dit
const vide = join(dossier, 'vide.gif')
writeFileSync(vide, Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAAAAAAALAAAAAABAAEAAAIBRAA7', 'base64'))
for (const bureau of [false, true]) {
  const theme = bureau ? 'sombre' : 'clair'
  const n = await appareil({ nom: `n-${theme}`, video: videoDe(vide, dossier, `vide-${theme}`), contenus, erreurs, bureau, stockage: { classes: [{ lien, nom: '5A', disponibles: ['5A', '5B'], parcours: [] }] } })
  navs.push(n.nav)
  const p = n.page
  await p.getByRole('button', { name: SCANNER }).click()
  await p.getByText('Viser le QR code de la session ou de la classe.').waitFor({ timeout: 30_000 })
  ok(!(await p.getByRole('button', { name: 'Coller le lien' }).count()), `${theme} : à l’ouverture, la consigne seule`)
  await p.getByText('QR code non lu').waitFor({ timeout: 15_000 })
  ok(await p.locator('video').isVisible(), `${theme} : rien de lu, l’aide s’affiche et la caméra continue`)
  await p.screenshot({ path: `${captures}/classe-qr-9-non-lu-${theme}.png` })
  await p.getByRole('button', { name: 'Coller le lien' }).click()
  const champ = p.getByRole('dialog').getByLabel('Lien donné par l’enseignant')
  await champ.fill('https://exemple.invalid/rien')
  ok(!(await p.locator('video').count()), `${theme} : caméra fermée pendant la saisie du lien`)
  await p.getByRole('button', { name: 'Ajouter le lien' }).click()
  await p.getByRole('alert').waitFor({ timeout: 30_000 })
  await p.screenshot({ path: `${captures}/classe-qr-10-lien-refuse-${theme}.png` })
  await p.getByRole('button', { name: 'Modifier le lien' }).click()
  ok((await champ.inputValue()) === 'https://exemple.invalid/rien', `${theme} : lien refusé, message, puis le lien à corriger`)
  await champ.fill(`${lien}?classe=5B`)
  await p.screenshot({ path: `${captures}/classe-qr-11-lien-${theme}.png` })
  await p.getByRole('button', { name: 'Ajouter le lien' }).click()
  ok(await confirme(p, 'Classe 5B choisie à la place de 5A.'), `${theme} : lien collé, « Classe 5B choisie à la place de 5A. »`)
  await pagePrete(p)
  await p.screenshot({ path: `${captures}/classe-qr-12-remplacee-${theme}.png` })
}

// ---------- QR code qui remplit le cadre, téléphone tenu droit ----------
// Nathan, 23 décembre 2026 : « si je mets le QR code bien dans le cadre, ça ne
// reconnaît rien, je dois éloigner la caméra ». Vidéo en hauteur (1080 × 1920),
// QR code un peu flou et penché comme à main levée, avec le grain d'une caméra
// (sans grain, l'ancienne lecture passait aussi : le test ne montrait rien).
// « écran filmé » : vidéo d'un collègue de Nathan (même jour), QR code affiché sur
// un ordinateur, 15 s sans lecture à toutes les distances avec la 0.8.10. Trame
// de l'écran, et processeur ralenti six fois : jsQR y passait des secondes par image.
for (const [taille, cote, flou, angle, grain, trame = 0] of [
  ['écran filmé, plein cadre', 680, 1, 0.06, 14, 0.5],
  ['écran filmé, dans le cadre', 430, 1, 0.06, 14, 0.5],
  ['écran filmé, plus loin', 300, 1, 0.06, 14, 0.5],
  ['dans le cadre', 570, 4, 0.04, 14],
  ['dans le cadre, image très granuleuse', 570, 4, 0.04, 20],
  ['plus grand que le cadre', 900, 6, -0.05, 14],
  ['de loin', 260, 1, 0.03, 8],
]) {
  const f = await appareil({ nom: `f-${cote}-${grain}`, video: camera('Autre', `f-${cote}-${grain}`), contenus, erreurs })
  navs.push(f.nav)
  const avis = []
  f.page.on('console', (m) => m.text().includes('ZXing indisponible') && avis.push(m.text()))
  const dehors = []
  f.page.on('request', (q) => /wasm/.test(q.url()) && !q.url().startsWith('http://localhost') && dehors.push(q.url()))
  if (trame) await (await f.page.context().newCDPSession(f.page)).send('Emulation.setCPUThrottlingRate', { rate: 6 })
  await f.page.evaluate(
    async ([image, cote, flou, angle, grain, trame]) => {
      const qr = new Image()
      qr.src = image
      await qr.decode()
      const ecran = document.createElement('canvas')
      ecran.width = 1080
      ecran.height = 1920
      const c = ecran.getContext('2d')
      c.fillStyle = '#d7d7d7'
      c.fillRect(0, 0, 1080, 1920)
      c.translate(540, 960)
      c.rotate(angle)
      c.filter = `blur(${flou}px)`
      c.imageSmoothingEnabled = false
      c.drawImage(qr, -cote / 2, -cote / 2, cote, cote)
      // Pixels de l'écran filmé : quatre par carré du QR code, séparés d'un trait sombre
      if (trame) {
        const pas = cote / (qr.naturalWidth / 8) / 4
        c.fillStyle = `rgba(0, 0, 0, ${trame})`
        for (let d = -cote / 2; d < cote / 2; d += pas) {
          c.fillRect(d, -cote / 2, pas / 4, cote)
          c.fillRect(-cote / 2, d, cote, pas / 4)
        }
      }
      // Grain, sur une image moins contrastée que le dessin (noir 40, blanc 215)
      const image1 = c.getImageData(0, 0, 1080, 1920)
      let g = 7
      for (let i = 0; i < image1.data.length; i += 4) {
        g = (g * 16807) % 2147483647
        const v = 40 + Math.min(175, image1.data[i] * 0.82) + (g / 2147483647 - 0.5) * 2 * grain
        image1.data[i] = image1.data[i + 1] = image1.data[i + 2] = v
      }
      // Redessinée sans cesse : une vidéo sans nouvelle image ne démarre pas
      setInterval(() => c.putImageData(image1, 0, 0), 100)
      navigator.mediaDevices.getUserMedia = async () => ecran.captureStream(10)
    },
    [qrEnImage(`${lien}?classe=5B`), cote, flou, angle, grain, trame],
  )
  const debut = Date.now()
  await f.page.getByRole('button', { name: SCANNER }).click()
  // Avant l'aide des 8 s : un QR code bien visé se lit tout de suite
  const lu = await f.page.locator('[data-confirmation]').waitFor({ timeout: 6_000 }).then(() => true, () => false)
  if (!lu) await f.page.screenshot({ path: `${captures}/classe-qr-13-cadre-${cote}-${grain}.png` })
  ok(lu, `QR code ${taille} (${cote} px sur 1080, flou de ${flou} px, grain de ${grain}) : ${lu ? `lu en ${((Date.now() - debut) / 1000).toFixed(1)} s` : 'non lu en 6 s'}`)
  ok(!avis.length && !dehors.length, `${taille} : lecteur ZXing embarqué, rien pris sur le réseau`)
}

// ---------- Un QR code qui n'est pas de MathALÉA ----------
const x = await eleve('x', 'Bonjour, ceci n’est pas un QR code de MathALÉA')
await x.getByRole('button', { name: SCANNER }).click()
await x.getByText('Ce n’est pas un QR code de session ou de classe MathALÉA.').waitFor({ timeout: 30_000 })
await x.getByRole('button', { name: 'Annuler' }).click()
ok(!(await classes(x)).length && !(await x.getByRole('dialog').count()), 'autre QR code : message, Annuler referme, rien n’est ajouté')

ok(erreurs.length === 0, `aucune erreur${erreurs.length ? ' : ' + erreurs.join(' | ') : ''}`)
await Promise.all(navs.map((n) => n.close()))
rmSync(dossier, { recursive: true, force: true })
console.log(echecs ? `${echecs} ÉCHEC(S)` : 'TOUT VERT')
process.exit(echecs ? 1 : 0)
