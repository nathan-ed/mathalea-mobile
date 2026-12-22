// Chargement du moteur MathALÉA à l'exécution (paquet construit par
// `vite build -c vite.moteur.config.ts` dans MathALÉA). Le moteur n'est pas
// compilé dans l'app : une mise à jour signée peut le remplacer sans nouvelle
// version de l'app (voir src-tauri/src/moteur.rs).
import { dansTauri } from './stockage'

export const API_ATTENDUE = 1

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
}

export interface QuestionPreparee {
  contexte: string
  enonce: string
  correction: string
  interactive: boolean
  // Une case laissée vide fait partie de la bonne réponse : Vérifier marche sans saisie (absent d'un moteur ancien)
  videAccepte?: boolean
}

export interface ExercicePrepare {
  uuid: string
  titre: string
  graine: string
  numero: number
  questions: QuestionPreparee[]
  interne: unknown
  /** Exercice laissé hors du moteur de l'app (absent des moteurs antérieurs au 2026-12-04) */
  horsMoteur?: true
}

export interface ResultatVerification {
  juste: boolean
  points: number
  total: number
  retour: string
  reponses: Record<string, string>
}

export interface Moteur {
  API_MOTEUR: number
  VERSION_MOTEUR: string
  initialiser(): Promise<void>
  preparerExercice(params: ParamsExercice, numero: number): Promise<ExercicePrepare>
  afficher(element: HTMLElement): Promise<void>
  ajusterFigures(element: HTMLElement): void
  ecrireReponses(reponses: Record<string, string>): Promise<void>
  /** État d'une figure apigeom affichée, pour le brouillon (absent des moteurs antérieurs au 2026-11-10) */
  etatFigure?(element: HTMLElement): string | null
  verifier(exercice: ExercicePrepare, question: number): ResultatVerification
  monterClavier(cible: HTMLElement): () => void
  listerExercices(pays?: Pays): Promise<ExerciceDuReferentiel[]>
  /** Absent des moteurs antérieurs au 2026-10-13 */
  decrireExercice?(uuid: string): Promise<DescriptionExercice>
  /** Absent des moteurs antérieurs au 2026-10-18 */
  titreHtml?(titre: string): string
  definirLangue(langue: 'fr-FR' | 'fr-CH'): void
  /** Source Typst d'une fiche à imprimer (absent des moteurs antérieurs au 2026-11-02) */
  sourceTypst?(exercices: ParamsExercice[], options: OptionsImpression): Promise<string>
  /** Prépare d'avance, par tâches courtes, ce que le premier exercice ferait attendre (absent des moteurs antérieurs au 2026-12-07) */
  prechauffer?(attendre?: () => Promise<unknown>): Promise<void>
}

/** Bloc d'une fiche de cours, en HTML (formules LaTeX entre $) */
export type BlocCoursImprime =
  | { type: 'texte'; html: string }
  | { type: 'encadre'; titre: string; html: string }
  | { type: 'exemple'; titre: string; html: string; etapes: string[] }
  | { type: 'image'; fichier: string; legende?: string } // fichier fourni à la compilation

export interface CoursImprime {
  titre: string
  blocs: BlocCoursImprime[]
}

export interface OptionsImpression {
  titre: string
  sousTitre?: string
  versions?: number
  corrections?: boolean
  cours?: CoursImprime[]
}

export type Pays = 'FR' | 'CH'

/** Paramètre réglable d'un exercice (formulaire du site MathALÉA) */
export interface ParametreExercice {
  cle: 'sup' | 'sup2' | 'sup3' | 'sup4' | 'sup5'
  titre: string
  type: 'nombre' | 'liste' | 'case' | 'texte'
  max?: number
  options?: { valeur: string; libelle: string }[]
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

/**
 * Niveaux des parcours, comme les écrit la vue Parcours du site. En Suisse,
 * les sections du Cycle d'orientation depuis le référentiel du 5 novembre 2026
 * (avant : 9e, 10e, 11e, encore lus, voir `explorer.ts`).
 */
export const NIVEAUX: Record<Pays, string[]> = {
  FR: ['6e', '5e', '4e', '3e', '2e', '1re', 'Terminale'],
  CH: [
    '9R3',
    '9R2',
    '9R1',
    '10LS',
    '10LC',
    '10CT',
    '11LS',
    '11LC',
    '11CT',
    'Préqualifiant',
    '1re Collège',
    '2e Collège',
    '3e Collège',
    '4e Collège',
    'Primaire',
  ],
}

export interface ExerciceDuReferentiel {
  uuid: string
  id: string
  titre: string
  niveau: string
  theme: string
  interactif: boolean
  objectif?: { code: string; libelle: string } // moteurs postérieurs au 2026-10-15
  chemin?: NoeudDuReferentiel[] // nœuds du menu du site, moteurs postérieurs au 2026-10-18
}

/** Nœud du menu du site : niveau, chapitre, sous-chapitre… */
export interface NoeudDuReferentiel {
  code: string
  titre: string // « 2N : Calcul numérique », « Seconde »
  sousTheme: boolean // le site le montre déplié, en intertitre
}

interface Manifeste {
  version: string
  api: number
  entree: string
  css: string
  /** Morceaux importés par l'entrée, dans leur ordre d'exécution (absent des moteurs antérieurs au 2026-12-07) */
  etapes?: string[]
}

// Moteur téléchargé par une mise à jour (src-tauri/src/moteur.rs)
interface MoteurTelecharge {
  version: string
  publieLe: string
  dossier: string
}

export interface InfoMoteur {
  version: string
  source: 'livré' | 'téléchargé'
  publieLe: string // date de référence pour chercher une version plus récente
}

let info: InfoMoteur | null = null
export const infoMoteur = () => info

const baseLivree = () => new URL('/moteur/', location.href).href

// Manifeste lu une fois par moteur : il pèse plusieurs centaines de ko (empreinte de chaque fichier)
const manifestes = new Map<string, Promise<Manifeste>>()
function lireManifeste(base: string): Promise<Manifeste> {
  let m = manifestes.get(base)
  if (!m) {
    m = fetch(base + 'manifest.json').then((r) => r.json() as Promise<Manifeste>)
    manifestes.set(base, m)
    m.catch(() => manifestes.delete(base))
  }
  return m
}

/**
 * Précharge l'entrée du moteur et les morceaux qu'elle importe (une quinzaine
 * de Mo) : téléchargés et compilés hors du fil principal, sans exécution,
 * rien ne bloque l'affichage.
 */
async function precharger(base: string, manifeste: Manifeste) {
  const lier = (href: string) => {
    const l = document.createElement('link')
    l.rel = 'modulepreload'
    l.href = href
    document.head.append(l)
  }
  if (manifeste.etapes) {
    for (const e of manifeste.etapes) lier(base + e)
    lier(base + manifeste.entree)
    return
  }
  // Moteur sans étapes : les morceaux lus dans l'entrée
  lier(base + manifeste.entree)
  try {
    const texte = await (await fetch(base + manifeste.entree)).text()
    for (const [, chemin] of texte.matchAll(/from\s*["'](\.\/[^"']+)["']/g)) lier(new URL(chemin, new URL(base + manifeste.entree, location.href)).href)
  } catch {
    // préchargement seulement : l'import du moteur fera le travail
  }
}

/** Une image dessinée (au plus 100 ms quand la page est cachée), puis une tâche libre */
function uneImage(): Promise<void> {
  return new Promise((r) => {
    let fait = false
    const suite = () => {
      if (fait) return
      fait = true
      setTimeout(r, 0)
    }
    requestAnimationFrame(suite)
    setTimeout(suite, 100)
  })
}

// Dernier geste de l'élève (toucher, touche, défilement)
let dernierGeste = -Infinity
function suivreGestes() {
  for (const type of ['pointerdown', 'keydown', 'scroll', 'wheel'])
    window.addEventListener(type, () => (dernierGeste = performance.now()), { capture: true, passive: true })
}

/**
 * Entre deux morceaux du moteur exécutés en arrière-plan : une image dessinée,
 * et une demi-seconde de calme après le dernier geste de l'élève, pour que
 * l'écran qu'il vient d'ouvrir se dessine sans attendre le moteur
 */
export async function respirer(): Promise<void> {
  do await uneImage()
  while (performance.now() - dernierGeste < 500)
}

// Feuille de style d'un moteur, chargée une fois, après vérification de son API
const styles = new Map<string, Promise<void>>()
function chargerStyle(base: string): Promise<void> {
  let s = styles.get(base)
  if (!s) {
    s = (async () => {
      const manifeste = await lireManifeste(base)
      if (manifeste.api !== API_ATTENDUE) {
        throw new Error(`Moteur ${manifeste.version} incompatible (API ${manifeste.api})`)
      }
      await new Promise<void>((ok, ko) => {
        const lien = document.createElement('link')
        lien.rel = 'stylesheet'
        lien.href = base + manifeste.css
        lien.onload = () => ok()
        lien.onerror = () => ko(new Error('Feuille de style du moteur introuvable'))
        // Avant nos propres styles : l'app garde la main sur sa mise en page
        document.head.prepend(lien)
      })
    })()
    styles.set(base, s)
    s.catch(() => styles.delete(base))
  }
  return s
}

async function executer(base: string): Promise<Moteur> {
  await chargerStyle(base)
  const manifeste = await lireManifeste(base)
  const moteur = (await import(/* @vite-ignore */ base + manifeste.entree)) as Moteur
  // Les tracés à main levée de MathALÉA (MainLevee) s'appuient sur le conteneur
  // du site : sans lui, leurs segments disparaissent. Le moteur le crée depuis
  // la 0.3.2, pas celui publié par mathalea.fr (version Google Play)
  if (!document.getElementById('appMathalea')) {
    const conteneur = document.createElement('div')
    conteneur.id = 'appMathalea'
    conteneur.hidden = true
    document.body.appendChild(conteneur)
  }
  await moteur.initialiser()
  return moteur
}

/** « 2026-10-13+commit » → « 2026-10-13T00:00:00Z » : date du moteur livré */
const dateDeVersion = (version: string) => `${version.slice(0, 10)}T00:00:00Z`

let chargement: Promise<Moteur> | null = null

const CLE_RECHARGEMENT = 'moteur-rechargement'

/**
 * À appeler juste avant de recharger la page pour une raison qui n'est pas un
 * vrai lancement (restauration d'une sauvegarde) : le rechargement ne cherche
 * pas de mise à jour (un moteur déjà installé sert, comme à tout chargement).
 */
export function neChercherPasLeMoteur(): void {
  try {
    sessionStorage.setItem(CLE_RECHARGEMENT, '1')
  } catch {
    // stockage de session indisponible : l'app cherchera une mise à jour, sans gravité
  }
}

function rechargementSansMiseAJour(): boolean {
  try {
    const oui = sessionStorage.getItem(CLE_RECHARGEMENT) === '1'
    sessionStorage.removeItem(CLE_RECHARGEMENT)
    return oui
  } catch {
    return false
  }
}

/**
 * Au lancement, après avoir choisi le moteur de la page : s'il y en a un plus
 * récent que celui chargé (`reference`), le télécharger en tâche de fond,
 * sans jamais l'attendre (Nathan, 7 décembre 2026 : « même le téléchargement,
 * on a de toute manière le bandeau sur l'accueil »). Il sert dès que l'élève
 * touche « Mettre à jour » sur l'accueil, ou au prochain lancement ; jamais
 * par un rechargement au retour dans l'app (même jour : « si ouverte, elle
 * n'a pas besoin de tout recharger »). N'échoue jamais : sans réseau, rien.
 */
function mettreAJourAuLancement(
  invoke: <T>(commande: string, args?: Record<string, unknown>) => Promise<T>,
  reference: string,
) {
  if (rechargementSansMiseAJour()) return
  void invoke<boolean>('mises_a_jour_moteur')
    .then((actifs) => (actifs ? invoke('mettre_a_jour_moteur', { api: API_ATTENDUE, publieActuel: reference }) : null))
    .catch((e) => console.warn('Mise à jour du moteur au lancement', e))
}

/**
 * Moteur de la page : le plus récent entre celui livré avec l'app et celui
 * téléchargé par une mise à jour. Choisi une fois ; `info` le décrit dès ce
 * choix, avant que son code ne soit chargé.
 */
type Choix = { base: string; telecharge: MoteurTelecharge | null }
let choix: Promise<Choix> | null = null
function choisirMoteur(): Promise<Choix> {
  choix ??= (async () => {
    const livre = await lireManifeste(baseLivree())
    const publieLivre = dateDeVersion(livre.version)
    info = { version: livre.version, source: 'livré', publieLe: publieLivre }
    if (!dansTauri) return { base: baseLivree(), telecharge: null }
    const { invoke, convertFileSrc } = await import('@tauri-apps/api/core')
    // moteur_telecharge choisit le moteur de la page : le dernier installé
    // s'il est plus récent que le livré
    const telecharge = await invoke<MoteurTelecharge | null>('moteur_telecharge', { publieLivre }).catch(() => null)
    const plusRecent = !!telecharge && telecharge.publieLe > publieLivre
    if (plusRecent) info = { version: telecharge.version, source: 'téléchargé', publieLe: telecharge.publieLe }
    // Puis un plus récent que celui-là, téléchargé en tâche de fond
    mettreAJourAuLancement(invoke, info.publieLe)
    return plusRecent ? { base: convertFileSrc('', 'moteur').replace(/\/?$/, '/'), telecharge } : { base: baseLivree(), telecharge: null }
  })()
  choix.catch(() => (choix = null))
  return choix
}

/** Moteur téléchargé qui ne se charge pas : le livré le remplace, et il n'est plus proposé */
async function abandonnerTelecharge(c: Choix, e: unknown) {
  console.warn('Moteur téléchargé inutilisable, moteur livré utilisé', e)
  try {
    // Plus proposé sur l'accueil (il se rechargerait sans fin)
    if (c.telecharge) localStorage.setItem(CLE_INUTILISABLE, c.telecharge.version)
  } catch {
    // stockage indisponible : l'accueil le proposera encore, sans gravité
  }
  const livre = await lireManifeste(baseLivree())
  c.base = baseLivree()
  c.telecharge = null
  info = { version: livre.version, source: 'livré', publieLe: dateDeVersion(livre.version) }
  // Rust sert le livré
  const { invoke } = await import('@tauri-apps/api/core')
  await invoke('moteur_inutilisable').catch(() => {})
}

/**
 * Lancement (Nathan, 7 décembre 2026 : « 3,5 s, c'est plus long que le
 * lancement du site ») : l'interface n'a besoin que de la feuille de style du
 * moteur. Son code (une quinzaine de Mo, 2 s d'un seul tenant sur un
 * téléphone lent) ne se charge qu'à la première action qui le demande
 * (`chargerMoteur`) : l'accueil reste touchable.
 */
export async function chargerStyleMoteur(): Promise<InfoMoteur> {
  const c = await choisirMoteur()
  try {
    await chargerStyle(c.base)
  } catch (e) {
    if (!c.telecharge) throw e
    await abandonnerTelecharge(c, e)
    await chargerStyle(c.base)
  }
  return info!
}

/**
 * Dès le lancement : code du moteur téléchargé et compilé à l'avance, sans
 * l'exécuter (rien n'occupe le fil principal)
 */
let prechargement = false
export function prechargerMoteur() {
  if (prechargement) return
  prechargement = true
  void choisirMoteur()
    .then(async (c) => precharger(c.base, await lireManifeste(c.base)))
    .catch(() => {})
}

/**
 * Une fois l'accueil touchable (Nathan, 7 décembre 2026 : « charger le moteur
 * dès que l'accueil est chargé, en arrière-plan » ; « moins de 3 s pour le
 * premier exo ») : les morceaux du moteur s'exécutent un par un, dans l'ordre
 * du manifeste (`etapes`), une image dessinée entre deux : un toucher sur
 * l'accueil passe entre deux morceaux au lieu d'attendre tout le moteur. Vrai
 * si le moteur s'y prête ; il reste alors à `chargerMoteur` d'importer
 * l'entrée, presque sans travail. Un moteur sans étapes (antérieur au
 * 2026-12-07) s'exécuterait d'un seul tenant, 1 à 2 s d'accueil gelé : il
 * attend la première action qui le demande. Dès qu'une action demande le
 * moteur (`chargerMoteur`), le reste s'exécute d'un coup, pour elle.
 */
let enFond: Promise<boolean> | null = null
export function executerMoteurEnFond(): Promise<boolean> {
  enFond ??= (async () => {
    const c = await choisirMoteur()
    const manifeste = await lireManifeste(c.base)
    if (!manifeste.etapes?.length) return false
    suivreGestes()
    for (const etape of manifeste.etapes) {
      if (chargement) return true
      await respirer()
      await import(/* @vite-ignore */ c.base + etape)
    }
    return true
  })().catch((e) => {
    // L'action qui demandera le moteur le chargera (ou le livré, s'il le faut)
    console.warn('Moteur en arrière-plan', e)
    return false
  })
  return enFond
}

/**
 * Langue du référentiel, fixée par l'app dès qu'elle connaît le pays et
 * appliquée au moteur quel que soit l'écran qui le charge (impression…)
 */
let langue: 'fr-FR' | 'fr-CH' = 'fr-FR'
export function fixerLangueMoteur(l: 'fr-FR' | 'fr-CH') {
  langue = l
  void chargement?.then((m) => m.definirLangue(l)).catch(() => {})
}

/** Code du moteur choisi (feuille de style comprise) ; en cas d'échec du téléchargé, le livré */
export function chargerMoteur(): Promise<Moteur> {
  chargement ??= (async () => {
    const c = await choisirMoteur()
    let m: Moteur | null = null
    if (c.telecharge) {
      try {
        m = await executer(c.base)
      } catch (e) {
        await abandonnerTelecharge(c, e)
      }
    }
    m ??= await executer(c.base)
    m.definirLangue(langue)
    return m
  })()
  chargement.catch(() => (chargement = null))
  return chargement
}

/**
 * Le moteur se met-il à jour sans l'app ? Oui partout, depuis la 0.7.2 sur iOS
 * (notre moteur publié sur la forge), sauf app construite avec
 * MATHALEA_MOTEUR_FIGE (src-tauri/src/moteur.rs, MISES_A_JOUR).
 */
export async function misesAJourMoteur(): Promise<boolean> {
  if (!dansTauri) return false
  const { invoke } = await import('@tauri-apps/api/core')
  return invoke<boolean>('mises_a_jour_moteur').catch(() => false)
}

/** Moteur téléchargé qui n'a pas pu se charger : jamais reproposé */
const CLE_INUTILISABLE = 'moteur-inutilisable'
function inutilisable(version: string | null | undefined): boolean {
  try {
    return !!version && localStorage.getItem(CLE_INUTILISABLE) === version
  } catch {
    return false
  }
}

/** Moteur plus récent que celui de la page : déjà installé, ou publié (non téléchargé) */
export type MoteurDisponible = { version: string; installe: boolean }

/** Mise à jour proposée sur l'accueil : annoncée, en téléchargement, prête, ou en échec */
export type MiseAJourMoteur = { version: string; etat: 'disponible' | 'telechargement' | 'prete' | 'echec' }

/**
 * Y a-t-il un moteur plus récent que celui de la page ? Ne lit que l'annonce
 * signée de la forge (quelques centaines d'octets) : l'accueil propose alors
 * « Mettre à jour » (Nathan, 3 décembre 2026). Rejette sans réseau, sauf si un
 * moteur est déjà installé.
 */
export async function moteurDisponible(): Promise<MoteurDisponible | null> {
  if (!dansTauri || !info) return null
  const { invoke } = await import('@tauri-apps/api/core')
  const disponible = await invoke<MoteurDisponible | null>('moteur_disponible', { api: API_ATTENDUE, publieActuel: info.publieLe })
  return disponible && !inutilisable(disponible.version) ? disponible : null
}

/**
 * Cherche et installe une version plus récente du moteur (signée, même API).
 * Elle sert au prochain chargement de la page. Renvoie sa version, ou null.
 */
export async function chercherMiseAJourMoteur(): Promise<string | null> {
  if (!dansTauri || !info) return null
  const { invoke } = await import('@tauri-apps/api/core')
  const version = await invoke<string | null>('mettre_a_jour_moteur', { api: API_ATTENDUE, publieActuel: info.publieLe })
  if (!version || inutilisable(version)) return null
  return version
}
