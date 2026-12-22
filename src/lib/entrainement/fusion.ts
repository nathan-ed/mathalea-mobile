// Même séance reprise sur deux appareils : les deux suites sont gardées. Chaque
// question et tentative compte une fois, d'après son identifiant ;
// refaire la même fusion ne change donc plus rien.
import type { SeanceEntrainement } from './types'

const union = <T>(a: T[], b: T[], cle: (x: T) => string, date: (x: T) => string): T[] => {
  const m = new Map(a.map((x) => [cle(x), x]))
  for (const x of b) if (!m.has(cle(x))) m.set(cle(x), x)
  return [...m.values()].sort((x, y) => date(x).localeCompare(date(y)) || (cle(x) < cle(y) ? -1 : cle(x) > cle(y) ? 1 : 0))
}
const activite = (s: SeanceEntrainement) => [s.debut, s.fin ?? '', ...s.questions.map((q) => q.le), ...s.tentatives.map((t) => t.le)].reduce((a, b) => (a > b ? a : b))

export function fusionnerSeances(a: SeanceEntrainement, b: SeanceEntrainement): SeanceEntrainement {
  const [vieille, recente] = activite(b) > activite(a) ? [a, b] : [b, a]
  const tentatives = union(a.tentatives, b.tentatives, (t) => t.id, (t) => t.le)
  const repondues = new Set(tentatives.map((t) => t.question))
  // Remplacée d'un côté, faite de l'autre : la réponse compte
  const remplacees = new Set([...a.questions, ...b.questions].filter((q) => q.remplacee && !repondues.has(q.id)).map((q) => q.id))
  const questions = union(a.questions, b.questions, (q) => q.id, (q) => q.le).map(({ remplacee: _r, ...q }) => (remplacees.has(q.id) ? { ...q, remplacee: true } : q))
  return {
    ...recente,
    questions,
    tentatives,
    brouillons: Object.fromEntries(Object.entries({ ...vieille.brouillons, ...recente.brouillons }).filter(([q]) => !repondues.has(q))),
  }
}
