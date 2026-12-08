// Moteur MathALÉA embarquable : génération, affichage et vérification des
// exercices, sans l'application (menus, URL, exports). Il est construit à part
// (`pnpm build:moteur`) et chargé à l'exécution par une application hôte, qui
// peut ainsi recevoir les nouveaux exercices sans être mise à jour.
// L'API est versionnée par API_MOTEUR : l'hôte refuse un moteur incompatible.
// En premier : fonctions absentes de Safari 15.4 (iOS 15)
import './compat'
import Figure from 'apigeom'
import Sketch from 'apigeom/src/elements/calculus/Sketch'
import TextByPosition from 'apigeom/src/elements/text/TextByPosition'
import 'boxicons/css/boxicons.min.css'
import 'katex/dist/katex.min.css'
import seedrandom from 'seedrandom'
import { mount, unmount } from 'svelte'
import '../app.css'

import Keyboard from '../components/keyboard/Keyboard.svelte'

import { composeQuestionContext } from '../lib/components/questionContext'
import {
  addCliqueFigureElementToQuestion,
  verifQuestionCliqueFigure,
} from '../lib/customElements/CliqueFigureElement'
import {
  listOfCustomElements,
  mathaleaCustomElementsRegistry,
} from '../lib/customElements/MathaleaCustomElement'
import {
  exerciceContientCliqueFigure,
  uniformiseResults,
} from '../lib/interactif/gestionInteractif'
import {
  mathaleaFormatExercice,
  mathaleaGenerateSeed,
  mathaleaHandleExerciceSimple,
  mathaleaHandleParamOfOneExercice,
  mathaleaLoadExerciceFromUuid,
  mathaleaRenderDiv,
} from '../lib/mathalea'
import { mathaleaWriteStudentPreviousAnswers } from '../lib/mathaleaUtils'
import { referentielLocale } from '../lib/stores/languagesStore'
import {
  interactivityTypeToCustomElementFormat,
  type IExercice,
  type InterfaceParams,
} from '../lib/types'
import { loadMathLive } from '../modules/loaders'
import katex from 'katex'
import {
  buildTypstDocument,
  defaultTypstDocumentOptions,
  type TypstDocumentOptions,
  type TypstExerciseInput,
} from '../components/setup/typst/buildTypstDocument'
import {
  escapeTypstText,
  htmlToTypst,
} from '../components/setup/typst/latexToTypst'
import { context } from '../modules/context'
import { codeToLevelTitle, getAllEndings } from '../lib/components/refUtils'
import { sortArrayOfResourcesBasedOnPathThenId } from '../lib/components/sorting'
import {
  isExerciceItemInReferentiel,
  isJSONReferentielEnding,
  type JSONReferentielObject,
} from '../lib/types/referentiels'
import Exercice from '../exercices/Exercice'
import uuidToUrl from '../json/uuidsToUrlFR.json'
import { uuidCourant } from '../lib/uuidsRemplaces'
import { uuidSelonReferentiel } from '../lib/versionsSuisses'
import { estHorsMoteur } from './horsMoteur'
import { construireArbre } from './referentiel'
import { creerLesMoteursDeCalcul } from './aLaDemande'

export const API_MOTEUR = 1
export const VERSION_MOTEUR: string =
  typeof __MOTEUR_VERSION__ === 'string' ? __MOTEUR_VERSION__ : 'dev'

declare const __MOTEUR_VERSION__: string | undefined

export interface ParamsExercice {
  uuid: string
  id?: string
  nbQuestions?: number
  sup?: string
  sup2?: string
  sup3?: string
  sup4?: string
  sup5?: string
  alea?: string
  /** false : énoncés sans champs de réponse ni QCM cliquables (export, impression). Par défaut : true */
  interactif?: boolean
}

export interface QuestionPreparee {
  contexte: string // consigne et introduction communes, à garder visibles
  enonce: string
  correction: string
  interactive: boolean
  // Une case laissée vide fait partie de la bonne réponse (« laisser vides les
  // lignes inutiles ») : Vérifier doit marcher sans saisie
  videAccepte: boolean
}

export interface ExercicePrepare {
  uuid: string
  titre: string
  graine: string
  numero: number
  questions: QuestionPreparee[]
  // Objet MathALÉA, à repasser tel quel à verifier()
  interne: IExercice
  // Exercice laissé hors du moteur de l'app (horsMoteur.ts) : aucune question
  horsMoteur?: true
}

export interface ResultatVerification {
  juste: boolean
  points: number
  total: number
  retour: string // message de MathALÉA (HTML), vide le plus souvent
  reponses: Record<string, string>
}

let initialise = false
// Exercices préparés, par numéro : afficher() active leurs figures à cliquer
const exercicesPrepares = new Map<number, IExercice>()

/**
 * Facultatif, quand rien ne presse (après initialiser) : prépare d'avance ce
 * que le premier exercice ferait attendre, une tâche courte à la fois, chacune
 * après `attendre` si l'hôte le donne (les moteurs de calcul, créés au premier
 * usage : aLaDemande.ts).
 */
export async function prechauffer(
  attendre?: () => Promise<unknown>,
): Promise<void> {
  await creerLesMoteursDeCalcul(attendre)
}

/** À appeler une fois avant le premier exercice */
export async function initialiser() {
  if (initialise) return
  initialise = true
  // Hors du site, aucune remontée d'erreur (bugsnag) : simple journal local
  if (typeof window.notify !== 'function') {
    window.notify = (message: unknown) => console.warn('[moteur]', message)
  }
  // Les tracés à main levée (MainLevee, roughjs) s'appuient sur le conteneur
  // du site : sans lui, leurs segments disparaissent des figures
  if (!document.getElementById('appMathalea')) {
    const conteneur = document.createElement('div')
    conteneur.id = 'appMathalea'
    conteneur.hidden = true
    document.body.appendChild(conteneur)
  }
  await loadMathLive()
}

/**
 * Langue du référentiel : en fr-CH, MathALÉA adapte notations et vocabulaire
 * (\cdot, préimage…). À fixer avant de générer les exercices.
 */
export function definirLangue(langue: 'fr-FR' | 'fr-CH') {
  referentielLocale.set(langue)
}

/** Chemin de l'exercice dans src/exercices (comme mathaleaLoadExerciceFromUuid) */
function cheminExercice(uuid: string): string | undefined {
  return uuidToUrl[
    uuidSelonReferentiel(uuidCourant(uuid)) as keyof typeof uuidToUrl
  ] as string | undefined
}

/**
 * Exercice de MathALÉA, ou exercice vide (aucune question) pour un exercice
 * laissé hors du moteur (horsMoteur.ts) : l'hôte le traite comme un exercice
 * que ce moteur ne connaît pas, sans les nouvelles tentatives ni les appels
 * réseau de mathaleaLoadExerciceFromUuid sur un module absent.
 */
async function chargerExercice(uuid: string): Promise<IExercice> {
  const chemin = cheminExercice(uuid)
  if (chemin && estHorsMoteur(chemin)) {
    const vide = new Exercice()
    vide.titre = ''
    vide.nouvelleVersion = () => {}
    return vide as unknown as IExercice
  }
  return mathaleaLoadExerciceFromUuid(uuid)
}

/**
 * Charge et génère un exercice. Sans graine, une nouvelle est tirée : l'hôte
 * la conserve (ExercicePrepare.graine) pour régénérer exactement les mêmes valeurs.
 * `numero` fixe les identifiants des champs (champTexteEx<numero>Q<i>) : deux
 * exercices affichés en même temps doivent avoir des numéros différents.
 */
export async function preparerExercice(
  params: ParamsExercice,
  numero: number,
): Promise<ExercicePrepare> {
  const exercice = await chargerExercice(params.uuid)
  const interactif = params.interactif !== false
  const p: InterfaceParams = {
    ...params,
    alea: params.alea ?? mathaleaGenerateSeed(),
    interactif: interactif ? '1' : '0',
  } as InterfaceParams
  mathaleaHandleParamOfOneExercice(exercice, p)
  exercice.interactif = interactif
  exercice.numeroExercice = numero
  if (exercice.typeExercice === 'simple') {
    mathaleaHandleExerciceSimple(exercice, interactif, numero)
  } else if (typeof exercice.nouvelleVersionWrapper === 'function') {
    seedrandom(String(exercice.seed), { global: true })
    exercice.nouvelleVersionWrapper(numero)
  }
  sansEspacesExiges(exercice)
  exercicesPrepares.set(numero, exercice)
  const contexte = mathaleaFormatExercice(composeQuestionContext(exercice))
  const enonces = (exercice.listeQuestions ?? []).map((enonce) =>
    mathaleaFormatExercice(enonce),
  )
  const questions = enonces.map((html, i) => ({
    contexte,
    enonce: html,
    correction: mathaleaFormatExercice(exercice.listeCorrections?.[i] ?? ''),
    interactive: indicesDeLaQuestion(exercice, i, enonces).length > 0,
    videAccepte: indicesDeLaQuestion(exercice, i, enonces).some((k) =>
      contientValeurVide(exercice.autoCorrection?.[k]?.valeur),
    ),
  }))
  return {
    uuid: params.uuid,
    titre: exercice.titre ?? '',
    graine: String(exercice.seed),
    numero,
    questions,
    interne: exercice,
    ...(estHorsMoteur(cheminExercice(params.uuid) ?? '') ? { horsMoteur: true as const } : {}),
  }
}

/**
 * Les espaces entre les classes de chiffres (« 12 345 ») ne sont jamais
 * exigés : un champ MathLive n'accepte pas d'espace tapé au clavier du
 * téléphone. L'option nombreAvecEspace est retirée des réponses attendues,
 * qui sont alors comparées comme des nombres (avec ou sans espaces).
 */
function sansEspacesExiges(exercice: IExercice) {
  const vus = new Set<object>()
  let retire = false
  const parcourir = (x: unknown, profondeur: number) => {
    if (x == null || typeof x !== 'object' || vus.has(x) || profondeur > 6)
      return
    vus.add(x)
    const o = x as Record<string, unknown>
    if ('nombreAvecEspace' in o) {
      delete o.nombreAvecEspace
      retire = true
    }
    for (const v of Object.values(o)) parcourir(v, profondeur + 1)
  }
  for (const ac of exercice.autoCorrection ?? []) {
    if (ac?.valeur != null) parcourir(ac.valeur, 0)
    if (ac?.reponse != null) parcourir(ac.reponse, 0)
  }
  if (!retire) return
  // La consigne ne demande plus les espaces
  const sansConsigne = (t: string) =>
    t
      .replace(/\s*Penser(?:, si besoin,)? à mettre les espaces nécessaires\./g, '')
      .replace(/ sans oublier les espaces\./g, '.')
  if (typeof exercice.consigne === 'string')
    exercice.consigne = sansConsigne(exercice.consigne)
  if (typeof exercice.introduction === 'string')
    exercice.introduction = sansConsigne(exercice.introduction)
  exercice.listeQuestions = (exercice.listeQuestions ?? []).map(sansConsigne)
}

/**
 * Rend un élément déjà inséré dans le document : formules KaTeX, champs
 * MathLive, figures. À appeler après chaque insertion de HTML du moteur.
 */
export async function afficher(element: HTMLElement) {
  mathaleaRenderDiv(element, -1)
  await loadMathLive(element)
  activerCliqueFigures(element)
  ajusterFigures(element)
  document.dispatchEvent(new CustomEvent('exercicesAffiches'))
  // Les figures apigeom se montent après coup (mathalea-dom-ready)
  requestAnimationFrame(() => ajusterFigures(element))
  setTimeout(() => ajusterFigures(element), 400)
}

/**
 * Réduit les figures mathalea2d plus larges que l'élément (95 % de sa largeur),
 * étiquettes KaTeX comprises. Même calcul que adjustMathalea2dFiguresWidth
 * (ExerciceMathaleaVueEleve.svelte). À rappeler si la largeur change (rotation).
 */
export function ajusterFigures(element: HTMLElement) {
  const largeur = element.clientWidth
  if (!largeur) return
  ajusterApigeom(element, largeur)
  for (const figure of element.querySelectorAll<SVGElement>('.mathalea2d')) {
    const d = figure.dataset
    if (!d.widthInitiale) d.widthInitiale = figure.getAttribute('width') ?? ''
    if (!d.heightInitiale)
      d.heightInitiale = figure.getAttribute('height') ?? ''
    const largeurInitiale = Number(d.widthInitiale)
    if (!largeurInitiale) continue
    const coef = Math.min(1, (largeur * 0.95) / largeurInitiale)
    figure.setAttribute('width', String(largeurInitiale * coef))
    figure.setAttribute('height', String(Number(d.heightInitiale) * coef))
    for (const etiquette of figure.parentElement?.querySelectorAll<HTMLElement>(
      'div.divLatex',
    ) ?? []) {
      // Figure apigeom statique (correction de canc3a-2026-Q26) : ses
      // étiquettes n'ont que leur position dans le style, sans data-top ni
      // data-left. Sans ces lignes, elles partaient toutes en haut à gauche
      // (même relevé que adjustMathalea2dFiguresWidth, sizeTools.ts)
      if (!etiquette.dataset.top)
        etiquette.dataset.top = etiquette.style.top.replace('px', '')
      if (!etiquette.dataset.left)
        etiquette.dataset.left = etiquette.style.left.replace('px', '')
      etiquette.style.setProperty(
        'top',
        `${Number(etiquette.dataset.top ?? 0) * coef}px`,
      )
      etiquette.style.setProperty(
        'left',
        `${Number(etiquette.dataset.left ?? 0) * coef}px`,
      )
    }
  }
}

/**
 * « Cliquer sur la bonne figure » (clique-figure) : le site rend les figures
 * cliquables après les avoir affichées (prepareExerciceCliqueFigure, dans
 * QuestionParPage.svelte et ExerciceMathaleaVueEleve.svelte). Sans cela, un
 * toucher sur une figure ne fait rien. Ici, pour chaque question affichée
 * dans l'élément ; l'élément d'une question affichée auparavant (autre page)
 * est remplacé.
 */
function activerCliqueFigures(element: HTMLElement) {
  for (const [n, exercice] of exercicesPrepares) {
    if (!exercice.interactif || !exerciceContientCliqueFigure(exercice)) continue
    ;(exercice.listeQuestions ?? []).forEach((_, i) => {
      if (!element.querySelector(`[id^="cliquefigure"][id$="Ex${n}Q${i}"]`))
        return
      const id = `clique-figureEx${n}Q${i}`
      if (element.querySelector(`#${id}`)) return
      for (const ancien of document.querySelectorAll(`#${id}`)) ancien.remove()
      addCliqueFigureElementToQuestion(exercice, i)
    })
  }
}

/**
 * Figures apigeom plus larges que l'élément (droite graduée de 650 px sur un
 * téléphone) : réduites par leur propre zoom (événement zoomChanged de
 * figureApigeom, comme le zoom du site), qui garde la fenêtre mathématique et
 * recalcule la position des clics. Sans cela, une partie de la figure sort de
 * l'écran et ne peut plus être touchée.
 */
function ajusterApigeom(element: HTMLElement, largeur: number) {
  for (const conteneur of element.querySelectorAll<HTMLElement>(
    'div[id^="apigeomEx"]',
  )) {
    const svg = conteneur.querySelector('svg')
    const zoom = Number(conteneur.dataset.zoomMoteur ?? 1)
    const naturelle = (svg?.getBoundingClientRect().width ?? 0) / zoom
    if (!naturelle) continue
    // Place réelle : du bord gauche de la figure (retrait d'une liste a), b)…)
    // au bord droit de l'élément, et non 95 % de l'élément (l'esquisse de
    // 3mA3-2 ne prenait que 258 pixels sur 390)
    const place = Math.min(
      largeur * 0.95,
      element.getBoundingClientRect().right -
        conteneur.getBoundingClientRect().left -
        4,
    )
    const voulu = Math.min(1, place / naturelle)
    if (Math.abs(voulu - zoom) < 0.01) continue
    conteneur.dataset.zoomMoteur = String(voulu)
    document.dispatchEvent(
      new CustomEvent('zoomChanged', {
        detail: { container: conteneur, zoom: voulu },
      }),
    )
  }
}

// Esquisses (apigeom) dont la copie enregistrée va être rechargée, par id de
// figure. Une esquisse rechargée garde ses points et asymptotes venus des
// réponses a), b), c) tels qu'enregistrés : sans cela, elle réapplique les
// derniers éléments reportés par relieEsquisse, qui peuvent venir des champs
// encore vides de la question remontée (un « change » de l'essai arrivé
// pendant la relecture). Ses points disparaissaient, l'esquisse juste était
// notée 0 sur 3 à la fin de l'essai (4mExpLog-8, décembre 2026). Les
// réponses a), b), c) restaurées les reportent ensuite comme d'habitude.
const esquissesRestaurees = new Set<string>()
const loadJson = Figure.prototype.loadJson
Figure.prototype.loadJson = function (
  this: Figure,
  ...args: Parameters<Figure['loadJson']>
) {
  if (esquissesRestaurees.delete(this.id)) this.sketchImports = undefined
  return loadJson.apply(this, args)
}

// Étiquettes des figures apigeom (graduations des axes) : à chaque
// déplacement de la vue, TextByPosition.update écrit la position d'une
// étiquette puis lit sa boîte (getBoundingClientRect) pour la masquer hors du
// repère. Écriture puis lecture, étiquette après étiquette : le navigateur
// refait la mise en page de toute la séance une trentaine de fois par
// mouvement du doigt. Glisser ou pincer une esquisse prenait 0,2 à 0,7 s par
// mouvement sur un ordinateur, bien plus sur un téléphone (décembre 2026).
// Ici les positions s'écrivent tout de suite et les boîtes se lisent toutes
// ensemble à l'image suivante : une seule mise en page.
const etiquettesAVerifier = new Set<TextByPosition>()
let verificationPrevue = false
function verifierEtiquettes() {
  verificationPrevue = false
  const lues = [...etiquettesAVerifier].map((t) => {
    const div = t.div as HTMLDivElement | null
    const svg = t.figure?.svg
    return {
      div,
      d: div?.isConnected ? div.getBoundingClientRect() : undefined,
      s: svg?.isConnected ? svg.getBoundingClientRect() : undefined,
    }
  })
  etiquettesAVerifier.clear()
  for (const { div, d, s } of lues) {
    if (!div || !d || !s) continue
    const dehors =
      d.right < s.left || d.left > s.right || d.bottom < s.top || d.top > s.bottom
    div.style.visibility = dehors ? 'hidden' : 'visible'
  }
}
// Le placement d'une étiquette ancrée à droite (graduations de l'axe des
// ordonnées) lit aussi la largeur de la figure (clientWidth) : même
// recalcul de mise en page à chaque étiquette. Cette largeur ne change pas
// pendant un geste : elle est lue une fois par image.
const largeurs = new WeakMap<HTMLElement, number>()
function largeurParImage(div: HTMLElement) {
  if (Object.prototype.hasOwnProperty.call(div, 'clientWidth')) return
  const lire = Object.getOwnPropertyDescriptor(Element.prototype, 'clientWidth')
    ?.get as (this: Element) => number
  Object.defineProperty(div, 'clientWidth', {
    configurable: true,
    get() {
      let l = largeurs.get(div)
      if (l === undefined) {
        l = lire.call(div)
        largeurs.set(div, l)
        requestAnimationFrame(() => largeurs.delete(div))
      }
      return l
    },
  })
}
const proprieteX = Object.getOwnPropertyDescriptor(TextByPosition.prototype, 'x')
if (proprieteX?.set) {
  const ecrireX = proprieteX.set
  Object.defineProperty(TextByPosition.prototype, 'x', {
    ...proprieteX,
    set(this: TextByPosition, x: number) {
      const div = this.figure?.divFigure
      if (div) largeurParImage(div)
      ecrireX.call(this, x)
    },
  })
}
TextByPosition.prototype.update = function (this: TextByPosition) {
  if (!this.figure || !this.div) return
  if (!this.isVisible) return
  if (this.x !== undefined && this.y !== undefined) {
    this.x = this.x
    this.y = this.y
  }
  this.notify()
  etiquettesAVerifier.add(this)
  if (!verificationPrevue) {
    verificationPrevue = true
    requestAnimationFrame(verifierEtiquettes)
  }
}

// Esquisse au doigt : chaque point a ses ronds « ? » (comportement à gauche
// et à droite) à moins de 30 pixels, et Sketch cherche d'abord un rond dans
// un rayon de 22 pixels. Un doigt posé sur le point, un peu à côté, ouvrait
// le menu du rond au lieu de celui du point, où se trouvent « Couper la
// courbe après ce point » et « Relier au point suivant » : la courbe coupée
// ne se recollait plus (Nathan, 8 décembre 2026). Sur écran tactile, le
// point ou le rond le plus proche du doigt l'emporte, dans un rayon de
// 28 pixels.
type PositionEsquisse = { x: number; y: number }
type InterneEsquisse = {
  figure?: { currentState?: string }
  data: { nodes: PositionEsquisse[] }
  handles: PositionEsquisse[]
  sx(x: number): number
  sy(y: number): number
}
const RAYON_DOIGT = 28
const tactile = () => matchMedia('(pointer: coarse)').matches
const prototypeEsquisse = Sketch.prototype as unknown as Record<
  'nodeAt' | 'handleAt',
  (this: InterneEsquisse, x: number, y: number) => PositionEsquisse | undefined
>
function plusProche<T extends PositionEsquisse>(
  liste: T[],
  sx: number,
  sy: number,
  position: (e: T) => [number, number],
) {
  let meilleur: { e: T; d: number } | undefined
  for (const e of liste) {
    const [ex, ey] = position(e)
    const d = Math.hypot(ex - sx, ey - sy)
    if (d < RAYON_DOIGT && (!meilleur || d < meilleur.d)) meilleur = { e, d }
  }
  return meilleur
}
const pointProche = (s: InterneEsquisse, x: number, y: number) =>
  plusProche(s.data.nodes, s.sx(x), s.sy(y), (n) => [s.sx(n.x), s.sy(n.y)])
const nodeAt = prototypeEsquisse.nodeAt
prototypeEsquisse.nodeAt = function (x, y) {
  if (!tactile()) return nodeAt.call(this, x, y)
  return pointProche(this, x, y)?.e
}
const handleAt = prototypeEsquisse.handleAt
prototypeEsquisse.handleAt = function (x, y) {
  if (!tactile()) return handleAt.call(this, x, y)
  const rond = plusProche(this.handles, this.sx(x), this.sy(y), (h) => [h.x, h.y])
  if (!rond) return undefined
  // Outil Point : le point l'emporte s'il est plus près du doigt que le rond
  const point =
    this.figure?.currentState === 'SKETCH_POINT' ? pointProche(this, x, y) : undefined
  return point && point.d < rond.d ? undefined : rond.e
}

/** Réinjecte des réponses enregistrées dans les champs affichés */
export async function ecrireReponses(reponses: Record<string, string>) {
  // Même repérage des figures que mathaleaWriteStudentPreviousAnswers
  const figures = Object.keys(reponses).filter(
    (cle) => cle.includes('apigeom') || reponses[cle].includes('apiGeomVersion'),
  )
  for (const cle of figures) esquissesRestaurees.add(cle)
  try {
    await Promise.all(mathaleaWriteStudentPreviousAnswers(reponses))
  } finally {
    for (const cle of figures) esquissesRestaurees.delete(cle)
  }
}

// Figures apigeom affichées, par élément qui les contient (apigeomEx<n>F<k>).
// La question d'un test de CAN (MetaExerciceCan) garde sa figure dans son
// sous-exercice, absent de l'exercice préparé : l'hôte ne la trouvait pas
// dans figuresApiGeom et le brouillon perdait le tracé (novembre 2026).
const figuresAffichees = new WeakMap<Element, Figure>()
const setContainer = Figure.prototype.setContainer
Figure.prototype.setContainer = function (
  this: Figure,
  conteneur: HTMLElement,
) {
  setContainer.call(this, conteneur)
  figuresAffichees.set(conteneur, this)
}

/**
 * État d'une figure apigeom affichée dans `element` (div apigeomEx<n>F<k>),
 * au format que ecrireReponses() réécrit (JSON sans les options). Null si
 * l'élément ne contient pas de figure.
 */
export function etatFigure(element: HTMLElement): string | null {
  const figure = figuresAffichees.get(element)
  if (figure == null) return null
  const { options: _options, ...sansOptions } = JSON.parse(
    figure.json,
  ) as Record<string, unknown>
  return JSON.stringify(sansOptions)
}

/**
 * Rangs de autoCorrection repérés dans un énoncé : id …Ex<n>Q<k>… d'un
 * élément de réponse (champTexteEx<n>Q<k>, MetaInteractif2dEx<n>Q<k>field<j>…),
 * question-index des éléments de MathALÉA, index d'apigeom-figure.
 */
function rangsDansEnonce(exercice: IExercice, html: string): Set<number> {
  const n = exercice.numeroExercice
  const trouves = new Set<number>()
  for (const m of html.matchAll(
    new RegExp(`\\bid=["']([\\w-]*?)Ex${n}Q(\\d+)(?!\\d)`, 'g'),
  ))
    // Le smiley et le message de retour ne sont pas des réponses : une question
    // peut porter celui de son propre rang sans en avoir la réponse (6AutoA2-2)
    if (!/^(resultatCheck|feedback)/.test(m[1])) trouves.add(Number(m[2]))
  // Éléments de MathALÉA : question-index, ou index pour apigeom-figure (sans guillemets)
  for (const balise of html.match(/<[a-z][\w-]*\s[^>]*>/gi) ?? []) {
    if (!new RegExp(`\\snumero-exercice=["']?${n}(?![\\d])`).test(balise))
      continue
    const rang = /\s(?:question-)?index=["']?(\d+)/.exec(balise)
    if (rang) trouves.add(Number(rang[1]))
  }
  return trouves
}

/**
 * Rangs de autoCorrection vérifiés par la question i (rang dans listeQuestions).
 * Ils diffèrent quand une question porte plusieurs réponses à part : Thales2D
 * (3G20) range les deux longueurs de la question e aux rangs 2e et 2e+1.
 * Chaque rang appartient à une seule question : la sienne si elle le contient,
 * sinon la première qui le contient. Un énoncé qui reprend par erreur l'id
 * d'une autre question (845fa : meta-interactif-2dEx0Q0field0 dans la
 * question 2) ne lui fait pas vérifier la réponse de celle-ci, absente de la
 * page. Sans rang repéré, le rang de la question.
 */
/** Réponse attendue dont une case vaut « » (tableau à compléter en partie) */
function contientValeurVide(valeur: unknown, profondeur = 0): boolean {
  if (valeur == null || typeof valeur !== 'object' || profondeur > 4)
    return false
  return Object.entries(valeur as Record<string, unknown>).some(([cle, v]) =>
    cle === 'value'
      ? v === '' || (Array.isArray(v) && v.includes(''))
      : contientValeurVide(v, profondeur + 1),
  )
}

function indicesDeLaQuestion(
  exercice: IExercice,
  i: number,
  enonces: string[],
): number[] {
  const rangs = enonces.map((html) => rangsDansEnonce(exercice, html))
  const proprietaire = (k: number) =>
    rangs[k]?.has(k) ? k : rangs.findIndex((r) => r.has(k))
  const avecReponse = [...(rangs[i] ?? [])]
    .filter(
      (k) => exercice.autoCorrection?.[k] != null && proprietaire(k) === i,
    )
    .sort((a, b) => a - b)
  if (avecReponse.length) return avecReponse
  return exercice.autoCorrection?.[i] != null ? [i] : []
}

function reponsesDeLaQuestion(exercice: IExercice, indices: number[]) {
  // …Ex<n>Q<k> pour les champs, …Ex<n>F<k> pour une figure apigeom (son état,
  // rangé par correctionInteractive) : sans elle, la figure tracée n'était ni
  // relue ni gardée au bilan
  const motifs = indices.map(
    (k) => new RegExp(`Ex${exercice.numeroExercice}[QF]${k}(?!\\d)`),
  )
  const rangees = Object.fromEntries(
    Object.entries(exercice.answers ?? {}).filter(([cle]) =>
      motifs.some((motif) => motif.test(cle)),
    ),
  )
  if (Object.keys(rangees).length) return rangees
  // Vérification propre à l'exercice (tableauMathlive à fonction de rappel,
  // 2mTrigoTri-6) : rien n'est rangé dans answers. On garde alors les champs
  // affichés, sinon la réponse n'était ni dans le bilan ni dans le suivi
  const affichees: Record<string, string> = {}
  for (const champ of document.querySelectorAll<HTMLElement & { value?: unknown }>(
    'math-field[id], input[id]:not([type="checkbox"])',
  )) {
    if (!motifs.some((motif) => motif.test(champ.id))) continue
    const v = champ.value
    if (typeof v === 'string' && v.trim() !== '') affichees[champ.id] = v
  }
  return affichees
}

type Verification = {
  isOk: boolean
  feedback: string
  score: { nbBonnesReponses: number; nbReponses: number }
}

/** Vérifie le rang k de autoCorrection, selon son type d'interactivité */
function verifierRang(exercice: IExercice, k: number): Verification {
  const type = exercice.autoCorrection[k]?.formatInteractif
  if (type == null) {
    return {
      isOk: false,
      feedback: '',
      score: { nbBonnesReponses: 0, nbReponses: 0 },
    }
  }
  if (type === 'cliqueFigure') {
    return uniformiseResults(verifQuestionCliqueFigure(exercice, k))
  }
  if (type === 'custom') {
    return uniformiseResults(exercice.correctionInteractive!(k))
  }
  const format = interactivityTypeToCustomElementFormat(type) ?? type
  const entree = listOfCustomElements.includes(format)
    ? Array.from(mathaleaCustomElementsRegistry).find(([tag]) => tag === format)
    : undefined
  if (entree == null || typeof entree[1].verifQuestion !== 'function') {
    throw new Error(`Type d'interactivité non pris en charge : ${type}`)
  }
  return uniformiseResults(entree[1].verifQuestion(exercice, k))
}

/**
 * Vérifie la question i d'un exercice affiché. Même logique que la vue
 * « une question par page » de MathALÉA (QuestionParPage.svelte), pour chacun
 * des rangs de réponse de la question : juste si tous le sont.
 */
export function verifier(
  prepare: ExercicePrepare,
  i: number,
): ResultatVerification {
  const exercice = prepare.interne
  exercice.answers ??= {}
  const enonces = prepare.questions.map((q) => q.enonce)
  const indices = indicesDeLaQuestion(exercice, i, enonces)
  const resultats = (indices.length ? indices : [i]).map((k) =>
    verifierRang(exercice, k),
  )
  return {
    juste: resultats.every((r) => r.isOk),
    points: resultats.reduce((s, r) => s + r.score.nbBonnesReponses, 0),
    total: resultats.reduce((s, r) => s + r.score.nbReponses, 0),
    retour: resultats
      .map((r) => r.feedback ?? '')
      .filter((f) => f.trim() !== '')
      .join('<br>'),
    reponses: reponsesDeLaQuestion(exercice, indices.length ? indices : [i]),
  }
}

/**
 * Monte le clavier virtuel de MathALÉA (fixé en bas de l'écran, touches
 * propres à chaque champ). Renvoie la fonction qui le démonte. L'élément
 * #mathalea-virtual-keyboard permet à l'hôte de mesurer sa hauteur.
 */
export function monterClavier(cible: HTMLElement): () => void {
  const clavier = mount(Keyboard, { target: cible })
  return () => {
    void unmount(clavier)
  }
}

/** Paramètre réglable d'un exercice, comme dans le formulaire du site (Settings.svelte) */
export interface ParametreExercice {
  cle: 'sup' | 'sup2' | 'sup3' | 'sup4' | 'sup5'
  titre: string
  type: 'nombre' | 'liste' | 'case' | 'texte'
  max?: number // nombre : de 1 à max
  options?: { valeur: string; libelle: string }[] // liste : une valeur ; texte : plusieurs, séparées par des tirets
  aide?: string
  defaut: string
}

export interface DescriptionExercice {
  uuid: string
  titre: string
  nbQuestions: number
  nbQuestionsModifiable: boolean
  parametres: ParametreExercice[]
}

/** Valeurs « n : libellé » d'une info-bulle de paramètre */
const optionsDe = (aide: string) =>
  aide
    .split('\n')
    .map((l) => /^\s*(\d+)\s*:\s*(.+)$/.exec(l))
    .filter((m): m is RegExpExecArray => m !== null)
    .map((m) => ({ valeur: m[1], libelle: m[2].trim() }))

/**
 * Nombre de questions et paramètres (sup à sup5) d'un exercice, avec leurs
 * valeurs par défaut, pour l'éditeur de parcours de l'hôte.
 */
export async function decrireExercice(
  uuid: string,
): Promise<DescriptionExercice> {
  const e = await chargerExercice(uuid)
  const parametres: ParametreExercice[] = []
  const suffixes = ['', '2', '3', '4', '5'] as const
  for (const n of suffixes) {
    const cle = `sup${n}` as ParametreExercice['cle']
    const exo = e as unknown as Record<string, unknown>
    const defaut = exo[cle] === undefined ? '' : String(exo[cle])
    const num = exo[`besoinFormulaire${n}Numerique`]
    const texte = exo[`besoinFormulaire${n}Texte`]
    const caseACocher = exo[`besoinFormulaire${n}CaseACocher`]
    if (Array.isArray(num) && num.length >= 2) {
      const aide = typeof num[2] === 'string' ? num[2] : ''
      const options = optionsDe(aide)
      parametres.push(
        options.length
          ? { cle, titre: String(num[0]), type: 'liste', options, defaut }
          : {
              cle,
              titre: String(num[0]),
              type: 'nombre',
              max: Number(num[1]) || undefined,
              aide: aide || undefined,
              defaut,
            },
      )
    } else if (Array.isArray(texte)) {
      const aide = String(texte[1] ?? '')
      const options = optionsDe(aide)
      parametres.push({
        cle,
        titre: String(texte[0]),
        type: 'texte',
        options: options.length ? options : undefined,
        aide: aide.split('\n')[0] || undefined,
        defaut,
      })
    } else if (Array.isArray(caseACocher)) {
      parametres.push({
        cle,
        titre: String(caseACocher[0]),
        type: 'case',
        defaut: defaut === 'true' ? 'true' : 'false',
      })
    }
  }
  return {
    uuid,
    titre: e.titre ?? '',
    nbQuestions: e.nbQuestions ?? 1,
    nbQuestionsModifiable: e.nbQuestionsModifiable !== false,
    parametres,
  }
}

/** Nœud du menu du site (niveau, chapitre, sous-chapitre…), tel qu'il s'y affiche */
export interface NoeudDuReferentiel {
  code: string
  /** Libellé du site : « 2N : Calcul numérique », « Seconde », ou intitulé seul pour un sous-thème */
  titre: string
  /** Sous-thème (6N1A, 9NO1A…) : le site le montre déplié, en intertitre */
  sousTheme: boolean
}

export interface ExerciceDuReferentiel {
  uuid: string
  id: string
  titre: string
  niveau: string
  theme: string
  interactif: boolean
  /** Objectif du programme sous lequel le site range l'exercice (programmes 2025 et suivants) */
  objectif?: { code: string; libelle: string }
  /** Nœuds du menu du site, du niveau jusqu'au parent de l'exercice */
  chemin: NoeudDuReferentiel[]
}

/**
 * Sous-thème au sens du menu du site (ReferentielNode.svelte,
 * `themeCodeisSubthemeCode`) : déplié d'office, sans code affiché.
 */
function estSousTheme(code: string): boolean {
  const niveau = Array.from(code.replace('auto', ''))[0] ?? '6'
  const normalise = code.replace(/^can/, '').replace('auto', '')
  const n = /^\d/.test(normalise) ? normalise[0] : niveau
  return (
    new RegExp(`^${n}[A-Z]{1,2}\\d+[A-Z0-9]$`).test(normalise) ||
    /^(3Auto)?[A-Z]\d+[A-Z0-9]$/.test(code) ||
    /^[12]A-[A-Z]\d{1,2}$/.test(code)
  )
}

// Mêmes comparaisons que localeCompare(b, 'fr', …), sans recréer le comparateur à chaque appel
const comparerFr = new Intl.Collator('fr').compare
const comparerNumerique = new Intl.Collator('fr', { numeric: true }).compare

/**
 * Ordre des enfants d'un nœud du menu du site (ReferentielNode.svelte,
 * `prepareSubset`), pour les exercices aléatoires.
 */
function ordonnerEnfants(
  entrees: [string, unknown][],
  courant: string | undefined,
  niveaux: string[],
): [string, unknown][] {
  // Racine : ordre scolaire de codeToLevelList.json, puis les autres
  // (SideMenu.svelte, `orderFollowingSchoolLevel`)
  if (courant === undefined) {
    const rang = (k: string) => (niveaux.includes(k) ? niveaux.indexOf(k) : Infinity)
    return entrees.sort(([a], [b]) => {
      const ra = rang(a)
      const rb = rang(b)
      return ra === rb ? 0 : ra - rb
    })
  }
  if (courant.includes('CAN'))
    return entrees.sort(([a], [b]) => niveaux.indexOf(a) - niveaux.indexOf(b))
  const normalise = courant.replace(/^(auto|can)/, '')
  if (/^[12T]/.test(normalise) && entrees.some(([k]) => k.toLowerCase().includes('-flash')))
    return entrees.sort(([a], [b]) => {
      const fa = a.toLowerCase().includes('-flash')
      const fb = b.toLowerCase().includes('-flash')
      if (fa !== fb) return fa ? -1 : 1
      return comparerNumerique(a, b)
    })
  // Exercices : ordre du tri par chemin puis id (déjà appliqué)
  if (entrees.length && entrees.every(([, v]) => isJSONReferentielEnding(v))) return entrees
  const conteneurDeFeuilles = (v: unknown) => {
    if (v === null || typeof v !== 'object' || Array.isArray(v)) return false
    const enfants = Object.values(v as Record<string, unknown>)
    return enfants.length > 0 && enfants.every((e) => isJSONReferentielEnding(e))
  }
  if (entrees.length && entrees.every(([, v]) => conteneurDeFeuilles(v)))
    return entrees.sort(([a], [b]) => {
      const aa = a.includes('auto')
      const ab = b.includes('auto')
      if (aa !== ab) return aa ? 1 : -1
      return comparerFr(a, b)
    })
  const prefixe = (k: string) => {
    const m = k.match(/^(\d+)/)
    return m ? parseInt(m[1], 10) : undefined
  }
  return entrees.sort(([a], [b]) => {
    const na = prefixe(a)
    const nb = prefixe(b)
    if (na === undefined && nb === undefined) return 0
    return (na ?? Infinity) - (nb ?? Infinity)
  })
}

/**
 * Titre (exercice, chapitre) avec ses formules rendues par KaTeX, comme dans
 * le menu du site. HTML à insérer tel quel.
 */
export function titreHtml(titre: string): string {
  const echappe = (t: string) =>
    t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  return titre
    .split(/(\$[^$]*\$)/g)
    .map((morceau) =>
      /^\$[^$]*\$$/.test(morceau)
        ? katex.renderToString(morceau.slice(1, -1), { throwOnError: false })
        : echappe(morceau),
    )
    .join('')
}

/**
 * Exercices du référentiel du site (menu « Exercices aléatoires »), pour
 * l'éditeur de parcours de l'hôte, dans l'ordre et avec les nœuds du menu du
 * site. Chargé à la demande : il n'alourdit pas le démarrage.
 */
export async function listerExercices(
  pays: 'FR' | 'CH' = 'FR',
): Promise<ExerciceDuReferentiel[]> {
  const [
    { default: referentiel },
    { default: themes },
    { default: chapitres },
    { default: chapitresFR },
    { default: chapitresCH },
    { default: codesNiveaux },
  ] = await Promise.all([
    pays === 'CH'
      ? import('../json/referentiel2022CH.json')
      : import('../json/referentiel2022FR.json'),
    import('../json/codeToThemeList.json'),
    pays === 'CH'
      ? import('../json/levelsThemesListCH.json')
      : import('../json/levelsThemesList.json'),
    // Le menu du site cherche les intitulés dans les deux listes
    import('../json/levelsThemesList.json'),
    import('../json/levelsThemesListCH.json'),
    import('../json/codeToLevelList.json'),
  ])
  const nomsThemes = themes as Record<string, string | Record<string, string>>
  const nomsChapitres = chapitres as Record<string, { titre?: string }>
  const intitules = {
    ...(chapitresCH as Record<string, { titre?: string }>),
    ...(chapitresFR as Record<string, { titre?: string }>),
  }
  const nomTheme = (code: string) => {
    const c = nomsChapitres[code]?.titre
    if (c) return c
    const t = nomsThemes[code]
    return typeof t === 'string' ? t : (t?.['fr-FR'] ?? t?.['fr-CH'] ?? code)
  }
  // Un même nœud revient pour chaque exercice qu'il contient : calculé une fois
  const noeuds = new Map<string, NoeudDuReferentiel>()
  const noeud = (code: string): NoeudDuReferentiel => {
    let n = noeuds.get(code)
    if (!n) {
      n = calculerNoeud(code)
      noeuds.set(code, n)
    }
    return { ...n }
  }
  // Libellé d'un nœud comme dans le menu du site (codeToLevelTitle + themeTitle)
  const calculerNoeud = (code: string): NoeudDuReferentiel => {
    const sousTheme = estSousTheme(code)
    const intitule = Object.hasOwn(intitules, code) ? intitules[code]?.titre : undefined
    if (sousTheme) return { code, titre: intitule || code, sousTheme }
    const nom = codeToLevelTitle(code)
    const base = typeof nom === 'string' && nom ? nom : code
    return { code, titre: intitule ? `${base} : ${intitule}` : base, sousTheme }
  }
  // Niveau > chapitre > objectif > exercice : le troisième code est un objectif du programme
  const objectifDe = (chemin: string[]) => {
    // Code d'objectif : il prolonge celui du chapitre (5N2 › 5N2G) ; ailleurs (CAN…), aucun
    const code = chemin.length >= 4 && chemin[2].startsWith(chemin[1]) ? chemin[2] : ''
    const libelle = code ? nomsChapitres[code]?.titre : undefined
    return libelle ? { objectif: { code, libelle } } : {}
  }
  // Même rangement que le site : tri par chemin puis id, puis ordre de chaque nœud
  const brut = referentiel as unknown as JSONReferentielObject
  const feuilles = getAllEndings(brut).filter((r) =>
    isExerciceItemInReferentiel(r.resource),
  )
  const arbre = construireArbre(sortArrayOfResourcesBasedOnPathThenId(feuilles, brut))
  const niveaux = Object.keys(codesNiveaux)
  const liste: ExerciceDuReferentiel[] = []
  const parcourir = (n: Record<string, unknown>, chemin: string[]) => {
    for (const [cle, valeur] of ordonnerEnfants(Object.entries(n), chemin.at(-1), niveaux)) {
      if (valeur == null || typeof valeur !== 'object') continue
      const v = valeur as Record<string, unknown>
      if (typeof v.uuid === 'string' && typeof v.id === 'string') {
        const fichier = cheminExercice(v.uuid)
        if (fichier && estHorsMoteur(fichier)) continue
        const features = v.features as
          { interactif?: { isActive?: boolean } } | undefined
        liste.push({
          uuid: v.uuid,
          id: v.id,
          titre: String(v.titre ?? ''),
          niveau: chemin[0] ?? '',
          theme: nomTheme(chemin[1] ?? ''),
          interactif: features?.interactif?.isActive === true,
          ...objectifDe([...chemin, cle]),
          chemin: chemin.map(noeud),
        })
      } else parcourir(v, [...chemin, cle])
    }
  }
  parcourir(arbre, [])
  return liste
}

// ---------------------------------------------------------------------------
// Impression : source Typst d'une fiche d'exercices (et de ses fiches de
// cours), compilée en PDF par l'hôte. Même mise en page que la vue Typst du
// site (buildTypstDocument), exercices générés sans interactivité.

/** Bloc d'une fiche de cours, déjà en HTML (formules LaTeX entre $ gardées telles quelles) */
export type BlocCoursImprime =
  | { type: 'texte'; html: string }
  | { type: 'encadre'; titre: string; html: string }
  | { type: 'exemple'; titre: string; html: string; etapes: string[] }
  /** Image fournie à part à la compilation (`fichier` : chemin dans le projet Typst) */
  | { type: 'image'; fichier: string; legende?: string }

export interface CoursImprime {
  titre: string
  blocs: BlocCoursImprime[]
}

export interface OptionsImpression {
  titre: string
  sousTitre?: string
  /** Nombre de versions (sujets A, B…) : mêmes exercices, autres valeurs */
  versions?: number
  /** Corrections en fin de document */
  corrections?: boolean
  /** Fiches de cours, imprimées avant les exercices (une seule fois) */
  cours?: CoursImprime[]
}

/**
 * `\footnote{…}(suite)` : la note devient `#footnote[…]` et Typst lirait
 * `(suite)` comme les arguments d'un nouvel appel (« expected comma »).
 * htmlToTypst coupe déjà l'appel après `#strong[…]` ou une figure, pas après
 * une note (3G22 : « aire de la base » suivie de « (arrondie à… »). Même
 * remède : une espace sans chasse après la note, sans changer le rendu.
 */
function couperApresNotes(texte: string): string {
  let sortie = ''
  let i = 0
  for (;;) {
    const debut = texte.indexOf('\\footnote{', i)
    if (debut < 0) return sortie + texte.slice(i)
    let j = debut + '\\footnote{'.length
    let profondeur = 1
    while (j < texte.length && profondeur > 0) {
      if (texte[j] === '\\') {
        j += 2
        continue
      }
      if (texte[j] === '{') profondeur++
      else if (texte[j] === '}') profondeur--
      j++
    }
    sortie += texte.slice(i, j)
    if (texte[j] === '(' || texte[j] === '[') sortie += '\u200B'
    i = j
  }
}

/** Contenu d'un exercice, généré pour l'impression (comme Typst.svelte, `buildInputs`) */
async function entreeTypst(
  params: ParamsExercice,
  numero: number,
): Promise<TypstExerciseInput> {
  const exercice = await chargerExercice(params.uuid)
  const entree: TypstExerciseInput = {
    title: exercice.titre ?? '',
    ref: params.id ?? '',
    intro: '',
    questions: [],
    introCorrection: '',
    corrections: [],
    numbered: false,
  }
  if (
    exercice.typeExercice === 'statique' ||
    (exercice.typeExercice != null && exercice.typeExercice.includes('html'))
  ) {
    entree.warning = `${exercice.titre ?? 'Exercice'} : cet exercice ne peut pas être imprimé.`
    return entree
  }
  const p: InterfaceParams = {
    ...params,
    alea: params.alea ?? mathaleaGenerateSeed(),
    interactif: '0',
  } as InterfaceParams
  mathaleaHandleParamOfOneExercice(exercice, p)
  exercice.interactif = false
  exercice.numeroExercice = numero
  seedrandom(String(exercice.seed), { global: true })
  context.isTypst = true
  try {
    if (exercice.typeExercice === 'simple') {
      mathaleaHandleExerciceSimple(exercice, false, numero)
    } else if (typeof exercice.nouvelleVersionWrapper === 'function') {
      exercice.nouvelleVersionWrapper(numero)
    }
  } finally {
    context.isTypst = false
  }
  const formater = (texte: string) =>
    couperApresNotes(mathaleaFormatExercice(texte))
  const format = (texte: string) =>
    formater(texte).replaceAll('{zoomFactor}', '1')
  entree.intro = formater(
    [exercice.consigne, exercice.introduction]
      .filter((t) => t != null && t.length > 0)
      .join('<br>'),
  )
  entree.consigne = formater(exercice.consigne ?? '')
  entree.introduction = formater(exercice.introduction ?? '')
  entree.questions = (exercice.listeQuestions ?? []).map(format)
  entree.corrections = (exercice.listeCorrections ?? []).map(format)
  entree.introCorrection = formater(exercice.consigneCorrection ?? '')
  entree.numbered = exercice.listeAvecNumerotation !== false
  return entree
}

/** Chaîne Typst entre guillemets */
const chaineTypst = (t: string) =>
  `"${t.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`

/**
 * Fiches de cours en Typst. Les figures SVG rencontrées par htmlToTypst sont
 * déclarées sous des noms propres au cours (`cours-fig-N`), pour ne pas
 * croiser celles des exercices (`fig-N`, déclarées par buildTypstDocument).
 */
function coursTypst(cours: CoursImprime[]): string {
  const figures: string[] = []
  const conv = (html: string) =>
    htmlToTypst(html, figures).replace(/\bfig-(\d+)/g, 'cours-fig-$1')
  const corps: string[] = []
  for (const fiche of cours) {
    corps.push(
      `#block(width: 100%, above: 1.2em, below: 0.8em)[#text(size: 1.3em, weight: "bold", fill: couleur)[${escapeTypstText(fiche.titre)}]]`,
    )
    for (const bloc of fiche.blocs) {
      if (bloc.type === 'texte') {
        corps.push(`#block(width: 100%)[\n${conv(bloc.html)}\n]`)
      } else if (bloc.type === 'encadre') {
        corps.push(
          `#block(width: 100%, inset: 10pt, radius: 4pt, fill: luma(240), breakable: false)[#text(weight: "bold", fill: couleur)[${conv(bloc.titre)}]\n\n${conv(bloc.html)}\n]`,
        )
      } else if (bloc.type === 'exemple') {
        const etapes = bloc.etapes
          .map((e) => `#block(width: 100%, inset: (left: 8pt), stroke: (left: 2pt + couleur))[\n${conv(e)}\n]`)
          .join('\n')
        corps.push(
          `#block(width: 100%, inset: 10pt, radius: 4pt, stroke: 0.6pt + luma(180))[#text(weight: "bold", fill: couleur)[${conv(bloc.titre)}]\n\n${conv(bloc.html)}\n\n${etapes}\n]`,
        )
      } else if (bloc.type === 'image') {
        const legende =
          bloc.legende != null && bloc.legende !== ''
            ? `, caption: [${conv(bloc.legende)}]`
            : ''
        corps.push(
          `#figure(image(${chaineTypst(bloc.fichier)}, width: 55%)${legende})`,
        )
      }
    }
  }
  const declarations = figures.flatMap((f, i) => [
    `#let cours-fig-${i + 1} = ${f}`,
    `#let cours-fig-${i + 1}-zoom = 1`,
    `#let cours-fig-${i + 1}-align = center`,
  ])
  return [...declarations, ...corps, '#pagebreak(weak: true)', ''].join('\n')
}

/**
 * Source Typst complète d'une fiche à imprimer : exercices (nouvelles valeurs
 * à chaque appel, une version par sujet), corrections en fin de document,
 * fiches de cours en tête.
 */
export async function sourceTypst(
  exercices: ParamsExercice[],
  options: OptionsImpression,
): Promise<string> {
  const versions = Math.max(1, Math.min(10, Math.round(options.versions ?? 1)))
  const sujets: TypstExerciseInput[][] = []
  for (let v = 0; v < versions; v++) {
    const entrees: TypstExerciseInput[] = []
    for (const [k, e] of exercices.entries()) {
      entrees.push(await entreeTypst({ ...e, alea: undefined }, k))
    }
    sujets.push(entrees)
  }
  const reglages: TypstDocumentOptions = {
    ...defaultTypstDocumentOptions,
    title: options.titre,
    subtitle: options.sousTitre ?? '',
    showCorrections: options.corrections !== false,
  }
  // Un exercice ne commence en bas de page que s'il reste environ 4 cm : à
  // 5em (réglage de MathALÉA), le titre et la consigne tenaient seuls en bas
  // de page et les questions partaient sur la suivante
  let source = buildTypstDocument(sujets[0], reglages, {}, sujets.slice(1), {
    exportMode: true,
  }).replaceAll('#mathalea-needspace()', '#mathalea-needspace(hauteur: 10em)')
  if (options.cours != null && options.cours.length > 0) {
    // Le cours vient avant les énoncés du premier sujet, sous l'en-tête
    const repere = '// ----- Énoncés -----'
    const i = source.indexOf(repere)
    if (i >= 0) {
      source = `${source.slice(0, i)}// ----- Cours -----\n${coursTypst(options.cours)}\n${source.slice(i)}`
    }
  }
  return source
}
