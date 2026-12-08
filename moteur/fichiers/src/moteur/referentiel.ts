// Arbre du référentiel pour listerExercices : même résultat que
// buildReferentiel (src/lib/components/refUtils.ts), sans son coût. Celui-ci
// fusionne les exercices un à un en recopiant chaque nœud traversé, soit un
// temps qui croît comme le carré du nombre d'exercices d'un même nœud : une
// demi-seconde au lancement de l'app sur un téléphone lent (7 décembre 2026).
// Ici chaque nœud n'est recopié qu'une fois, puis complété sur place.

type Objet = Record<string, unknown>
interface Feuille {
  resource: unknown
  pathToResource: string[]
}

const estObjet = (v: unknown): v is Objet =>
  v !== null && typeof v === 'object' && !Array.isArray(v)

export function construireArbre(feuilles: Feuille[]): Objet {
  // Nœuds créés ici : complétés sur place. Les autres (exercices du
  // référentiel) sont recopiés avant d'être complétés, jamais modifiés.
  const propres = new WeakSet<object>()
  const nouveau = (copie: Objet = {}) => {
    const n = { ...copie }
    propres.add(n)
    return n
  }
  // Règles de mergeReferentielObjects : tableaux mis bout à bout, objets
  // fusionnés, sinon la nouvelle valeur remplace l'ancienne
  const poser = (noeud: Objet, cle: string, valeur: unknown) => {
    const avant = noeud[cle]
    if (Array.isArray(avant) && Array.isArray(valeur)) noeud[cle] = avant.concat(...valeur)
    else if (estObjet(avant) && estObjet(valeur)) {
      const cible = propres.has(avant) ? avant : nouveau(avant)
      noeud[cle] = cible
      for (const k of Object.keys(valeur)) poser(cible, k, valeur[k])
    } else noeud[cle] = valeur
  }
  const racine = nouveau()
  for (const { resource, pathToResource: chemin } of feuilles) {
    if (!chemin.length) {
      if (estObjet(resource)) for (const k of Object.keys(resource)) poser(racine, k, resource[k])
      continue
    }
    let noeud = racine
    for (const cle of chemin.slice(0, -1)) {
      const avant = noeud[cle]
      // Un nœud intermédiaire qui n'est pas un objet est remplacé, comme dans la fusion
      const suivant = estObjet(avant) ? (propres.has(avant) ? avant : nouveau(avant)) : nouveau()
      noeud[cle] = suivant
      noeud = suivant
    }
    poser(noeud, chemin[chemin.length - 1], resource)
  }
  return racine
}
