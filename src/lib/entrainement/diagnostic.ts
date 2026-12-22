// Diagnostic d'un chapitre : il dure toute l'année, par séances de trois
// questions au plus. Les règles pédagogiques sont dans genere/naviguer.ts ; ici,
// la place restante, les pistes laissées ouvertes et le bilan d'une séance.
import type { Chapitre, Contenu } from './contenu'
import { objectifsDe } from './contenu'
import { diagnostic, notations, signes, suivant, type Fait as FaitNavigation, type Prochain, type Seance } from './genere/naviguer'
import { accessibles, index, type Graphe, type Noeud, type ResultatQuestion } from './genere/orienter'
import { etatsSavoirs, resultatDe } from './progression'
import type { SeanceEntrainement } from './types'

export const QUESTIONS_MAX = 3

/** Ce que la séance dit au moteur : la première réponse à chaque question, exercices terminés seulement */
export function faitsNavigation(s: SeanceEntrainement): FaitNavigation[] {
  const tirages = new Map<string, { noeud: string; questions: (ResultatQuestion | null)[] }>()
  for (const q of s.questions) {
    if (q.remplacee) continue
    const t = s.tentatives.filter((x) => x.question === q.id && !x.aide).sort((a, b) => a.ordre - b.ordre)
    const premiere = t[0]
    const r: ResultatQuestion | null = premiere
      ? { points: premiere.points, total: premiere.total, observations: premiere.observations, ...(premiere.detaillee ? { detaillee: true } : {}), ...(premiere.statut === 'passee' ? { passee: true } : {}) }
      : null
    const x = tirages.get(q.tirage) ?? { noeud: q.noeud, questions: [] }
    x.questions.push(r)
    tirages.set(q.tirage, x)
  }
  return [...tirages.values()].filter((x) => x.questions.every((r) => r !== null)) as FaitNavigation[]
}

const navigation = (s: SeanceEntrainement): Seance => ({ niveau: s.niveau, sujet: s.chapitre, faits: faitsNavigation(s), pistes: s.pistes, dejaVus: s.dejaVus, courte: true })

/** Questions présentées, passées comprises */
export const placesPrises = (s: SeanceEntrainement) => s.questions.filter((q) => !q.remplacee).length

/** Graphe sans les exercices que le moteur n'a pas su préparer (aucune tentative scolaire) */
export function sansNoeuds(g: Graphe, exclus: ReadonlySet<string>): Graphe {
  return exclus.size ? { ...g, noeuds: g.noeuds.filter((n) => !exclus.has(n.id)) } : g
}

/** Prochain exercice qui tient dans la séance, ou null : elle est finie */
export function prochain(g: Graphe, s: SeanceEntrainement): Prochain | null {
  const places = QUESTIONS_MAX - placesPrises(s)
  if (places <= 0) return null
  const p = suivant(g, navigation(s))
  if (!p) return null
  const n = index(g).noeuds.get(p.noeud)!
  if (n.nbQuestions <= places) return p
  // Un exercice à deux questions n'est pas tronqué : son équivalent, ou une autre séance
  const vus = new Set(s.questions.map((q) => q.noeud))
  const autre = accessibles(g, s.niveau).find((x) => x.savoir === n.savoir && x.cran === n.cran && x.nbQuestions <= places && !vus.has(x.id))
  return autre ? { ...p, noeud: autre.id, tirage: 1 } : null
}

/** Exercices par où reprendre la prochaine fois, du plus au moins pressé */
export function pistesOuvertes(g: Graphe, s: SeanceEntrainement): string[] {
  const nav = navigation(s)
  const l: string[] = []
  const p = suivant(g, nav)
  if (p && (p.raison !== 'objectif' || (placesPrises(s) < QUESTIONS_MAX && !prochain(g, s)))) l.push(p.noeud)
  const juste = (f: FaitNavigation) => f.questions.every((q) => !q.passee && q.points >= q.total)
  const resolus = new Set(nav.faits.filter(juste).map((f) => f.noeud))
  // Manqués, puis passés ou laissés en pause, puis pistes pas encore reprises
  const manques = nav.faits.filter((f) => f.questions.some((q) => !q.passee && q.points < q.total)).map((f) => f.noeud).reverse()
  const faits = new Set(nav.faits.map((f) => f.noeud))
  const autres = s.questions.map((q) => q.noeud)
  for (const x of [...manques, ...autres, ...s.pistes.filter((y) => !faits.has(y))]) if (!resolus.has(x)) l.push(x)
  return [...new Set(l)].filter((x) => index(g).noeuds.has(x))
}

/** Départ d'une séance : exercice d'entrée la première fois, sinon les pistes de l'année et ce qui est à revoir */
export function depart(contenu: Contenu, ch: Chapitre, seances: SeanceEntrainement[], annee: string): { pistes: string[]; dejaVus: string[] } {
  const g = contenu.graphe
  const etats = etatsSavoirs(seances.filter((s) => s.annee === annee), contenu)
  const derniere = seances.filter((s) => s.mode === 'diagnostic' && s.chapitre === ch.id && s.annee === annee && s.fin).sort((a, b) => b.fin!.localeCompare(a.fin!))[0]
  const objectifs = objectifsDe(ch)
  const ouverts = new Set(accessibles(g, ch.niveau).map((n) => n.id))
  // Une piste réussie depuis (entraînement) n'est plus à explorer
  const encore = (id: string) => {
    const e = etats.get(index(g).noeuds.get(id)!.savoir)
    return !e?.faits.some((f) => f.question.noeud === id && !f.tentative.aide && resultatDe(f.tentative) === 'reussi' && f.tentative.le > (derniere?.fin ?? ''))
  }
  const pistes = derniere ? pistesOuvertes(g, derniere).filter(encore) : [ch.entree]
  const aRevoir = objectifs.flatMap((o) => (etats.get(o)?.aRevoir && etats.get(o)?.noeudARevoir ? [etats.get(o)!.noeudARevoir!] : []))
  return {
    pistes: [...new Set([...pistes, ...aRevoir])].filter((id) => ouverts.has(id)),
    dejaVus: objectifs.filter((o) => etats.get(o)?.dernier),
  }
}

export interface Bilan {
  reussis: string[]
  aRevoir: string[]
  /** Cause pas encore située : jamais présentée comme une difficulté établie */
  aPreciser: { savoir: string; verifier: string[] }[]
  signes: boolean
  notations: string[]
  /** Savoir-faire à travailler maintenant, si l'élève le veut */
  proposition: string | null
}

export function bilanDe(g: Graphe, s: SeanceEntrainement): Bilan {
  const nav = navigation(s)
  const d = diagnostic(g, nav)
  const deSigne = signes(g, nav) !== null
  const aRevoir = d.filter((x) => x.confirme).map((x) => x.savoir)
  const aPreciser = d.filter((x) => !x.confirme && ['a-travailler', 'sans-reponse', 'fragile'].includes(x.etat)).map((x) => ({ savoir: x.savoir, verifier: x.aPreciser ?? [] }))
  const manque = d.find((x) => x.origine) ?? d.find((x) => x.etat === 'a-travailler')
  return {
    // « suppose » n'est pas une réussite observée : il n'apparaît pas
    reussis: d.filter((x) => x.etat === 'acquis').map((x) => x.savoir),
    aRevoir,
    aPreciser,
    signes: deSigne,
    notations: notations(nav).map((n) => n.cle),
    proposition: aRevoir[0] ?? manque?.savoir ?? aPreciser[0]?.savoir ?? null,
  }
}

/** Exercice plus difficile du même savoir-faire, pour aller plus loin */
export function cranSuivant(g: Graphe, niveau: string, n: Noeud): Noeud | null {
  return accessibles(g, niveau).filter((x) => x.savoir === n.savoir && x.cran > n.cran).sort((a, b) => a.cran - b.cran)[0] ?? null
}
