// Moteurs de calcul (ComputeEngine) créés au premier usage. MathALÉA en crée
// une dizaine au chargement de ses modules (comparisonFunctions.ts,
// interactif/checks/…) : 0,6 s d'un seul tenant sur un téléphone lent, avant
// même le premier exercice (7 décembre 2026). Le build du moteur
// (vite.moteur.config.ts, calculALaDemande) remplace chaque
// `const ce = new ComputeEngine()` de ces modules par
// `const ce = aLaDemande(() => new ComputeEngine())` : un intermédiaire qui
// crée le vrai moteur au premier accès et lui passe tout. Les méthodes
// s'exécutent sur le vrai moteur (`this`), jamais sur l'intermédiaire.

const fabriques: (() => unknown)[] = []

export function aLaDemande<T extends object>(creer: () => T): T {
  let reel: T | undefined
  const obtenir = (): T => (reel ??= creer())
  fabriques.push(obtenir)
  return new Proxy({} as T, {
    get(_, cle) {
      const r = obtenir()
      const valeur = Reflect.get(r, cle, r)
      return typeof valeur === 'function' ? valeur.bind(r) : valeur
    },
    set: (_, cle, valeur) => Reflect.set(obtenir(), cle, valeur),
    has: (_, cle) => Reflect.has(obtenir(), cle),
    deleteProperty: (_, cle) => Reflect.deleteProperty(obtenir(), cle),
    ownKeys: () => Reflect.ownKeys(obtenir()),
    getOwnPropertyDescriptor(_, cle) {
      const d = Reflect.getOwnPropertyDescriptor(obtenir(), cle)
      // Une propriété décrite par l'intermédiaire doit pouvoir changer : il n'a pas la propriété lui-même
      if (d) d.configurable = true
      return d
    },
    defineProperty: (_, cle, d) => Reflect.defineProperty(obtenir(), cle, d),
    getPrototypeOf: () => Reflect.getPrototypeOf(obtenir()),
  })
}

/**
 * Crée d'avance les moteurs de calcul pas encore créés, un par tâche, après
 * `attendre` (par défaut, une tâche libre) : l'hôte l'appelle quand rien ne
 * presse, et le premier exercice ne les attend plus.
 */
export async function creerLesMoteursDeCalcul(
  attendre: () => Promise<unknown> = () => new Promise((r) => setTimeout(r, 0)),
): Promise<void> {
  for (const obtenir of fabriques) {
    await attendre()
    obtenir()
  }
}
