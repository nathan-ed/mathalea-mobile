// S'entraîner : règles du plan du 22 décembre 2026 (réussite, « À revoir »), séances de trois questions, écriture, fusion, changements de graphe.
import { describe, expect, it } from 'vitest'
import type { Chapitre, Contenu } from '../src/lib/entrainement/contenu'
import { contenuLivre, lireContenu, objectifsDe, validationDe } from '../src/lib/entrainement/contenu'
import { bilanDe, cranSuivant, depart, pistesOuvertes, placesPrises, prochain, QUESTIONS_MAX, sansNoeuds } from '../src/lib/entrainement/diagnostic'
import { enFormules } from '../src/lib/entrainement/formules'
import { fusionnerSeances } from '../src/lib/entrainement/fusion'
import { entrainement } from '../src/lib/entrainement/genere/naviguer'
import { index, type Graphe } from '../src/lib/entrainement/genere/orienter'
import { allerA, anneeScolaire, garderBrouillon, identifiant, Journal, ouvrirSeance, presenter, remplacer, repondre, terminer } from '../src/lib/entrainement/journal'
import { etatsSavoirs, nbReussis, resume } from '../src/lib/entrainement/progression'
import { estSeanceEntrainement, type Mode, type QuestionPresentee, type SeanceEntrainement } from '../src/lib/entrainement/types'
import { cleExercice } from '../src/lib/objectifs'
import { exporterSauvegarde, fusionnerSauvegarde, lireSauvegarde, restaurerSauvegarde, resumerSauvegarde } from '../src/lib/sauvegarde'
import { contenuExerciceSignale, lienSite } from '../src/lib/signalement'
import type { Stockage } from '../src/lib/stockage'
import { estEtape } from '../src/lib/validation'
import { parcoursVide } from './parcours-de-test'

const contenu = contenuLivre()!
const ch = contenu.chapitres[0]
const EVIDENCE = '77aae/mise-en-evidence'
const PRODUIT = '3075e/un-coefficient'

const jour = (j: string, h = 10, m = 0) => new Date(`${j}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00Z`)
function questions(c: Contenu, noeud: string, le: Date): QuestionPresentee[] {
  const n = index(c.graphe).noeuds.get(noeud)!
  const tirage = identifiant()
  return Array.from({ length: n.nbQuestions }, (_, indice) => ({
    id: `${tirage}-${indice}`, tirage, contenu: c.version, moteur: 'essai', noeud, savoir: n.savoir, necessaires: n.nbQuestions, uuid: n.uuid, ref: n.ref,
    reglages: { ...n.reglages }, nbQuestions: n.nbQuestions, graine: tirage, indice, raison: 'objectif', libelles: { savoir: index(c.graphe).savoirs.get(n.savoir)!.titre, noeud: n.titre },
    enonce: `Énoncé ${tirage}`, correction: '', le: le.toISOString(),
  }))
}
type R = 0 | 1 | 0.5 | 'passee'
const rep = (r: R) => (r === 'passee' ? null : { points: r * 2, total: 2, reponses: { champ: String(r) } })
/** Présente un exercice et y répond (une réponse par question du tirage) */
function jouer(s: SeanceEntrainement, noeud: string, r: R, le: Date, c = contenu): SeanceEntrainement {
  s = presenter(s, questions(c, noeud, le))
  for (const q of s.questions.slice(-index(c.graphe).noeuds.get(noeud)!.nbQuestions)) s = repondre(s, q.id, 1, rep(r), le)
  return s
}
const seance = (mode: Mode, le: Date, o = {}) => ouvrirSeance(ch, mode, o, le)
const etat = (l: SeanceEntrainement[], savoir: string, c = contenu) => etatsSavoirs(l, c).get(savoir)

function memoire(depart: Record<string, unknown> = {}): Stockage & { m: Map<string, string>; panne: boolean } {
  const m = new Map(Object.entries(depart).map(([k, v]) => [k, JSON.stringify(v)]))
  return {
    m,
    panne: false,
    async lire(c) { return m.has(c) ? JSON.parse(m.get(c)!) : null },
    async ecrire(c, v) { if (this.panne) throw new Error('disque plein'); m.set(c, JSON.stringify(v)) },
    async effacer(c) { m.delete(c) },
    async cles() { return [...m.keys()] },
  }
}

describe('réussites', () => {
  it('une seule réponse juste : savoir-faire réussi', () => {
    const s = jouer(seance('diagnostic', jour('2026-09-12')), EVIDENCE, 1, jour('2026-09-12'))
    expect(resume(etat([s], 'equation-evidence')).texte).toBe('Réussi le 12 septembre')
  })
  it('exercice plus avancé : aucun prérequis réussi par déduction', () => {
    const s = jouer(seance('entrainement', jour('2026-09-12')), '77aae/second-membre', 1, jour('2026-09-12'))
    expect(etat([s], 'produit-nul')).toBeUndefined()
    expect(nbReussis(ch, etatsSavoirs([s], contenu))).toBe(1)
  })
  it('échec ultérieur : date gardée, « À revoir » ajouté puis retiré', () => {
    const a = jouer(seance('entrainement', jour('2026-09-12')), PRODUIT, 1, jour('2026-09-12'))
    const b = jouer(seance('diagnostic', jour('2026-11-03')), '3075e/unitaires', 0, jour('2026-11-03'))
    expect(resume(etat([a, b], 'produit-nul')).texte).toBe('Réussi le 12 septembre · À revoir')
    expect(nbReussis(ch, etatsSavoirs([a, b], contenu))).toBe(1)
    const c = jouer(seance('entrainement', jour('2026-11-10')), PRODUIT, 1, jour('2026-11-10'))
    expect(resume(etat([c, b, a], 'produit-nul')).texte).toBe('Réussi le 12 septembre')
  })
  it('échec à un exercice plus avancé : les acquis du dessous restent', () => {
    const a = jouer(seance('entrainement', jour('2026-09-12')), PRODUIT, 1, jour('2026-09-12'))
    const b = jouer(seance('diagnostic', jour('2026-11-03')), EVIDENCE, 0, jour('2026-11-03'))
    expect(resume(etat([a, b], 'produit-nul')).etat).toBe('reussi')
  })
  it('score partiel, question passée : aucune réussite, aucune conclusion', () => {
    const a = jouer(seance('validation', jour('2026-09-12')), EVIDENCE, 0.5, jour('2026-09-12'))
    expect(resume(etat([a], 'equation-evidence')).texte).toBe('En partie réussi')
    const b = jouer(seance('validation', jour('2026-09-12')), EVIDENCE, 'passee', jour('2026-09-12'))
    expect(resume(etat([b], 'equation-evidence')).texte).toBe('À découvrir')
  })
  it('après la solution : « Réussi avec aide », puis un autre tirage valide', () => {
    let s = jouer(seance('entrainement', jour('2026-09-12')), EVIDENCE, 0, jour('2026-09-12'))
    s = repondre(s, s.questions[0].id, 2, rep(1), jour('2026-09-12', 10, 5))
    expect(s.tentatives.map((t) => t.aide)).toEqual([false, true])
    expect(resume(etat([s], 'equation-evidence')).texte).toBe('Réussi avec aide')
    s = jouer(s, EVIDENCE, 1, jour('2026-09-12', 11))
    expect(resume(etat([s], 'equation-evidence')).texte).toBe('Réussi le 12 septembre')
  })
  it('exercice à deux questions : les deux sont nécessaires', () => {
    const n = contenu.graphe.noeuds.find((x) => x.nbQuestions === 2)!
    let s = presenter(seance('entrainement', jour('2026-09-12')), questions(contenu, n.id, jour('2026-09-12')))
    s = repondre(s, s.questions[0].id, 1, rep(1), jour('2026-09-12'))
    expect(etat([s], n.savoir)!.premiere).toBeUndefined()
    s = repondre(s, s.questions[1].id, 1, rep(1), jour('2026-09-12', 11))
    expect(etat([s], n.savoir)!.premiere).toBeDefined()
  })
  it('double appui : une seule tentative', () => {
    let s = presenter(seance('entrainement', jour('2026-09-12')), questions(contenu, EVIDENCE, jour('2026-09-12')))
    s = repondre(s, s.questions[0].id, 1, rep(1))
    expect(repondre(s, s.questions[0].id, 1, rep(1))).toBe(s)
  })
  it('année scolaire : du 1er août au 31 juillet', () => {
    expect([new Date(2026, 7, 1), new Date(2027, 6, 31), new Date(2027, 7, 1)].map(anneeScolaire)).toEqual(['2026-2027', '2026-2027', '2027-2028'])
  })
})

describe('diagnostic de l’année', () => {
  const suite = (s: SeanceEntrainement, r: R, le: Date) => {
    const p = prochain(contenu.graphe, s)!
    return jouer(s, p.noeud, r, le)
  }
  const debut = (l: SeanceEntrainement[], le: Date) => seance('diagnostic', le, depart(contenu, ch, l, anneeScolaire(le)))

  it('première question : l’exercice d’entrée', () => {
    expect(prochain(contenu.graphe, debut([], jour('2026-09-12')))!.noeud).toBe(ch.entree)
  })
  it('recette : produit nul réussi en septembre, revérifié en novembre, cause laissée ouverte', () => {
    const sept = terminer(jouer(seance('entrainement', jour('2026-09-12')), PRODUIT, 1, jour('2026-09-12')), jour('2026-09-12'))
    let nov = debut([sept], jour('2026-11-03'))
    nov = suite(nov, 0, jour('2026-11-03', 10, 1))
    nov = suite(nov, 1, jour('2026-11-03', 10, 2))
    nov = suite(nov, 'passee', jour('2026-11-03', 10, 3))
    expect(nov.questions.map((q) => q.savoir)).toEqual(['equation-evidence', 'produit-nul', 'mise-en-evidence'])
    expect(prochain(contenu.graphe, nov)).toBeNull()
    const b = bilanDe(contenu.graphe, nov)
    expect([b.reussis, b.aRevoir]).toEqual([['produit-nul'], []])
    expect(b.aPreciser.map((x) => x.savoir)).toContain('equation-evidence')
    expect(etat([sept, nov], 'produit-nul')!.premiere!.slice(0, 10)).toBe('2026-09-12')
    // La fois suivante : la piste, pas le début du chapitre
    nov = terminer(nov, jour('2026-11-03', 11))
    const d = depart(contenu, ch, [sept, nov], '2026-2027')
    expect(index(contenu.graphe).noeuds.get(d.pistes[0])!.savoir).toBe('mise-en-evidence')
    expect(d.pistes).toContain(EVIDENCE)
  })
  it('échec du produit nul en novembre : réussite de septembre gardée, à revoir', () => {
    const sept = jouer(seance('entrainement', jour('2026-09-12')), PRODUIT, 1, jour('2026-09-12'))
    let nov = debut([sept], jour('2026-11-03'))
    for (const r of [0, 0] as R[]) nov = suite(nov, r, jour('2026-11-03'))
    expect(resume(etat([sept, nov], 'produit-nul')).texte).toBe('Réussi le 12 septembre · À revoir')
  })
  it('limite atteinte : jamais une difficulté établie sans confirmation', () => {
    for (const r of [0, 0.5, 'passee'] as R[]) {
      let s = debut([], jour('2026-09-12'))
      for (let k = 0; k < QUESTIONS_MAX; k++) s = suite(s, r, jour('2026-09-12', 10, k))
      expect(bilanDe(contenu.graphe, s).aRevoir).toEqual([])
      expect(pistesOuvertes(contenu.graphe, s).length).toBeGreaterThan(0)
    }
  })
  it('toutes les suites de réponses : trois questions au plus, exercice à deux questions jamais tronqué', () => {
    const valeurs: R[] = [0, 0.5, 1, 'passee']
    for (const premier of contenu.graphe.noeuds)
      for (let k = 0; k < 16; k++) {
        let s = seance('diagnostic', jour('2026-09-12'), { pistes: [premier.id] })
        for (const r of [valeurs[k % 4], valeurs[Math.floor(k / 4)], 0 as R]) {
          const p = prochain(contenu.graphe, s)
          if (!p) break
          s = jouer(s, p.noeud, r, jour('2026-09-12'))
        }
        expect(placesPrises(s)).toBeLessThanOrEqual(QUESTIONS_MAX)
        expect(s.questions.length).toBeGreaterThan(0)
      }
  })
  it('exercice indisponible : un autre est choisi, sans tentative', () => {
    const s = debut([], jour('2026-09-12'))
    const p = prochain(sansNoeuds(contenu.graphe, new Set([ch.entree])), s)
    expect(p && p.noeud !== ch.entree).toBe(true)
  })
  it('tout réussi : le diagnostic suivant propose encore des questions', () => {
    let l: SeanceEntrainement[] = []
    for (let j = 1; j <= 9; j++) {
      const le = jour(`2026-10-0${j}`)
      let s = debut(l, le)
      expect(prochain(contenu.graphe, s), `jour ${j}`).not.toBeNull()
      for (let p; (p = prochain(contenu.graphe, s)); ) s = jouer(s, p.noeud, 1, le)
      l = [...l, terminer(s, le)]
    }
    expect(nbReussis(ch, etatsSavoirs(l, contenu))).toBe(objectifsDe(ch).length)
  })
  it('entraînement : du plus simple au plus difficile', () => {
    let n = entrainement(contenu.graphe, '1re', 'equation-evidence')
    const crans = []
    for (; n; n = cranSuivant(contenu.graphe, '1re', n)) crans.push(n.cran)
    expect(crans).toEqual([1, 2])
  })
})

describe('écriture', () => {
  it('redémarrage après une réponse, une pause ou une interruption : mêmes faits', async () => {
    const st = memoire()
    const j = new Journal(st)
    let s = jouer(seance('diagnostic', jour('2026-09-12')), EVIDENCE, 1, jour('2026-09-12'))
    s = presenter(s, questions(contenu, PRODUIT, jour('2026-09-12')))
    s = garderBrouillon(s, s.courante!, { champ: '{1;' })
    await j.ecrire(s)
    expect(await new Journal(st).lire()).toEqual([s])
    expect(st.m.size).toBe(1)
  })
  it('écritures dans l’ordre ; une panne est signalée et la suivante réussit', async () => {
    const st = memoire()
    const j = new Journal(st)
    const s = seance('diagnostic', jour('2026-09-12'))
    const deux = jouer(s, EVIDENCE, 1, jour('2026-09-12'))
    await Promise.all([j.ecrire(s), j.ecrire(deux)])
    expect((await j.lire())[0].tentatives).toHaveLength(1)
    st.panne = true
    await expect(j.ecrire(allerA(deux, null))).rejects.toThrow('disque plein')
    st.panne = false
    await j.ecrire(allerA(deux, null))
    expect((await j.lire())[0].courante).toBeNull()
  })
  it('séance abîmée : laissée de côté, jamais effacée', async () => {
    const st = memoire({ 'entrainement:abc': { id: 'abc' } })
    expect(await new Journal(st).lire()).toEqual([])
    expect(st.m.has('entrainement:abc')).toBe(true)
  })
})

describe('intitulés', () => {
  it('formules composées, mots et nombres isolés laissés', () => {
    expect(enFormules('Résoudre x² = a')).toBe('Résoudre $x^2 = a$')
    expect(enFormules('Résoudre x + b = c et ax = b, nombres positifs')).toBe('Résoudre $x + b = c$ et $ax = b$, nombres positifs')
    expect(enFormules('Résoudre x² − a² = 0 en factorisant')).toBe('Résoudre $x^2 - a^2 = 0$ en factorisant')
    expect(enFormules('Écrire sous la forme a√b, b donné')).toBe('Écrire sous la forme $a\\sqrt{b}$, $b$ donné')
    expect(enFormules('Parenthèse commune : AB + AC')).toBe('Parenthèse commune : $AB + AC$')
    expect(enFormules('Carrés jusqu’à 12')).toBe('Carrés jusqu’à 12')
  })
  it('tout le graphe : aucun signe oublié hors des formules, aucun mot dedans', () => {
    for (const { titre } of [...contenu.graphe.savoirs, ...contenu.graphe.noeuds]) {
      const t = enFormules(titre)
      expect(t.replace(/\$[^$]+\$/g, ''), titre).not.toMatch(/[²³√×·=+]/)
      for (const f of t.match(/\$[^$]+\$/g) ?? []) expect(f.replace(/\\[a-z]+/g, ''), titre).not.toMatch(/[a-z]{3}/)
    }
  })
})

describe('sauvegarde et fusion', () => {
  const base = { profil: 'eleve', pays: 'CH' }
  const avec = (...l: SeanceEntrainement[]) => memoire({ ...base, ...Object.fromEntries(l.map((s) => [`entrainement:${s.id}`, s])) })

  it('sans séance d’entraînement : format 1, lisible par les versions d’avant', async () => {
    expect(JSON.parse(await exporterSauvegarde(memoire({ ...base, sentrainer: { actif: true } })))).toMatchObject({ format: 'sauvegarde-mathalea/1', donnees: base })
  })
  it('avec : format 2, ancienne sauvegarde toujours lue, séance mal formée refusée', async () => {
    const s = jouer(seance('diagnostic', jour('2026-09-12')), EVIDENCE, 1, jour('2026-09-12'))
    const texte = await exporterSauvegarde(avec(s))
    expect(JSON.parse(texte).format).toBe('sauvegarde-mathalea/2')
    expect(resumerSauvegarde(texte).entrainements).toBe(1)
    expect(resumerSauvegarde(JSON.stringify({ format: 'sauvegarde-mathalea/1', creeeLe: '', donnees: base })).entrainements).toBe(0)
    for (const casser of [
      (x: any) => (x.tentatives[0].question = 'inconnue'),
      (x: any) => x.tentatives.push(x.tentatives[0]),
      (x: any) => (x.questions[0].enonce = 3),
      (x: any) => (x.courante = 'inconnue'),
    ]) {
      const d = JSON.parse(texte)
      casser(d.donnees[`entrainement:${s.id}`])
      expect(() => lireSauvegarde(JSON.stringify(d))).toThrow(/endommagée/)
    }
  })
  it('restaurée deux fois : identique', async () => {
    const s = jouer(seance('diagnostic', jour('2026-09-12')), EVIDENCE, 1, jour('2026-09-12'))
    const texte = await exporterSauvegarde(avec(s))
    const st = memoire(base)
    await restaurerSauvegarde(st, texte)
    await restaurerSauvegarde(st, texte)
    expect(await new Journal(st).lire()).toEqual([s])
  })
  it('même séance reprise sur deux appareils : les deux suites, une fois chacune', async () => {
    const s = jouer(seance('diagnostic', jour('2026-09-12')), EVIDENCE, 0, jour('2026-09-12'))
    const a = jouer(s, PRODUIT, 1, jour('2026-09-13'))
    const b = jouer(s, PRODUIT, 1, jour('2026-09-14'))
    const [x, y] = [avec(a), avec(b)]
    const texte = await exporterSauvegarde(y)
    expect((await fusionnerSauvegarde(x, texte)).entrainementsAjoutes).toBe(1)
    const [une] = await new Journal(x).lire()
    expect(une.tentatives).toHaveLength(3)
    expect(etat([une], 'produit-nul')!.premiere!.slice(0, 10)).toBe('2026-09-13')
    expect((await fusionnerSauvegarde(x, texte)).entrainementsAjoutes).toBe(0)
    expect(await new Journal(x).lire()).toEqual([une])
    expect(fusionnerSeances(b, a).tentatives).toEqual(une.tentatives)
  })
})

describe('changements du graphe', () => {
  const change = (f: (g: Graphe, c: Contenu, ch: Chapitre) => void): Contenu => {
    const c = structuredClone(contenu)
    f(c.graphe, c, c.chapitres[0])
    return c
  }
  const a = jouer(seance('diagnostic', jour('2026-09-12')), PRODUIT, 1, jour('2026-09-12'))

  it('titres et références : mêmes observations, libellé du jour gardé', () => {
    const c = change((g) => g.noeuds.forEach((n) => ((n.ref = 'X'), (n.titre = 'Autre'))))
    expect(etat([a], 'produit-nul', c)!.premiere).toBeDefined()
    expect(a.questions[0].libelles.noeud).toContain('Produit nul')
  })
  it('liens : la prochaine décision suit les nouveaux prérequis, le passé ne change pas', () => {
    const c = change((g) => (g.savoirs.find((s) => s.id === 'equation-evidence')!.prerequis = [{ savoir: 'reduire' }]))
    const s = jouer(seance('diagnostic', jour('2026-09-12'), { pistes: [EVIDENCE] }), EVIDENCE, 0, jour('2026-09-12'))
    const vise = (x: Contenu) => index(x.graphe).noeuds.get(prochain(x.graphe, s)!.noeud)!.savoir
    expect([vise(contenu), vise(c)]).toEqual(['produit-nul', 'reduire'])
    expect(etatsSavoirs([s], c)).toEqual(etatsSavoirs([s], contenu))
  })
  it('exercice qui change de savoir-faire : l’ancienne réussite ne passe pas au nouveau', () => {
    const c = change((g) => (g.noeuds.find((n) => n.id === PRODUIT)!.savoir = 'discriminant'))
    expect(etat([a], 'discriminant', c)).toBeUndefined()
    expect(etat([a], 'produit-nul', c)!.premiere).toBeDefined()
  })
  it('exercice de validation retiré : cette validation seule est fermée, la réussite reste', () => {
    const c = change((g) => (g.noeuds = g.noeuds.filter((n) => n.id !== PRODUIT)))
    expect(ch.groupes.map((b) => !!validationDe(c, c.chapitres[0], b))).toEqual([false, true, true, true])
    expect(etat([a], 'produit-nul', c)!.premiere).toBeDefined()
  })
  const renommer = (g: Graphe, vers: string) => g.noeuds.forEach((n) => n.savoir === 'produit-nul' && (n.savoir = vers))
  it('scission : seulement la correspondance relue, jamais les deux objectifs', () => {
    const scinder = (noeuds: Record<string, string>) =>
      change((g, c) => {
        renommer(g, 'produit-a')
        const s = g.savoirs.find((x) => x.id === 'produit-nul')!
        s.id = 'produit-a'
        g.savoirs.push({ ...s, id: 'produit-b' })
        c.correspondances = [{ de: 'produit-nul', vers: ['produit-a', 'produit-b'], noeuds }]
      })
    const clair = scinder({ [PRODUIT]: 'produit-b' })
    expect([etat([a], 'produit-a', clair), !!etat([a], 'produit-b', clair)?.premiere]).toEqual([undefined, true])
    const ambigu = scinder({})
    expect([etat([a], 'produit-a', ambigu), etat([a], 'produit-b', ambigu)]).toEqual([undefined, undefined])
    expect(a.tentatives).toHaveLength(1)
  })
  it('fusion de deux savoir-faire : preuves réunies, chacune une fois', () => {
    const c = change((g, x) => {
      renommer(g, 'equation-carre')
      g.savoirs = g.savoirs.filter((s) => s.id !== 'produit-nul')
      x.correspondances = [{ de: 'produit-nul', vers: ['equation-carre'] }]
    })
    const b = jouer(seance('entrainement', jour('2026-10-01')), 'c9889/resoudre-x2-carre', 1, jour('2026-10-01'))
    const e = etat([a, b, a], 'equation-carre', c)!
    expect([e.faits.length, e.premiere!.slice(0, 10)]).toEqual([2, '2026-09-12'])
  })
  it('exercice en pause retiré : remplacé sans faute ni place perdue, saisie gardée', () => {
    let s = presenter(seance('diagnostic', jour('2026-09-12'), { pistes: [EVIDENCE] }), questions(contenu, EVIDENCE, jour('2026-09-12')))
    s = garderBrouillon(s, s.courante!, { champ: '3' })
    s = remplacer(s, s.courante!)
    expect([placesPrises(s), s.courante, s.tentatives.length, Object.keys(s.brouillons).length]).toEqual([0, null, 0, 1])
    expect(estSeanceEntrainement(s)).toBe(true)
    expect(prochain(contenu.graphe, s)).not.toBeNull()
  })
  it('version A, puis B, puis A : rien ne change dans les faits', () => {
    const b = change((g, x) => ((x.version = 'B'), renommer(g, 'discriminant')))
    etatsSavoirs([a], b)
    expect(etatsSavoirs([a], contenu).get('produit-nul')!.premiere).toBe(a.tentatives[0].le)
  })
  it('export vide, abîmé ou d’un autre format : refusé', () => {
    const m = { format: 'entrainement-mathalea/1', contenu: 'x', regles: 1, moteur: { api: 1, reglages: ['sup'] } }
    const c = { niveaux: {}, chapitres: contenu.chapitres, correspondances: [] }
    expect(lireContenu(m, c, contenu.graphe)).not.toBeNull()
    for (const [x, y, z] of [
      [{ ...m, format: 'autre/2' }, c, contenu.graphe],
      [{ ...m, moteur: { api: 2, reglages: [] } }, c, contenu.graphe],
      [{ ...m, moteur: { api: 1, reglages: ['sup6'] } }, c, contenu.graphe],
      [m, { chapitres: [] }, contenu.graphe],
      [m, c, { noeuds: [], savoirs: [] }],
      [null, null, null],
    ])
      expect(lireContenu(x, y, z)).toBeNull()
  })
})

describe('export et sup5', () => {
  it('genere/ : fichiers conformes aux empreintes du manifeste (aucune retouche à la main)', async () => {
    const [fs, cr] = ['node:fs', 'node:crypto']
    const { readFileSync } = await import(/* @vite-ignore */ fs)
    const { createHash } = await import(/* @vite-ignore */ cr)
    const d = 'src/lib/entrainement/genere/'
    const m = JSON.parse(readFileSync(d + 'manifeste.json', 'utf8'))
    for (const [f, e] of Object.entries(m.fichiers)) expect(createHash('sha256').update(readFileSync(d + f, 'utf8')).digest('hex'), f).toBe(e)
  })
  const e = { uuid: 'abcde', titre: 'x', sup: '1' }
  it('sans sup5 : mêmes clés qu’avant ; avec, même « false », clé à part', () => {
    expect(cleExercice(e)).toBe('abcde|1|||')
    expect(cleExercice({ ...e, sup5: 'false' })).toBe('abcde|1||||false')
  })
  it('sup5 : contrôlé, dans le lien du site et le signalement', () => {
    expect([estEtape({ ...e, sup5: 'false' }), estEtape({ ...e, sup5: {} })]).toEqual([true, false])
    expect(lienSite({ ...e, sup5: 'false' })).toContain('s5=false')
    expect(lienSite(e)).not.toContain('s5')
    const mail = contenuExerciceSignale({ parcours: parcoursVide(), etape: { ...e, sup5: 'false' }, rang: 0, versionApp: '0', plateforme: '', navigateur: '' })
    expect(mail).toContain('sup5 = false')
  })
})
