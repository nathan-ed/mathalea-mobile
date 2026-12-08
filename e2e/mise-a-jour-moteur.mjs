// Mise à jour du moteur dans la vraie app de bureau (Rust et WebKit, comme
// sur les téléphones), sans relancer l'app : un moteur plus récent est publié
// par un serveur local, signé par une clé jetable (MATHALEA_MOTEUR_CLE, lue
// par les apps de développement seulement). Bogue de la 0.8.5 : le moteur
// téléchargé n'était utilisé qu'après avoir tué l'app.
//   1. Téléchargement lent : « Mettre à jour » touché pendant le
//      téléchargement, « Téléchargement des nouveaux exercices… », puis la page
//      se recharge seule avec le nouveau moteur.
//   2. Moteur déjà téléchargé en arrière-plan (cas du téléphone resté ouvert) :
//      « Mettre à jour » recharge aussitôt avec le nouveau moteur.
//   3. Serveur en panne : « Réessayer », puis le nouveau moteur une fois le
//      serveur revenu ; relancée, l'app garde ce moteur et n'affiche plus rien.
// Écran virtuel (Xvfb), toucher réel (xdotool), page lue par l'inspecteur
// WebKit de l'app (WEBKIT_INSPECTOR_HTTP_SERVER). Aucune erreur de page.
//   APP=<binaire debug> CAPTURES=<dossier> node e2e/mise-a-jour-moteur.mjs
// Binaire : VITE_URL_EXPLORER=http://127.0.0.1:8811/explorer.json pnpm tauri build --debug --no-bundle
import { execFileSync, spawn } from 'node:child_process'
import { createHash, generateKeyPairSync } from 'node:crypto'
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const racine = resolve(import.meta.dirname, '..')
const app = resolve(process.env.APP ?? join(process.env.CARGO_TARGET_DIR ?? join(racine, 'src-tauri/target'), 'debug/mathalea-mobile'))
const captures = resolve(process.env.CAPTURES ?? '.')
const PORT = 8811
const INSPECTEUR = 9223
const DELAI = Number(process.env.DELAI ?? 120_000)
mkdirSync(captures, { recursive: true })
if (!existsSync(app)) throw new Error(`app introuvable : ${app} (pnpm tauri build --debug --no-bundle)`)

let echecs = 0
const ok = (cond, msg, detail = '') => {
  if (!cond) echecs++
  console.log(cond ? '✔' : '✘', msg, cond ? '' : detail)
}
const attendre = (ms) => new Promise((r) => setTimeout(r, ms))
async function jusqua(condition, quoi, timeout = DELAI) {
  const fin = Date.now() + timeout
  for (;;) {
    if (await condition().catch(() => false)) return true
    if (Date.now() > fin) throw new Error(`délai dépassé : ${quoi}`)
    await attendre(100)
  }
}

// --- Moteur publié : celui de l'app, plus récent, marqué -----------------
const travail = mkdtempSync(join(tmpdir(), 'mise-a-jour-moteur-'))
const livre = JSON.parse(readFileSync(join(racine, 'static/moteur/manifest.json'), 'utf8'))
const VERSION = `${livre.version.slice(0, 10)}+essai-mise-a-jour`
const source = join(travail, 'moteur')
cpSync(join(racine, 'static/moteur'), source, { recursive: true })
// Le moteur publié se reconnaît dans la page : globalThis.__moteurEssai
const entree = join(source, livre.entree)
appendFileSync(entree, `\nglobalThis.__moteurEssai = ${JSON.stringify(VERSION)};\n`)
const octetsEntree = readFileSync(entree)
const manifeste = { ...livre, version: VERSION }
manifeste.fichiers[livre.entree] = { sha256: createHash('sha256').update(octetsEntree).digest('hex'), taille: octetsEntree.length }
writeFileSync(join(source, 'manifest.json'), JSON.stringify(manifeste))
const { privateKey, publicKey } = generateKeyPairSync('ed25519')
const pem = join(travail, 'cle.pem')
writeFileSync(pem, privateKey.export({ type: 'pkcs8', format: 'pem' }))
const clePublique = Buffer.from(publicKey.export({ format: 'jwk' }).x, 'base64url').toString('base64')
const publication = join(travail, 'publication')
execFileSync('node', [join(racine, 'moteur/fichiers/tasks/publier_moteur.mjs'), source, publication, pem], { stdio: 'ignore' })
const annonce = JSON.parse(readFileSync(join(publication, 'mise-a-jour.json'), 'utf8'))

// --- Serveur de publication : normal, lent ou en panne -------------------
let mode = 'normal'
let dureeLente = 8000
let archivesServies = 0
let annoncesServies = 0
const serveur = createServer(async (req, res) => {
  const nom = new URL(req.url, 'http://x').pathname.slice(1)
  const chemin = join(publication, nom)
  if (!nom || nom.includes('/') || !existsSync(chemin)) return res.writeHead(404).end()
  const corps = readFileSync(chemin)
  if (nom === 'mise-a-jour.json') res.once('finish', () => annoncesServies++)
  if (nom !== annonce.archive) return res.writeHead(200, { 'Content-Length': corps.length }).end(corps)
  if (mode === 'panne') return res.writeHead(503).end()
  res.writeHead(200, { 'Content-Length': corps.length })
  const morceaux = mode === 'lent' ? 40 : 1
  for (let i = 0; i < morceaux; i++) {
    if (res.destroyed) return
    res.write(corps.subarray(Math.floor((i * corps.length) / morceaux), Math.floor(((i + 1) * corps.length) / morceaux)))
    if (mode === 'lent') await attendre(dureeLente / morceaux)
  }
  res.end(() => archivesServies++)
})
await new Promise((r) => serveur.listen(PORT, '127.0.0.1', r))

// --- Écran virtuel --------------------------------------------------------
const xvfb = spawn('Xvfb', ['-displayfd', '1', '-screen', '0', '1280x1000x24', '-nolisten', 'tcp'], { stdio: ['ignore', 'pipe', 'ignore'] })
const ecran = `:${(await new Promise((r) => xvfb.stdout.once('data', r))).toString().trim()}`

// --- Inspecteur WebKit : évaluer dans la page en cours --------------------
class Inspecteur {
  constructor(ws) {
    this.ws = ws
    this.cible = null
    this.n = 0
    this.attentes = new Map()
    this.erreurs = []
    ws.onmessage = (m) => this.recevoir(JSON.parse(m.data))
  }
  static async ouvrir() {
    let adresse
    await jusqua(async () => {
      const html = await (await fetch(`http://127.0.0.1:${INSPECTEUR}/`)).text()
      adresse = html.match(/socket\/\d+\/\d+\/WebPage/)?.[0]
      return adresse
    }, 'inspecteur de l’app')
    const ws = new WebSocket(`ws://127.0.0.1:${INSPECTEUR}/${adresse}`)
    await new Promise((r, e) => ((ws.onopen = r), (ws.onerror = e)))
    return new Inspecteur(ws)
  }
  recevoir(d) {
    if (d.method === 'Target.targetCreated') {
      this.cible = d.params.targetInfo.targetId
      this.envoyer('Console.enable').catch(() => {})
    } else if (d.method === 'Target.targetDestroyed' && d.params.targetId === this.cible) this.cible = null
    else if (d.method === 'Target.dispatchMessageFromTarget') {
      const m = JSON.parse(d.params.message)
      if (m.method === 'Console.messageAdded') {
        const { source, level, text } = m.params.message
        if (source === 'javascript' && level === 'error') this.erreurs.push(text)
      }
      const attente = this.attentes.get(m.id)
      if (attente) {
        this.attentes.delete(m.id)
        if (m.error) attente.e(new Error(m.error.message))
        else attente.r(m.result)
      }
    }
  }
  envoyer(method, params = {}) {
    if (!this.cible) return Promise.reject(new Error('aucune page'))
    const id = ++this.n
    const message = JSON.stringify({ id, method, params })
    this.ws.send(JSON.stringify({ id, method: 'Target.sendMessageToTarget', params: { targetId: this.cible, message } }))
    return new Promise((r, e) => {
      this.attentes.set(id, { r, e })
      setTimeout(() => this.attentes.delete(id) && e(new Error(`sans réponse : ${method}`)), 5000)
    })
  }
  async evaluer(expression) {
    const { result, wasThrown } = await this.envoyer('Runtime.evaluate', { expression, returnByValue: true })
    if (wasThrown) throw new Error(result.description)
    return result.value
  }
  fermer() {
    this.ws.close()
  }
}

// --- L'app ----------------------------------------------------------------
async function lancer(nom, donnees) {
  for (const d of ['data', 'config', 'cache']) mkdirSync(join(donnees, d), { recursive: true })
  const proc = spawn(app, [], {
    env: {
      ...process.env,
      DISPLAY: ecran,
      XDG_DATA_HOME: join(donnees, 'data'),
      XDG_CONFIG_HOME: join(donnees, 'config'),
      XDG_CACHE_HOME: join(donnees, 'cache'),
      MATHALEA_MOTEUR_URL: `http://127.0.0.1:${PORT}/`,
      MATHALEA_MOTEUR_CLE: clePublique,
      WEBKIT_INSPECTOR_HTTP_SERVER: `127.0.0.1:${INSPECTEUR}`,
      // Runner GitHub : espaces de noms interdits au bac à sable de WebKit (bubblewrap) ;
      // la page est celle de l'app, servie par elle-même
      ...(process.env.GITHUB_ACTIONS ? { WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS: '1' } : {}),
    },
    stdio: ['ignore', 'ignore', 'pipe'],
  })
  const journal = join(captures, `mise-a-jour-moteur-${nom}.log`)
  writeFileSync(journal, '')
  proc.stderr.on('data', (d) => appendFileSync(journal, d))
  const page = await Inspecteur.ouvrir()
  return { proc, page }
}
async function arreter({ proc, page }) {
  page.fermer()
  proc.kill()
  await new Promise((r) => (proc.exitCode !== null ? r() : proc.once('exit', r)))
}

const ETAT = `document.querySelector('[data-moteur]')?.dataset.moteur ?? null`
const MOTEUR = `globalThis.__moteurEssai ?? null`
/** Accueil affiché (onglets du bas), plus rien en cours hors annonce du moteur */
const accueilPret = (page) =>
  jusqua(
    () => page.evaluer(`document.readyState === 'complete' && !!document.querySelector('[role="tab"]') && !document.querySelector('[aria-busy="true"]:not([data-moteur])')`),
    'accueil affiché',
  )
async function capture(nom, page) {
  // Deux images peintes : l'écran montre ce que la page vient de changer
  if (page) {
    await page.evaluer(`window.__peint = false; requestAnimationFrame(() => requestAnimationFrame(() => (window.__peint = true))); 0`)
    await jusqua(() => page.evaluer('window.__peint'), 'écran peint', 5000)
  }
  execFileSync('import', ['-display', ecran, '-window', 'root', '-crop', '420x860+0+0', join(captures, `mise-a-jour-moteur-${nom}.png`)])
}
/** Toucher réel du premier bouton visible dont le texte commence par `texte` : position dans
 * la page, fenêtre en haut à gauche de l'écran (pas de gestionnaire de fenêtres) */
async function toucher(page, texte, selecteur = 'button') {
  const rect = await page.evaluer(`(() => {
    const b = [...document.querySelectorAll(${JSON.stringify(selecteur)})].find((b) => b.offsetParent && b.textContent.replace(/\\s+/g, ' ').trim().startsWith(${JSON.stringify(texte)}))
    if (!b) return null
    b.scrollIntoView({ block: 'center' })
    const r = b.getBoundingClientRect()
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
  })()`)
  if (!rect) throw new Error(`bouton « ${texte} » absent`)
  execFileSync('xdotool', ['mousemove', String(Math.round(rect.x)), String(Math.round(rect.y)), 'click', '1'], { env: { ...process.env, DISPLAY: ecran } })
}
/** Premier lancement : programme France, jusqu'à l'accueil */
async function choisirProgramme(page) {
  await jusqua(async () => (await page.evaluer(`document.body.innerText.includes('Collège et lycée')`)) || (await page.evaluer(`!!document.querySelector('[role="tab"]')`)), 'premier écran')
  if (await page.evaluer(`!document.querySelector('[role="tab"]')`)) await toucher(page, 'France')
  // Pas accueilPret : la page reste occupée tant que le moteur se télécharge
  await jusqua(() => page.evaluer(`!!document.querySelector('[role="tab"]')`), 'accueil après le choix du programme')
}
const texteStatut = (page) => page.evaluer(`document.querySelector('[data-moteur]')?.innerText.replace(/\\s+/g, ' ').trim() ?? ''`)

const erreurs = []
async function scenario(nom, corps) {
  console.log(`== ${nom}`)
  const donnees = join(travail, nom)
  try {
    await corps(donnees)
  } catch (e) {
    ok(false, `${nom} : ${e.message}`)
  }
}
async function avecApp(nom, donnees, corps) {
  const a = await lancer(nom, donnees)
  try {
    await corps(a.page)
  } catch (e) {
    // Écran et page au moment de l'échec, avant d'arrêter l'app
    await capture(`${nom}-echec`, a.page).catch(() => {})
    const vu = await a.page.evaluer(`location.href + ' [' + (document.querySelector('[data-moteur]')?.dataset.moteur ?? '-') + '] : ' + document.body.innerText.replace(/\\s+/g, ' ').slice(0, 300)`).catch((x) => x.message)
    throw new Error(`${e.message}\n   page : ${vu}`)
  } finally {
    erreurs.push(...a.page.erreurs.map((e) => `${nom} : ${e}`))
    await arreter(a)
  }
}

try {
  await scenario('telechargement-lent', async (donnees) => {
    mode = 'lent'
    dureeLente = 45_000
    await avecApp('telechargement-lent', donnees, async (page) => {
      await choisirProgramme(page)
      await jusqua(async () => (await page.evaluer(ETAT)) === 'disponible', '« Nouvelle version des exercices »')
      ok((await page.evaluer(MOTEUR)) === null, 'au lancement, moteur livré avec l’app')
      ok(/^Nouvelle version des exercices du \d+ \S+\. Mettre à jour$/.test(await texteStatut(page)), 'annonce et bouton « Mettre à jour »', await texteStatut(page))
      await capture('1-annonce', page)
      await toucher(page, 'Mettre à jour', '[data-moteur] button')
      await jusqua(async () => (await page.evaluer(ETAT)) === 'telechargement', '« Téléchargement des nouveaux exercices… »', 10_000)
      ok((await texteStatut(page)) === 'Téléchargement des nouveaux exercices…', 'téléchargement affiché, sans bouton', await texteStatut(page))
      await capture('2-telechargement', page)
      await jusqua(async () => (await page.evaluer(MOTEUR)) === VERSION, 'page rechargée avec le nouveau moteur')
      ok(true, `page rechargée seule avec le moteur ${VERSION}`)
      await accueilPret(page)
      ok((await page.evaluer(ETAT)) === null, 'plus d’annonce après la mise à jour')
      await capture('3-apres', page)
    })
  })

  await scenario('deja-telecharge', async (donnees) => {
    mode = 'lent'
    dureeLente = 4000
    const avant = archivesServies
    await avecApp('deja-telecharge', donnees, async (page) => {
      await choisirProgramme(page)
      await jusqua(async () => (await page.evaluer(ETAT)) === 'prete', 'moteur téléchargé en arrière-plan')
      ok(archivesServies === avant + 1, 'une seule archive téléchargée')
      ok((await page.evaluer(MOTEUR)) === null, 'toujours l’ancien moteur tant que rien n’est touché')
      ok(/Mettre à jour$/.test(await texteStatut(page)), 'bouton « Mettre à jour » toujours là', await texteStatut(page))
      await toucher(page, 'Mettre à jour', '[data-moteur] button')
      await jusqua(async () => (await page.evaluer(MOTEUR)) === VERSION, 'nouveau moteur après « Mettre à jour »', 15_000)
      ok(true, 'nouveau moteur utilisé sans relancer l’app')
      await accueilPret(page)
      ok((await page.evaluer(ETAT)) === null, 'plus d’annonce')
      ok(archivesServies === avant + 1, 'rien de retéléchargé')
    })
  })

  await scenario('panne', async (donnees) => {
    mode = 'panne'
    await avecApp('panne', donnees, async (page) => {
      await choisirProgramme(page)
      await jusqua(async () => (await page.evaluer(ETAT)) === 'echec', '« Nouveaux exercices non téléchargés »')
      ok((await texteStatut(page)) === 'Nouveaux exercices non téléchargés (connexion ou serveur indisponible). Réessayer', 'message d’échec et « Réessayer »', await texteStatut(page))
      await capture('4-panne', page)
      mode = 'normal'
      await toucher(page, 'Réessayer', '[data-moteur] button')
      await jusqua(async () => (await page.evaluer(MOTEUR)) === VERSION, 'nouveau moteur après « Réessayer »')
      ok(true, 'nouveau moteur après « Réessayer »')
      await accueilPret(page)
    })
    // Relancée (serveur de nouveau en panne) : le moteur installé reste, rien à proposer
    mode = 'panne'
    const annoncesAvant = annoncesServies
    await avecApp('relance', donnees, async (page) => {
      await jusqua(async () => (await page.evaluer(MOTEUR)) === VERSION, 'moteur installé utilisé au lancement')
      ok(true, 'relancée, l’app garde le nouveau moteur')
      await accueilPret(page)
      // Annonce lue au lancement puis pour l'accueil (moteur_disponible) : rien ne s'affiche ensuite
      await jusqua(async () => annoncesServies >= annoncesAvant + 2, 'annonce lue par l’accueil')
      const fin = Date.now() + 2000
      let annonce = null
      while (Date.now() < fin && annonce === null) {
        annonce = await page.evaluer(ETAT).catch(() => null)
        await attendre(100)
      }
      ok(annonce === null, 'aucune annonce après la relance', annonce)
      await capture('5-relance', page)
    })
  })
} finally {
  serveur.close()
  xvfb.kill()
  rmSync(travail, { recursive: true, force: true })
}

ok(erreurs.length === 0, 'aucune erreur de page', erreurs.join('\n'))
console.log(echecs ? `${echecs} ÉCHEC(S)` : 'TOUT VERT')
process.exit(echecs ? 1 : 0)
