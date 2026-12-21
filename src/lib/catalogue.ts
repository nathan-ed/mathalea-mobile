// Types des parcours. Les parcours arrivent par les dossiers partagés
// (fichiers .json des dossiers partagés, voir partage.ts) ; aucun n'est intégré à l'app.
import type { ParamsExercice } from './moteur'

export interface Etape extends ParamsExercice {
  titre: string // titre vu par l'élève : celui de MathALÉA par défaut, modifiable
  titreMasque?: boolean // l'élève voit « Exercice n »
  objectifs?: string[] // libellés des objectifs visés (liste de l'enseignant)
  // Exercice transformé en profondeur : l'élève repart de zéro pour cet exercice dans la version qui
  // le porte. `true` dans l'éditeur, remplacé à l'enregistrement par le numéro de cette version.
  remiseAZero?: boolean | number
  // Questions mélangées avec celles de l'exercice suivant du même palier, même si le palier garde l'ordre
  // des exercices. Plusieurs liens de suite forment un groupe. Ignoré par les anciennes versions (ordre des exercices).
  melangerAvecSuivant?: boolean
}

/**
 * L'élève voit le titre d'un exercice seulement si l'enseignant affiche les titres du parcours
 * (masqués par défaut : ils donnent souvent la méthode) et ne l'a pas masqué pour cet exercice.
 */
export const titreVisible = (p: Pick<Parcours, 'titresVisibles'>, e: Etape) => !!p.titresVisibles && !e.titreMasque

/** Titre d'un exercice tel que l'élève le voit, sans la référence MathALÉA ni les $ (sinon « Exercice n ») */
export const titreEleve = (p: Pick<Parcours, 'titresVisibles'>, e: Etape, i: number) =>
  titreVisible(p, e) ? e.titre.replace(/\$([^$]*)\$/g, '$1') : `Exercice ${i + 1}`

/** Mêmes valeurs que le presMode de MathALÉA */
export type Presentation = 'une_question_par_page' | 'un_exo_par_page' | 'liste_exos'

export type Validation = 'question' | 'page' | 'parcours'

/** Accès à un palier : toujours ouvert, ou à partir d'une réussite au palier précédent (seuil choisi par l'enseignant) */
export type Acces = 'libre' | 'seuil'

export interface Ressource {
  titre: string
  lien: string // PDF, vidéo… sur un drive partagé par lien
}

/** Pause après un palier : un point de cours, une consigne, un encouragement */
export interface Pause {
  texte: string
  ressource?: Ressource
}

/**
 * Fiche de cours : lue dans l'app avant de s'entraîner (d'office la première
 * fois si `avant`), puis gardée comme ressource. Portée par le parcours, elle
 * voyage avec lui et la séance en garde la copie figée.
 */
export interface Fiche {
  titre: string
  avant?: boolean // montrée d'office avant la première séance du palier (ou du parcours)
  blocs: Bloc[]
}

/**
 * Blocs d'une fiche. Les textes acceptent **gras**, *italique*, les listes
 * (lignes « - ») et les formules LaTeX entre $ (dans la ligne) ou $$ (centrées).
 */
export type Bloc =
  | { type: 'texte'; texte: string }
  | { type: 'retenir'; titre?: string; texte: string } // encadré « À retenir »
  | { type: 'exemple'; titre?: string; enonce: string; etapes: string[] } // étapes dévoilées une à une
  | { type: 'question'; enonce: string; choix?: string[]; bonne?: number; reponse?: number; explication: string } // non notée
  | ({ type: 'graphique' } & Graphique)
  | { type: 'image'; src: string; alt: string; legende?: string } // SVG ou PNG dans le fichier (data:)
  | { type: 'lien'; titre: string; lien: string } // PDF, vidéo… ouvert hors de l'app

/** Graphique tracé par l'app : courbes, aire ombrée entre deux bornes, curseurs */
export interface Graphique {
  fonctions: string[] // expressions en x (et en noms de curseurs) : « x^2/4+1/2 », « a*sin(x) »
  x: [number, number]
  y: [number, number]
  aire?: { fonction?: number; entre?: number; de: number | string; a: number | string } // bornes : nombre ou nom de curseur
  curseurs?: Record<string, [number, number, number] | [number, number, number, number]> // min, max, valeur, pas
  valeur?: boolean // affiche la valeur de l'intégrale, calculée
  legende?: string
  styles?: StyleCourbe[] // dans l'ordre des fonctions (absent : trait plein, bleu puis orange)
  points?: PointGraphique[]
  textes?: TexteGraphique[]
}

/** Couleurs de MathALÉA proposées dans les graphiques */
export const COULEURS_GRAPHIQUE = ['bleu', 'orange', 'vert', 'gris'] as const
export type CouleurGraphique = (typeof COULEURS_GRAPHIQUE)[number]
export const TRAITS = ['plein', 'tirets', 'pointilles'] as const
export const FORMES_POINT = ['plein', 'vide', 'croix'] as const

export interface StyleCourbe {
  trait?: (typeof TRAITS)[number]
  couleur?: CouleurGraphique
}

/** Coordonnée : nombre ou nom de curseur (le point suit alors le curseur) */
export type Coordonnee = number | string

/** Point : y donné, ou sur la courbe `sur` (rang dans fonctions) */
export interface PointGraphique {
  x: Coordonnee
  y?: Coordonnee
  sur?: number
  forme?: (typeof FORMES_POINT)[number] // plein par défaut
  couleur?: CouleurGraphique
  nom?: string // « A », formule acceptée entre $
  coordonnees?: boolean // affiche (x ; y) à côté du point
}

/** Texte posé dans le repère, centré sur (x ; y) ; formules entre $ */
export interface TexteGraphique {
  x: Coordonnee
  y: Coordonnee
  texte: string
  couleur?: CouleurGraphique
}

/**
 * Palier : suite d'exercices consécutifs du parcours. Les étapes restent une
 * seule liste (les anciennes versions de l'app ignorent les paliers et
 * affichent tout le parcours).
 */
export interface Palier {
  titre: string
  parties?: Partie[] // de deux à quatre, faites dans l'ordre voulu ; ignorées si leurs `nb` ne font pas celui du palier
  nb: number // nombre d'exercices, pris dans l'ordre des étapes
  acces?: Acces // ignoré pour le premier palier
  seuil?: number // pourcentage à atteindre au palier précédent (accès « seuil »)
  melanger?: boolean // ordre des questions du palier ; absent : réglage du parcours
  ouverture?: string // instant d'ouverture, 8 h du jour choisi chez l'enseignant (« 2026-11-12T08:00:00+01:00 ») ; fermé avant, en plus de l'accès
  ressource?: Ressource // pour revoir la notion, mise en avant tant que le palier n'est pas réussi
  pause?: Pause // affichée après le palier
  fiche?: Fiche // cours du palier
}

/**
 * Partie d'un palier (Nathan, 21 décembre 2026) : exercices consécutifs, faits
 * en une séance, dans l'ordre voulu par l'élève. Toutes réussies, elles donnent
 * la ceinture et ouvrent la suivante. Les versions plus anciennes de l'app les
 * ignorent : le palier s'y fait d'un bloc.
 */
export interface Partie {
  titre: string
  nb: number // nombre d'exercices, pris dans l'ordre des étapes du palier
  seuil?: number // réussite attendue dans cette partie, en % (80 par défaut)
  fiche?: Fiche // cours de la partie
}
/** Au-delà, les cases ne se lisent plus sur un téléphone : mieux vaut une ceinture de plus */
export const PARTIES_MAX = 4
/** Réussite attendue par défaut (palier suivant ou partie sans seuil) */
export const SEUIL_PAR_DEFAUT = 80

export interface Parcours {
  id: string
  version: number // augmente à chaque export modifié ; les séances gardent la leur
  titre: string
  objectif: string
  auteurs?: string[] // personnes qui ont rédigé le parcours
  descriptionEleves?: string // présentation montrée aux élèves
  descriptionEnseignant?: string // note pour les collègues : usage, prérequis, déroulé
  niveau: string
  theme: string
  difficulte: 1 | 2 | 3
  icone: string // classe boxicons
  presentation: Presentation
  // Validation (et correction) après chaque question, à la fin de chaque page, ou à la fin du parcours
  correction: Validation
  etapes: Etape[]
  paliers?: Palier[]
  style?: StylePaliers // présentation des paliers aux élèves
  premiereCeinture?: number // rang dans CEINTURES de la première ceinture (0 : blanche)
  enTetesMasques?: boolean // ni numéro ni titre d'exercice : les questions s'enchaînent
  titresVisibles?: boolean // titres des exercices montrés aux élèves (absent : « Exercice n »)
  melanger?: boolean // questions de plusieurs exercices dans un ordre mélangé (sauf un exercice par page)
  // Après une réponse incorrecte, « Réessayer avec d'autres valeurs », hors score. Proposé par défaut ;
  // `false` : l'enseignant ne le veut pas. Jamais avec la correction à la fin du parcours.
  reessayer?: boolean
  fiche?: Fiche // cours du parcours entier (parcours sans paliers, ou fiche générale)
}

/** Nouvel essai proposé après une réponse incorrecte : réglage du parcours, et seulement si la correction suit la réponse */
export const reessaiPropose = (p: Pick<Parcours, 'correction' | 'reessayer'>) => p.correction !== 'parcours' && p.reessayer !== false

/** Auteurs en une phrase : « Ana », « Ana et Ben », « Ana, Ben et Chloé » */
export function auteursTexte(p: Pick<Parcours, 'auteurs'>) {
  const a = p.auteurs ?? []
  return a.length < 2 ? (a[0] ?? '') : `${a.slice(0, -1).join(', ')} et ${a[a.length - 1]}`
}

/** Noms saisis séparés par des virgules ou des points-virgules, sans vides ni doublons */
export const decouperAuteurs = (saisie: string) => [...new Set(saisie.split(/[,;]/).map((x) => x.trim()).filter(Boolean))]

/**
 * Ordre mélangé : seulement si une page ou le parcours mêle plusieurs exercices.
 * Réglage du palier de ces étapes, sinon celui du parcours (les anciennes versions ne lisent que celui du parcours).
 */
export function melange(p: Pick<Parcours, 'melanger' | 'presentation'> & Partial<Parcours>, etapes: number[] = []) {
  if (p.presentation === 'un_exo_par_page') return false
  const palier = p.paliers && etapes.length ? paliersDe(p as Parcours).find((x) => etapes.every((e) => x.etapes.includes(e))) : undefined
  return palier?.melanger ?? !!p.melanger
}

/**
 * Groupes d'exercices liés par `melangerAvecSuivant` parmi `etapes` (rangs consécutifs, dans le même
 * palier), seulement quand l'ordre n'est pas déjà tout mélangé et qu'une page mêle plusieurs exercices.
 * Chaque groupe compte au moins deux exercices.
 */
export function groupesLies(p: Pick<Parcours, 'melanger' | 'presentation' | 'etapes'> & Partial<Parcours>, etapes: number[]) {
  if (p.presentation === 'un_exo_par_page' || melange(p, etapes)) return []
  const paliers = p.paliers ? paliersDe(p as Parcours) : []
  const memePalier = (a: number, b: number) => !paliers.length || paliers.some((x) => x.etapes.includes(a) && x.etapes.includes(b))
  const groupes: number[][] = []
  let groupe: number[] = []
  etapes.forEach((e, i) => {
    groupe.push(e)
    const suivante = etapes[i + 1]
    const lie = suivante === e + 1 && !!p.etapes[e]?.melangerAvecSuivant && memePalier(e, suivante)
    if (!lie) {
      if (groupe.length > 1) groupes.push(groupe)
      groupe = []
    }
  })
  return groupes
}

/** Paliers numérotés, ou ceintures comme au judo (blanche, jaune…) */
export type StylePaliers = 'paliers' | 'ceintures'

/** Ceintures dans l'ordre ; au-delà de la noire, des dan. Seule couleur hors charte : celle de la ceinture elle-même */
export const CEINTURES = [
  { nom: 'blanche', couleur: '#ffffff' }, // vraiment blanche : #f5f5f4 se fondait dans le gris des cartes (Nathan, 17 novembre 2026)
  { nom: 'jaune', couleur: '#facc15' },
  { nom: 'orange', couleur: '#f97316' },
  { nom: 'verte', couleur: '#16a34a' },
  { nom: 'bleue', couleur: '#2563eb' },
  { nom: 'marron', couleur: '#78350f' },
  { nom: 'noire', couleur: '#1c1917' },
] as const

type OptionsCeintures = Pick<Parcours, 'style' | 'premiereCeinture'>
export const rangCeinture = (p: OptionsCeintures, k: number) => (p.premiereCeinture ?? 0) + k

/** « Ceinture verte », puis « Ceinture noire, 2e dan » au-delà de la noire */
export function nomCeinture(rang: number) {
  return rang < CEINTURES.length ? `Ceinture ${CEINTURES[rang].nom}` : `Ceinture noire, ${rang - CEINTURES.length + 2}e dan`
}
export const couleurDuRang = (rang: number) => CEINTURES[Math.min(rang, CEINTURES.length - 1)].couleur

/** Nom d'un palier selon le style : « Palier 2 » ou « Ceinture jaune » (à partir de la première ceinture choisie) */
export function nomPalier(p: OptionsCeintures, k: number) {
  return p.style === 'ceintures' ? nomCeinture(rangCeinture(p, k)) : `Palier ${k + 1}`
}

/** Nom d'un palier avec son article, dans une phrase : « la ceinture jaune », « le palier 2 » */
export const avecArticle = (nom: string) => `${nom.startsWith('Ceinture') ? 'la' : 'le'} ${nom.toLowerCase()}`
/** Même chose après « à » : « à la ceinture jaune », « au palier 2 » */
export const aAvecArticle = (nom: string) => (nom.startsWith('Ceinture') ? `à la ${nom.toLowerCase()}` : `au ${nom.toLowerCase()}`)

export const couleurCeinture = (p: OptionsCeintures, k: number) => couleurDuRang(rangCeinture(p, k))

/** Jour de l'appareil, au format AAAA-MM-JJ (celui des dates d'ouverture) */
export function jourLocal(d = new Date()) {
  const deux = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`
}

/** Date valide au format AAAA-MM-JJ (pas de 31 février) */
export function estJour(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false
  const [a, m, j] = v.split('-').map(Number)
  const d = new Date(a, m - 1, j)
  return d.getFullYear() === a && d.getMonth() === m - 1 && d.getDate() === j
}

/** Heure d'ouverture d'un palier le jour choisi (Nathan : « 8:00 matin ») */
export const HEURE_OUVERTURE = 8

/**
 * Ouverture d'un palier au jour choisi : 8 h ce jour-là dans le fuseau de
 * l'appareil de l'enseignant (heure d'été comprise), décalage écrit en clair.
 */
export function ouvertureDuJour(jour: string) {
  const [a, m, j] = jour.split('-').map(Number)
  const decalage = -new Date(a, m - 1, j, HEURE_OUVERTURE).getTimezoneOffset()
  const deux = (n: number) => String(n).padStart(2, '0')
  const signe = decalage < 0 ? '-' : '+'
  return `${jour}T${deux(HEURE_OUVERTURE)}:00:00${signe}${deux(Math.floor(Math.abs(decalage) / 60))}:${deux(Math.abs(decalage) % 60)}`
}

/** Instant d'ouverture valide : « AAAA-MM-JJTHH:MM:SS » suivi de « Z » ou du décalage */
export function estOuverture(v: unknown): v is string {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(Z|[+-]\d{2}:\d{2})$/.test(v) && estJour(v.slice(0, 10)) && Number.isFinite(Date.parse(v))
}

/** Jour de l'ouverture chez l'enseignant (AAAA-MM-JJ) */
export const jourOuverture = (ouverture: string) => ouverture.slice(0, 10)

/** « jeudi 12 novembre à 8 h » (« à 8 h 30 »), heure de l'enseignant */
export function momentOuverture(ouverture: string, aujourdhui = jourLocal()) {
  const h = Number(ouverture.slice(11, 13))
  const min = ouverture.slice(14, 16)
  return `${jourEnLettres(jourOuverture(ouverture), aujourdhui)} à ${h} h${min === '00' ? '' : ` ${min}`}`
}

/** « jeudi 12 novembre », avec l'année si ce n'est pas celle de `aujourdhui` */
export function jourEnLettres(jour: string, aujourdhui = jourLocal()) {
  const [a, m, j] = jour.split('-').map(Number)
  const memeAnnee = jour.slice(0, 4) === aujourdhui.slice(0, 4)
  return new Date(a, m - 1, j).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', ...(memeAnnee ? {} : { year: 'numeric' }) })
}

/**
 * Paliers (ou ceintures) définis par l'enseignant et cohérents avec les exercices.
 * Un seul suffit (Nathan, 25 novembre 2026 : « on commence avec un parcours à
 * palier unique et avec le temps on en ajoute ») : ses réglages comptent
 * (titre, seuil, date d'ouverture, mélange, ressource, pause, fiche).
 */
export function aDesPaliers(p: Pick<Parcours, 'paliers' | 'etapes'>) {
  const paliers = p.paliers ?? []
  return paliers.length > 0 && paliers.reduce((a, x) => a + x.nb, 0) === p.etapes.length
}

/** Parties d'un palier avec les rangs de leurs étapes ; aucune si elles ne tombent pas juste */
function partiesDe(x: Palier, debut: number) {
  const ps = x.parties ?? []
  if (ps.length < 2 || ps.length > PARTIES_MAX || ps.some((y) => y.nb < 1) || ps.reduce((a, y) => a + y.nb, 0) !== x.nb) return []
  return ps.map((y) => {
    const etapes = Array.from({ length: y.nb }, (_, j) => debut + j)
    debut += y.nb
    return { titre: y.titre, etapes, seuil: y.seuil ?? SEUIL_PAR_DEFAUT, fiche: y.fiche }
  })
}
export type PartieDe = ReturnType<typeof partiesDe>[number]

/** Paliers d'un parcours avec les rangs de leurs étapes ; sans paliers valides, un seul palier */
export function paliersDe(p: Parcours) {
  const paliers = p.paliers ?? []
  if (!aDesPaliers(p))
    return [
      {
        titre: '',
        etapes: p.etapes.map((_, i) => i),
        acces: 'libre' as Acces,
        seuil: 0,
        melanger: undefined as boolean | undefined,
        ouverture: undefined as string | undefined,
        ressource: undefined as Ressource | undefined,
        pause: undefined as Pause | undefined,
        fiche: p.fiche,
        parties: [] as PartieDe[],
      },
    ]
  let debut = 0
  return paliers.map((x, k) => {
    const etapes = Array.from({ length: x.nb }, (_, j) => debut + j)
    const parties = partiesDe(x, debut)
    debut += x.nb
    return {
      titre: x.titre,
      etapes,
      parties,
      acces: k === 0 ? ('libre' as Acces) : (x.acces ?? 'libre'),
      seuil: x.seuil ?? SEUIL_PAR_DEFAUT,
      melanger: x.melanger,
      ouverture: x.ouverture,
      ressource: x.ressource,
      pause: x.pause,
      fiche: x.fiche ?? (k === 0 ? p.fiche : undefined),
    }
  })
}

/** Palier de ces exercices, et la partie s'ils n'en font qu'une (-1 : tout le palier) ; null pour d'autres exercices */
export function placeDe(p: Parcours, etapes: number[]) {
  const cle = etapes.join()
  const paliers = paliersDe(p)
  for (let k = 0; k < paliers.length; k++) {
    if (paliers[k].etapes.join() === cle) return { k, j: -1 }
    const j = paliers[k].parties.findIndex((y) => y.etapes.join() === cle)
    if (j !== -1) return { k, j }
  }
  return null
}

/**
 * Fiche de cours de ces exercices : celle de leur partie si elle en a une,
 * sinon celle de leur palier (la fiche du
 * parcours compte pour le premier), avec la clé qui retient qu'elle a été
 * montrée d'office.
 */
export function ficheDe(p: Parcours, etapes?: number[]): { fiche: Fiche; cle: string } | null {
  const paliers = paliersDe(p)
  const place = etapes ? placeDe(p, etapes) : { k: 0, j: -1 }
  const k = place?.k ?? -1
  const partie = place && place.j !== -1 ? paliers[k].parties[place.j] : undefined
  if (partie?.fiche) return { fiche: partie.fiche, cle: `${p.id}#${k}.${place!.j}` }
  const fiche = paliers[k]?.fiche ?? (k <= 0 ? p.fiche : undefined)
  return fiche ? { fiche, cle: `${p.id}#${Math.max(k, 0)}` } : null
}

/** Organisation en quelques mots, pour les tuiles : « 3 paliers », « Ceintures orange à bleue » */
export function organisationDe(p: Parcours) {
  if (!aDesPaliers(p)) return ''
  const n = paliersDe(p).length
  if (p.style !== 'ceintures') return n > 1 ? `${n} paliers` : ''
  if (n === 1) return nomPalier(p, 0)
  const nom = (k: number) => nomPalier(p, k).replace(/^Ceinture /, '')
  return `Ceintures ${nom(0)} à ${nom(n - 1)}`
}

/** Icônes proposées pour un parcours (boxicons du site) */
export const ICONES = [
  { classe: 'bx-calculator', nom: 'Calcul' },
  { classe: 'bx-math', nom: 'Algèbre' },
  { classe: 'bx-shape-triangle', nom: 'Géométrie' },
  { classe: 'bx-shape-circle', nom: 'Cercle' },
  { classe: 'bx-ruler', nom: 'Mesures' },
  { classe: 'bx-cube', nom: 'Espace' },
  { classe: 'bx-line-chart', nom: 'Fonctions' },
  { classe: 'bx-bar-chart-alt-2', nom: 'Statistiques' },
  { classe: 'bx-dice-5', nom: 'Probabilités' },
  { classe: 'bx-transfer-alt', nom: 'Proportionnalité' },
  { classe: 'bx-code-alt', nom: 'Algorithmique' },
  { classe: 'bx-coin-stack', nom: 'Argent' },
  { classe: 'bx-timer', nom: 'Durées' },
  { classe: 'bx-brain', nom: 'Réflexion' },
  { classe: 'bx-target-lock', nom: 'Objectif' },
  { classe: 'bx-book-content', nom: 'Cours' },
] as const

const REGLES_ICONES: [RegExp, string][] = [
  [/probabil|hasard|aleatoire/, 'bx-dice-5'],
  [/statisti|donnee|diagramme|moyenne|mediane/, 'bx-bar-chart-alt-2'],
  [/proportion|pourcentage|echelle|vitesse|ratio/, 'bx-transfer-alt'],
  [/algorithm|programm|scratch|informatique/, 'bx-code-alt'],
  [/fonction|graphique|repere|reperage|droite gradu/, 'bx-line-chart'],
  [/espace|solide|pave|pyramide|cone|cylindre|sphere|patron/, 'bx-cube'],
  [/cercle|disque/, 'bx-shape-circle'],
  [/triangle|pythagore|thales|trigono|angle|geometr|parallelogramme|polygone|transformation|symetr|homothet|translation|rotation|quadrilatere/, 'bx-shape-triangle'],
  [/longueur|aire|perimetre|grandeur|mesure|volume|unite|conversion/, 'bx-ruler'],
  [/prix|argent|monnaie|budget/, 'bx-coin-stack'],
  [/duree|horaire|heure/, 'bx-timer'],
  [/litteral|equation|algebr|expression|factoris|develop|inequation/, 'bx-math'],
  [/relatif|nombre|calcul|operation|fraction|decima|puissance|entier|division|multipl|racine|arithmet/, 'bx-calculator'],
]

/** Icône proposée d'après le chapitre (l'enseignant peut en choisir une autre) */
export function iconeProposee(theme: string) {
  const t = theme.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  return REGLES_ICONES.find(([re]) => re.test(t))?.[1] ?? 'bx-book-content'
}
