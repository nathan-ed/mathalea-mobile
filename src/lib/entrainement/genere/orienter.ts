// Copie produite par mathalea-graphe (outils/exporter.mjs) : ne pas modifier ici.
// Orientation dans le graphe des exercices : fonctions pures, sans état.
// Le graphe décrit les connaissances ; tout ce qu'on sait de l'élève arrive par
// `Etat`. Ce fichier est copié tel quel dans l'app (outils/exporter.mjs).

export type Reglages = Partial<Record<'sup' | 'sup2' | 'sup3' | 'sup4' | 'sup5', string>>
export type CausePartielle = 'etape-fausse' | 'factorisation-incomplete' | 'resultat-faux'

export interface Prerequis {
  savoir: string
  /** Cran où entrer ; absent : le premier cran accessible */
  cranEntree?: number
}
export interface Savoir {
  id: string
  titre: string
  /** Par ordre de priorité didactique */
  prerequis: Prerequis[]
  voisins: string[]
  /** Le signe y est la méthode même : s'y tromper n'est pas une petite erreur */
  signeMethode?: boolean
}
/** « Telle observation mène là » : check:<nom>, etape:<rang>, point:<clé>, cause:<cause> */
export interface Diagnostic {
  si: Record<string, boolean>
  /** Savoir-faire ou nœuds */
  vers: string[]
  libelle: string
}
export interface Noeud {
  /** uuid de l'exercice (il ne change jamais) + palier : « 8cb63/identites » */
  id: string
  uuid: string
  /** Référence suisse actuelle : information, elle peut être renumérotée */
  ref: string
  savoir: string
  /** Ordre à l'intérieur du savoir-faire seulement */
  cran: number
  titre: string
  niveaux: string[]
  /** Pendant le diagnostic : le moins possible, pour converger vite */
  nbQuestions: number
  /** Une fois la difficulté située */
  nbEntrainement: number
  obstacles: string[]
  reglages: Reglages
  /** Remplace les prérequis du savoir-faire */
  prerequis?: Prerequis[]
  evaluation: { mode: 'etapes' | 'solveur' | 'direct' | 'autre'; causesPartielles: CausePartielle[] }
  diagnostics?: Diagnostic[]
  /** Augmentée quand l'exercice change sous le même identifiant : les anciennes réponses ne valent plus pour lui */
  revision?: number
}
/** Ce que l'élève choisit ; le graphe fait le reste */
export interface Sujet {
  id: string
  titre: string
  /** Savoir-faire visés, dans l'ordre où les explorer */
  objectifs: string[]
}
export interface Graphe {
  ordreNiveaux: string[]
  /** Niveau de l'élève : niveau le plus bas où descendre */
  plancher: Record<string, string>
  savoirs: Savoir[]
  noeuds: Noeud[]
  sujets: Sujet[]
}

/** Premier essai d'une question */
export interface ResultatQuestion {
  points: number
  total: number
  /** L'élève a écrit des lignes intermédiaires */
  detaillee?: boolean
  passee?: boolean
  observations?: { cle: string; reussi: boolean }[]
}
export interface Etat {
  niveau: string
  questions: ResultatQuestion[]
  /** Réussite attendue, en % */
  seuil?: number
  /** Séances manquées juste avant celle-ci, dans la chaîne */
  echecsDeSuite?: number
  /** Réussites complètes déjà obtenues sur ce nœud, dans la chaîne */
  reussitesCompletes?: number
  /** Nœuds déjà proposés dans la chaîne */
  vus?: string[]
  /** Un nouveau tirage a déjà été proposé dans la chaîne */
  retirageFait?: boolean
  /** Étapes de remédiation déjà faites */
  etapes?: number
}
export type Categorie = 'indeterminee' | 'echec' | 'partielle' | 'echecs-repetes' | 'fragile' | 'complete' | 'confirmee'
export type Raison = 'diagnostic' | 'cran-inferieur' | 'prerequis' | 'prerequis-lointain' | 'meme-cran' | 'nouveau-tirage' | 'cran-superieur' | 'suite' | 'voisin'
export interface Recommandation {
  noeud: string
  raison: Raison
  /** Ce qui a motivé le choix (libellé du diagnostic, causes partielles constatées) */
  observations: string[]
}

export const SEUIL = 80
export const ETAPES_MAX = 3
/** Une réussite sur moins de questions reste fragile (ou sur moins que l'exercice n'en pose) */
export const QUESTIONS_MIN = 3

/** Cause d'un score partiel, ou null si le score ne permet pas de trancher */
export function causePartielle(n: Noeud, q: ResultatQuestion): CausePartielle | null {
  if (q.passee || q.points <= 0 || q.points >= q.total) return null
  // Sans ligne intermédiaire, aucune étape n'a pu être fausse ; avec des
  // lignes, une seule cause possible, sinon le diagnostic reste indéterminé
  const possibles = n.evaluation.causesPartielles.filter((c) => q.detaillee || c === 'factorisation-incomplete')
  return possibles.length === 1 ? possibles[0] : null
}

const repondues = (e: Etat) => e.questions.filter((q) => !q.passee)
const pleine = (q: ResultatQuestion) => q.total > 0 && q.points >= q.total

export function categorie(g: Graphe, n: Noeud, e: Etat): Categorie {
  const r = repondues(e)
  const total = r.reduce((a, q) => a + q.total, 0)
  if (!r.length || !total) return 'indeterminee'
  const points = r.reduce((a, q) => a + q.points, 0)
  // Une seule question incomplète, aucune fausse : fragile, même sur deux questions
  const manquees = r.filter((q) => !pleine(q))
  const presque = r.length >= 2 && manquees.length === 1 && manquees[0].points > 0
  if ((100 * points) / total < (e.seuil ?? SEUIL) && !presque) {
    if ((e.echecsDeSuite ?? 0) >= 1) return 'echecs-repetes'
    return points === 0 ? 'echec' : 'partielle'
  }
  // Tout juste sur ce qui est répondu, mais une question passée : rien à conclure
  if (r.every(pleine) && r.length < e.questions.length) return 'indeterminee'
  if (!r.every(pleine) || r.length < Math.min(QUESTIONS_MIN, n.nbQuestions)) return 'fragile'
  const dernier = !accessibles(g, e.niveau).some((x) => x.savoir === n.savoir && x.cran > n.cran)
  return dernier || (e.reussitesCompletes ?? 0) >= 1 ? 'confirmee' : 'complete'
}

/** Nœuds entre le plancher et le niveau de l'élève */
export function accessibles(g: Graphe, niveau: string): Noeud[] {
  const { parNiveau } = index(g)
  if (!parNiveau.has(niveau)) {
    const rang = (x: string) => g.ordreNiveaux.indexOf(x)
    const haut = rang(niveau)
    const bas = rang(g.plancher[niveau] ?? niveau)
    parNiveau.set(niveau, haut < 0 ? [] : g.noeuds.filter((n) => n.niveaux.some((x) => rang(x) >= bas && rang(x) <= haut)))
  }
  return parNiveau.get(niveau)!
}

/** Recherches faites une seule fois par graphe, qui ne change plus une fois chargé */
type Index = { noeuds: Map<string, Noeud>; savoirs: Map<string, Savoir>; parSavoir: Map<string, Noeud[]>; amont: Map<string, string[]>; parNiveau: Map<string, Noeud[]> }
const indexes = new WeakMap<Graphe, Index>()
export function index(g: Graphe): Index {
  let i = indexes.get(g)
  if (!i) {
    const parSavoir = new Map<string, Noeud[]>()
    for (const n of g.noeuds) parSavoir.set(n.savoir, [...(parSavoir.get(n.savoir) ?? []), n])
    const amont = new Map(g.savoirs.map((s) => [s.id, [...new Set([...s.prerequis, ...(parSavoir.get(s.id) ?? []).flatMap((n) => n.prerequis ?? [])].map((p) => p.savoir))]]))
    i = { noeuds: new Map(g.noeuds.map((n) => [n.id, n])), savoirs: new Map(g.savoirs.map((s) => [s.id, s])), parSavoir, amont, parNiveau: new Map() }
    indexes.set(g, i)
  }
  return i
}

export const prerequisDe = (g: Graphe, n: Noeud): Prerequis[] => n.prerequis ?? index(g).savoirs.get(n.savoir)?.prerequis ?? []

/** Nœuds par où entrer dans un savoir-faire */
function entree(noeuds: Noeud[], savoir: string, cranEntree?: number): Noeud[] {
  const l = noeuds.filter((n) => n.savoir === savoir)
  if (!l.length) return []
  const crans = [...new Set(l.map((n) => n.cran))].sort((a, b) => a - b)
  // Cran voulu, sinon le plus proche en dessous, sinon le premier au-dessus
  const cran = cranEntree === undefined ? crans[0] : (crans.filter((c) => c <= cranEntree).at(-1) ?? crans[0])
  return l.filter((n) => n.cran === cran)
}

/** Règle reconnue dans deux questions, ou dans toutes les questions manquées */
function diagnostiquer(n: Noeud, e: Etat): Diagnostic | null {
  const manquees = repondues(e).filter((q) => !pleine(q))
  if (!manquees.length) return null
  const vues = manquees.map((q) => {
    const o = new Map((q.observations ?? []).map((x) => [x.cle, x.reussi]))
    const c = causePartielle(n, q)
    if (c) o.set(`cause:${c}`, true)
    return o
  })
  for (const d of n.diagnostics ?? []) {
    const k = vues.filter((o) => Object.entries(d.si).every(([cle, v]) => o.get(cle) === v)).length
    if (k >= 2 || (k > 0 && k === manquees.length)) return d
  }
  return null
}

/** Exercices à proposer après une séance sur le nœud, du plus au moins indiqué */
export function orienter(g: Graphe, id: string, e: Etat): Recommandation[] {
  const n = index(g).noeuds.get(id)
  if (!n || (e.etapes ?? 0) >= ETAPES_MAX) return []
  const cat = categorie(g, n, e)
  if (cat === 'indeterminee') return []
  const tous = accessibles(g, e.niveau)
  const vus = new Set([...(e.vus ?? []), id])
  const causes = [...new Set(repondues(e).map((q) => causePartielle(n, q)).filter((c) => c !== null))] as string[]
  const sortie: Recommandation[] = []
  const ajouter = (l: Noeud[], raison: Raison, observations = causes) => {
    for (const x of l)
      if (!vus.has(x.id)) {
        vus.add(x.id)
        sortie.push({ noeud: x.id, raison, observations })
      }
  }
  const freres = tous.filter((x) => x.savoir === n.savoir)
  const inferieur = () => ajouter(freres.filter((x) => x.cran < n.cran).sort((a, b) => b.cran - a.cran), 'cran-inferieur')
  const superieur = () => {
    const cran = Math.min(...freres.filter((x) => x.cran > n.cran).map((x) => x.cran))
    ajouter(freres.filter((x) => x.cran === cran), 'cran-superieur')
  }
  const memeCran = () => {
    ajouter(freres.filter((x) => x.cran === n.cran), 'meme-cran')
    if (!e.retirageFait) sortie.push({ noeud: id, raison: 'nouveau-tirage', observations: causes })
  }
  const prerequis = (l: Prerequis[], raison: Raison) => l.forEach((p) => ajouter(entree(tous, p.savoir, p.cranEntree), raison))
  const suite = () => {
    for (const s of g.savoirs) {
      if (s.id === n.savoir || !index(g).amont.get(s.id)!.includes(n.savoir)) continue
      const l = tous.filter((x) => x.savoir === s.id && prerequisDe(g, x).some((p) => p.savoir === n.savoir))
      ajouter(entree(l, s.id), 'suite')
    }
  }

  const d = diagnostiquer(n, e)
  if (d)
    for (const v of d.vers) {
      const vise = tous.filter((x) => x.id === v)
      ajouter(vise.length ? vise : entree(tous, v), 'diagnostic', [d.libelle])
    }
  switch (cat) {
    case 'echec':
      inferieur()
      prerequis(prerequisDe(g, n), 'prerequis')
      break
    case 'partielle':
      memeCran()
      inferieur()
      break
    case 'echecs-repetes': {
      const directs = prerequisDe(g, n)
      prerequis(directs, 'prerequis')
      for (const p of directs) prerequis(g.savoirs.find((s) => s.id === p.savoir)?.prerequis ?? [], 'prerequis-lointain')
      inferieur()
      break
    }
    case 'fragile':
      memeCran()
      superieur()
      break
    case 'complete':
      superieur()
      suite()
      break
    case 'confirmee':
      suite()
      for (const v of g.savoirs.find((s) => s.id === n.savoir)?.voisins ?? []) ajouter(entree(tous, v), 'voisin')
      superieur()
  }
  return sortie
}
