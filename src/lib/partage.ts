// Partage des parcours sans identifiants : l'enseignant publie un fichier daté
// (parcours-mathalea-<date>.json) et le dépose dans un dossier partagé par
// lien public. L'app de l'élève relit tous les .json du dossier (la
// publication la plus récente fait foi) et reprend chaque parcours dont la
// version a augmenté.
import { strFromU8, unzipSync } from 'fflate'
import type { Parcours } from './catalogue'
import type { Objectif } from './objectifs'
import type { Pays } from './moteur'
import { dansTauri, type Stockage } from './stockage'
import { classesDuFichier, estObjet, estParcours, estTexte, listeDe, optionnel, parcoursUniques } from './validation'

export const NOM_FICHIER = 'parcours-mathalea.json'

/**
 * Nom d'une publication : horodaté, pour qu'un nouveau dépôt ne soit jamais
 * renommé « (1) » ni confondu avec le précédent. L'app lit tous les .json du
 * dossier, quel que soit leur nom (voir lireFichierDistant).
 */
export function nomHorodate(base: string, date = new Date()) {
  const z = (n: number) => String(n).padStart(2, '0')
  // Secondes comprises : deux publications dans la même minute gardent des noms distincts
  return `${base}-${date.getFullYear()}-${z(date.getMonth() + 1)}-${z(date.getDate())}-${z(date.getHours())}h${z(date.getMinutes())}-${z(date.getSeconds())}.json`
}
// Un fichier contient toutes les classes d'un enseignant (dossier commun) ;
// l'ancien format à une seule classe reste lisible.
const FORMAT = 'classes-mathalea/1'
const FORMAT_UNE_CLASSE = 'classe-mathalea/1'

export interface ClasseDuFichier {
  nom: string
  parcours: Parcours[] // dans l'ordre choisi par l'enseignant
  evaluations?: EvaluationAnnoncee[] // évaluations annoncées à la classe (ignorées par les apps d'avant la 0.7.3)
}

/**
 * Évaluation annoncée par l'enseignant à une classe : son jour et les
 * parcours concernés. L'app la propose à l'élève, qui prépare ses révisions
 * d'un toucher (revisions.ts). Rien ne revient à l'enseignant.
 */
export interface EvaluationAnnoncee {
  id: string // stable : une date ou des parcours modifiés gardent le même id
  date: string // AAAA-MM-JJ
  parcours: string[] // id des parcours de la classe
  titre?: string // « Évaluation sur les fractions »
}

export interface FichierClasses {
  format: typeof FORMAT
  exporteLe: string
  classes: ClasseDuFichier[]
  // Publication complète d'un enseignant (toutes ses classes) : dans un
  // dossier, seule la plus récente compte, un parcours retiré disparaît
  banque?: boolean
  // Toute la bibliothèque de l'enseignant (parcours sans classe compris,
  // objectifs) : un autre appareil ou la page du site la reprend. Les élèves l'ignorent.
  bibliotheque?: BibliothequeDuFichier
}

export interface BibliothequeDuFichier {
  parcours: Parcours[]
  objectifs?: Objectif[]
}

/** Dossier partagé suivi par l'élève */
export interface Classe {
  lien: string
  nom: string // classe retenue dans le fichier ('' tant que l'élève n'a pas choisi)
  disponibles: string[] // classes présentes dans le fichier
  parcours: Parcours[]
  fichier?: ClasseDuFichier[] // tout le fichier : parcours des autres classes (session créée dans une autre classe)
  maj?: string
  erreur?: string
}

type Requete = (url: string, init?: RequestInit) => Promise<Response>

/**
 * Dans Tauri, la commande Rust « telecharger » : sans en-tête Origin, que
 * kDrive refuse (redirection vers une page d'erreur). Dans le navigateur en
 * développement, le relais du serveur Vite (vite.config.js). Sinon fetch.
 */
export const requete: Requete = async (url, init) => {
  if (dansTauri) {
    const { invoke } = await import('@tauri-apps/api/core')
    const r = await invoke<{ statut: number; corps: number[] }>('telecharger', { url })
    return new Response(r.statut === 204 ? null : new Uint8Array(r.corps), { status: r.statut })
  }
  // no-store : toujours la version du dossier, jamais celle du cache du navigateur
  if (import.meta.env?.DEV) return fetch(`/__telecharger?url=${encodeURIComponent(url)}`, { cache: 'no-store' })
  return fetch(url, { cache: 'no-store', ...init })
}

// Clé d'API Google (publique, propre à l'app) : seulement pour les liens de dossiers Google Drive
const CLE_GOOGLE: string = import.meta.env?.VITE_CLE_API_GOOGLE ?? ''

export type Service = 'kdrive' | 'dropbox' | 'google' | 'autre'

export function serviceDuLien(lien: string): Service {
  const hote = new URL(lien).hostname
  if (hote.endsWith('kdrive.infomaniak.com')) return 'kdrive'
  if (hote.endsWith('dropbox.com')) return 'dropbox'
  if (hote === 'drive.google.com') return 'google'
  return 'autre'
}

/**
 * Serveur joint, mais qui ne sert pas le fichier. Souvent passager : une
 * publication en cours ou retirée puis refaite, un serveur qui redémarre (lien
 * de classe lu comme « expiré » le 4 décembre 2026 alors que le fichier était
 * en ligne quelques minutes plus tard). Rien n'expire dans l'app : le message
 * ne le dit pas.
 */
export class LienMuet extends Error {}

async function octets(r: Response, quoi: string) {
  if (r.status === 404 || r.status === 410 || r.status === 403 || r.status === 401) {
    throw new LienMuet('Ce lien ne répond pas pour l’instant : réessayer dans un moment. S’il ne répond toujours pas, demander le lien à l’enseignant.')
  }
  if (r.status >= 500) throw new LienMuet(`${quoi} : le serveur ne répond pas pour l’instant (erreur ${r.status}), réessayer dans un moment.`)
  if (!r.ok) throw new Error(`${quoi} : erreur ${r.status}.`)
  return new Uint8Array(await r.arrayBuffer())
}

const estJson = (nom: string) => nom.toLowerCase().endsWith('.json')
/** Taille maximale d'un fichier de parcours lu dans un zip (images de fiches comprises) */
const JSON_MAX = 20 * 1024 * 1024
/** Dossier lu sans erreur, mais sans aucun fichier de parcours */
export class DossierVide extends Error {}
const absent = () => new DossierVide('Le dossier ne contient pas encore de fichier de parcours.')

/**
 * kDrive : service de la page de partage (non documenté, voir sonoTour/dev.md).
 * Tous les fichiers .json du dossier (pas des sous-dossiers) : un parcours seul ou plusieurs par fichier.
 * Avec sousDossier (Explorer : FR, CH), ceux de ce sous-dossier du dossier partagé.
 */
/**
 * Identifiant du dossier partagé kDrive (réponse de /init), par adresse de
 * partage : il ne change pas pour un même lien. Le garder évite une requête à
 * chaque lecture (QR code de session). Hors du stockage des copies : rien à
 * sauvegarder ni à restaurer, et une valeur perdue se redemande.
 */
const CLE_DOSSIERS_KDRIVE = 'dossiers-kdrive'
function dossiersKdrive(): Record<string, number> {
  try {
    const v = JSON.parse(localStorage.getItem(CLE_DOSSIERS_KDRIVE) ?? '{}')
    return v && typeof v === 'object' ? v : {}
  } catch {
    return {}
  }
}
function garderDossierKdrive(api: string, id: number | null) {
  try {
    const tous = dossiersKdrive()
    if (id == null) delete tous[api]
    else tous[api] = id
    localStorage.setItem(CLE_DOSSIERS_KDRIVE, JSON.stringify(tous))
  } catch {
    /* pas de stockage : /init à chaque lecture */
  }
}

async function lireKdrive(lien: string, req: Requete, sousDossier?: string): Promise<Uint8Array[]> {
  const m = lien.match(/kdrive\.infomaniak\.com\/app\/share\/(\d+)\/([0-9a-f-]{36})/i)
  if (!m) throw new Error('Lien kDrive non reconnu : copier le lien de partage du dossier.')
  const api = `https://kdrive.infomaniak.com/2/app/${m[1]}/share/${m[2]}`
  const demanderDossier = async () => {
    const init = JSON.parse(strFromU8(await octets(await req(`${api}/init`), 'kDrive')))
    const id = init?.data?.file_id
    if (typeof id !== 'number') throw new Error('kDrive : dossier partagé illisible.')
    garderDossierKdrive(api, id)
    return id
  }
  const lister = async (dossier: number) => {
    const tout: { id: number; name: string; type: string }[] = []
    for (let page = 1; ; page++) {
      const r = await req(`${api}/files/${dossier}/files?per_page=200&page=${page}`)
      const liste = JSON.parse(strFromU8(await octets(r, 'kDrive'))).data as { id: number; name: string; type: string }[]
      tout.push(...liste)
      if (liste.length < 200) break
    }
    return tout
  }
  /** Contenu du dossier partagé (ou de son sous-dossier) à partir de son identifiant */
  const contenu = async (partage: number) => {
    if (!sousDossier) return lister(partage)
    const d = (await lister(partage)).find((x) => x.type === 'dir' && x.name.toLowerCase() === sousDossier.toLowerCase())
    if (!d) throw absent()
    return lister(d.id)
  }
  const garde = dossiersKdrive()[api]
  let liste: Awaited<ReturnType<typeof lister>>
  if (typeof garde === 'number') {
    try {
      liste = await contenu(garde)
    } catch (e) {
      // Sous-dossier absent : le dossier, lui, a bien été lu
      if (e instanceof DossierVide) throw e
      // Partage refait ou supprimé : l'identifiant gardé ne vaut plus
      garderDossierKdrive(api, null)
      liste = await contenu(await demanderDossier())
    }
  } else liste = await contenu(await demanderDossier())
  // Fichiers du dossier lui-même : ses sous-dossiers ne sont pas lus
  const fichiers = liste.filter((x) => x.type !== 'dir' && estJson(x.name))
  if (!fichiers.length) throw absent()
  return Promise.all(fichiers.map(async (f) => octets(await req(`${api}/files/${f.id}/download`), 'kDrive')))
}

/** Dropbox : un dossier en dl=1 arrive en zip (ses .json, hors sous-dossiers) ; un fichier arrive tel quel */
async function lireDropbox(lien: string, req: Requete): Promise<Uint8Array[]> {
  const url = new URL(lien)
  url.searchParams.set('dl', '1')
  const contenu = await octets(await req(url.href), 'Dropbox')
  const estZip = contenu[0] === 0x50 && contenu[1] === 0x4b
  if (!estZip) return [contenu]
  // Le zip de Dropbox met les fichiers du dossier à la racine : « sous-dossier/x.json » est ignoré
  return jsonDuZip(contenu)
}

/** Google Drive : lien d'un fichier sans clé ; lien du dossier avec la clé d'API de l'app */
async function lireGoogle(lien: string, req: Requete): Promise<Uint8Array[]> {
  const fichier = lien.match(/\/file\/d\/([\w-]+)/) ?? lien.match(/[?&]id=([\w-]+)/)
  if (fichier) return [await octets(await req(`https://drive.google.com/uc?export=download&id=${fichier[1]}`), 'Google Drive')]
  const dossier = lien.match(/\/folders\/([\w-]+)/)
  if (!dossier) throw new Error('Lien Google Drive non reconnu.')
  if (!CLE_GOOGLE) throw new Error('Avec Google Drive, partager directement le fichier de parcours (lien du fichier).')
  const q = encodeURIComponent(`'${dossier[1]}' in parents and name contains '.json' and trashed = false`)
  const liste = JSON.parse(
    strFromU8(await octets(await req(`https://www.googleapis.com/drive/v3/files?q=${q}&key=${CLE_GOOGLE}`), 'Google Drive')),
  ) as { files: { id: string }[] }
  if (!liste.files?.length) throw absent()
  return Promise.all(
    liste.files.map(async (f) => octets(await req(`https://www.googleapis.com/drive/v3/files/${f.id}?alt=media&key=${CLE_GOOGLE}`), 'Google Drive')),
  )
}

/**
 * .json d'un zip de dossier, sans ses sous-dossiers. Nextcloud range le
 * dossier partagé sous un dossier de tête à son nom (teteUnique).
 */
function jsonDuZip(contenu: Uint8Array, teteUnique = false): Uint8Array[] {
  // Seuls les .json sont décompressés : pas les PDF ni les vidéos du dossier
  const fichiers = unzipSync(contenu, { filter: (f) => estJson(f.name) && f.originalSize <= JSON_MAX })
  const noms = Object.keys(fichiers).map((n) => n.replace(/^\//, ''))
  const tetes = new Set(noms.filter((n) => n.includes('/')).map((n) => n.split('/')[0]))
  const prefixe = teteUnique && tetes.size === 1 && !noms.some((n) => !n.includes('/') && estJson(n)) ? `${[...tetes][0]}/` : ''
  const retenus = Object.keys(fichiers).filter((n) => {
    const relatif = n.replace(/^\//, '')
    return relatif.startsWith(prefixe) && estJson(relatif) && !relatif.slice(prefixe.length).includes('/')
  })
  if (!retenus.length) throw absent()
  return retenus.map((n) => fichiers[n])
}

/**
 * Tout autre service. Un lien de partage Nextcloud (…/s/<jeton>) se lit en
 * entier : le dossier arrive en zip par …/s/<jeton>/download, quel que soit
 * le nom des fichiers. Sinon : lien d'un fichier .json, ou dossier servi tel
 * quel (WebDAV public, serveur local) avec parcours-mathalea.json dedans.
 */
async function lireAutre(lien: string, req: Requete): Promise<Uint8Array[]> {
  const url = new URL(lien)
  const nextcloud = url.pathname.match(/^(.*\/s\/[A-Za-z0-9]+)\/?$/)
  if (nextcloud) {
    const r = await req(`${url.origin}${nextcloud[1]}/download`)
    if (r.ok) {
      const contenu = new Uint8Array(await r.arrayBuffer())
      if (contenu[0] === 0x50 && contenu[1] === 0x4b) return jsonDuZip(contenu, true)
      // Partage d'un seul fichier : il arrive tel quel
      if (contenu[0] === 0x7b) return [contenu]
    }
  }
  const fichier = lien.endsWith('.json') ? lien : new URL(NOM_FICHIER, lien.endsWith('/') ? lien : lien + '/').href
  return [await octets(await req(fichier), 'Téléchargement')]
}

/**
 * Réunit plusieurs fichiers : classes de même nom fusionnées ; un parcours
 * présent dans plusieurs fichiers garde sa version la plus récente. Parmi les
 * publications complètes (banque), seule la plus récente compte : les
 * anciennes peuvent rester dans le dossier sans rien réintroduire.
 */
export function fusionner(fichiers: FichierClasses[]): FichierClasses {
  // Un fichier écrit à la main peut ne pas avoir de date d'export
  const date = (f: FichierClasses) => String(f.exporteLe ?? '')
  const parDate = (a: FichierClasses, b: FichierClasses) => date(a).localeCompare(date(b))
  const banque = fichiers.filter((f) => f.banque).sort(parDate).at(-1)
  const retenus = fichiers.filter((f) => !f.banque || f === banque)
  const classes: ClasseDuFichier[] = []
  // Parcours : dans l'ordre des fichiers, comme avant (la place d'un parcours
  // dans sa classe ne dépend pas des dates d'export)
  for (const f of retenus) {
    for (const c of f.classes) {
      let cible = classes.find((x) => x.nom === c.nom)
      if (!cible) classes.push((cible = { nom: c.nom, parcours: [] }))
      for (const p of c.parcours) {
        const i = cible.parcours.findIndex((x) => x.id === p.id)
        if (i === -1) cible.parcours.push(p)
        else if (p.version > cible.parcours[i].version) cible.parcours[i] = p
      }
    }
  }
  // Évaluations annoncées : une par id, celle du fichier exporté le plus récemment
  for (const f of [...retenus].sort(parDate)) {
    for (const c of f.classes) {
      const cible = classes.find((x) => x.nom === c.nom)!
      for (const e of c.evaluations ?? []) {
        const liste = (cible.evaluations ??= [])
        const i = liste.findIndex((x) => x.id === e.id)
        if (i === -1) liste.push(e)
        else liste[i] = e
      }
    }
  }
  const exporteLe = fichiers.map(date).sort().at(-1) ?? ''
  // Bibliothèque de l'enseignant : celle de la publication complète la plus récente
  const bibliotheque = banque?.bibliotheque
  // L'ordre des fichiers du drive est arbitraire : classes triées par nom (tri naturel : 3e avant 10e)
  classes.sort((a, b) => a.nom.localeCompare(b.nom, 'fr', { numeric: true }))
  return { format: FORMAT, exporteLe, classes, ...(bibliotheque ? { bibliotheque } : {}) }
}

/**
 * Lien donné aux élèves : le lien du dossier partagé suivi de « classe=… »
 * (?classe=3A, ou &classe=3A collé à la fin, en majuscules ou non). L'app
 * lit le dossier sans ce repère et choisit la classe d'office.
 */
export function separerClasse(saisi: string): { lien: string; classe: string } {
  const t = saisi.trim()
  const m = t.match(/[?&#]classe=([^&#]*)/i)
  if (!m) return { lien: t, classe: '' }
  let classe = m[1].replace(/\+/g, ' ')
  try {
    classe = decodeURIComponent(classe)
  } catch {
    // Lien collé à moitié encodé : la classe telle quelle
  }
  const avant = t.slice(0, m.index)
  const apres = t.slice(m.index! + m[0].length)
  // « ?classe=3A&dl=0 » : le paramètre suivant reprend le « ? »
  const reste = m[0][0] === '?' && apres.startsWith('&') ? `?${apres.slice(1)}` : apres
  return { lien: (avant + reste).replace(/[?&]$/, ''), classe: classe.trim() }
}

/** Lien du dossier avec la classe à rejoindre (le lien s'ouvre encore dans un navigateur) */
export function lienDeClasse(lien: string, classe: string): string {
  const { lien: dossier } = separerClasse(lien)
  if (!classe) return dossier
  // Lettres (accents compris) et chiffres lisibles, espaces en « + », le reste encodé
  const code = [...classe].map((c) => (c === ' ' ? '+' : /[\p{L}\p{N}._~-]/u.test(c) ? c : encodeURIComponent(c))).join('')
  return `${dossier}${dossier.includes('?') ? '&' : '?'}classe=${code}`
}

export async function lireFichierDistant(lien: string, req: Requete = requete, sousDossier?: string): Promise<FichierClasses> {
  const lecteurs = { kdrive: lireKdrive, dropbox: lireDropbox, google: lireGoogle, autre: lireAutre }
  let contenus: Uint8Array[]
  try {
    const service = serviceDuLien(lien)
    // Sous-dossier : kDrive seulement (Explorer) ; un autre serveur le sert à son chemin
    if (sousDossier && service === 'autre') contenus = await lireAutre(new URL(`${encodeURIComponent(sousDossier)}/`, lien.endsWith('/') ? lien : `${lien}/`).href, req)
    else if (sousDossier && service !== 'kdrive') throw new Error('Sous-dossier lisible seulement sur kDrive.')
    else contenus = await lecteurs[service](lien, req, sousDossier)
  } catch (e) {
    if (e instanceof TypeError && /URL/.test(e.message)) throw new Error('Ce lien n’est pas une adresse valide.')
    // fetch refusé : pas de réseau, ou drive qui refuse les navigateurs (kDrive)
    if (e instanceof TypeError) {
      throw new Error(
        dansTauri
          ? 'Dossier injoignable : vérifier la connexion.'
          : 'Ce drive ne se lit pas depuis un navigateur : utiliser l’application MathALÉA.',
      )
    }
    throw e
  }
  // Un seul fichier : il doit être valide. Plusieurs : les .json qui ne sont pas des parcours sont ignorés
  if (contenus.length === 1) return lireFichier(strFromU8(contenus[0]))
  const lus = contenus.flatMap((c) => {
    try {
      return [lireFichier(strFromU8(c))]
    } catch {
      return []
    }
  })
  if (!lus.length) throw absent()
  return fusionner(lus)
}

export function lireFichier(texte: string): FichierClasses {
  const invalide = () => new Error('Ce fichier n’est pas un fichier de parcours MathALÉA valide.')
  let brut: Record<string, unknown>
  try {
    brut = JSON.parse(texte)
  } catch {
    throw invalide()
  }
  let f: FichierClasses
  if (brut.format === FORMAT_UNE_CLASSE && typeof brut.classe === 'string' && Array.isArray(brut.parcours)) {
    f = { format: FORMAT, exporteLe: String(brut.exporteLe ?? ''), classes: [{ nom: brut.classe, parcours: brut.parcours as Parcours[] }] }
  } else if (brut.format === FORMAT && Array.isArray(brut.classes)) {
    f = brut as unknown as FichierClasses
  } else {
    throw invalide()
  }
  for (const c of f.classes) {
    if (!c || typeof c.nom !== 'string' || !Array.isArray(c.parcours)) throw invalide()
    for (const p of c.parcours) verifierParcours(p)
  }
  if (!classesDuFichier(f.classes)) throw new Error("Ce fichier contient une classe ou un parcours en double.")
  if (f.bibliotheque !== undefined) {
    const b = f.bibliotheque as unknown as Record<string, unknown>
    const objectifsValides =
      b.objectifs === undefined ||
      listeDe(b.objectifs, (o) => estObjet(o) && estTexte(o.libelle) && estTexte(o.niveau) && estTexte(o.theme) && optionnel(o.code, estTexte))
    if (!estObjet(b) || !parcoursUniques(b.parcours) || !objectifsValides) throw invalide()
  }
  return f
}

function verifierParcours(p: Parcours) {
  if (!estParcours(p)) throw new Error(`Parcours invalide dans le fichier : ${String((p as Parcours | null)?.id)}`)
}

export function creerFichier(classes: ClasseDuFichier[], banque = false, bibliotheque?: BibliothequeDuFichier): string {
  const f: FichierClasses = {
    format: FORMAT,
    exporteLe: new Date().toISOString(),
    classes,
    ...(banque ? { banque: true } : {}),
    ...(bibliotheque ? { bibliotheque } : {}),
  }
  return JSON.stringify(f, null, 2)
}

/**
 * Met à jour une classe. Les parcours dont la version n'a pas augmenté sont
 * gardés tels quels ; en cas d'échec, la classe garde ce qu'elle avait.
 */
/** Classe des parcours de démonstration (chargée par l'espace enseignant d'avant la 0.6) : rien à télécharger */
export const LIEN_DEMONSTRATION = 'demonstration'

/** Même nom de classe, aux majuscules et espaces près (« 3a » tapé dans un lien pour « 3A ») */
export const memeClasse = (a: string, b: string) => a.trim().replace(/\s+/g, ' ').toLocaleLowerCase('fr') === b.trim().replace(/\s+/g, ' ').toLocaleLowerCase('fr')

/**
 * Pause avant le second essai d'un lien de classe muet : une publication en
 * cours ou un serveur qui redémarre répond de nouveau quelques secondes plus
 * tard, et l'élève ne voit pas d'erreur pour si peu.
 */
export const PAUSE_NOUVEL_ESSAI = 3000

export async function synchroniserClasse(classe: Classe, req: Requete = requete, pause = PAUSE_NOUVEL_ESSAI): Promise<Classe> {
  if (classe.lien === LIEN_DEMONSTRATION) return classe
  try {
    let f: FichierClasses
    try {
      f = await lireFichierDistant(classe.lien, req)
    } catch (e) {
      if (!(e instanceof LienMuet)) throw e
      await new Promise((ok) => setTimeout(ok, pause))
      f = await lireFichierDistant(classe.lien, req)
    }
    const disponibles = f.classes.map((c) => c.nom)
    // Une seule classe dans le fichier : c'est celle de l'élève
    const nom = disponibles.length === 1 ? disponibles[0] : (disponibles.find((d) => d === classe.nom) ?? (classe.nom ? disponibles.find((d) => memeClasse(d, classe.nom)) : undefined) ?? '')
    const source = f.classes.find((c) => c.nom === nom)?.parcours ?? []
    const parcours = source.map((p) => {
      const actuel = classe.parcours.find((a) => a.id === p.id)
      return actuel && actuel.version >= p.version ? actuel : p
    })
    return { ...classe, nom, disponibles, parcours, fichier: f.classes, maj: new Date().toISOString(), erreur: undefined }
  } catch (e) {
    return { ...classe, erreur: (e as Error).message }
  }
}

export async function lireClasses(st: Stockage) {
  // Données d'anciennes versions : champs manquants complétés
  return ((await st.lire<Classe[]>('classes')) ?? [])
    .filter((c) => c && typeof c.lien === 'string')
    .map((c) => ({ ...c, nom: c.nom ?? '', disponibles: c.disponibles ?? (c.nom ? [c.nom] : []), parcours: c.parcours ?? [] }))
}

export async function ecrireClasses(st: Stockage, classes: Classe[]) {
  await st.ecrire('classes', classes)
}

/**
 * Explorer : parcours de l'équipe MathALÉA, déposés dans un dossier kDrive
 * partagé, sous-dossiers FR et CH, lus comme ceux des enseignants. On les
 * modifie sans mettre l'app à jour ; l'app garde la dernière copie reçue pour
 * le hors ligne. Le dossier décide du pays (Nathan, 2026-11-04 : un fichier
 * déplacé dans FR restait dans l'Explorer suisse) : seul celui du pays choisi
 * est lu. VITE_URL_EXPLORER (essais) remplace le dossier par une seule adresse.
 */
export const DOSSIER_EXPLORER = 'https://kdrive.infomaniak.com/app/share/120240/9635c7c9-5984-4278-a739-d9f8c7d69f50'
export interface SourceExplorer {
  lien: string
  sousDossier?: string
}
const URL_EXPLORER_ESSAI: string = import.meta.env?.VITE_URL_EXPLORER ?? ''
/** Dossier de l'Explorer d'un pays : son sous-dossier, nommé comme lui (FR, CH) ; seuls ses .json sont lus */
export const sourcesExplorer = (pays: Pays): SourceExplorer[] =>
  URL_EXPLORER_ESSAI ? [{ lien: URL_EXPLORER_ESSAI }] : [{ lien: DOSSIER_EXPLORER, sousDossier: pays }]

/** Un parcours par identifiant, à sa version la plus haute, à la place du premier vu */
export function fusionnerCatalogues(...listes: Parcours[][]): Parcours[] {
  const vus = new Map<string, Parcours>()
  for (const p of listes.flat()) {
    const deja = vus.get(p.id)
    if (!deja || p.version > deja.version) vus.set(p.id, p)
  }
  return [...vus.values()]
}

/**
 * Catalogue de l'Explorer : les parcours de tous les dossiers, et complet
 * (faux si un dossier n'a pas pu être lu : l'app garde alors aussi sa copie).
 * Un dossier encore vide n'est pas une erreur. Aucun dossier lu : erreur.
 */
export async function lireExplorer(sources: SourceExplorer[], req: Requete = requete): Promise<{ parcours: Parcours[]; complet: boolean }> {
  const lus = await Promise.allSettled(sources.map((s) => lireFichierDistant(s.lien, req, s.sousDossier)))
  const listes: Parcours[][] = []
  let echec: unknown = null
  for (const r of lus) {
    if (r.status === 'fulfilled') listes.push(r.value.classes.flatMap((c) => c.parcours))
    else if (r.reason instanceof DossierVide) listes.push([])
    else echec = r.reason
  }
  if (!listes.length && echec) throw echec
  return { parcours: fusionnerCatalogues(...listes), complet: !echec }
}
