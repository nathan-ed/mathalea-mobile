// Saisie d'une réponse au clavier virtuel de MathALÉA, touche par touche,
// comme un élève sur son téléphone : aucune frappe au clavier physique, aucune
// valeur écrite dans le champ (Nathan, 8 décembre 2026 : « vraiment voir si le
// clavier fonctionnait », pas « rentrer à la main d'une manière bizarre les
// réponses »).
//
// 1. Chaque touche du clavier affiché (toutes ses pages, et le clavier
//    alphanumérique s'il est proposé) est sondée une fois : la commande
//    MathLive qu'elle envoie est relevée sans être exécutée
//    (`executeCommand` intercepté pendant la sonde).
// 2. Un plan cherche une suite de touches qui écrit la réponse attendue :
//    touches littérales (« 3 », « x= », « \infty »), gabarits à trous
//    (« \frac{#@}{#1} », « \sqrt{#1} », « \ln(#0) ») remplis l'un après
//    l'autre, avec la flèche « Avancer le curseur » pour passer au trou
//    suivant et sortir de la structure.
// 3. Les touches sont touchées au doigt (changement de page du clavier
//    compris), puis le champ est relu.
// Aucune suite de touches : défaut du clavier, rapporté avec la réponse et les
// touches proposées.
import { jusqua, pagePrete } from './attente.mjs'

/** Défauts relevés : un par champ qu'aucune suite de touches ne sait écrire */
export const defautsClavier = []

// ---------------------------------------------------------------- LaTeX

const ESPACES = new Set(['\\,', '\\;', '\\:', '\\!', '~', '\\ ', '\\quad', '\\qquad', '\\thinspace', '\\medspace'])
const RETIRES = new Set(['\\left', '\\right', '\\bigl', '\\bigr', '\\Bigl', '\\Bigr', '\\big', '\\Big', '\\displaystyle', '\\limits'])
const EQUIVALENTS = {
  '\\lparen': '(',
  '\\rparen': ')',
  '\\lbrack': '[',
  '\\rbrack': ']',
  '\\lbrace': '\\{',
  '\\rbrace': '\\}',
  '\\dfrac': '\\frac',
  '\\tfrac': '\\frac',
  '\\le': '\\leq',
  '\\ge': '\\geq',
  '\\leqslant': '\\leq',
  '\\geqslant': '\\geq',
  '\\exponentialE': 'e',
  '\\differentialD': 'd',
  '\\lvert': '|',
  '\\rvert': '|',
  '\\vert': '|',
  '\\mid': '|',
  '\\varnothing': '\\emptyset',
}
const PLACE = '#P'
const PLACE_AVANT = '#@'

/** Découpe du LaTeX en unités : commande, caractère, trou de gabarit */
export function decouper(latex) {
  const t = []
  for (let i = 0; i < latex.length; ) {
    const c = latex[i]
    if (c === '\\') {
      const m = /^\\([a-zA-Z]+|.)/.exec(latex.slice(i))
      t.push(m[0])
      i += m[0].length
      // Espace qui suit une commande en lettres : séparateur, pas une unité
      continue
    }
    if (c === '#' && /[0-9@?]/.test(latex[i + 1] ?? '')) {
      t.push(latex[i + 1] === '@' ? PLACE_AVANT : PLACE)
      i += 2
      continue
    }
    if (!/\s/.test(c)) t.push(c)
    i++
  }
  return t
}

/** Forme commune à la réponse attendue, aux touches et au champ relu */
export function normaliser(tokens) {
  let t = tokens.filter((x) => !ESPACES.has(x) && !RETIRES.has(x)).map((x) => EQUIVALENTS[x] ?? x)
  const sortie = []
  for (let i = 0; i < t.length; i++) {
    const x = t[i]
    // {,} : virgule décimale
    if (x === '{' && t[i + 1] === ',' && t[i + 2] === '}') {
      sortie.push(',')
      i += 2
      continue
    }
    // \mathrm{e}, \operatorname{ln}, \text{…} d'une lettre : la lettre ou la fonction
    if ((x === '\\mathrm' || x === '\\operatorname' || x === '\\mathit') && t[i + 1] === '{') {
      const fin = t.indexOf('}', i + 2)
      const mot = t.slice(i + 2, fin).join('')
      if (fin > 0 && /^[a-zA-Z]+$/.test(mot)) {
        sortie.push(mot.length === 1 ? mot : `\\${mot}`)
        i = fin
        continue
      }
    }
    sortie.push(x)
  }
  // Exposant ou indice d'une seule unité : toujours entre accolades
  const avecAccolades = []
  for (let i = 0; i < sortie.length; i++) {
    const x = sortie[i]
    avecAccolades.push(x)
    if ((x === '^' || x === '_') && sortie[i + 1] !== undefined && sortie[i + 1] !== '{') {
      avecAccolades.push('{', sortie[i + 1], '}')
      i++
    }
  }
  // Groupes {…} inutiles autour d'une unité qui n'est pas un argument
  return avecAccolades
}

export const formeDe = (latex) => normaliser(decouper(latex)).join(' ')

// ---------------------------------------------------------------- plan

const egal = (t, i, lit) => lit.every((x, j) => t[i + j] === x)

/** Morceau t[i..k[ équilibré en accolades et en parenthèses */
function equilibre(t, i, k) {
  let a = 0
  let p = 0
  for (let j = i; j < k; j++) {
    if (t[j] === '{') a++
    else if (t[j] === '}') a--
    else if (t[j] === '(') p++
    else if (t[j] === ')') p--
    if (a < 0 || p < 0) return false
  }
  return a === 0 && p === 0
}

/**
 * Touches sondées → éléments de plan. Une touche d'insertion devient un
 * littéral (suite d'unités) ou un gabarit (littéraux séparés par des trous).
 */
function preparer(touches) {
  const litteraux = []
  const gabarits = []
  let avancer = null
  for (const touche of touches) {
    const c = touche.commande
    if (!c) continue
    const nomCommande = Array.isArray(c) ? (c[0] === 'performWithFeedback' ? c[1] : c[0]) : c
    if (nomCommande === 'moveToNextChar' || nomCommande === 'moveToNextPlaceholder') {
      avancer ??= touche
      continue
    }
    if (!Array.isArray(c) || c[0] !== 'insert' || typeof c[1] !== 'string') continue
    let t = normaliser(decouper(c[1]))
    // Trou d'ouverture « #@ » en tête (« #@^{#0} ») : la base est déjà écrite
    if (t[0] === PLACE_AVANT) t = t.slice(1)
    if (t.length === 0) continue
    if (!t.includes(PLACE) && !t.includes(PLACE_AVANT)) {
      litteraux.push({ touche, t })
      continue
    }
    const morceaux = [[]]
    const trous = []
    for (const x of t) {
      if (x === PLACE || x === PLACE_AVANT) {
        trous.push(x)
        morceaux.push([])
      } else morceaux.at(-1).push(x)
    }
    gabarits.push({ touche, morceaux, trous })
  }
  // Les plus longs d'abord : « x= » avant « x »
  litteraux.sort((a, b) => b.t.length - a.t.length)
  return { litteraux, gabarits, avancer }
}

/**
 * Plan pour écrire t[i..fin[ : liste d'actions { touche } ; null sinon.
 * `ordre` : 'avant' (touche du gabarit puis contenu du premier trou) ou
 * 'apres' (contenu puis touche, que MathLive range dans le trou « #@ »).
 */
function planifier(t, i, fin, outils, ordre, profondeur = 0) {
  if (i === fin) return []
  if (profondeur > 40) return null
  for (const { touche, t: lit } of outils.litteraux) {
    if (i + lit.length > fin || !egal(t, i, lit)) continue
    const suite = planifier(t, i + lit.length, fin, outils, ordre, profondeur + 1)
    if (suite) return [{ touche }, ...suite]
  }
  for (const g of outils.gabarits) {
    if (!outils.avancer) break
    const r = remplirGabarit(t, i, fin, g, outils, ordre, profondeur)
    if (r) return r
  }
  return null
}

function remplirGabarit(t, i, fin, g, outils, ordre, profondeur) {
  const [tete, ...reste] = g.morceaux
  if (i + tete.length > fin || !egal(t, i, tete)) return null
  // Chaque trou : un morceau équilibré jusqu'au littéral qui suit
  const essayer = (pos, k, contenus) => {
    if (k === g.trous.length) return pos
    const lit = reste[k]
    for (let e = pos; e + lit.length <= fin; e++) {
      if (!egal(t, e, lit) || !equilibre(t, pos, e)) continue
      contenus.push([pos, e])
      const r = essayer(e + lit.length, k + 1, contenus)
      if (r !== null) return r
      contenus.pop()
    }
    return null
  }
  const contenus = []
  const apres = essayer(i + tete.length, 0, contenus)
  if (apres === null) return null
  const plans = contenus.map(([a, b]) => planifier(t, a, b, outils, ordre, profondeur + 1))
  if (plans.some((p) => p === null)) return null
  const suite = planifier(t, apres, fin, outils, ordre, profondeur + 1)
  if (!suite) return null
  const actions = []
  const avancer = { touche: outils.avancer }
  if (ordre === 'apres' && g.trous[0] === PLACE_AVANT && plans[0].length) {
    // Contenu du premier trou écrit avant la touche, qui l'englobe
    // MathLive place le curseur dans le trou suivant
    actions.push(...plans[0], { touche: g.touche })
    plans.slice(1).forEach((p, k) => actions.push(...(k ? [avancer] : []), ...p))
  } else {
    actions.push({ touche: g.touche })
    plans.forEach((p, k) => actions.push(...(k ? [avancer] : []), ...p))
  }
  actions.push(avancer)
  return [...actions, ...suite]
}

/** Plans possibles pour une réponse, du plus naturel au moins naturel */
export function plans(latex, touches) {
  const t = normaliser(decouper(latex))
  const outils = preparer(touches)
  const resultat = []
  for (const ordre of ['avant', 'apres']) {
    const p = planifier(t, 0, t.length, outils, ordre)
    if (p && !resultat.some((q) => JSON.stringify(q) === JSON.stringify(p))) resultat.push(p)
  }
  return resultat
}

// ---------------------------------------------------------------- page

const CLAVIER = '#mathalea-virtual-keyboard'

/** Interception de executeCommand des champs MathLive (une fois par page) */
async function installerSonde(page) {
  await page.evaluate(async () => {
    if (window.__sondeInstallee) return
    const C = await customElements.whenDefined('math-field')
    const avant = C.prototype.executeCommand
    C.prototype.executeCommand = function (...args) {
      if (window.__sonde) {
        window.__sondeCommande = args[0]
        return true
      }
      return avant.apply(this, args)
    }
    window.__sondeInstallee = true
  })
}

/**
 * Touches du clavier affiché, sondées sur toutes ses vues : pages (flèches
 * du clavier en ligne) et clavier alphanumérique. Chaque touche porte sa vue.
 */
async function sonderClavier(page) {
  return page.evaluate(async (sel) => {
    const image = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    const clavier = () => document.querySelector(sel)
    const bouton = (id) => {
      const b = clavier()?.querySelector(`#${id}`)
      return b && !b.disabled && getComputedStyle(b).display !== 'none' && getComputedStyle(b).visibility !== 'hidden' ? b : null
    }
    const nomDe = (b) => [...b.classList].find((c) => c.startsWith('key--'))?.slice(5)
    const touches = []
    const vu = new Set()
    const sonderVue = (vue) => {
      for (const b of clavier().querySelectorAll('button')) {
        const nom = nomDe(b)
        if (!nom || b.disabled) continue
        const cle = `${vue.alpha}|${nom}`
        if (vu.has(cle)) continue
        vu.add(cle)
        window.__sonde = true
        window.__sondeCommande = undefined
        try {
          b.click()
        } finally {
          window.__sonde = false
        }
        touches.push({ nom, commande: window.__sondeCommande ?? null, vue: { ...vue }, texte: b.innerText.trim() })
      }
    }
    // Pages du clavier en ligne : tout à droite (page 0), puis vers la gauche
    let pas = 0
    while (bouton('kb-nav-right') && pas++ < 20) {
      bouton('kb-nav-right').click()
      await image()
    }
    let numero = 0
    sonderVue({ alpha: false, page: 0 })
    while (bouton('kb-nav-left') && numero < 20) {
      bouton('kb-nav-left').click()
      await image()
      sonderVue({ alpha: false, page: ++numero })
    }
    // Retour à la première page
    while (bouton('kb-nav-right')) {
      bouton('kb-nav-right').click()
      await image()
    }
    // Clavier alphanumérique, s'il est proposé
    if (bouton('kb-nav-alpha')) {
      bouton('kb-nav-alpha').click()
      await image()
      sonderVue({ alpha: true, page: 0 })
      bouton('kb-nav-alpha').click()
      await image()
    }
    return touches
  }, CLAVIER)
}

/** Les touches sans commande MathLive (lettres de l'alphanumérique) insèrent leur texte */
function completer(touches) {
  return touches.map((x) => (x.commande == null && x.vue.alpha && x.texte.length === 1 ? { ...x, commande: ['insert', x.texte] } : x))
}

/** Change la vue du clavier comme un élève : flèches de page, bouton alphanumérique */
async function allerA(e, toucher, vue, etat) {
  const page = e.page
  if (vue.alpha !== etat.alpha) {
    await toucher(e, page.locator(`${CLAVIER} #kb-nav-alpha`))
    await pagePrete(page)
    etat.alpha = vue.alpha
    etat.page = 0
  }
  while (!vue.alpha && etat.page !== vue.page) {
    const vers = vue.page > etat.page ? 'kb-nav-left' : 'kb-nav-right'
    await toucher(e, page.locator(`${CLAVIER} #${vers}`))
    await pagePrete(page)
    etat.page += vue.page > etat.page ? 1 : -1
  }
}

const valeurDe = (champ) => champ.evaluate((el) => (el.getValue ? el.getValue('latex-unstyled') : el.value) ?? '')

/**
 * Écrit `latex` dans le champ MathLive au clavier de MathALÉA. Le champ doit
 * avoir le focus et le clavier être ouvert. Renvoie true si le champ relu a
 * la forme de la réponse, false sinon (défaut ajouté à `defautsClavier`).
 * `lire` : lecture du champ (par défaut sa valeur, sinon un trou).
 */
export async function taperAuClavier(e, champ, latex, { toucher, quoi = '', lire = () => valeurDe(champ), vider = () => champ.evaluate((el) => el.setValue?.('')) } = {}) {
  const page = e.page
  await installerSonde(page)
  await jusqua(() => page.locator(CLAVIER).isVisible(), { timeout: 10_000, quoi: 'clavier de MathALÉA ouvert' }).catch(() => {})
  if (!(await page.locator(CLAVIER).isVisible())) {
    defautsClavier.push({ quoi, attendu: latex, raison: 'clavier de MathALÉA absent' })
    return false
  }
  await pagePrete(page)
  const touches = completer(await sonderClavier(page))
  const candidats = plans(latex, touches)
  if (!candidats.length) {
    const proposees = [...new Set(touches.filter((x) => x.commande).map((x) => (Array.isArray(x.commande) && x.commande[0] === 'insert' ? x.commande[1] : x.nom)))]
    defautsClavier.push({ quoi, attendu: latex, raison: 'aucune suite de touches', touches: proposees })
    return false
  }
  const voulu = formeDe(latex)
  let lu = ''
  for (const plan of candidats) {
    await vider()
    const etat = { alpha: false, page: 0 }
    for (const { touche } of plan) {
      await allerA(e, toucher, touche.vue, etat)
      const bouton = page.locator(`${CLAVIER} button[class~=${JSON.stringify(`key--${touche.nom}`)}]`).first()
      await bouton.scrollIntoViewIfNeeded().catch(() => {})
      await toucher(e, bouton)
    }
    // Retour à la première page du clavier, pour le champ suivant
    await allerA(e, toucher, { alpha: false, page: 0 }, etat)
    await pagePrete(page)
    lu = await lire()
    if (formeDe(lu) === voulu) return true
  }
  defautsClavier.push({ quoi, attendu: latex, raison: `champ relu « ${lu} »` })
  return false
}

/** Éléments d'une réponse en liste (« Ajouter »), découpés comme MathALÉA (decoupeListe) */
export function decouperListe(valeur) {
  let v = valeur.trim().replace(/^\\left\\\{|\\right\\\}$/g, '')
  if (/^\\\{.*\\\}$/.test(v)) v = v.slice(2, -2)
  const elements = []
  let profondeur = 0
  let courant = ''
  for (const c of v) {
    if ('({['.includes(c)) profondeur++
    else if (')}]'.includes(c)) profondeur--
    if (c === ';' && profondeur === 0) {
      elements.push(courant)
      courant = ''
    } else courant += c
  }
  elements.push(courant)
  return elements.map((x) => x.trim()).filter((x) => x !== '')
}

/**
 * Trou `nom` d'un champ à trous : toucher le trou, comme l'élève, puis taper
 * au clavier de MathALÉA. Renvoie false si le trou n'a pas reçu la réponse.
 */
export async function taperDansTrouClavier(e, champ, nom, latex, { toucher, quoi = '' } = {}) {
  const page = e.page
  const centre = await champ.evaluate((el, nom) => {
    const ids = el.getPrompts?.() ?? []
    const k = ids.indexOf(nom)
    const trous = [...(el.shadowRoot?.querySelectorAll('.ML__prompt') ?? [])]
    const t = trous[k]
    if (!t) return null
    t.scrollIntoView({ block: 'center' })
    const r = t.getBoundingClientRect()
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
  }, nom)
  if (!centre) {
    defautsClavier.push({ quoi, attendu: latex, raison: `trou ${nom} introuvable` })
    return false
  }
  await (e.touche ? page.touchscreen.tap(centre.x, centre.y) : page.mouse.click(centre.x, centre.y))
  await pagePrete(page)
  return taperAuClavier(e, champ, latex, {
    toucher,
    quoi,
    lire: () => champ.evaluate((el, nom) => el.getPromptValue(nom), nom),
    vider: () => champ.evaluate((el, nom) => el.setPromptValue(nom, '', { mode: 'math' }), nom),
  })
}
