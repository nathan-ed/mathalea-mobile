import { strToU8, zipSync } from 'fflate'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Parcours } from '../src/lib/catalogue'
import { creerFichier, fusionner, lienDeClasse, separerClasse, lireFichier, lireFichierDistant, NOM_FICHIER, nomHorodate, PAUSE_NOUVEL_ESSAI, serviceDuLien, synchroniserClasse } from '../src/lib/partage'

const p = (version: number, titre = 'Fractions'): Parcours => ({
  id: 'fractions-4e',
  version,
  titre,
  objectif: '',
  niveau: '4e',
  theme: 'Nombres et calculs',
  difficulte: 2,
  icone: 'bx-calculator',
  presentation: 'un_exo_par_page',
  correction: 'question',
  etapes: [{ uuid: '5f429', id: '4C21', titre: 'Additionner', nbQuestions: 3 }],
})
const fichier = (version: number) => creerFichier([{ nom: '3e A', parcours: [p(version)] }])
const reponse = (corps: string | Uint8Array, status = 200) => new Response(corps, { status })

/** Faux serveur : URL → réponse, et liste des URL demandées */
function serveur(routes: Record<string, () => Response>) {
  const demandees: string[] = []
  const req = async (url: string) => {
    demandees.push(url)
    const route = Object.keys(routes).find((r) => url.startsWith(r))
    return route ? routes[route]() : reponse('', 404)
  }
  return { req, demandees }
}

describe('reconnaissance du service', () => {
  it.each([
    ['https://kdrive.infomaniak.com/app/share/123/0f5c2e9a-1b2c-4d5e-8f90-123456789abc', 'kdrive'],
    ['https://www.dropbox.com/scl/fo/abc/def?rlkey=x&dl=0', 'dropbox'],
    ['https://drive.google.com/drive/folders/1AbC', 'google'],
    ['https://cloud.exemple.ch/s/xyz', 'autre'],
  ])('%s → %s', (lien, service) => expect(serviceDuLien(lien)).toBe(service))
})

describe('kDrive (service de la page de partage)', () => {
  const api = 'https://kdrive.infomaniak.com/2/app/123/share/0f5c2e9a-1b2c-4d5e-8f90-123456789abc'
  const lien = 'https://kdrive.infomaniak.com/app/share/123/0f5c2e9a-1b2c-4d5e-8f90-123456789abc'
  it('trouve le fichier dans le dossier partagé', async () => {
    const s = serveur({
      [`${api}/init`]: () => reponse(JSON.stringify({ data: { file_id: 7 } })),
      [`${api}/files/7/files`]: () =>
        reponse(JSON.stringify({ data: [{ id: 8, name: 'cours.pdf', type: 'file' }, { id: 9, name: NOM_FICHIER, type: 'file' }] })),
      [`${api}/files/9/download`]: () => reponse(fichier(2)),
    })
    const f = await lireFichierDistant(lien, s.req)
    expect(f.classes[0].parcours[0].version).toBe(2)
    expect(s.demandees.at(-1)).toBe(`${api}/files/9/download`)
  })
  it('signale un dossier sans fichier', async () => {
    const s = serveur({
      [`${api}/init`]: () => reponse(JSON.stringify({ data: { file_id: 7 } })),
      [`${api}/files/7/files`]: () => reponse(JSON.stringify({ data: [] })),
    })
    await expect(lireFichierDistant(lien, s.req)).rejects.toThrow(/ne contient pas encore/)
  })
  it('signale un lien supprimé', async () => {
    const s = serveur({})
    await expect(lireFichierDistant(lien, s.req)).rejects.toThrow(/ne répond pas pour l’instant/)
  })
  it('Explorer : lit un sous-dossier du pays, pas la racine ni les autres pays', async () => {
    const s = serveur({
      [`${api}/init`]: () => reponse(JSON.stringify({ data: { file_id: 7 } })),
      [`${api}/files/7/files`]: () =>
        reponse(JSON.stringify({ data: [{ id: 20, name: 'CH', type: 'dir' }, { id: 21, name: 'FR', type: 'dir' }, { id: 9, name: 'racine.json', type: 'file' }] })),
      [`${api}/files/20/files`]: () => reponse(JSON.stringify({ data: [{ id: 30, name: 'ch.json', type: 'file' }] })),
      [`${api}/files/21/files`]: () => reponse(JSON.stringify({ data: [] })),
      [`${api}/files/30/download`]: () => reponse(fichier(5)),
    })
    const ch = await lireFichierDistant(lien, s.req, 'CH')
    expect(ch.classes[0].parcours[0].version).toBe(5)
    expect(s.demandees).not.toContain(`${api}/files/9/download`)
    await expect(lireFichierDistant(lien, s.req, 'FR')).rejects.toThrow(/ne contient pas encore/)
    await expect(lireFichierDistant(lien, s.req, 'IT')).rejects.toThrow(/ne contient pas encore/)
  })
})

describe('kDrive : identifiant du dossier partagé gardé', () => {
  const api = 'https://kdrive.infomaniak.com/2/app/123/share/0f5c2e9a-1b2c-4d5e-8f90-123456789abc'
  const lien = 'https://kdrive.infomaniak.com/app/share/123/0f5c2e9a-1b2c-4d5e-8f90-123456789abc'
  const memoire = () => {
    const m = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) })
    return m
  }
  afterEach(() => vi.unstubAllGlobals())
  const routes = (dossier: number) => ({
    [`${api}/init`]: () => reponse(JSON.stringify({ data: { file_id: dossier } })),
    [`${api}/files/${dossier}/files`]: () => reponse(JSON.stringify({ data: [{ id: 9, name: NOM_FICHIER, type: 'file' }] })),
    [`${api}/files/9/download`]: () => reponse(fichier(2)),
  })
  it('deuxième lecture du même lien : sans /init (QR code de session plus rapide)', async () => {
    memoire()
    const s = serveur(routes(7))
    await lireFichierDistant(lien, s.req)
    await lireFichierDistant(lien, s.req)
    expect(s.demandees.filter((u) => u.endsWith('/init'))).toHaveLength(1)
    expect(s.demandees).toHaveLength(5)
  })
  it('identifiant périmé (partage refait) : /init redemandé, lecture réussie', async () => {
    const m = memoire()
    m.set('dossiers-kdrive', JSON.stringify({ [api]: 99 }))
    const s = serveur(routes(7))
    expect((await lireFichierDistant(lien, s.req)).classes[0].parcours[0].version).toBe(2)
    expect(s.demandees.filter((u) => u.endsWith('/init'))).toHaveLength(1)
    expect(JSON.parse(m.get('dossiers-kdrive')!)[api]).toBe(7)
  })
  it('lien supprimé malgré un identifiant gardé : même message qu’avant', async () => {
    memoire().set('dossiers-kdrive', JSON.stringify({ [api]: 7 }))
    await expect(lireFichierDistant(lien, serveur({}).req)).rejects.toThrow(/ne répond pas pour l’instant/)
  })
})

describe('Dropbox', () => {
  it('lit le fichier dans le zip d’un lien de dossier (dl=1)', async () => {
    // Comme le zip réel de Dropbox : les fichiers du dossier à la racine
    const zip = zipSync({ [NOM_FICHIER]: strToU8(fichier(3)), 'autre.txt': strToU8('x') })
    const s = serveur({ 'https://www.dropbox.com/scl/fo/abc': () => reponse(zip) })
    const f = await lireFichierDistant('https://www.dropbox.com/scl/fo/abc/def?rlkey=x&dl=0', s.req)
    expect(f.classes[0].parcours[0].version).toBe(3)
    expect(s.demandees[0]).toContain('dl=1')
  })
  it('lit un lien de fichier', async () => {
    const s = serveur({ 'https://www.dropbox.com/scl/fi/abc': () => reponse(fichier(1)) })
    expect((await lireFichierDistant('https://www.dropbox.com/scl/fi/abc/parcours-mathalea.json?rlkey=x', s.req)).classes[0].nom).toBe('3e A')
  })
})

describe('Google Drive', () => {
  it('lit un lien de fichier sans clé', async () => {
    const s = serveur({ 'https://drive.google.com/uc?export=download&id=1XyZ': () => reponse(fichier(1)) })
    expect((await lireFichierDistant('https://drive.google.com/file/d/1XyZ/view?usp=sharing', s.req)).classes[0].parcours).toHaveLength(1)
  })
  it('explique quoi faire pour un lien de dossier sans clé d’API', async () => {
    await expect(lireFichierDistant('https://drive.google.com/drive/folders/1AbC', serveur({}).req)).rejects.toThrow(/partager directement le fichier/)
  })
})

describe('validation et synchronisation', () => {
  it('refuse un fichier qui n’est pas un fichier de classe', async () => {
    const s = serveur({ 'https://cloud.exemple.ch/s/xyz/': () => reponse('{"format":"autre"}') })
    await expect(lireFichierDistant('https://cloud.exemple.ch/s/xyz', s.req)).rejects.toThrow(/pas un fichier de parcours MathALÉA valide/)
  })
  it('ne reprend que les parcours dont la version a augmenté', async () => {
    let version = 2
    const s = serveur({ 'https://cloud.exemple.ch/s/xyz/': () => reponse(creerFichier([{ nom: '3e A', parcours: [p(version, `v${version}`)] }])) })
    const c1 = await synchroniserClasse({ lien: 'https://cloud.exemple.ch/s/xyz', nom: '', disponibles: [], parcours: [p(2, 'local')] }, s.req)
    expect(c1.parcours[0].titre).toBe('local')
    version = 3
    const c2 = await synchroniserClasse(c1, s.req)
    expect(c2.parcours[0].titre).toBe('v3')
  })
  it('garde les parcours en cas d’échec', async () => {
    const c = await synchroniserClasse({ lien: 'https://cloud.exemple.ch/s/xyz', nom: '3e A', disponibles: ['3e A'], parcours: [p(2)] }, serveur({}).req, 0)
    expect(c.parcours).toHaveLength(1)
    expect(c.erreur).toMatch(/ne répond pas pour l’instant/)
  })
  it('lien muet un instant (publication en cours) : second essai réussi, sans erreur', async () => {
    let essais = 0
    const s = serveur({ 'https://parcours.exemple.ch/p/abc.json': () => (++essais === 1 ? reponse('', 404) : reponse(fichier(4))) })
    const c = await synchroniserClasse({ lien: 'https://parcours.exemple.ch/p/abc.json', nom: '3e A', disponibles: [], parcours: [] }, s.req, 0)
    expect(c.erreur).toBeUndefined()
    expect(c.parcours[0].version).toBe(4)
    expect(s.demandees).toHaveLength(2)
  })
  it('serveur en panne (5xx) : un second essai aussi, puis le message', async () => {
    const s = serveur({ 'https://parcours.exemple.ch/p/abc.json': () => reponse('', 502) })
    const c = await synchroniserClasse({ lien: 'https://parcours.exemple.ch/p/abc.json', nom: '3e A', disponibles: [], parcours: [] }, s.req, 0)
    expect(c.erreur).toMatch(/ne répond pas pour l’instant \(erreur 502\)/)
    expect(s.demandees).toHaveLength(2)
  })
  it('fichier illisible : pas de second essai (il ne changerait rien)', async () => {
    const s = serveur({ 'https://parcours.exemple.ch/p/abc.json': () => reponse('pas du json') })
    const c = await synchroniserClasse({ lien: 'https://parcours.exemple.ch/p/abc.json', nom: '', disponibles: [], parcours: [] }, s.req, 0)
    expect(c.erreur).toBeTruthy()
    expect(s.demandees).toHaveLength(1)
  })
  it('attend avant le second essai', async () => {
    vi.useFakeTimers()
    try {
      let essais = 0
      const s = serveur({ 'https://parcours.exemple.ch/p/abc.json': () => (++essais === 1 ? reponse('', 404) : reponse(fichier(4))) })
      const attente = synchroniserClasse({ lien: 'https://parcours.exemple.ch/p/abc.json', nom: '', disponibles: [], parcours: [] }, s.req)
      await vi.advanceTimersByTimeAsync(PAUSE_NOUVEL_ESSAI - 1)
      expect(s.demandees).toHaveLength(1)
      await vi.advanceTimersByTimeAsync(1)
      expect((await attente).erreur).toBeUndefined()
      expect(s.demandees).toHaveLength(2)
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('dossier commun à plusieurs classes', () => {
  const lien = 'https://cloud.exemple.ch/s/meta'
  const deux = creerFichier([
    { nom: '3e A', parcours: [p(1, 'A')] },
    { nom: '3e B', parcours: [{ ...p(1, 'B'), id: 'autre' }] },
  ])
  const s = serveur({ [`${lien}/`]: () => reponse(deux) })
  it('demande la classe quand le fichier en contient plusieurs', async () => {
    const c = await synchroniserClasse({ lien, nom: '', disponibles: [], parcours: [] }, s.req)
    expect(c.disponibles).toEqual(['3e A', '3e B'])
    expect(c.nom).toBe('')
    expect(c.parcours).toEqual([])
  })
  it('les évaluations annoncées arrivent avec le fichier, chacune dans sa classe', async () => {
    const lienEval = 'https://cloud.exemple.ch/s/evals'
    const e = { id: 'e1', date: '2026-11-20', parcours: ['fractions-4e'], titre: 'Fractions' }
    const contenu = JSON.stringify({ ...JSON.parse(deux), classes: JSON.parse(deux).classes.map((c: { nom: string }) => (c.nom === '3e A' ? { ...c, evaluations: [e] } : c)) })
    const sEval = serveur({ [`${lienEval}/`]: () => reponse(contenu) })
    const c = await synchroniserClasse({ lien: lienEval, nom: '3e A', disponibles: [], parcours: [] }, sEval.req)
    expect(c.fichier!.find((f) => f.nom === '3e A')!.evaluations).toEqual([e])
    expect(c.fichier!.find((f) => f.nom === '3e B')!.evaluations).toBeUndefined()
    // Dossier injoignable ensuite : l'annonce déjà reçue reste
    const horsLigne = await synchroniserClasse(c, serveur({}).req, 0)
    expect(horsLigne.erreur).toBeTruthy()
    expect(horsLigne.fichier!.find((f) => f.nom === '3e A')!.evaluations).toEqual([e])
  })
  it('ne garde que les parcours de la classe choisie', async () => {
    const c = await synchroniserClasse({ lien, nom: '3e B', disponibles: [], parcours: [] }, s.req)
    expect(c.parcours.map((x) => x.titre)).toEqual(['B'])
  })
  it('classe d’un lien tapé à la main : majuscules et espaces ne comptent pas', async () => {
    const c = await synchroniserClasse({ lien, nom: ' 3E  b', disponibles: [], parcours: [] }, s.req)
    expect(c.nom).toBe('3e B')
    expect(c.parcours.map((x) => x.titre)).toEqual(['B'])
  })
  it('lit encore l’ancien format à une seule classe', async () => {
    const ancien = JSON.stringify({ format: 'classe-mathalea/1', classe: 'Classe test', exporteLe: '', parcours: [p(1)] })
    const c = await synchroniserClasse({ lien: 'https://x.ch/s/a', nom: '', disponibles: [], parcours: [] }, serveur({ 'https://x.ch/s/a/': () => reponse(ancien) }).req)
    expect(c.nom).toBe('Classe test')
    expect(c.parcours).toHaveLength(1)
  })
})

describe('dossier avec plusieurs fichiers (parcours seuls et banques)', () => {
  const autre = { ...p(1, 'Puissances'), id: 'puissances-4e' }
  const banque = creerFichier([{ nom: '3e A', parcours: [p(1), autre] }])
  const seul = creerFichier([{ nom: '3e A', parcours: [p(2, 'Fractions V2')] }, { nom: '3e B', parcours: [p(2, 'Fractions V2')] }])
  const api = 'https://kdrive.infomaniak.com/2/app/123/share/0f5c2e9a-1b2c-4d5e-8f90-123456789abc'
  const lien = 'https://kdrive.infomaniak.com/app/share/123/0f5c2e9a-1b2c-4d5e-8f90-123456789abc'

  it('kDrive : lit les .json du dossier et garde la version la plus récente', async () => {
    const s = serveur({
      [`${api}/init`]: () => reponse(JSON.stringify({ data: { file_id: 7 } })),
      [`${api}/files/7/files`]: () =>
        reponse(
          JSON.stringify({
            data: [
              { id: 8, name: NOM_FICHIER, type: 'file' },
              { id: 9, name: 'parcours-fractions-v2.json', type: 'file' },
              { id: 10, name: 'notes.txt', type: 'file' },
              { id: 11, name: '3e B', type: 'dir' },
            ],
          }),
        ),

      [`${api}/files/8/download`]: () => reponse(banque),
      [`${api}/files/9/download`]: () => reponse(seul),
    })
    const f = await lireFichierDistant(lien, s.req)
    const a = f.classes.find((c) => c.nom === '3e A')!
    expect(a.parcours.map((x) => [x.id, x.version])).toEqual([
      ['fractions-4e', 2],
      ['puissances-4e', 1],
    ])
    expect(f.classes.find((c) => c.nom === '3e B')!.parcours.map((x) => x.titre)).toEqual(['Fractions V2'])
    // Ni les autres fichiers ni les sous-dossiers ne sont lus
    expect(s.demandees.some((u) => u.includes('/files/10/') || u.includes('/files/11/'))).toBe(false)
  })

  it('Dropbox : lit les .json du dossier, ignore les sous-dossiers et ce qui n’est pas un parcours', async () => {
    const zip = zipSync({
      [NOM_FICHIER]: strToU8(banque),
      'parcours-fractions-v2.json': strToU8(seul),
      'config.json': strToU8('{"autre": true}'),
      'archives/ancien.json': strToU8(creerFichier([{ nom: 'Archives', parcours: [p(9)] }])),
    })
    const s = serveur({ 'https://www.dropbox.com/scl/fo/abc': () => reponse(zip) })
    const f = await lireFichierDistant('https://www.dropbox.com/scl/fo/abc/def?rlkey=x&dl=0', s.req)
    expect(f.classes.find((c) => c.nom === '3e A')!.parcours.find((x) => x.id === 'fractions-4e')!.version).toBe(2)
    expect(f.classes.some((c) => c.nom === 'Archives')).toBe(false)
  })

  it('classes triées par nom, quel que soit l’ordre des fichiers', () => {
    const f = fusionner([
      lireFichier(creerFichier([{ nom: '10e A', parcours: [] }])),
      lireFichier(creerFichier([{ nom: 'Classe test', parcours: [] }, { nom: '3e B', parcours: [] }])),
    ])
    expect(f.classes.map((c) => c.nom)).toEqual(['3e B', '10e A', 'Classe test'])
  })

  it('évaluations annoncées : lues avec la classe, une par id (fichier le plus récent), contrôlées', () => {
    const avec = (exporteLe: string, evaluations: unknown, banque = false) =>
      JSON.stringify({ format: 'classes-mathalea/1', exporteLe, ...(banque ? { banque } : {}), classes: [{ nom: '3e A', parcours: [], evaluations }] })
    const e1 = { id: 'e1', date: '2026-11-20', parcours: ['fractions-4e'], titre: 'Fractions' }
    const f = lireFichier(avec('2026-11-01T08:00:00Z', [e1]))
    expect(f.classes[0].evaluations).toEqual([e1])
    // Date déplacée dans un fichier plus récent, quel que soit l'ordre de lecture ; une autre évaluation s'ajoute
    const recent = lireFichier(avec('2026-11-05T08:00:00Z', [{ ...e1, date: '2026-11-24' }, { id: 'e2', date: '2026-12-01', parcours: [] }]))
    for (const ordre of [[f, recent], [recent, f]])
      expect(fusionner(ordre).classes[0].evaluations!.map((e) => `${e.id} ${e.date}`)).toEqual(['e1 2026-11-24', 'e2 2026-12-01'])
    // Publication complète plus récente sans évaluation : l'annonce est retirée
    expect(fusionner([lireFichier(avec('2026-11-01T08:00:00Z', [e1], true)), lireFichier(avec('2026-11-06T08:00:00Z', undefined, true))]).classes[0].evaluations).toBeUndefined()
    // Fichier sans évaluations (apps et site d'avant) : inchangé
    expect(lireFichier(avec('2026-11-01T08:00:00Z', undefined)).classes[0].evaluations).toBeUndefined()
    for (const mauvaise of [[{ ...e1, date: 'vendredi' }], [{ ...e1, id: '' }], [e1, e1], [{ ...e1, parcours: 'fractions-4e' }], 'e1'])
      expect(() => lireFichier(avec('2026-11-01T08:00:00Z', mauvaise))).toThrow()
  })

  it('fichier sans date d’export : le dossier reste lisible, l’ordre des parcours ne dépend pas des dates', () => {
    const classe = (ids: string[], exporteLe?: string) =>
      lireFichier(JSON.stringify({ format: 'classes-mathalea/1', ...(exporteLe ? { exporteLe } : {}), classes: [{ nom: '3e A', parcours: ids.map((id) => ({ ...p(1), id })) }] }))
    // Écrit à la main, sans exporteLe : pas d'exception
    expect(fusionner([classe(['a']), classe(['b'], '2026-11-01T08:00:00Z')]).classes[0].parcours.map((x) => x.id)).toEqual(['a', 'b'])
    // Le premier fichier lu fixe la place des parcours, même s'il est le plus récent
    const recent = classe(['a', 'b'], '2026-11-05T08:00:00Z')
    const ancien = classe(['b', 'c'], '2026-11-01T08:00:00Z')
    expect(fusionner([recent, ancien]).classes[0].parcours.map((x) => x.id)).toEqual(['a', 'b', 'c'])
  })

  it('une version plus ancienne ne remplace pas une plus récente, quel que soit l’ordre', () => {
    const f = fusionner([lireFichier(seul), lireFichier(banque)])
    expect(f.classes.find((c) => c.nom === '3e A')!.parcours.find((x) => x.id === 'fractions-4e')!.version).toBe(2)
  })
})

describe('publications horodatées (nom libre, la plus récente compte)', () => {
  const autre = { ...p(1, 'Puissances'), id: 'puissances-4e' }
  const banque = (exporteLe: string, parcours: Parcours[]) =>
    JSON.stringify({ ...JSON.parse(creerFichier([{ nom: '3e A', parcours }], true)), exporteLe })

  it('nom horodaté à la minute, jamais renommé « (1) »', () => {
    expect(nomHorodate('parcours-mathalea', new Date(2026, 9, 14, 9, 5, 7))).toBe('parcours-mathalea-2026-10-14-09h05-07.json')
  })

  it('seule la banque la plus récente compte : un parcours retiré disparaît, un parcours seul s’ajoute', () => {
    const ancienne = lireFichier(banque('2026-10-01T08:00:00Z', [p(1), autre]))
    const recente = lireFichier(banque('2026-10-14T08:00:00Z', [p(2)]))
    const seul = lireFichier(creerFichier([{ nom: '3e B', parcours: [{ ...p(1), id: 'seul', titre: 'Seul' }] }]))
    const f = fusionner([recente, seul, ancienne])
    expect(f.classes.find((c) => c.nom === '3e A')!.parcours.map((x) => [x.id, x.version])).toEqual([['fractions-4e', 2]])
    expect(f.classes.find((c) => c.nom === '3e B')!.parcours.map((x) => x.id)).toEqual(['seul'])
  })

  it('Nextcloud : le dossier arrive en zip sous un dossier de tête, noms de fichiers libres', async () => {
    const zip = zipSync({
      'Maths 3e/': new Uint8Array(),
      'Maths 3e/parcours-mathalea-2026-10-01-08h00.json': strToU8(banque('2026-10-01T08:00:00Z', [p(1), autre])),
      'Maths 3e/parcours-mathalea-2026-10-14-08h00.json': strToU8(banque('2026-10-14T08:00:00Z', [p(2)])),
      'Maths 3e/archives/vieux.json': strToU8(creerFichier([{ nom: 'Archives', parcours: [p(9)] }])),
    })
    const s = serveur({ 'https://nuage.example.fr/s/AbC123/download': () => reponse(zip) })
    const f = await lireFichierDistant('https://nuage.example.fr/s/AbC123', s.req)
    expect(f.classes.map((c) => c.nom)).toEqual(['3e A'])
    expect(f.classes[0].parcours.map((x) => [x.id, x.version])).toEqual([['fractions-4e', 2]])
  })

  it('Nextcloud : partage d’un seul fichier, puis repli sur parcours-mathalea.json hors Nextcloud', async () => {
    const s = serveur({ 'https://nuage.example.fr/index.php/s/Zz9/download': () => reponse(fichier(4)) })
    expect((await lireFichierDistant('https://nuage.example.fr/index.php/s/Zz9/', s.req)).classes[0].parcours[0].version).toBe(4)
    const local = serveur({ [`http://127.0.0.1:8702/s/Xk42demo/test/${NOM_FICHIER}`]: () => reponse(fichier(5)) })
    expect((await lireFichierDistant('http://127.0.0.1:8702/s/Xk42demo/test/', local.req)).classes[0].parcours[0].version).toBe(5)
  })

  it('Dropbox : un sous-dossier seul n’est jamais lu', async () => {
    const zip = zipSync({ 'archives/vieux.json': strToU8(fichier(9)) })
    const s = serveur({ 'https://www.dropbox.com/scl/fo/abc': () => reponse(zip) })
    await expect(lireFichierDistant('https://www.dropbox.com/scl/fo/abc/def?dl=0', s.req)).rejects.toThrow('pas encore de fichier')
  })
})

describe('lien de classe (classe= à la fin du lien)', () => {
  const kdrive = 'https://kdrive.infomaniak.com/app/share/120240/a9e26ba8-a925-4188-9419-09db583e2151'
  const dropbox = 'https://www.dropbox.com/scl/fo/abc/xyz?rlkey=k&dl=0'

  it('lit la classe, quelle que soit la façon de l’écrire', () => {
    expect(separerClasse(`${kdrive}&CLASSE=Préqualifiant`)).toEqual({ lien: kdrive, classe: 'Préqualifiant' })
    expect(separerClasse(`${kdrive}?classe=4e%20Coll%C3%A8ge`)).toEqual({ lien: kdrive, classe: '4e Collège' })
    expect(separerClasse(` ${kdrive}?classe=EVACOM+11LC `)).toEqual({ lien: kdrive, classe: 'EVACOM 11LC' })
    expect(separerClasse(`${dropbox}&classe=3A`)).toEqual({ lien: dropbox, classe: '3A' })
    expect(separerClasse('https://x.test/s/abc?classe=3A&dl=0')).toEqual({ lien: 'https://x.test/s/abc?dl=0', classe: '3A' })
  })

  it('sans classe : le lien tel quel', () => {
    expect(separerClasse(kdrive)).toEqual({ lien: kdrive, classe: '' })
    expect(separerClasse(dropbox)).toEqual({ lien: dropbox, classe: '' })
    expect(separerClasse('pas un lien')).toEqual({ lien: 'pas un lien', classe: '' })
  })

  it('le lien de la classe se relit à l’identique', () => {
    for (const lien of [kdrive, dropbox]) {
      for (const classe of ['3A', '4e Collège', 'EVACOM 11LC', 'A&B']) {
        expect(separerClasse(lienDeClasse(lien, classe))).toEqual({ lien, classe })
      }
    }
    expect(lienDeClasse(kdrive, '3A')).toBe(`${kdrive}?classe=3A`)
    expect(lienDeClasse(dropbox, '3A')).toBe(`${dropbox}&classe=3A`)
    expect(lienDeClasse(`${kdrive}?classe=2B`, '3A')).toBe(`${kdrive}?classe=3A`)
    expect(lienDeClasse(kdrive, '4e Collège')).toBe(`${kdrive}?classe=4e+Collège`)
    expect(separerClasse(lienDeClasse(kdrive, 'A+B')).classe).toBe('A+B')
  })
})
