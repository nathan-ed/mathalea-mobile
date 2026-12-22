// S'entraîner (essai, Suisse) comme un élève, sur l'app construite et sans
// réseau : diagnostic, réussite en une réponse, retour vers un acquis, reprise
// après fermeture, échec d'écriture, notation, exercice retiré, validations,
// Suivi, onglet masqué. La réponse attendue vient du moteur, régénérée à part.
// Les parcours joués ensemble ont chacun leur appareil.
//   CAPTURES=<dossier> : une image par écran ; SEUL=<nom> : un seul scénario
import { existsSync, mkdirSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { jusqua, pagePrete, pointStable, SANS_BRIDAGE } from './attente.mjs'
import { taperAuClavier } from './clavier-mathalea.mjs'

const base = process.env.BASE ?? 'http://localhost:1420/'
const CAPTURES = process.env.CAPTURES
if (CAPTURES) mkdirSync(CAPTURES, { recursive: true })
/** Chromium de la machine Linux de vérification, sinon celui de Playwright déjà installé (Mac) */
function navigateur() {
  if (process.env.CHROMIUM) return process.env.CHROMIUM
  if (existsSync('/usr/bin/chromium')) return '/usr/bin/chromium'
  const cache = join(homedir(), 'Library/Caches/ms-playwright')
  if (!existsSync(cache)) return undefined
  return readdirSync(cache)
    .filter((d) => d.startsWith('chromium_headless_shell-'))
    .sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]))
    .map((d) => join(cache, d, 'chrome-headless-shell-mac-arm64/chrome-headless-shell'))
    .find((f) => existsSync(f))
}

let echecs = 0
const ok = (nom, cond, msg, detail = '') => {
  if (!cond) echecs++
  console.log(cond ? '✔' : '✘', `${nom} : ${msg}`, cond ? '' : detail)
}
const nav = await chromium.launch({ executablePath: navigateur(), args: SANS_BRIDAGE })

// Page de calcul : le moteur seul, sans l'app
const calcul = await (await nav.newContext()).newPage()
await calcul.goto(`${base}moteur/manifest.json`)
await calcul.evaluate(async () => {
  const man = await (await fetch('/moteur/manifest.json')).json()
  const m = await import('/moteur/' + man.entree)
  await m.initialiser()
  m.definirLangue('fr-CH')
  window.__moteur = m
})
const attendu = (q) =>
  calcul.evaluate(async (q) => {
    const e = await window.__moteur.preparerExercice({ uuid: q.uuid, id: q.ref, nbQuestions: q.nbQuestions, ...q.reglages, alea: q.graine }, 0)
    const c = e.interne.autoCorrection[q.indice]
    // Une réponse, ou une par champ (champ1, champ2…)
    const latex = (v) => String([v.value].flat()[0]).replaceAll('\\,', '')
    const champs = Object.keys(c.valeur).filter((k) => /^champ\d+$/.test(k)).sort()
    return { format: c.formatInteractif, latex: c.valeur.reponse ? latex(c.valeur.reponse) : '', champs: champs.map((k) => latex(c.valeur[k])) }
  }, q)

async function appareil(nom, { largeur = 390, sombre = false, bureau = false, texte = 1, depart = {} } = {}) {
  const ctx = await nav.newContext({
    ...(bureau ? { viewport: { width: 1280, height: 800 } } : { viewport: { width: largeur, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }),
    colorScheme: sombre ? 'dark' : 'light',
  })
  // Hors ligne : seule l'app elle-même répond
  await ctx.route('**/*', (r) => (['localhost', '127.0.0.1'].includes(new URL(r.request().url()).hostname) ? r.continue() : r.abort()))
  await ctx.addInitScript(
    ([d, texte, sombre]) => {
      if (sombre) localStorage.setItem('theme', 'sombre')
      if (texte !== 1) addEventListener('DOMContentLoaded', () => (document.documentElement.style.fontSize = `${16 * texte}px`))
      if (localStorage.getItem('copie:profil')) return
      for (const [c, v] of Object.entries({ profil: 'eleve', pays: 'CH', ...d })) localStorage.setItem(`copie:${c}`, JSON.stringify(v))
    },
    [depart, texte, sombre],
  )
  ctx.setDefaultTimeout(10_000)
  const page = await ctx.newPage()
  const erreurs = []
  page.on('pageerror', (e) => erreurs.push(e.message))
  const e = {
    nom,
    ctx,
    page,
    ok: (c, m, d) => ok(nom, c, m, d),
    toucher: async (loc) => {
      // Dans la page : amené au-dessus du clavier et de la barre du bas, comme le ferait un élève
      await loc.evaluate((el) => {
        if (!el.closest('main') && !el.getRootNode().host?.closest('main')) return
        const r = el.getBoundingClientRect()
        const clavier = document.getElementById('mathalea-virtual-keyboard')?.getBoundingClientRect()
        const bas = clavier?.height ? clavier.top : innerHeight - 80
        if (r.top < 70 || r.bottom > bas - 8) scrollBy(0, r.top - 70 - (bas - 70) / 2 + r.height / 2)
      })
      await loc.scrollIntoViewIfNeeded()
      await pointStable(loc, 8_000)
      await (bureau ? loc.click() : loc.tap())
    },
    bouton: (name, exact = false) => page.getByRole('button', { name, exact }).first(),
    voir: (texte) => page.getByText(texte).first().isVisible().catch(() => false),
    attendre: (texte) => page.getByText(texte).first().waitFor({ timeout: 30_000 }),
    /** Séance ouverte, telle qu'elle est enregistrée */
    seance: () =>
      page.evaluate(() => {
        const l = Object.keys(localStorage).filter((k) => k.startsWith('copie:entrainement:')).map((k) => JSON.parse(localStorage.getItem(k)))
        const id = JSON.parse(localStorage.getItem('copie:ecran')).entrainement
        return l.find((s) => s.id === id) ?? null
      }),
    async capture(x) {
      await pagePrete(page, 20_000)
      ok(nom, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${x} : rien ne dépasse en largeur`)
      if (CAPTURES) await page.screenshot({ path: join(CAPTURES, `${nom}-${x}.png`) })
    },
    async relancer() {
      await page.reload()
      await pagePrete(page, 20_000)
    },
    async fin() {
      ok(nom, !erreurs.length, 'aucune erreur JavaScript', erreurs.slice(0, 2).join(' | '))
      await ctx.close()
    },
  }
  await page.goto(base)
  await pagePrete(page, 20_000)
  return e
}

async function remplir(e, champ, latex) {
  await e.toucher(champ)
  if (!(await taperAuClavier({ page: e.page, quoi: e.nom }, champ, latex, { toucher: (_, loc) => loc.click() }))) throw new Error(`${latex} ne se tape pas au clavier de MathALÉA`)
}
const courante = async (e) => {
  await pagePrete(e.page, 20_000)
  const s = await e.seance()
  return s.questions.find((q) => q.id === s.courante)
}
/** Saisit la réponse : juste, fausse, ou juste sans ses accolades */
async function saisir(e, comment = 'juste') {
  await e.page.locator('main math-field').first().waitFor()
  await pagePrete(e.page, 20_000)
  // Faux : 99 partout, sans aucune étape ; la réponse attendue n'est pas toujours unique (deux champs)
  if (comment === 'faux') {
    const champs = e.page.locator('main math-field:not(.solver-readonly)')
    if (await e.page.locator('mathalea-solveur').count()) {
      // Ligne refusée par la résolution guidée : l'élève en reste là
      await remplir(e, champs.first(), 'x=99')
      await e.toucher(e.page.getByRole('button', { name: 'Valider cette ligne' }).first())
      await pagePrete(e.page, 20_000)
    } else for (let k = 0; k < (await champs.count()); k++) await remplir(e, champs.nth(k), '99')
    return
  }
  const a = await attendu(await courante(e))
  if (a.format === 'mathalea-solveur') {
    const solveur = e.page.locator('mathalea-solveur').first()
    const valider = async (latex) => {
      await remplir(e, solveur.locator('math-field:not(.solver-readonly)').first(), latex)
      await e.toucher(solveur.getByRole('button', { name: 'Valider cette ligne' }).first())
      await pagePrete(e.page, 20_000)
    }
    const solutions = /\\\{(.*?)(?:\\right)?\\\}$/.exec(a.latex)[1].split(';')
    if (solutions.length === 1) await valider(`x=${solutions[0]}`)
    else {
      await valider(`${solutions.map((s) => (s.startsWith('-') ? `(x+${s.slice(1)})` : `(x-${s})`)).join('')}=0`)
      await e.toucher(solveur.getByRole('button', { name: /produit/i }).first())
      await pagePrete(e.page, 20_000)
      for (const s of solutions) await valider(`x=${s}`)
    }
    await valider(a.latex)
    return
  }
  if (a.champs.length) {
    for (const [k, l] of a.champs.entries()) await remplir(e, e.page.locator('main math-field').nth(k), l)
    return
  }
  const latex = comment === 'sans-accolades' ? a.latex.replace(/\\left|\\right|\\[{}]/g, '') : a.latex
  await remplir(e, e.page.locator('main math-field').first(), latex)
}
async function repondre(e, comment) {
  await saisir(e, comment)
  await e.toucher(e.bouton('Vérifier', true))
  await e.page.locator('footer').getByText(/^(Réponse|Réussi avec aide)/).first().waitFor({ timeout: 30_000 })
  await pagePrete(e.page, 20_000)
}
const savoirCourant = async (e) => (await courante(e)).savoir
async function ouvrirChapitre(e, titre = /Équations du second degré/) {
  await e.toucher(e.page.getByRole('tab', { name: 'S’entraîner' }))
  await e.toucher(e.bouton(titre))
  await e.bouton(/Faire le point|Reprendre le diagnostic/).waitFor()
}
const suivante = async (e) => {
  const avant = (await e.seance()).courante
  await e.toucher(e.bouton('Question suivante'))
  await jusqua(async () => ![avant, null].includes((await e.seance()).courante), { quoi: 'question suivante' })
  await pagePrete(e.page, 20_000)
}
const actif = { sentrainer: { actif: true } }

const scenarios = {
  // Premier diagnostic, depuis le réglage jusqu'au Suivi
  async telephone(nom) {
    const e = await appareil(nom)
    e.ok((await e.page.getByRole('tab').count()) === 4, 'onglet absent tant que l’essai n’est pas activé')
    await e.toucher(e.bouton('Réglages'))
    await e.toucher(e.page.getByRole('switch', { name: /S’entraîner/ }))
    await e.capture('reglage')
    await e.toucher(e.bouton('Revenir en arrière'))
    const onglets = await e.page.getByRole('tab').allInnerTexts()
    e.ok(onglets.map((x) => x.trim()).join() === 'Mes parcours,Explorer,S’entraîner,Suivi,Fiches', 'cinq onglets, S’entraîner entre Explorer et Suivi', onglets.join())
    await e.toucher(e.page.getByRole('tab', { name: 'S’entraîner' }))
    await e.capture('chapitres')
    await e.toucher(e.bouton(/Équations du second degré/))
    // Intitulés : formules composées (KaTeX), pas « x² = a » en texte
    await e.page.locator('main .katex').first().waitFor()
    e.ok((await e.page.locator('main .katex').count()) >= 2, 'formules des intitulés composées')
    await e.capture('chapitre-vide')
    await e.toucher(e.bouton('Faire le point'))
    await e.attendre('Question 1 sur 3 au maximum')
    await e.capture('question')
    e.ok((await courante(e)).noeud === '77aae/mise-en-evidence', 'première question : l’exercice d’entrée')
    await repondre(e, 'juste')
    const r = await e.page.locator('footer').getByText(/^Réponse/).first().boundingBox()
    e.ok(r && r.y > 0 && r.y + r.height < 844, 'verdict à l’écran sans défiler')
    e.ok(await e.bouton('Arrêter et voir le bilan').isVisible(), 'arrêt possible dès la première question')
    await e.capture('reponse-juste')

    // Fermée après la réponse : rien n'est perdu, la question suivante arrive
    await e.relancer()
    await e.attendre('Question 2 sur 3 au maximum')
    let s = await e.seance()
    e.ok(s.tentatives.length === 1 && s.tentatives[0].points === s.tentatives[0].total, 'reprise après fermeture : une tentative, juste')
    // Fermée pendant la saisie : même question, même saisie
    const q = await courante(e)
    await saisir(e, 'faux')
    await jusqua(async () => Object.keys((await e.seance()).brouillons[q.id] ?? {}).length > 0, { quoi: 'brouillon enregistré' })
    await e.relancer()
    e.ok((await courante(e)).id === q.id, 'reprise pendant la saisie : même question')
    e.ok(!(await e.bouton('Vérifier', true).isDisabled()), 'saisie retrouvée')
    await e.toucher(e.bouton('Vérifier', true))
    await e.attendre('Réponse à revoir')
    await pagePrete(e.page, 20_000)
    await e.capture('reponse-a-revoir')
    // Une seule place reste : un exercice à deux questions attend la prochaine séance
    if (await e.bouton('Voir le bilan', true).isVisible()) await e.toucher(e.bouton('Voir le bilan', true))
    else {
      await suivante(e)
      await e.toucher(e.bouton('Passer', true))
    }
    await e.attendre('Revenir au chapitre')
    e.ok((await e.seance()).questions.length <= 3 && (await e.voir('Bilan')), 'bilan après trois questions au plus')
    e.ok(!/%/.test(await e.page.locator('main').innerText()), 'aucun pourcentage au bilan')
    await e.capture('bilan')
    await e.toucher(e.bouton('Revenir au chapitre'))
    e.ok(await e.voir(/^Réussi le/), 'savoir-faire réussi en une réponse, sur la page du chapitre')
    e.ok(!(await e.voir(/ceinture/i)), 'aucune ceinture : réservées aux parcours')
    await e.capture('chapitre')

    // Suivi : la séance et son détail
    await e.page.goBack()
    await e.toucher(e.page.getByRole('tab', { name: 'Suivi' }))
    await e.toucher(e.page.getByRole('tab', { name: 'Essais' }))
    await e.capture('suivi')
    await e.toucher(e.bouton(/Diagnostic · \d questions/))
    await e.attendre('Résoudre en mettant x en évidence')
    await e.capture('relecture')
    await e.page.goBack()
    await e.page.getByRole('tab', { name: 'Essais' }).waitFor()

    // Onglet masqué : séances gardées, Suivi entier
    await e.toucher(e.bouton('Réglages'))
    await e.toucher(e.page.getByRole('switch', { name: /S’entraîner/ }))
    await e.toucher(e.bouton('Revenir en arrière'))
    e.ok((await e.page.getByRole('tab', { name: 'S’entraîner' }).count()) === 0, 'onglet masqué')
    await e.toucher(e.page.getByRole('tab', { name: 'Suivi' }))
    e.ok(await e.page.getByRole('tab', { name: 'Essais' }).isVisible(), 'séances toujours dans le Suivi')
    await e.fin()
  },

  // Acquis revérifié puis cause laissée ouverte, en sombre
  async bureau(nom) {
    const e = await appareil(nom, { bureau: true, sombre: true, depart: actif })
    await ouvrirChapitre(e)
    // Septembre : le produit nul réussi en entraînement
    await e.toucher(e.bouton(/Utiliser la règle du produit nul/))
    await e.capture('savoir-faire')
    await e.toucher(e.page.getByRole('dialog').getByRole('button', { name: 'S’entraîner', exact: true }))
    await repondre(e, 'juste')
    e.ok(await e.bouton('Aller plus loin').isVisible(), 'aller plus loin proposé après une réussite')
    await e.toucher(e.bouton('Terminer', true))
    e.ok(await e.voir(/^Réussi le/), 'savoir-faire réussi en une réponse')
    // Novembre : la mise en évidence manquée ramène au produit nul, seul
    await e.toucher(e.bouton('Faire le point'))
    await repondre(e, 'faux')
    await suivante(e)
    e.ok((await savoirCourant(e)) === 'produit-nul', 'échec : le produit nul est revérifié', await savoirCourant(e))
    await repondre(e, 'juste')
    await suivante(e)
    e.ok((await savoirCourant(e)) === 'mise-en-evidence', 'produit nul su : la mise en évidence est explorée', await savoirCourant(e))
    await e.toucher(e.bouton('Passer', true))
    await e.bouton('Revenir au chapitre').waitFor()
    e.ok((await e.voir('À préciser')) && !(await e.voir(/^À revoir$/)), 'cause ouverte : « À préciser », pas une difficulté établie')
    await e.capture('bilan-a-preciser')
    await e.toucher(e.bouton('Revenir au chapitre'))
    // Acquis manqué plus tard : la date reste
    await e.toucher(e.bouton(/Utiliser la règle du produit nul/))
    await e.toucher(e.page.getByRole('dialog').getByRole('button', { name: 'S’entraîner', exact: true }))
    await repondre(e, 'faux')
    // La solution est vue : la même question ne valide plus
    await e.toucher(e.bouton('Recommencer cette question'))
    await repondre(e, 'juste')
    e.ok(await e.voir('Réussi avec aide'), 'même question après la solution : réussi avec aide')
    await e.toucher(e.bouton('Terminer', true))
    e.ok(await e.voir(/Réussi le .* · À revoir/), 'acquis manqué : « Réussi le … · À revoir »')
    await e.capture('acquis-a-revoir')
    await e.fin()
  },

  // Les quatre groupes validés en une question, sans ordre imposé ; notation reconnue
  async validations(nom) {
    const e = await appareil(nom, { largeur: 320, sombre: true, depart: actif })
    await ouvrirChapitre(e)
    for (const [c, comment] of [['Compléter le carré', 'juste'], ['Résoudre directement', 'sans-accolades'], ['Résoudre avec la formule', 'juste'], ['Résoudre en factorisant', 'juste']]) {
      await e.toucher(e.bouton(new RegExp(`^${c}.* sur \\d`)))
      if (c === 'Compléter le carré') await e.capture('groupe')
      await e.toucher(e.bouton('Valider en une question'))
      await repondre(e, comment)
      if (comment !== 'juste') {
        e.ok(await e.voir(/Écriture à corriger : il manque les accolades/), 'écriture à corriger signalée, réponse comptée juste')
        e.ok(!(await e.voir(/^Incorrecte$/)), 'aucun « Incorrecte » à côté d’une réponse comptée juste')
        await jusqua(async () => !(await e.page.locator('#mathalea-virtual-keyboard').isVisible()), { timeout: 5_000, quoi: 'clavier refermé après la vérification' })
        await e.capture('ecriture')
      }
      await e.toucher(e.bouton('Revenir au chapitre'))
      e.ok(await e.voir(new RegExp(`^${c}`)) && (await e.bouton(new RegExp(`^${c}.*1 sur \\d`)).count()), `« ${c} » validé en une question (${comment})`)
    }
    e.ok((await e.page.getByText(/^Réussi le/).count()) === 4, 'quatre savoir-faire réussis')
    await e.capture('chapitre')
    await e.page.goBack()
    await e.capture('chapitres')
    await e.fin()
  },

  // Second chapitre : degré 3 ou 4, puis équation avec une racine
  async superieur(nom) {
    const e = await appareil(nom, { depart: actif })
    await ouvrirChapitre(e, /Degré supérieur et racines/)
    await e.capture('chapitre')
    for (const c of ['Abaisser le degré', 'Éliminer une racine']) {
      await e.toucher(e.bouton(new RegExp(`^${c}`)))
      await e.toucher(e.bouton('Valider en une question'))
      await repondre(e, 'juste')
      await jusqua(async () => !(await e.page.locator('#mathalea-virtual-keyboard').isVisible()), { timeout: 5_000, quoi: 'clavier refermé après la vérification' })
      await e.capture(c === 'Abaisser le degré' ? 'degre' : 'racine')
      await e.toucher(e.bouton('Revenir au chapitre'))
      e.ok(await e.bouton(new RegExp(`^${c}.*1 sur \\d`)).count(), `« ${c} » validé en une question`)
    }
    await e.toucher(e.bouton('Faire le point'))
    await e.attendre('Question 1 sur 3 au maximum')
    e.ok((await savoirCourant(e)) === 'equation-bicarree', 'diagnostic : commence par l’équation bicarrée', await savoirCourant(e))
    await e.fin()
  },

  // Écriture impossible, puis exercice qui a changé pendant la pause ; texte agrandi
  async incidents(nom) {
    const e = await appareil(nom, { largeur: 320, texte: 1.3, depart: actif })
    await ouvrirChapitre(e)
    await e.capture('chapitre')
    await e.toucher(e.bouton('Faire le point'))
    await e.attendre('Question 1 sur 3 au maximum')
    await e.page.evaluate(() => {
      const vrai = Storage.prototype.setItem
      window.__reparer = () => (Storage.prototype.setItem = vrai)
      Storage.prototype.setItem = function (k, v) {
        if (k.startsWith('copie:entrainement:') && JSON.parse(v).tentatives.length) throw new Error('disque plein')
        return vrai.call(this, k, v)
      }
    })
    await saisir(e, 'juste')
    await e.toucher(e.bouton('Vérifier', true))
    await e.attendre('Réponse pas encore enregistrée')
    e.ok(!(await e.page.locator('footer').getByText(/^Réponse (?!pas)/).count()), 'écriture refusée : aucun verdict annoncé')
    await e.capture('non-enregistree')
    await e.page.evaluate(() => window.__reparer())
    await e.toucher(e.bouton('Enregistrer de nouveau'))
    await e.page.locator('footer').getByText(/^Réponse (?!pas)/).first().waitFor()
    e.ok((await e.seance()).tentatives.length === 1, 'enregistrée une seule fois')
    await suivante(e)
    const q = await courante(e)
    await e.toucher(e.bouton('Quitter'))
    await e.bouton('Reprendre le diagnostic').waitFor()
    // Nouvelle version de l'exercice : le tirage ne redonne plus cet énoncé
    await e.page.evaluate((id) => {
      for (const k of Object.keys(localStorage).filter((k) => k.startsWith('copie:entrainement:'))) {
        const s = JSON.parse(localStorage.getItem(k))
        for (const x of s.questions) if (x.id === id) x.enonce = 'Ancien énoncé : résoudre $x^2=4$'
        localStorage.setItem(k, JSON.stringify(s))
      }
    }, q.id)
    await e.relancer()
    await e.toucher(e.bouton('Reprendre le diagnostic'))
    await e.attendre('Cet exercice a changé depuis la pause')
    await e.capture('exercice-change')
    await e.toucher(e.bouton('Continuer avec une autre question'))
    await e.attendre('Question 2 sur 3 au maximum')
    const s = await e.seance()
    e.ok(s.tentatives.length === 1 && s.questions.find((x) => x.id === q.id).remplacee, 'question remplacée sans faute ni place perdue')
    await e.fin()
  },
}

await Promise.all(
  Object.entries(scenarios)
    .filter(([n]) => !process.env.SEUL || process.env.SEUL === n)
    .map(([n, f]) =>
      f(n).catch(async (err) => {
        echecs++
        console.log('✘', `${n} :`, err.message.split('\n').slice(0, 4).join(' '), err.stack.split('\n').find((l) => l.includes('entrainement.mjs')) ?? '')
        for (const c of nav.contexts()) for (const p of c.pages()) if (CAPTURES) await p.screenshot({ path: join(CAPTURES, `echec-${n}-${nav.contexts().indexOf(c)}.png`) }).catch(() => {})
      }),
    ),
)
await nav.close()
console.log(echecs ? `${echecs} ÉCHEC(S)` : 'TOUT VERT')
process.exit(echecs ? 1 : 0)
