import { describe, expect, it } from 'vitest'
import type { Parcours } from '../src/lib/catalogue'
import { nouvelleSeance, type Seance } from '../src/lib/progression'
import {
  aRevoir,
  barrettes,
  texteBarrettes,
  annonceAProposer,
  aReviserPourEvaluation,
  preparerAnnonce,
  suivreAnnonces,
  chapitres,
  dansEvaluation,
  estRevisions,
  evaluationEnCours,
  jourEnMots,
  migrerChapitres,
  parcoursParChapitre,
  sourcesDe,
  integrerPassages,
  plusJours,
  prochaineRevision,
  quand,
  resultatsRevision,
  revisionsVides,
  soliditeObjectif,
  tirerRevision,
  type Revisions,
} from '../src/lib/revisions'

const parcours = (id: string, theme: string, uuids: string[]): Parcours => ({
  id,
  version: 1,
  titre: `Parcours ${theme}`,
  objectif: '',
  niveau: '5e',
  theme,
  difficulte: 1,
  icone: 'bx-math',
  presentation: 'une_question_par_page',
  correction: 'question',
  etapes: uuids.map((u) => ({ uuid: u, id: u.toUpperCase(), titre: `Exercice ${u}`, nbQuestions: 3, objectifs: [`Objectif ${u}`] })),
})
const relatifs = parcours('relatifs', 'Nombres relatifs', ['a1', 'a2'])
const fractions = parcours('fractions', 'Fractions', ['f1', 'f2'])
const aires = parcours('aires', 'Aires', ['g1'])

/** Passage terminé le `le` : `justes[i]` questions correctes sur 2 à l'exercice i */
function passage(p: Parcours, justes: number[], le: string): Seance {
  const s = nouvelleSeance(p, 'test')
  s.debut = `${le}T08:00:00`
  justes.forEach((j, e) => {
    s.nbQuestions[e] = 2
    for (let q = 0; q < 2; q++) s.essais.push({ etape: e, question: q, juste: q < j, points: q < j ? 1 : 0, total: 1, reponses: {}, le })
  })
  s.fin = `${le}T09:00:00`
  return s
}

/** Séance de révision terminée : `reussis[uuid]` faux si une question de l'exercice est manquée */
function revision(p: Parcours, reussis: Record<string, boolean>, le: string): Seance {
  const s = nouvelleSeance(p, 'test')
  s.debut = `${le}T18:00:00`
  p.etapes.forEach((etape, e) => {
    const r = reussis[etape.uuid] ?? true
    s.nbQuestions[e] = 2
    for (let q = 0; q < 2; q++) s.essais.push({ etape: e, question: q, juste: r || q === 0, points: r || q === 0 ? 1 : 0, total: 1, reponses: {}, le })
  })
  s.fin = `${le}T18:30:00`
  return s
}

describe('révisions espacées', () => {
  it('chaque exercice d’un parcours terminé entre dans une boîte selon sa réussite', () => {
    const r = integrerPassages(revisionsVides(), [passage(relatifs, [2, 1], '2026-10-01'), passage(fractions, [0, 2], '2026-10-01')])
    const e = (u: string) => Object.values(r.elements).find((x) => x.etape.uuid === u)!
    expect(e('a1').boite).toBe(3) // 100 % : dans une semaine
    expect(e('a1').prochaine).toBe('2026-10-08')
    expect(e('a2').boite).toBe(2) // 50 % : dans 3 jours
    expect(e('a2').prochaine).toBe('2026-10-04')
    expect(e('f1').boite).toBe(1) // 0 % : le lendemain
    expect(e('f1').prochaine).toBe('2026-10-02')
    expect(r.traites.length).toBe(4) // un repère par exercice
    // Un passage n'est compté qu'une fois
    expect(integrerPassages(r, [passage(relatifs, [2, 1], '2026-10-01')])).toBe(r)
  })

  it('exercice sur papier, test de niveau et révisions n’entrent pas', () => {
    const s = passage(relatifs, [2, 2], '2026-10-01')
    s.papier = { '0-0': true, '0-1': false }
    const r = integrerPassages(revisionsVides(), [s, passage(aires, [2], '2026-10-01')], (id) => id === 'aires')
    expect(Object.values(r.elements).map((e) => e.etape.uuid)).toEqual(['a2'])
  })

  it('séance du jour : les plus en retard, à tour de rôle dans des chapitres différents, sans titre', () => {
    let r: Revisions = integrerPassages(revisionsVides(), [
      passage(relatifs, [0, 0], '2026-10-01'),
      passage(fractions, [0, 0], '2026-10-02'),
      passage(aires, [0], '2026-10-03'),
    ])
    expect(aRevoir(r, '2026-10-01').length).toBe(0)
    expect(prochaineRevision(r)).toBe('2026-10-02')
    const p = tirerRevision(r, '2026-10-10', 4)!
    expect(p.etapes.map((e) => e.uuid)).toEqual(['a1', 'f1', 'g1', 'a2'])
    expect(p.melanger && p.enTetesMasques).toBe(true)
    expect(p.etapes.every((e) => e.nbQuestions === 1 && e.titreMasque)).toBe(true)
    expect(p.etapes[0].objectifs).toEqual(['Objectif a1'])
    // Chapitres choisis par l'élève
    r = { ...r, sansChapitres: ['5e|Aires', '5e|Nombres relatifs'] }
    expect(tirerRevision(r, '2026-10-10')!.etapes.map((e) => e.uuid)).toEqual(['f1', 'f2'])
    expect(chapitres(r).map((c) => `${c.theme} ${c.nb}`)).toEqual(['Aires 1', 'Fractions 2', 'Nombres relatifs 2'])
    expect(tirerRevision(r, '2026-10-01')).toBeNull()
  })

  it('réussi : boîte suivante ; manqué : boîte précédente ; jusqu’à « durable »', () => {
    let r = integrerPassages(revisionsVides(), [passage(relatifs, [2, 0], '2026-10-01')])
    let le = '2026-10-08'
    // a1 : boîte 3 → 4 (3 semaines) → 5 (2 mois) ; a2 : boîte 1 → manqué, reste en 1
    let { revisions, issues } = resultatsRevision(r, revision(tirerRevision(r, le)!, { a1: true, a2: false }, le), le)
    const a1 = (x: Revisions) => Object.values(x.elements).find((e) => e.etape.uuid === 'a1')!
    expect(Object.values(issues).map((i) => `${i.apres.etape.uuid} ${i.avant}→${i.apres.boite}`).sort()).toEqual(['a1 3→4', 'a2 1→1'])
    expect(a1(revisions).prochaine).toBe(plusJours(le, 21))
    expect(soliditeObjectif(revisions, 'Objectif a1')).toBe(1)
    r = revisions
    le = a1(r).prochaine
    ;({ revisions } = resultatsRevision(r, revision(tirerRevision(r, le)!, {}, le), le))
    expect(a1(revisions).boite).toBe(5)
    expect(soliditeObjectif(revisions, 'Objectif a1')).toBe(2)
    expect(a1(revisions).historique.map((h) => h.reussi)).toEqual([true, true])
    // Manqué en boîte 5 : retour en boîte 4, pas au début
    le = a1(revisions).prochaine
    const s = revision(tirerRevision(revisions, le)!, { a1: false }, le)
    expect(a1(resultatsRevision(revisions, s, le).revisions).boite).toBe(4)
  })

  it('barrettes d’une ceinture : une par révision réussie dans la durée, jamais retirées', () => {
    const a1 = (x: Revisions) => Object.values(x.elements).find((e) => e.etape.uuid === 'a1')!
    // Ceinture obtenue (boîte 3) : pas encore de barrette ; sans révisions : aucune
    let r = integrerPassages(revisionsVides(), [passage(relatifs, [2, 2], '2026-10-01')])
    expect(barrettes(r, relatifs.etapes)).toBe(0)
    expect(barrettes(null, relatifs.etapes)).toBe(0)
    expect(barrettes(r, aires.etapes)).toBe(0)
    // Une semaine après, un seul des deux exercices réussi : la ceinture attend l'autre
    let le = '2026-10-08'
    r = resultatsRevision(r, revision(tirerRevision(r, le)!, { a2: false }, le), le).revisions
    expect(barrettes(r, [relatifs.etapes[0]])).toBe(1)
    expect(barrettes(r, relatifs.etapes)).toBe(0)
    // Tous réussis dans la durée : une barrette, puis deux (durable)
    r = integrerPassages(revisionsVides(), [passage(relatifs, [2, 2], '2026-10-01')])
    r = resultatsRevision(r, revision(tirerRevision(r, le)!, {}, le), le).revisions
    expect(barrettes(r, relatifs.etapes)).toBe(1)
    le = a1(r).prochaine
    r = resultatsRevision(r, revision(tirerRevision(r, le)!, {}, le), le).revisions
    expect(barrettes(r, relatifs.etapes)).toBe(2)
    // Révision manquée ensuite : la boîte recule, les barrettes restent
    le = a1(r).prochaine
    r = resultatsRevision(r, revision(tirerRevision(r, le)!, { a1: false }, le), le).revisions
    expect(a1(r).boite).toBe(4)
    expect(a1(r).sommet).toBe(5)
    expect(barrettes(r, relatifs.etapes)).toBe(2)
    expect(estRevisions(r)).toBe(true)
    expect(estRevisions({ ...r, elements: { x: { ...a1(r), sommet: 9 } } })).toBe(false)
    // Données d'avant les barrettes (sans sommet) : la boîte fait foi
    const { sommet: _s, ...ancien } = a1(r)
    expect(barrettes({ ...r, elements: { [`${ancien.etape.uuid}||||`]: ancien } }, [relatifs.etapes[0]])).toBe(1)
    expect(texteBarrettes(1)).toBe('1 barrette sur 2')
    expect(texteBarrettes(2)).toBe('2 barrettes sur 2 : ceinture confirmée')
  })

  it('une séance terminée deux fois (questions passées reprises) ne compte chaque exercice qu’une fois', () => {
    const r = integrerPassages(revisionsVides(), [passage(relatifs, [2, 2], '2026-10-01')])
    const le = '2026-10-08'
    const p = tirerRevision(r, le)!
    const s = revision(p, {}, le)
    // Première fin : le second exercice a une question passée
    const incomplete = { ...s, essais: s.essais.filter((x) => !(x.etape === 1 && x.question === 1)) }
    const un = resultatsRevision(r, incomplete, le)
    expect(Object.keys(un.issues)).toEqual(['0'])
    const deux = resultatsRevision(un.revisions, s, le)
    expect(Object.keys(deux.issues)).toEqual(['0', '1'])
    expect(Object.values(deux.revisions.elements).map((e) => e.boite)).toEqual([4, 4])
    expect(Object.values(deux.revisions.elements).every((e) => e.historique.length === 1)).toBe(true)
  })

  it('un nouveau passage manqué ramène l’exercice au lendemain', () => {
    let r = integrerPassages(revisionsVides(), [passage(relatifs, [2, 2], '2026-10-01')])
    r = integrerPassages(r, [passage(relatifs, [0, 2], '2026-10-03')])
    const a1 = Object.values(r.elements).find((e) => e.etape.uuid === 'a1')!
    expect(a1.boite).toBe(2)
    expect(a1.prochaine).toBe('2026-10-04')
  })

  it('manqué : boîte précédente, de retour le lendemain, puis sa boîte avant de remonter', () => {
    const a1 = (x: Revisions) => Object.values(x.elements).find((e) => e.etape.uuid === 'a1')!
    let r = integrerPassages(revisionsVides(), [passage(relatifs, [2, 2], '2026-10-01')])
    const reviser = (le: string, reussi: boolean) => {
      r = resultatsRevision(r, revision(tirerRevision(r, le)!, { a1: reussi }, le), le).revisions
    }
    reviser('2026-10-08', true) // boîte 4
    reviser('2026-10-29', true) // boîte 5
    expect(a1(r).boite).toBe(5)
    // Manqué en boîte 5 : avant, il ne revenait que trois semaines plus tard
    reviser('2026-12-24', false)
    expect([a1(r).boite, a1(r).prochaine, a1(r).rattrapage]).toEqual([4, '2026-12-25', true])
    // Réussi le lendemain : il garde la boîte 4 (trois semaines), sans remonter aussitôt à deux mois
    reviser('2026-12-25', true)
    expect([a1(r).boite, a1(r).prochaine, a1(r).rattrapage]).toEqual([4, '2027-01-15', undefined])
    reviser('2027-01-15', true)
    expect(a1(r).boite).toBe(5)
    // Manqué deux jours de suite : une boîte de moins à chaque fois, toujours le lendemain
    reviser('2027-03-12', false)
    reviser('2027-03-13', false)
    expect([a1(r).boite, a1(r).prochaine]).toEqual([3, '2027-03-14'])
    // En boîte 1, rien à rattraper : la première réussite fait monter
    r = integrerPassages(revisionsVides(), [passage(relatifs, [0, 2], '2026-10-01')])
    reviser('2026-10-02', false)
    expect([a1(r).boite, a1(r).rattrapage]).toEqual([1, undefined])
    reviser('2026-10-03', true)
    expect(a1(r).boite).toBe(2)
    expect(estRevisions(r)).toBe(true)
  })

  it('jamais de stock : la séance a la taille choisie, les plus fragiles d’abord', () => {
    // Trois semaines sans réviser : 5 exercices à revoir
    let r = integrerPassages(revisionsVides(), [
      passage(relatifs, [2, 2], '2026-10-01'),
      passage(fractions, [0, 2], '2026-10-01'),
      passage(aires, [1], '2026-10-01'),
    ])
    expect(aRevoir(r, '2026-10-22').length).toBe(5)
    r = { ...r, taille: 3 }
    const p = tirerRevision(r, '2026-10-22')!
    // f1 (boîte 1), g1 (boîte 2), puis un exercice en boîte 3 d'un autre chapitre
    expect(p.etapes.length).toBe(3)
    expect(p.etapes.slice(0, 2).map((e) => e.uuid)).toEqual(['f1', 'g1'])
    expect(p.etapes[2].uuid).toBe('a1')
    expect(estRevisions({ ...r, taille: 7 })).toBe(false)
  })

  it('dates en mots simples, contrôle de la sauvegarde', () => {
    expect(quand('2026-10-20', '2026-10-19')).toBe('demain')
    expect(quand('2026-10-22', '2026-10-19')).toBe('dans 3 jours')
    expect(quand('2026-10-26', '2026-10-19')).toBe('dans 1 semaine')
    expect(quand('2026-11-09', '2026-10-19')).toBe('dans 3 semaines')
    expect(quand('2026-12-14', '2026-10-19')).toBe('dans 2 mois')
    const r = integrerPassages(revisionsVides(), [passage(relatifs, [2, 1], '2026-10-01')])
    expect(estRevisions(r)).toBe(true)
    expect(estRevisions({ ...r, chapitres: ['5e|Fractions'] })).toBe(true)
    expect(estRevisions({ elements: { x: { boite: 9 } }, traites: [] })).toBe(false)
  })
})

describe('parcours d’origine et chapitres', () => {
  const er = { ...parcours('er-decembre', 'ER décembre', ['a1', 'f1']), titre: 'Révisions de décembre' }

  it('un exercice garde tous ses parcours ; un parcours de révision ne le change pas de chapitre', () => {
    let r = integrerPassages(revisionsVides(), [passage(relatifs, [2, 2], '2026-10-01'), passage(fractions, [2, 2], '2026-10-01')])
    r = integrerPassages(r, [passage(er, [2, 2], '2026-10-02')])
    const a1 = Object.values(r.elements).find((e) => e.etape.uuid === 'a1')!
    expect(a1.origines).toEqual(['relatifs', 'er-decembre'])
    expect(sourcesDe(r, a1).map((s) => s.theme)).toEqual(['Nombres relatifs', 'ER décembre'])
    expect(r.sources!['er-decembre']).toEqual({ titre: 'Révisions de décembre', niveau: '5e', theme: 'ER décembre' })
    // Les chapitres d'origine gardent leurs exercices
    expect(chapitres(r).map((c) => `${c.theme} ${c.nb}`)).toEqual(['ER décembre 2', 'Fractions 2', 'Nombres relatifs 2'])
    // Chapitre écarté : l'exercice reste révisé par son autre chapitre
    expect(aRevoir({ ...r, sansChapitres: ['5e|ER décembre'] }, '2026-10-20').length).toBe(4)
    expect(aRevoir({ ...r, sansChapitres: ['5e|ER décembre', '5e|Fractions'] }, '2026-10-20').length).toBe(2)
    expect(estRevisions(r)).toBe(true)
  })

  it('données d’avant les origines : rattachées d’après les passages gardés, sans rien recompter', () => {
    const passages = [passage(relatifs, [2, 1], '2026-10-01')]
    const complet = integrerPassages(revisionsVides(), passages)
    const ancien: Revisions = {
      elements: Object.fromEntries(Object.entries(complet.elements).map(([c, { origines: _o, reussiLe: _r, ...e }]) => [c, e])),
      traites: complet.traites,
    }
    // Sans les passages : le parcours et le chapitre notés sur l'exercice
    expect(parcoursParChapitre(ancien).map((g) => `${g.theme} : ${g.parcours.map((p) => `${p.titre} ${p.nb}`).join(', ')}`)).toEqual([
      'Nombres relatifs : Parcours Nombres relatifs 2',
    ])
    const suite = integrerPassages(ancien, passages)
    expect(Object.values(suite.elements).map((e) => `${e.origines} ${e.boite} ${e.prochaine}`)).toEqual(Object.values(complet.elements).map((e) => `relatifs ${e.boite} ${e.prochaine}`))
    expect(suite.traites).toEqual(complet.traites)
    expect(integrerPassages(suite, passages)).toBe(suite)
  })

  it('chapitres choisis avant la 0.7.3 : devenus chapitres écartés, un nouveau chapitre est révisé', () => {
    let r: Revisions = integrerPassages(revisionsVides(), [passage(relatifs, [0, 0], '2026-10-01'), passage(fractions, [0, 0], '2026-10-01')])
    r = migrerChapitres({ ...r, chapitres: ['5e|Fractions'] })
    expect(r.chapitres).toBeUndefined()
    expect(r.sansChapitres).toEqual(['5e|Nombres relatifs'])
    r = integrerPassages(r, [passage(aires, [0], '2026-10-02')])
    expect(tirerRevision(r, '2026-10-10')!.etapes.map((e) => e.uuid)).toEqual(['f1', 'g1', 'f2'])
    expect(migrerChapitres(r)).toBe(r)
  })
})

describe('préparer une évaluation', () => {
  const uuids = (p: Parcours | null) => p?.etapes.map((e) => e.uuid)
  const base = () => integrerPassages(revisionsVides(), [passage(relatifs, [2, 2], '2026-10-01'), passage(fractions, [2, 1], '2026-10-01'), passage(aires, [2], '2026-10-01')])

  it('seulement les parcours choisis, sans attendre les dates de révision, les plus fragiles d’abord', () => {
    let r = base()
    // Le lendemain, rien n'est à revoir (tout est en boîte 2 ou 3)
    expect(tirerRevision(r, '2026-10-02')).toBeNull()
    r = { ...r, evaluation: { parcours: ['relatifs', 'fractions'], date: '2026-10-05' } }
    expect(evaluationEnCours(r, '2026-10-02')).toBeTruthy()
    expect(dansEvaluation(r, r.evaluation!).length).toBe(4)
    // f2 (boîte 2) d'abord, puis à tour de rôle entre les deux parcours ; jamais les aires
    expect(uuids(tirerRevision(r, '2026-10-02', 3))).toEqual(['f2', 'a1', 'f1'])
    expect(uuids(tirerRevision(r, '2026-10-02', 10))).toEqual(['f2', 'a1', 'f1', 'a2'])
    // Le jour de l'évaluation compte encore ; le lendemain, les révisions habituelles reprennent
    expect(evaluationEnCours(r, '2026-10-05')).toBeTruthy()
    expect(evaluationEnCours(r, '2026-10-06')).toBeNull()
    expect(uuids(tirerRevision(r, '2026-10-08', 10))?.sort()).toEqual(['a1', 'a2', 'f1', 'f2', 'g1'])
    expect(estRevisions(r)).toBe(true)
    expect(estRevisions({ ...r, evaluation: { parcours: ['relatifs'], date: 'jeudi' } })).toBe(false)
  })

  it('réussi en avance : la boîte ne monte pas ; manqué : il recule et revient dans la séance suivante', () => {
    let r: Revisions = { ...base(), evaluation: { parcours: ['relatifs', 'fractions'], date: '2026-10-05' } }
    const e = (u: string) => Object.values(r.elements).find((x) => x.etape.uuid === u)!
    const le = '2026-10-02'
    const s = revision(tirerRevision(r, le, 3)!, { a1: false }, le)
    const { revisions, issues } = resultatsRevision(r, s, le)
    r = revisions
    expect(Object.values(issues).map((i) => `${i.apres.etape.uuid} ${i.avant}→${i.apres.boite}`).sort()).toEqual(['a1 3→2', 'f1 3→3', 'f2 2→2'])
    expect([e('f1').prochaine, e('f1').reussiLe, e('f1').historique.length]).toEqual(['2026-10-08', le, 1])
    expect(e('a1').prochaine).toBe('2026-10-03')
    // Même jour : ce qui reste (a2, jamais revu) et ce qui a été manqué (a1), avant ce qui est réussi
    expect(aReviserPourEvaluation(r, r.evaluation!, le).map(([, x]) => x.etape.uuid).sort()).toEqual(['a1', 'a2'])
    expect(uuids(tirerRevision(r, le, 3))).toEqual(['a1', 'f2', 'a2'])
    // a1 réussi le même jour : toujours en rattrapage, à revoir le lendemain
    r = resultatsRevision(r, { ...revision(tirerRevision(r, le, 3)!, {}, le), debut: `${le}T19:00:00` }, le).revisions
    expect([e('a1').boite, e('a1').prochaine, e('a1').rattrapage]).toEqual([2, '2026-10-03', true])
    // Tout est réussi aujourd'hui : une autre série reste possible, les moins solides d'abord
    expect(aReviserPourEvaluation(r, r.evaluation!, le)).toEqual([])
    expect(uuids(tirerRevision(r, le, 2))).toEqual(['a1', 'f2'])
    // Après l'évaluation, les dates d'avant tiennent : f1 n'a pas été repoussé
    expect(aRevoir(r, '2026-10-08').map(([, x]) => x.etape.uuid).sort()).toEqual(['a1', 'a2', 'f1', 'f2', 'g1'])
  })

  it('parcours à cocher par chapitre, avec ceux qui ne sont pas commencés', () => {
    const r = base()
    const autres = [
      { id: 'relatifs', titre: 'Parcours Nombres relatifs', niveau: '5e', theme: 'Nombres relatifs' },
      { id: 'relatifs-2', titre: 'Multiplier des relatifs', niveau: '5e', theme: 'Nombres relatifs' },
    ]
    expect(parcoursParChapitre(r, autres).map((g) => `${g.theme} : ${g.parcours.map((p) => `${p.id} ${p.nb}`).join(', ')}`)).toEqual([
      'Aires : aires 1',
      'Fractions : fractions 2',
      'Nombres relatifs : relatifs-2 0, relatifs 2',
    ])
    // Un parcours pas commencé peut être choisi : rien à réviser tant qu'il n'est pas fait
    expect(tirerRevision({ ...r, evaluation: { parcours: ['relatifs-2'], date: '2026-10-05' } }, '2026-10-02')).toBeNull()
  })

  it('évaluation annoncée par l’enseignant : proposée, préparée d’un geste, suivie, jamais reproposée', () => {
    const annonces = [
      { id: 'eval-2', date: '2026-10-20', parcours: ['aires'] },
      { id: 'eval-1', date: '2026-10-08', parcours: ['relatifs', 'fractions'], titre: 'Relatifs et fractions' },
      { id: 'passee', date: '2026-09-30', parcours: ['aires'] },
      { id: 'vide', date: '2026-10-03', parcours: [] },
    ]
    let r = base()
    // La plus proche à venir ; ni passée ni sans parcours
    expect(annonceAProposer(r, annonces, '2026-10-02')?.id).toBe('eval-1')
    r = preparerAnnonce(r, annonces[1])
    expect(r.evaluation).toEqual({ parcours: ['relatifs', 'fractions'], date: '2026-10-08', annonce: 'eval-1', titre: 'Relatifs et fractions' })
    expect(estRevisions(r)).toBe(true)
    // Une préparation en cours : rien d'autre n'est proposé
    expect(annonceAProposer(r, annonces, '2026-10-02')).toBeNull()
    expect(uuids(tirerRevision(r, '2026-10-02', 2))).toEqual(['f2', 'a1'])
    // L'enseignant déplace l'évaluation et retire un parcours : la préparation suit
    expect(suivreAnnonces(r, annonces)).toBe(r)
    const deplacee = [{ ...annonces[1], date: '2026-10-09', parcours: ['relatifs'] }, annonces[0]]
    r = suivreAnnonces(r, deplacee)
    expect([r.evaluation!.date, r.evaluation!.parcours]).toEqual(['2026-10-09', ['relatifs']])
    // Modifiée par l'élève : ses choix restent
    const perso: Revisions = { ...r, evaluation: { ...r.evaluation!, parcours: ['fractions'], modifiee: true } }
    expect(suivreAnnonces(perso, annonces)).toBe(perso)
    // Arrêtée par l'élève : pas reproposée ; la suivante l'est, une fois celle-ci passée ou arrêtée
    const { evaluation: _e, ...arretee } = r
    expect(annonceAProposer(arretee, annonces, '2026-10-02')?.id).toBe('eval-2')
    // Annonce retirée par l'enseignant : la préparation s'arrête
    expect(suivreAnnonces(r, [annonces[0]]).evaluation).toBeUndefined()
    // Après le jour de l'évaluation, la suivante est proposée
    expect(annonceAProposer(r, annonces, '2026-10-10')?.id).toBe('eval-2')
  })

  it('tous les exercices des parcours de l’évaluation, faits ou non ; les révisions habituelles, seulement ceux faits', () => {
    // Nathan, 27 novembre 2026 : « pour une révision d'éval, c'est tous qui doivent être pris en compte »
    const multiplications = parcours('relatifs-2', 'Nombres relatifs', ['m1', 'm2'])
    const surAppareil = [relatifs, fractions, aires, multiplications]
    // Seul a1 a été fait (a2 manque au passage) : a2 et le parcours pas commencé comptent quand même
    let r: Revisions = integrerPassages(revisionsVides(), [passage({ ...relatifs, etapes: [relatifs.etapes[0]] }, [2], '2026-10-01')])
    r = { ...r, evaluation: { parcours: ['relatifs', 'relatifs-2'], date: '2026-10-05' } }
    const le = '2026-10-02'
    expect(dansEvaluation(r, r.evaluation!, surAppareil).map(([, e, id]) => `${e.etape.uuid} ${e.boite} ${id}`)).toEqual(['a1 3 relatifs', 'a2 0 relatifs', 'm1 0 relatifs-2', 'm2 0 relatifs-2'])
    // Jamais faits d'abord (boîte 0), à tour de rôle entre les parcours
    expect(uuids(tirerRevision(r, le, 10, surAppareil))).toEqual(['a2', 'm1', 'a1', 'm2'])
    expect(aReviserPourEvaluation(r, r.evaluation!, le, surAppareil).length).toBe(4)
    // m1 réussi, m2 manqué dans la série : notés pour la préparation, pas dans les révisions habituelles
    const s = revision(tirerRevision(r, le, 2, surAppareil)!, { m1: true, a2: false }, le)
    const { revisions, issues } = resultatsRevision(r, s, le)
    expect(Object.values(issues).map((i) => `${i.apres.etape.uuid} ${i.reussi}`).sort()).toEqual(['a2 false', 'm1 true'])
    expect(Object.values(revisions.elements).map((e) => e.etape.uuid)).toEqual(['a1'])
    expect(Object.values(revisions.evaluation!.vus!)).toEqual([{ revu: le }, { revu: le, reussiLe: le }])
    expect(estRevisions(revisions)).toBe(true)
    // Ce qui a été réussi aujourd'hui passe après le reste
    expect(aReviserPourEvaluation(revisions, revisions.evaluation!, le, surAppareil).map(([, e]) => e.etape.uuid)).toEqual(['a1', 'a2', 'm2'])
    // Dans chaque parcours : jamais vu, puis manqué, puis réussi aujourd'hui
    expect(uuids(tirerRevision(revisions, le, 10, surAppareil))).toEqual(['m2', 'a2', 'm1', 'a1'])
    // Après l'évaluation : les révisions habituelles ne reprennent que l'exercice fait
    expect(uuids(tirerRevision(revisions, '2026-10-08', 10, surAppareil))).toEqual(['a1'])
    // L'enseignant déplace l'évaluation : ce qui a été revu reste
    const annoncee = { ...revisions, evaluation: { ...revisions.evaluation!, annonce: 'e' } }
    expect(suivreAnnonces(annoncee, [{ id: 'e', date: '2026-10-06', parcours: ['relatifs'] }]).evaluation!.vus).toEqual(revisions.evaluation!.vus)
    expect(estRevisions({ ...revisions, evaluation: { ...revisions.evaluation!, vus: { x: { revu: 'hier' } } } })).toBe(false)
  })

  it('jour de l’évaluation en mots simples', () => {
    expect(jourEnMots('2026-11-16', '2026-11-16')).toBe('aujourd’hui')
    expect(jourEnMots('2026-11-17', '2026-11-16')).toBe('demain')
    expect(jourEnMots('2026-11-19', '2026-11-16')).toBe('jeudi')
    expect(jourEnMots('2026-11-28', '2026-11-16')).toBe('le 28 novembre')
  })
})

import { entrelacer } from '../src/lib/progression'

describe('pratique mélangée', () => {
  it('une question de chaque exercice à tour de rôle, jamais deux à la suite du même', () => {
    const cles = ['0-0', '0-1', '1-0', '1-1', '2-0', '2-1']
    for (const g of ['a', 'b', 'c', 'd', 'e']) {
      const o = entrelacer(cles, g)
      expect([...o].sort()).toEqual(cles)
      expect(o.every((c, i) => i === 0 || c.split('-')[0] !== o[i - 1].split('-')[0])).toBe(true)
    }
    // Un exercice a plus de questions : les dernières se suivent
    expect(entrelacer(['0-0', '0-1', '0-2', '1-0'], 'x').filter((c) => c.startsWith('1')).length).toBe(1)
  })
})
