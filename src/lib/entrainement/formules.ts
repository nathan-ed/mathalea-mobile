// Formules des intitulés du graphe, écrits en texte simple (« Résoudre x² = a »)

const SIGNES = /[²³√×·=+−()]/
/** Mot d'une formule : signes et lettres isolées, jamais un mot français */
const estMath = (m: string) => /^[a-zA-D\d²³√×·=+−()]+$/.test(m) && !/[a-z]{3}/.test(m) && (SIGNES.test(m) || /^([a-d]?x|[a-dk]|[A-D]{2})$/.test(m))
const enLatex = (t: string) =>
  t
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/√([a-z\d])/g, '\\sqrt{$1}')
    .replace(/×/g, '\\times ')
    .replace(/·/g, '\\cdot ')
    .replace(/−/g, '-')
    .trim()

/**
 * Le même intitulé avec ses formules entre $, pour les composer comme dans les
 * énoncés (`titreRiche`). La source reste lisible partout, même sans le moteur.
 */
export function enFormules(titre: string): string {
  const mots = titre.split(/[ \u00a0]/).map((m) => /^(.*?)([,;:.]?)$/.exec(m)!.slice(1) as [string, string])
  const sortie: string[] = []
  for (let k = 0; k < mots.length; k++) {
    if (!estMath(mots[k][0])) {
      sortie.push(mots[k].join(''))
      continue
    }
    const suite = [mots[k][0]]
    // Un nombre seul n'est composé qu'à l'intérieur d'une formule (« = 0 »)
    while (!mots[k][1] && k + 1 < mots.length && (estMath(mots[k + 1][0]) || (/^\d+$/.test(mots[k + 1][0]) && /[=+−×·]$/.test(suite.at(-1)!)))) suite.push(mots[++k][0])
    sortie.push(`$${enLatex(suite.join(' '))}$${mots[k][1]}`)
  }
  return sortie.join(' ')
}
