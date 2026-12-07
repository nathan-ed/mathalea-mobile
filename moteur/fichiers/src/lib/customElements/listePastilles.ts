import katex from 'katex'
import { MathfieldElement } from 'mathlive'
import { latexVersTexte } from '../interactif/nomAccessibleChamp'
import { setMathfield, setMathfieldListener } from '../interactif/setMathfield'
import { decoupeListe } from '../outils/decoupeListe'

/**
 * Réponse en liste, saisie élément par élément : l'élève tape une valeur, une
 * équation ou un point, « Ajouter » (ou Entrée) la range dans une pastille
 * effaçable, « Aucune » donne l'ensemble vide. Remplace les champs « séparés
 * par des points-virgules ».
 *
 * La réponse est rangée dans un champ MathLive caché, celui que le
 * multi-mathfield lit et corrige : `a;b;c`, `\emptyset` ou rien. Les checks de
 * listes (`sameExpressionList`, `sameEquationSet`, `samePointList`) s'appliquent
 * donc tels quels.
 */
export type OptionsListe = {
  /** Texte du bouton d'ajout (« Ajouter » par défaut). */
  ajouter?: string
  /** Texte du bouton qui donne l'ensemble vide ; sans lui, pas de bouton. */
  aucune?: string
  /** Chaque élément est un point : le champ de saisie propose (□ ; □). */
  points?: boolean
  /**
   * La réponse est un ensemble : les pastilles et le champ de saisie
   * s'affichent entre accolades, séparés par des points-virgules
   * ({□}, {−3 ; □}, puis {−3 ; −1} une fois la réponse figée).
   */
  ensemble?: boolean
}

/** Élément racine, avec de quoi le resynchroniser et le figer */
export type ElementListe = HTMLSpanElement & {
  /** Relit la valeur du champ caché (réponse restaurée) et refait les pastilles */
  rafraichir: () => void
  /** Range l'élément resté dans le champ de saisie, s'il est complet (avant la correction) */
  valider: () => void
  /** Après la correction : plus d'ajout ni d'effacement */
  figer: () => void
}

/** Valeur de la réponse vide */
const VIDE = '\\emptyset'

const couple = '\\left(\\placeholder{};\\placeholder{}\\right)'

export const STYLE_LISTE = `
  .liste-pastilles {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    vertical-align: middle;
    max-width: 100%;
  }
  .liste-pastilles .pastilles {
    display: contents;
  }
  .liste-pastilles .pastille {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 2px 4px 2px 10px;
    border: 1px solid #cbd5e1;
    border-radius: 999px;
    background: #f1f5f9;
    color: var(--color-coopmaths-corpus, #1f2429);
    cursor: pointer;
  }
  .liste-pastilles .pastille button.contenu {
    color: inherit;
    font: inherit;
    padding: 0;
    min-width: 0;
  }
  .liste-pastilles .pastille button {
    border: none;
    background: none;
    color: #f15929;
    font-size: 1.05em;
    line-height: 1;
    min-width: 28px;
    min-height: 28px;
    cursor: pointer;
  }
  .liste-pastilles .saisie {
    min-width: 5em;
    border: 1px solid #cbd5e1 !important;
    border-radius: 6px;
    padding: 2px 4px;
  }
  .liste-pastilles > button {
    border: 1px solid #cbd5e1;
    border-radius: 6px;
    background: white;
    /* Couleur explicite : Firefox sous Linux prend sinon celle du thème du
       système (texte clair sur fond blanc avec un thème sombre) */
    color: var(--color-coopmaths-corpus, #1f2429);
    padding: 4px 10px;
    min-height: 32px;
    cursor: pointer;
    font: inherit;
  }
  .liste-pastilles > button[aria-pressed='true'] {
    background: #216d9a;
    border-color: #216d9a;
    color: white;
  }
  .liste-pastilles .accolade,
  .liste-pastilles .separateur {
    color: var(--color-coopmaths-corpus, #1f2429);
  }
  .liste-pastilles .message {
    color: #f15929;
    font-size: 0.9em;
  }
  .liste-pastilles.fige .saisie,
  .liste-pastilles.fige .avant-saisie,
  .liste-pastilles.fige > button,
  .liste-pastilles.fige .message,
  .liste-pastilles.fige .pastille button:not(.contenu) {
    display: none;
  }
  .liste-pastilles.fige .pastille button.contenu {
    cursor: default;
  }
  .liste-pastilles.fige .pastille {
    padding-right: 10px;
    cursor: default;
  }
`

/**
 * Crée la liste à pastilles du champ `name`. `stockage` est le champ MathLive
 * caché qui porte la réponse (id et `data-name` du multi-mathfield).
 */
export function creeListePastilles({
  name,
  id,
  dataKeyboard,
  nomAccessible,
  options,
}: {
  name: string
  id: string
  dataKeyboard: string
  nomAccessible?: string
  options: OptionsListe
}): ElementListe {
  const racine = document.createElement('span') as ElementListe
  racine.className = 'liste-pastilles'
  racine.dataset.liste = name
  const pastilles = document.createElement('span')
  pastilles.className = 'pastilles'

  // Champ caché : la réponse lue et corrigée par le multi-mathfield
  const stockage = new MathfieldElement()
  stockage.id = id
  stockage.setAttribute('data-name', name)
  stockage.style.display = 'none'
  stockage.readOnly = true
  if (nomAccessible) stockage.dataset.nomAccessible = nomAccessible

  // Champ de saisie d'un élément
  const saisie = new MathfieldElement()
  // Le clavier virtuel retrouve le champ actif par son id : sans lui, les
  // touches n'écrivaient rien (téléphones et tablettes)
  saisie.id = `${id}-saisie`
  saisie.className = 'saisie'
  saisie.setAttribute('data-keyboard', dataKeyboard)
  saisie.setAttribute('virtual-keyboard-mode', 'manual')
  // Nom repris par setMathfield (préfixe « Exercice…, question… ») ; le
  // champ caché porte la réponse, celui-ci n'est pas compté parmi les réponses
  saisie.dataset.nomAccessible = `${nomAccessible ?? 'réponse'} : élément à ajouter`
  if (options.points) saisie.value = couple
  const ajouter = document.createElement('button')
  ajouter.type = 'button'
  ajouter.textContent = options.ajouter ?? 'Ajouter'
  const aucune =
    options.aucune === undefined ? undefined : document.createElement('button')
  if (aucune) {
    aucune.type = 'button'
    aucune.textContent = options.aucune ?? ''
    aucune.setAttribute('aria-pressed', 'false')
  }
  const message = document.createElement('span')
  message.className = 'message'
  message.setAttribute('aria-live', 'polite')

  let elements: string[] = []
  let vide = false

  const enregistre = () => {
    const valeur = vide ? VIDE : elements.join(';')
    stockage.readOnly = false
    stockage.value = valeur
    stockage.readOnly = true
    racine.dispatchEvent(
      new CustomEvent('liste-change', {
        bubbles: true,
        composed: true,
        detail: { name, elements: vide ? [] : [...elements], vide },
      }),
    )
    // Sections conditionnelles du multi-mathfield
    racine.dispatchEvent(new Event('input', { bubbles: true, composed: true }))
  }

  // Accolade ou point-virgule de l'ensemble, hors de la lecture accessible
  const signe = (latex: string, className: string) => {
    const span = document.createElement('span')
    span.className = className
    span.setAttribute('aria-hidden', 'true')
    span.innerHTML = katex.renderToString(latex, { throwOnError: false })
    return span
  }

  // Accolade fermante de l'ensemble, après le champ de saisie
  const fin = options.ensemble === true ? signe('\\}', 'accolade') : undefined

  const dessine = () => {
    pastilles.replaceChildren()
    // « Aucun » choisi : pas d'accolades, le bouton enfoncé dit ∅
    const ensemble = options.ensemble === true && !vide
    if (fin) fin.style.display = ensemble ? '' : 'none'
    if (ensemble) pastilles.appendChild(signe('\\{', 'accolade'))
    elements.forEach((latex, k) => {
      if (ensemble && k > 0) pastilles.appendChild(signe(';', 'separateur'))
      const pastille = document.createElement('span')
      pastille.className = 'pastille'
      const lu = latexVersTexte(latex) ?? `élément ${k + 1}`
      // Bouton : la retouche se fait aussi au clavier
      const contenu = document.createElement('button')
      contenu.type = 'button'
      contenu.className = 'contenu'
      contenu.setAttribute('aria-label', `Modifier ${lu}`)
      contenu.innerHTML = katex.renderToString(latex, {
        throwOnError: false,
      })
      const croix = document.createElement('button')
      croix.type = 'button'
      croix.textContent = '✕'
      croix.setAttribute('aria-label', `Effacer ${lu}`)
      croix.addEventListener('click', (e) => {
        e.stopPropagation()
        if (racine.classList.contains('fige')) return
        elements.splice(k, 1)
        dessine()
        enregistre()
      })
      // Toucher une pastille la remet dans le champ pour la modifier
      contenu.addEventListener('click', () => {
        if (racine.classList.contains('fige')) return
        elements.splice(k, 1)
        saisie.value = latex
        dessine()
        enregistre()
        saisie.focus()
      })
      pastille.append(contenu, croix)
      pastilles.appendChild(pastille)
    })
    // Point-virgule avant le champ, masqué une fois la réponse figée
    if (ensemble && elements.length > 0)
      pastilles.appendChild(signe(';', 'separateur avant-saisie'))
    aucune?.setAttribute('aria-pressed', String(vide))
  }

  const ajoute = (garderFocus = true) => {
    if (racine.classList.contains('fige')) return
    const latex = saisie.value.trim()
    if (latex === '' || latex === couple) {
      message.textContent = options.points
        ? 'Écrire les deux coordonnées du point.'
        : 'Écrire une valeur avant de l’ajouter.'
      return
    }
    if (latex.includes('\\placeholder')) {
      message.textContent = 'Écrire les deux coordonnées du point.'
      return
    }
    message.textContent = ''
    // « 1;2 » tapé d'un coup : deux éléments, comme à la restauration
    elements.push(...decoupeListe(latex))
    vide = false
    saisie.value = options.points ? couple : ''
    dessine()
    enregistre()
    if (garderFocus) saisie.focus()
  }

  // Point : le curseur va dans la première case vide (hors des cases, la
  // frappe serait perdue)
  if (options.points) {
    const versPremiereCase = () => {
      if (!saisie.value.includes('\\placeholder')) return
      // Couple vide : toujours la première case ; sinon seulement si le
      // curseur est hors des parenthèses
      if (
        saisie.value !== couple &&
        saisie.position !== 0 &&
        saisie.position !== saisie.lastOffset
      )
        return
      saisie.position = 0
      saisie.executeCommand('moveToNextPlaceholder')
    }
    const ensuite = () => requestAnimationFrame(versPremiereCase)
    saisie.addEventListener('focus', ensuite)
    saisie.addEventListener('pointerup', ensuite)
  }
  ajouter.addEventListener('click', () => ajoute())
  saisie.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      ajoute()
    }
  })
  aucune?.addEventListener('click', () => {
    vide = !vide
    if (vide) elements = []
    message.textContent = ''
    dessine()
    enregistre()
  })
  if (saisie.isConnected) setMathfield(saisie)
  else saisie.addEventListener('mount', setMathfieldListener, { once: true })

  racine.rafraichir = () => {
    const valeur = (stockage.dataset.saisie ?? stockage.value).trim()
    vide = valeur === VIDE
    elements = vide ? [] : decoupeListe(valeur)
    dessine()
    racine.dispatchEvent(
      new CustomEvent('liste-change', {
        bubbles: true,
        composed: true,
        detail: { name, elements: [...elements], vide },
      }),
    )
  }
  racine.valider = () => {
    const latex = saisie.value.trim()
    if (latex === '' || latex === couple || latex.includes('\\placeholder'))
      return
    // Pendant la correction : pas de focus, qui rouvrirait le clavier
    ajoute(false)
  }
  racine.figer = () => {
    racine.classList.add('fige')
    saisie.readOnly = true
  }

  racine.append(pastilles, saisie)
  if (fin) racine.appendChild(fin)
  racine.appendChild(ajouter)
  if (aucune) racine.appendChild(aucune)
  racine.append(message, stockage)
  dessine()
  return racine
}
