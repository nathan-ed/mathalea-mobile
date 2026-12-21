// Ceintures en plusieurs parties (Nathan, 21 décembre 2026) : faites dans
// l'ordre voulu, chacune avec sa réussite, toutes réussies pour la suivante.
import { describe, expect, it } from 'vitest'
import { ficheDe, paliersDe, placeDe, type Parcours } from '../src/lib/catalogue'
import { fichesDes } from '../src/lib/fiches'
import { ceinturesObtenues, conditionPalier, etatsPaliers, issuePassage, partiesAcquises } from '../src/lib/objectifs'
import { creerFichier, lireFichier } from '../src/lib/partage'
import { nouvelleSeance, type ResultatEtape, type Seance } from '../src/lib/progression'
import { estParcours } from '../src/lib/validation'
import { parcoursVide } from './parcours-de-test'

const etape = (uuid: string) => ({ uuid, id: uuid, titre: uuid, nbQuestions: 5 })
const v1 = (): Parcours => ({
  ...parcoursVide(),
  id: 'litteral',
  titre: 'Calcul littéral',
  niveau: '1re Collège',
  theme: 'Calcul',
  style: 'ceintures',
  etapes: ['a', 'b', 'c', 'd', 'e'].map(etape),
  paliers: [
    { titre: 'Développer', nb: 4, parties: [{ titre: 'Réduire', nb: 1 }, { titre: 'Distribuer', nb: 2, seuil: 60 }, { titre: 'Identités', nb: 1, seuil: 100 }] },
    { titre: 'Factoriser', nb: 1, acces: 'seuil', seuil: 80 },
  ],
})
const r = (points: number, complet = true): ResultatEtape => ({ points, sur: 5, complet, le: '2026-12-21' })
/** Passage terminé : `bonnes[i]` réponses justes sur 5 à l'exercice `etapes[i]` */
function passage(p: Parcours, etapes: number[], bonnes: number[]): Seance {
  const s = nouvelleSeance(p, 'test', 'complet', etapes)
  etapes.forEach((e, i) => {
    s.nbQuestions[e] = 5
    for (let q = 0; q < 5; q++) s.essais.push({ etape: e, question: q, juste: q < bonnes[i], points: q < bonnes[i] ? 1 : 0, total: 1, reponses: {}, le: '2026-12-21T10:00:00Z' })
  })
  s.fin = '2026-12-21T10:05:00Z'
  return s
}
const obtenues = (p: Parcours, s: Seance[]) => ceinturesObtenues(p, s).map((c) => c.obtenue)

describe('format des parties', () => {
  it('découpe le palier ; 80 % sans réglage', () => {
    const [blanche, jaune] = paliersDe(v1())
    expect(blanche.etapes).toEqual([0, 1, 2, 3])
    expect(blanche.parties.map((x) => [x.etapes, x.seuil])).toEqual([[[0], 80], [[1, 2], 60], [[3], 100]])
    expect(jaune.parties).toEqual([])
    expect(placeDe(v1(), [1, 2])).toEqual({ k: 0, j: 1 })
    expect(placeDe(v1(), [0, 1, 2, 3])).toEqual({ k: 0, j: -1 })
    expect(placeDe(v1(), [0, 1])).toBeNull()
  })
  it('ignore des parties incohérentes : le palier se fait d’un bloc', () => {
    for (const nbs of [[4], [2, 1], [4, 0], [1, 1, 1, 1, 0]]) {
      const p = v1()
      p.paliers![0].parties = nbs.map((nb) => ({ titre: '', nb }))
      expect(paliersDe(p)[0].parties, String(nbs)).toEqual([])
    }
  })
  it('passe par le fichier partagé ; une partie mal écrite est refusée', () => {
    const f = lireFichier(creerFichier([{ nom: '1C', parcours: [v1()] }]))
    expect(f.classes[0].parcours[0].paliers![0].parties).toHaveLength(3)
    const p = v1()
    p.paliers![0].parties![0].seuil = 120
    expect(estParcours(p)).toBe(false)
  })
  it('donne la fiche de la partie, sinon celle de la ceinture', () => {
    const p = v1()
    p.paliers![0].fiche = { titre: 'Ceinture', blocs: [] }
    p.paliers![0].parties![1].fiche = { titre: 'Partie', blocs: [] }
    expect(ficheDe(p, [1, 2])).toMatchObject({ fiche: { titre: 'Partie' }, cle: 'litteral#0.1' })
    expect(ficheDe(p, [0])).toMatchObject({ fiche: { titre: 'Ceinture' }, cle: 'litteral#0' })
    expect(fichesDes([p]).map((x) => x.cle)).toEqual(['litteral#0', 'litteral#0.1'])
  })
})

describe('réussite par partie', () => {
  it('chacune à son seuil, dans n’importe quel ordre ; toutes pour ouvrir la suivante', () => {
    const p = v1()
    let e = etatsPaliers(p, { 3: r(5) }, null)
    expect(e[0].parties.map((x) => x.reussie)).toEqual([false, false, true])
    expect([e[0].ouvert, e[0].fini, e[1].ouvert]).toEqual([true, false, false])
    expect(conditionPalier(e[1], e[0])).toBe('les 3 parties réussies')
    // 90 % en tout, mais « Identités » à 4 sur 5 : une partie manquée ne se compense pas
    e = etatsPaliers(p, { 0: r(5), 1: r(5), 2: r(4), 3: r(4) }, null)
    expect(e[0].parties.map((x) => [x.reussie, x.aRevoir])).toEqual([[true, false], [true, false], [false, true]])
    expect(e[1].ouvert).toBe(false)
    // 75 % en tout, chaque partie à son seuil
    e = etatsPaliers(p, { 0: r(4), 1: r(3), 2: r(3), 3: r(5) }, null)
    expect([e[0].fini, e[0].aRevoir, e[1].ouvert]).toEqual([true, false, true])
  })
  it('la ceinture s’obtient en plusieurs séances, et refaire une partie moins bien ne retire rien', () => {
    const p = v1()
    const s = [passage(p, [3], [5]), passage(p, [0], [4])]
    expect(partiesAcquises(p, s)).toEqual([[true, false, true], []])
    expect(obtenues(p, s)).toEqual([false, false])
    s.push(passage(p, [1, 2], [3, 3]))
    expect(obtenues(p, s)).toEqual([true, false])
    s.push(passage(p, [0], [0]))
    expect(obtenues(p, s)).toEqual([true, false])
    const e = etatsPaliers(p, { 0: r(0), 1: r(3), 2: r(3), 3: r(5) }, null, 0, obtenues(p, s), partiesAcquises(p, s))
    expect([e[0].parties[0].reussie, e[1].ouvert]).toEqual([true, true])
  })
  it('une séance sur toute la ceinture (session, app plus ancienne) juge chaque partie', () => {
    const p = v1()
    expect(partiesAcquises(p, [passage(p, [0, 1, 2, 3], [5, 5, 5, 4])])[0]).toEqual([true, true, false])
    expect(obtenues(p, [passage(p, [0, 1, 2, 3], [5, 5, 5, 4])])[0]).toBe(false)
    expect(obtenues(p, [passage(p, [0, 1, 2, 3], [4, 3, 3, 5])])[0]).toBe(true)
  })
  it('dit l’issue d’un passage', () => {
    const p = v1()
    expect(issuePassage(passage(p, [1, 2], [3, 3]))).toEqual({ palier: 'Ceinture blanche', partie: 'Distribuer', reussi: true })
    expect(issuePassage(passage(p, [3], [4]))).toEqual({ palier: 'Ceinture blanche', partie: 'Identités', reussi: false })
    expect(issuePassage(passage(p, [0, 1, 2, 3], [5, 5, 5, 4])).reussi).toBe(false)
    expect(issuePassage(passage(p, [4], [4]))).toEqual({ palier: 'Ceinture jaune', partie: '', reussi: true })
  })
})

describe('parcours corrigé par l’enseignant', () => {
  const tout = (p: Parcours) => [passage(p, [0], [5]), passage(p, [1, 2], [5, 5]), passage(p, [3], [5])]
  it('ceinture d’un bloc déjà obtenue, puis coupée en parties : tout reste réussi', () => {
    const p1 = v1()
    delete p1.paliers![0].parties
    const p2 = { ...v1(), version: 2 }
    const s = [passage(p1, [0, 1, 2, 3], [5, 5, 5, 5])]
    expect(obtenues(p2, s)[0]).toBe(true)
    expect(etatsPaliers(p2, {}, null, 0, obtenues(p2, s), partiesAcquises(p2, s))[0].parties.every((x) => x.reussie)).toBe(true)
  })
  it('une partie ajoutée ne retire pas la ceinture ; elle n’hérite pas d’une autre partie', () => {
    const p1 = v1()
    const p2: Parcours = { ...v1(), version: 2, etapes: ['n', 'a', 'b', 'c', 'd', 'e'].map(etape) }
    p2.paliers![0] = { titre: 'Développer', nb: 5, parties: [{ titre: 'Nouvelle', nb: 1 }, ...v1().paliers![0].parties!] }
    expect(partiesAcquises(p2, tout(p1))[0]).toEqual([false, true, true, true])
    expect(obtenues(p2, tout(p1))[0]).toBe(true)
    expect(obtenues(p2, tout(p1).slice(1))[0]).toBe(false)
  })
  it('parties échangées : chacune garde sa réussite', () => {
    const p2: Parcours = { ...v1(), version: 2, etapes: ['d', 'b', 'c', 'a', 'e'].map(etape) }
    p2.paliers![0].parties = [{ titre: 'Identités', nb: 1 }, { titre: 'Distribuer', nb: 2 }, { titre: 'Réduire', nb: 1 }]
    expect(partiesAcquises(p2, [passage(v1(), [0], [5])])[0]).toEqual([false, false, true])
  })
})
