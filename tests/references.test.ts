// Référence actuelle d'un exercice (ticket #4 de la forge) : lue dans le
// référentiel du moteur à partir de l'uuid, celle du fichier en dernier recours.
import { describe, expect, it } from 'vitest'
import { indexerReferences, referenceActuelle } from '../src/lib/references.svelte'
import type { ExerciceDuReferentiel } from '../src/lib/moteur'

const ex = (uuid: string, id: string, niveau: string, titreNiveau?: string): ExerciceDuReferentiel => ({
  uuid,
  id,
  titre: '',
  niveau,
  theme: '',
  interactif: true,
  ...(titreNiveau ? { chemin: [{ code: niveau, titre: titreNiveau, sousTheme: false }] } : {}),
})

const fr = indexerReferences([
  ex('a1', '4C10-1', '4e', 'Quatrième'),
  ex('a1', '3C10-2', '3e', 'Troisième'),
  ex('b2', '6N10', '6e', 'Sixième'),
  ex('c3', 'can4a-2024', 'CAN'),
])
const ch = indexerReferences([ex('a1', '10NO3D-9', '10LS'), ex('d4', '9FA1-3', '9R1')])

describe('referenceActuelle', () => {
  it('prend la référence du niveau du parcours quand il y en a plusieurs', () => {
    expect(referenceActuelle({ uuid: 'a1', id: '4C10' }, 'Troisième', fr)).toBe('3C10-2')
    expect(referenceActuelle({ uuid: 'a1', id: '4C10' }, '3e', fr)).toBe('3C10-2')
    expect(referenceActuelle({ uuid: 'a1', id: '4C10' }, 'quatrieme', fr)).toBe('4C10-1')
  })
  it("garde celle du fichier si elle existe encore et qu'aucune n'est du niveau", () => {
    expect(referenceActuelle({ uuid: 'a1', id: '3C10-2' }, 'Seconde', fr)).toBe('3C10-2')
  })
  it('sinon la première du pays', () => {
    expect(referenceActuelle({ uuid: 'a1', id: '4C10' }, 'Seconde', fr)).toBe('4C10-1')
    expect(referenceActuelle({ uuid: 'b2', id: '6N10-ancien' }, 'Cinquième', fr)).toBe('6N10')
  })
  it('sinon la référence française, puis celle du fichier', () => {
    expect(referenceActuelle({ uuid: 'b2', id: 'X' }, '9R1', ch, fr)).toBe('6N10')
    expect(referenceActuelle({ uuid: 'a1', id: 'X' }, '11LS', ch, fr)).toBe('10NO3D-9')
    expect(referenceActuelle({ uuid: 'zz', id: '5R10' }, '5e', fr, fr)).toBe('5R10')
    expect(referenceActuelle({ uuid: 'zz' }, '5e', fr, fr)).toBeUndefined()
  })
  it('sans référentiel lu : celle du fichier', () => {
    expect(referenceActuelle({ uuid: 'a1', id: '4C10' }, '4e')).toBe('4C10')
  })
})
