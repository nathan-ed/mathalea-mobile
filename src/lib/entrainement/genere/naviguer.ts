// Copie produite par mathalea-graphe (outils/exporter.mjs) : ne pas modifier ici.
// Diagnostic par navigation : l'élève donne son année et un sujet, puis fait des
// exercices ; le graphe choisit chacun d'eux d'après tout ce qui précède.
// Fonctions pures : la séance entière est rejouée, rien d'autre n'est gardé.
import { accessibles, categorie, index, orienter, prerequisDe, type Categorie, type Graphe, type Noeud, type Raison, type ResultatQuestion } from './orienter'

export interface Fait {
  noeud: string
  questions: ResultatQuestion[]
}
export interface Seance {
  niveau: string
  sujet: string
  faits: Fait[]
  /** Difficultés déjà situées : on cherche les suivantes */
  traitees?: string[]
  /**
   * Exercices par où reprendre, dans l'ordre : pistes laissées ouvertes un autre
   * jour, ou exercice d'entrée du chapitre. Aucune ancienne réponse n'est rejouée.
   */
  pistes?: string[]
  /** Savoir-faire déjà observés un autre jour : explorés après les autres, jamais écartés */
  dejaVus?: string[]
  /** Séance de quelques questions : après une réussite, un autre objectif plutôt que le cran suivant */
  courte?: true
}
export interface Prochain {
  noeud: string
  /** 1 la première fois, 2 au retour : à mettre dans la graine */
  tirage: number
  raison: Raison | 'objectif' | 'retour' | 'reprise'
}
/** « suppose » : déduit d'une réussite plus haut. « sans-reponse » : proposé, mais passé. */
/** Difficulté qui traverse les exercices : la même petite erreur, deux fois */
export const SIGNES = 'signes'
/** Tout ce qui manque dans l'exercice tient à un signe */
const signeSeul = (f: Fait) => {
  const m = f.questions.filter((q) => !q.passee && q.points < q.total)
  return m.length > 0 && m.every((q) => q.observations?.some((o) => o.cle === 'erreur:signe'))
}
/** Exercice où l'erreur de signe s'est répétée, ou null */
export function signes(g: Graphe, s: Seance): Noeud | null {
  const l = s.faits.filter(signeSeul)
  return l.length >= 2 ? (g.noeuds.find((n) => n.id === l.at(-1)!.noeud) ?? null) : null
}
/** Défauts de notation relevés, avec leur nombre : la réponse était juste */
export function notations(s: Seance): { cle: string; fois: number }[] {
  const m = new Map<string, number>()
  for (const f of s.faits) for (const q of f.questions) for (const o of q.observations ?? []) if (o.cle.startsWith('notation:')) m.set(o.cle, (m.get(o.cle) ?? 0) + 1)
  return [...m].map(([cle, fois]) => ({ cle, fois }))
}
export type EtatSavoir = 'acquis' | 'fragile' | 'a-travailler' | 'suppose' | 'sans-reponse' | 'non-teste'
export interface Constat {
  savoir: string
  etat: EtatSavoir
  /** Difficulté située : tous ses prérequis directs sont sûrs */
  origine?: true
  /** Manqué deux fois : ce n'est pas une étourderie */
  confirme?: true
  /** Prérequis directs dont on ne sait rien : la cause peut être là */
  aPreciser?: string[]
}

/** Un diagnostic doit rester faisable en une fois */
export const EXERCICES_MAX = 12

const rate = (c: Categorie) => c === 'echec' || c === 'partielle' || c === 'echecs-repetes'

function rejouer(g: Graphe, s: Seance) {
  const tous = accessibles(g, s.niveau)
  const sujet = g.sujets.find((x) => x.id === s.sujet)
  const noeud = (id: string) => index(g).noeuds.get(id)!
  /** Exercices manqués auxquels revenir, le plus récent en dernier */
  let pile: string[] = []
  const bloques = new Set<string>()
  const resultats = new Map<string, Categorie>()
  const faits: Fait[] = []
  const fois = (id: string) => faits.filter((f) => f.noeud === id).length
  const aller = (id: string, raison: Prochain['raison']): Prochain => ({ noeud: id, tirage: fois(id) + 1, raison })
  // Déjà réussi au même cran ou plus haut : rien à y apprendre
  const reussi = (id: string) => resultats.has(id) && !rate(resultats.get(id)!) && resultats.get(id) !== 'indeterminee'
  const connu = (id: string) => (index(g).parSavoir.get(noeud(id).savoir) ?? []).some((y) => y.cran >= noeud(id).cran && reussi(y.id))
  // Tout échec, même partiel, mène d'abord aux prérequis directs, puis à une
  // version plus simple. Les prérequis lointains ne viennent que par un échec.
  const candidats = (id: string) =>
    orienter(g, id, { niveau: s.niveau, questions: faits.findLast((x) => x.noeud === id && x.questions.some((q) => !q.passee))?.questions ?? [], echecsDeSuite: 1, vus: faits.map((x) => x.noeud), retirageFait: fois(id) > 1 }).filter((x) => x.raison !== 'prerequis-lointain')
      .sort((a, b) => (a.raison === 'prerequis' && b.raison === 'prerequis' ? inconnus(noeud(b.noeud).savoir) - inconnus(noeud(a.noeud).savoir) : 0))
  /**
   * Hypothèses qu'une réussite écarterait : le savoir-faire et ses prérequis pas
   * encore observés. À égalité, l'ordre écrit dans le graphe est gardé.
   */
  const inconnus = (id: string, vus = new Set<string>()): number => {
    if (vus.has(id)) return 0
    vus.add(id)
    const observe = (index(g).parSavoir.get(id) ?? []).some((x) => resultats.has(x.id) && resultats.get(x.id) !== 'indeterminee')
    return (observe ? 0 : 1) + amont(g, id).reduce((a, p) => a + inconnus(p, vus), 0)
  }

  /** Difficulté située : les exercices en attente au-dessus en dépendent */
  const bloquer = () => pile.forEach((x) => bloques.add(x))
  const savoirsBloques = () => new Set([...bloques].map((id) => noeud(id).savoir))
  /**
   * Remonte vers les exercices manqués : d'abord leurs autres prérequis (tous
   * sont testés, même si l'un d'eux manque), puis l'exercice lui-même.
   */
  function remonter(depuis?: Noeud): Prochain | null {
    while (pile.length) {
      const attente = pile.at(-1)!
      const b = savoirsBloques()
      // Une version plus simple réussie ramène tout de suite à l'exercice manqué
      const autre =
        noeud(attente).savoir !== depuis?.savoir &&
        candidats(attente).find((x) => (x.raison === 'prerequis' || x.raison === 'diagnostic') && !connu(x.noeud) && !b.has(noeud(x.noeud).savoir) && !depend(g, noeud(x.noeud), b))
      if (autre) return aller(autre.noeud, autre.raison)
      if (!bloques.has(attente) && fois(attente) < 2) return aller(attente, 'retour')
      bloquer()
      pile.pop()
    }
    return objectif()
  }
  /** Piste à reprendre, sauf si elle dépend d'une difficulté déjà située */
  function piste(): Prochain | null {
    const b = savoirsBloques()
    const id = (s.pistes ?? []).find((x) => fois(x) === 0 && tous.some((n) => n.id === x && !b.has(n.savoir) && !depend(g, n, b)))
    return id ? aller(id, 'reprise') : null
  }
  /** Objectif suivant, par son exercice le plus difficile */
  function objectif(): Prochain | null {
    const p = piste()
    if (p) return p
    const vus = new Set(faits.map((f) => noeud(f.noeud).savoir))
    const b = savoirsBloques()
    const possibles: string[] = []
    for (const o of sujet?.objectifs ?? []) {
      if (vus.has(o)) continue
      const l = tous.filter((x) => x.savoir === o && !depend(g, x, b)).sort((a, b) => b.cran - a.cran)
      if (l.length) possibles.push(l[0].id)
    }
    // Le plus difficile d'abord : une réussite y écarte le plus d'hypothèses
    const deja = (id: string) => (s.dejaVus?.includes(noeud(id).savoir) ? 1 : 0)
    possibles.sort((a, b) => deja(a) - deja(b) || inconnus(noeud(b).savoir) - inconnus(noeud(a).savoir))
    return possibles.length ? aller(possibles[0], 'objectif') : null
  }
  function apres(n: Noeud): Prochain | null {
    const cat = resultats.get(n.id)!
    if (rate(cat)) {
      // Un signe : peut-être une étourderie, on redonne la même chose une fois
      if (signeSeul(faits.at(-1)!) && fois(n.id) < 2) return aller(n.id, 'nouveau-tirage')
      const b = savoirsBloques()
      const r = candidats(n.id).find((x) => (x.raison === 'prerequis' || x.raison === 'diagnostic') && !connu(x.noeud) && !b.has(noeud(x.noeud).savoir))
      if (r) return aller(r.noeud, r.raison)
      // Rien à vérifier en dessous : une seconde question écarte l'étourderie
      if (fois(n.id) < 2) return aller(n.id, 'nouveau-tirage')
      bloquer()
      return remonter()
    }
    const l = candidats(n.id)
    if (cat === 'fragile' && fois(n.id) === 1 && !signeSeul(faits.at(-1)!)) {
      const r = l.find((x) => x.raison === 'meme-cran' || x.raison === 'nouveau-tirage')
      if (r) return aller(r.noeud, r.raison)
    }
    if (pile.length) return remonter(n)
    if (s.courte) return objectif()
    const haut = l.find((x) => x.raison === 'cran-superieur')
    return haut ? aller(haut.noeud, haut.raison) : objectif()
  }

  let prochain = objectif()
  for (const f of s.faits) {
    const n = g.noeuds.find((x) => x.id === f.noeud)
    if (!n) continue
    faits.push(f)
    const vu = categorie(g, n, { niveau: s.niveau, questions: f.questions })
    // Signes déjà signalés à l'élève : ils n'arrêtent plus la recherche
    const cat = rate(vu) && signeSeul(f) && s.traitees?.includes(SIGNES) ? 'fragile' : vu
    // Une séance passée ne dit rien : elle n'efface pas ce qui a été observé
    if (cat !== 'indeterminee' || !resultats.has(n.id)) resultats.set(n.id, cat)
    if (cat === 'indeterminee') {
      prochain = remonter()
      continue
    }
    if (!rate(cat)) pile = pile.filter((x) => x !== n.id)
    else if (!pile.includes(n.id)) pile.push(n.id)
    prochain = apres(n)
  }
  return { resultats, prochain }
}

/** Prochain exercice, ou null quand le diagnostic est terminé */
export const suivant = (g: Graphe, s: Seance): Prochain | null =>
  s.faits.length >= EXERCICES_MAX * (1 + (s.traitees?.length ?? 0)) || (signes(g, s) && !s.traitees?.includes(SIGNES)) || diagnostic(g, s).some((d) => d.confirme && !s.traitees?.includes(d.savoir)) ? null : rejouer(g, s).prochain

/** Exercice où commencer l'entraînement, une fois la difficulté située : le plus simple */
export function entrainement(g: Graphe, niveau: string, savoir: string): Noeud | null {
  const l = accessibles(g, niveau).filter((x) => x.savoir === savoir).sort((a, b) => a.cran - b.cran)
  return l[0] ?? null
}

/** Savoir-faire demandés par celui-ci, exceptions de ses exercices comprises */
export const amont = (g: Graphe, id: string): string[] => index(g).amont.get(id) ?? []

/** Savoir-faire qu'une réussite plus haut a mis en œuvre */
function supposes(g: Graphe, resultats: Map<string, Categorie>): Set<string> {
  const ids = new Set<string>()
  const ajouter = (n: Noeud) => {
    for (const p of prerequisDe(g, n))
      if (!ids.has(p.savoir)) {
        ids.add(p.savoir)
        const entree = [...(index(g).parSavoir.get(p.savoir) ?? [])].sort((a, b) => a.cran - b.cran)
        ajouter(entree.findLast((x) => x.cran <= (p.cranEntree ?? 1)) ?? entree[0])
      }
  }
  for (const [id, c] of resultats) if (c === 'complete' || c === 'confirmee') ajouter(index(g).noeuds.get(id)!)
  return ids
}

function depend(g: Graphe, n: Noeud, savoirs: Set<string | undefined>, vus = new Set<string>()): boolean {
  return prerequisDe(g, n).some((p) => {
    if (savoirs.has(p.savoir)) return true
    if (vus.has(p.savoir)) return false
    vus.add(p.savoir)
    return (index(g).parSavoir.get(p.savoir) ?? []).some((x) => depend(g, x, savoirs, vus))
  })
}

/** Ce que la séance dit de chaque savoir-faire. « suppose » : déduit, jamais observé. */
export function diagnostic(g: Graphe, s: Seance): Constat[] {
  const { resultats } = rejouer(g, s)
  const etats = new Map<string, EtatSavoir>()
  for (const v of g.savoirs) {
    const cats = (index(g).parSavoir.get(v.id) ?? []).filter((n) => resultats.has(n.id)).map((n) => resultats.get(n.id)!)
    if (cats.some(rate)) etats.set(v.id, 'a-travailler')
    else if (cats.includes('fragile')) etats.set(v.id, 'fragile')
    else if (cats.some((c) => c === 'complete' || c === 'confirmee')) etats.set(v.id, 'acquis')
    else if (cats.length) etats.set(v.id, 'sans-reponse')
  }
  for (const id of supposes(g, resultats)) if (!etats.has(id) || etats.get(id) === 'sans-reponse') etats.set(id, 'suppose')
  for (const o of g.sujets.find((x) => x.id === s.sujet)?.objectifs ?? []) if (!etats.has(o)) etats.set(o, 'non-teste')
  // Origine : à travailler, sans prérequis (même lointain) lui aussi à travailler
  const enDessous = (id: string, vus = new Set<string>()): boolean =>
    amont(g, id).some((p) => !vus.has(p) && (vus.add(p), etats.get(p) === 'a-travailler' || enDessous(p, vus)))
  const confirme = (id: string) => {
    const l = s.faits.filter((f) => index(g).noeuds.get(f.noeud)?.savoir === id && f.questions.some((q) => !q.passee && q.points < q.total))
    return l.length >= 2
  }
  const surs = new Set<EtatSavoir | undefined>(['acquis', 'fragile', 'suppose'])
  return g.savoirs
    .filter((v) => etats.has(v.id))
    .map((v) => {
      const etat = etats.get(v.id)!
      if (etat !== 'a-travailler' || enDessous(v.id)) return { savoir: v.id, etat }
      const rates = (index(g).parSavoir.get(v.id) ?? []).filter((n) => resultats.has(n.id) && rate(resultats.get(n.id)!))
      const aPreciser = [...new Set(rates.flatMap((n) => prerequisDe(g, n).map((p) => p.savoir)))].filter((x) => !surs.has(etats.get(x)))
      return aPreciser.length ? { savoir: v.id, etat, aPreciser } : { savoir: v.id, etat, origine: true as const, ...(confirme(v.id) ? { confirme: true as const } : {}) }
    })
}

/** Un facteur vaut 1 (`1 · (−4r²)`) : calcul sans intérêt, tirage à refaire. −1 reste permis. */
export function facteurUn(enonce: string): boolean {
  return [...enonce.matchAll(/\$([^$]*)\$/g)].some(([, f]) => {
    const t = f.replace(/\\left|\\right|\s/g, '').replace(/\\(times|cdot)/g, '·').replace(/\(\+?1\)/g, '1')
    return /(^|[=+(·])1·|·1($|[=+\-);·])/.test(t)
  })
}
