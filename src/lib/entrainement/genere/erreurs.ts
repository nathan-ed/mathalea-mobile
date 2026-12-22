// Copie produite par mathalea-graphe (outils/exporter.mjs) : ne pas modifier ici.
// Petites erreurs reconnues à coup sûr : on répare la réponse de l'élève, et le
// vérificateur de MathALÉA dit si elle devient juste. Aucune règle de calcul ici.

export interface Reparation {
  /** Défauts réparés : notation:accolades, notation:separateur, notation:egal, erreur:signe */
  cles: string[]
  texte: string
}
export const LIBELLES: Record<string, string> = {
  'notation:accolades': 'il manque les accolades { }',
  'notation:separateur': 'les solutions se séparent par un point-virgule',
  'notation:egal': 'on écrit seulement les nombres, sans « x = »',
  'erreur:signe': 'une erreur de signe',
}

/** Ensemble de solutions écrit autrement : toutes les réparations de notation */
export function reparerEnsemble(saisie: string): Reparation[] {
  let t = saisie.replaceAll('\\lbrace', '\\{').replaceAll('\\rbrace', '\\}').replace(/\\left|\\right/g, '').trim()
  const base: string[] = []
  const accolades = /^\\\{([\s\S]*)\\\}$/.exec(t)
  if (accolades) t = accolades[1]
  else {
    base.push('notation:accolades')
    t = t.replace(/^\\[{}]|\\[{}]$/g, '')
    // Une seule paire autour de tout : (−3;7) ou [−3;7]
    const paire = /^[([]([^()[\]]*)[)\]]$/.exec(t)
    if (paire) t = paire[1]
  }
  const sansEgal = t.replace(/(^|[;,\s}])S?\s*[a-z](_\{?\d\}?)?\s*=\s*/g, '$1')
  if (sansEgal !== t) base.push('notation:egal')
  t = sansEgal
  const mots = t.replace(/\\text(?:rm)?\{\s*(?:et|ou)\s*\}|\\(?:lor|land|vee|wedge)\b|\bet\b|\bou\b/g, ';')
  const sorties: Reparation[] = []
  const proposer = (x: string, cles: string[]) => cles.length && sorties.push({ cles, texte: `\\left\\{${x}\\right\\}` })
  proposer(mots, mots === t ? base : [...base, 'notation:separateur'])
  // Virgule : séparateur ou décimale, le vérificateur tranchera
  if (/,/.test(mots)) proposer(mots.replace(/\{,\}|,/g, ';'), [...base, 'notation:separateur'])
  return sorties
}

/** Un seul signe changé, à chaque place possible */
export function reparerSigne(saisie: string): Reparation[] {
  const t = saisie.trim()
  const sorties = new Set<string>()
  if (/^[^+-]/.test(t)) sorties.add('-' + t)
  for (let i = 0; i < t.length; i++) {
    if (t[i] !== '+' && t[i] !== '-') continue
    // Pas dans un exposant
    if (/\^\{?$/.test(t.slice(0, i))) continue
    sorties.add(t.slice(0, i) + (t[i] === '+' ? '-' : i === 0 || /[({]\s*$/.test(t.slice(0, i)) ? '' : '+') + t.slice(i + 1))
  }
  return [...sorties].map((texte) => ({ cles: ['erreur:signe'], texte }))
}

/** Première réparation acceptée par le vérificateur, ou null : dans le doute, rien */
export async function reconnaitre(saisie: string, type: { ensemble: boolean; signe: boolean }, estJuste: (texte: string) => Promise<boolean>): Promise<string[] | null> {
  if (!saisie.trim()) return null
  const essais = type.ensemble ? reparerEnsemble(saisie) : type.signe ? reparerSigne(saisie) : []
  for (const e of essais) if (await estJuste(e.texte)) return e.cles
  return null
}
