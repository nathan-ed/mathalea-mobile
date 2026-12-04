// Fonctions de JavaScript absentes de Safari 15.4 (iOS 15), appelées par des
// exercices de MathALÉA : esbuild ne les remplace pas, l'exercice lèverait
// « toSorted is not a function ». Chargé en premier par index.ts.
// scripts/compat-ios15.mjs les tient pour comblées dans le moteur (COMBLEES),
// tests/compat-ios15.test.ts vérifie qu'elles se comportent comme les vraies.

type Comparaison<T> = ((a: T, b: T) => number) | undefined

function definir(nom: string, fonction: (this: unknown[], ...args: never[]) => unknown) {
  if (nom in Array.prototype) return
  Object.defineProperty(Array.prototype, nom, { value: fonction, writable: true, configurable: true })
}

// Safari 16
definir('toSorted', function <T>(this: T[], comparaison?: Comparaison<T>) {
  return Array.prototype.slice.call(this).sort(comparaison)
})
definir('toReversed', function <T>(this: T[]) {
  return Array.prototype.slice.call(this).reverse()
})
definir('toSpliced', function <T>(this: T[], ...args: [number, number?, ...T[]]) {
  const copie = Array.prototype.slice.call(this) as T[]
  if (args.length === 0) return copie
  if (args.length === 1) copie.splice(args[0])
  else copie.splice(args[0], args[1] ?? 0, ...(args.slice(2) as T[]))
  return copie
})

export {}
