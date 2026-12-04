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
  cle: 'sup' | 'sup2' | 'sup3' | 'sup4'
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

async function lireManifeste(base: string): Promise<Manifeste> {
  return (await (await fetch(base + 'manifest.json')).json()) as Manifeste
}

async function chargerDepuis(base: string): Promise<Moteur> {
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
 * Au lancement, avant de choisir le moteur : s'il y en a un plus récent que
 * celui livré ou déjà téléchargé, le télécharger. L'app ne l'attend que
 * `ATTENTE_LANCEMENT` ms (vérification de l'annonce, petit moteur, bon
 * réseau) ; au-delà elle s'ouvre avec le moteur qu'elle a et le
 * téléchargement continue en tâche de fond : le nouveau moteur sert dès que
 * l'élève touche « Mettre à jour » sur l'accueil, au prochain lancement, ou au
 * retour dans l'app après une absence (`appliquerMiseAJourAuRetour`). Testeurs, 26 novembre 2026 : « une roue qui
 * tourne et qui est très embêtante ». N'échoue jamais : sans réseau, l'app
 * s'ouvre avec le moteur qu'elle a.
 */
const ATTENTE_LANCEMENT = 1500
let miseAJourPrete = false
async function mettreAJourAuLancement(
  invoke: <T>(commande: string, args?: Record<string, unknown>) => Promise<T>,
  reference: string,
): Promise<void> {
  if (rechargementSansMiseAJour()) return
  try {
    const actifs = await invoke<boolean>('mises_a_jour_moteur')
    if (!actifs) return
    // Le téléchargement n'est jamais interrompu : il continue s'il dépasse l'attente
    const miseAJour = invoke<string | null>('mettre_a_jour_moteur', { api: API_ATTENDUE, publieActuel: reference })
      .then((version) => {
        if (version && !inutilisable(version)) miseAJourPrete = true
      })
      .catch((e) => console.warn('Mise à jour du moteur', e))
    await Promise.race([miseAJour, new Promise((r) => setTimeout(r, ATTENTE_LANCEMENT))])
  } catch (e) {
    console.warn('Mise à jour du moteur au lancement', e)
  }
}

/**
 * Un moteur téléchargé en tâche de fond attend : au retour dans l'app après
 * au moins `ABSENCE` ms, la page est rechargée et l'app rouvre l'écran quitté
 * (brouillon compris) avec le nouveau moteur. Jamais pendant que l'élève est
 * dans l'app.
 */
const ABSENCE = 5 * 60 * 1000
export function appliquerMiseAJourAuRetour(): () => void {
  let cacheeLe = 0
  const surVisibilite = () => {
    if (document.visibilityState === 'hidden') cacheeLe = Date.now()
    else if (miseAJourPrete && cacheeLe && Date.now() - cacheeLe >= ABSENCE) location.reload()
  }
  document.addEventListener('visibilitychange', surVisibilite)
  return () => document.removeEventListener('visibilitychange', surVisibilite)
}

/**
 * Charge le moteur le plus récent entre celui livré avec l'app et celui
 * téléchargé par une mise à jour ; en cas d'échec du second, le premier.
 */
export function chargerMoteur(): Promise<Moteur> {
  chargement ??= (async () => {
    const livre = await lireManifeste(baseLivree())
    let telecharge: MoteurTelecharge | null = null
    let baseTelechargee = ''
    if (dansTauri) {
      const { invoke, convertFileSrc } = await import('@tauri-apps/api/core')
      // Avant moteur_telecharge, qui choisit le moteur de la page (le dernier
      // installé s'il est plus récent que le livré) ; Rust compare aussi avec
      // le moteur déjà téléchargé
      await mettreAJourAuLancement(invoke, dateDeVersion(livre.version))
      telecharge = await invoke<MoteurTelecharge | null>('moteur_telecharge', { publieLivre: dateDeVersion(livre.version) }).catch(() => null)
      baseTelechargee = convertFileSrc('', 'moteur').replace(/\/?$/, '/')
    }
    if (telecharge && telecharge.publieLe > dateDeVersion(livre.version)) {
      try {
        const moteur = await chargerDepuis(baseTelechargee)
        info = { version: telecharge.version, source: 'téléchargé', publieLe: telecharge.publieLe }
        return moteur
      } catch (e) {
        console.warn('Moteur téléchargé inutilisable, moteur livré utilisé', e)
        // Plus proposé sur l'accueil (il se rechargerait sans fin) ; Rust sert le livré
        try {
          localStorage.setItem(CLE_INUTILISABLE, telecharge.version)
        } catch {
          // stockage indisponible : l'accueil le proposera encore, sans gravité
        }
        const { invoke } = await import('@tauri-apps/api/core')
        await invoke('moteur_inutilisable').catch(() => {})
      }
    }
    const moteur = await chargerDepuis(baseLivree())
    info = { version: livre.version, source: 'livré', publieLe: dateDeVersion(livre.version) }
    return moteur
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
  miseAJourPrete = true
  return version
}
