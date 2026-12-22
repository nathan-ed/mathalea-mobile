// Toutes les fiches de cours à un endroit (Nathan, 2026-10-30) : celles des
// parcours de l'élève, rangées par chapitre, et les siennes, enregistrées pour
// y revenir vite, dans l'ordre qu'il choisit. Une fiche enregistrée est une
// copie : elle reste même si son parcours quitte l'appareil.
import { paliersDe, titreVisible, type Fiche, type Parcours } from './catalogue'
import { cleChapitre } from './explorer'
import { estFiche, estObjet, estTexte, listeDe, sansDoublon } from './validation'

export const CLE_FICHES = 'fiches-enregistrees'

export interface FicheDuParcours {
  cle: string // « parcours#palier », comme les fiches montrées d'office
  parcours: string // titre du parcours
  niveau: string
  theme: string
  fiche: Fiche
}

/** Fiches des parcours, une seule fois chacune (même fiche dans deux parcours : la première) */
export function fichesDes(parcours: Parcours[]): FicheDuParcours[] {
  const vues = new Set<string>()
  const liste: FicheDuParcours[] = []
  for (const p of parcours)
    paliersDe(p).forEach((x, k) => {
      const ajouter = (fiche: Fiche | undefined, cle: string) => {
        if (!fiche) return
        const contenu = JSON.stringify(fiche)
        if (vues.has(contenu)) return
        vues.add(contenu)
        liste.push({ cle, parcours: p.titre, niveau: p.niveau, theme: p.theme, fiche })
      }
      ajouter(x.fiche, `${p.id}#${k}`)
      x.parties.forEach((y, j) => ajouter(y.fiche, `${p.id}#${k}.${j}`))
    })
  return liste
}

/** Par chapitre (degré et chapitre, comme l'Explorer), dans l'ordre des parcours */
export function parChapitre(fiches: FicheDuParcours[]) {
  const chapitres = new Map<string, { niveau: string; theme: string; fiches: FicheDuParcours[] }>()
  for (const f of fiches) {
    const cle = cleChapitre(f)
    if (!chapitres.has(cle)) chapitres.set(cle, { niveau: f.niveau, theme: f.theme, fiches: [] })
    chapitres.get(cle)!.fiches.push(f)
  }
  return [...chapitres.values()]
}

export const estEnregistree = (liste: FicheDuParcours[], cle: string) => liste.some((f) => f.cle === cle)

/** Enregistre la fiche (à la fin) ou la retire si elle y est déjà */
export const basculer = (liste: FicheDuParcours[], f: FicheDuParcours) =>
  estEnregistree(liste, f.cle) ? liste.filter((x) => x.cle !== f.cle) : [...liste, f]

/** Déplace la fiche d'un rang vers le haut (-1) ou vers le bas (+1) */
export function deplacer(liste: FicheDuParcours[], cle: string, sens: -1 | 1) {
  const i = liste.findIndex((f) => f.cle === cle)
  const j = i + sens
  if (i < 0 || j < 0 || j >= liste.length) return liste
  const r = [...liste]
  ;[r[i], r[j]] = [r[j], r[i]]
  return r
}

/** Fiches enregistrées bien formées (sauvegarde) */
export const estFichesEnregistrees = (v: unknown) =>
  listeDe(v, (f) => estObjet(f) && estTexte(f.cle) && estTexte(f.parcours) && estTexte(f.niveau) && estTexte(f.theme) && estFiche(f.fiche)) &&
  sansDoublon((v as FicheDuParcours[]).map((f) => f.cle))

/** Identifiant du parcours d'une fiche (sa clé est « parcours#palier ») */
const parcoursDe = (f: FicheDuParcours) => f.cle.slice(0, f.cle.lastIndexOf('#'))

/** Fiches d'un chapitre rangées par parcours, dans l'ordre des parcours */
export function parParcours(fiches: FicheDuParcours[]) {
  const groupes = new Map<string, { id: string; titre: string; fiches: FicheDuParcours[] }>()
  for (const f of fiches) {
    const id = parcoursDe(f)
    if (!groupes.has(id)) groupes.set(id, { id, titre: f.parcours, fiches: [] })
    groupes.get(id)!.fiches.push(f)
  }
  return [...groupes.values()]
}

const normaliser = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const mots = (t: string) => normaliser(t).split(/[^\p{L}\p{N}]+/u).filter(Boolean)

/** Texte d'une fiche, sans balises : blocs, exemples, questions et légendes */
function texteFiche(f: Fiche): string {
  return f.blocs
    .map((b) => {
      switch (b.type) {
        case 'texte':
          return b.texte
        case 'retenir':
          return `${b.titre ?? ''} ${b.texte}`
        case 'exemple':
          return [b.titre, b.enonce, ...b.etapes].join(' ')
        case 'question':
          return [b.enonce, ...(b.choix ?? []), b.explication].join(' ')
        case 'graphique':
          return b.legende ?? ''
        case 'image':
          return `${b.alt ?? ''} ${b.legende ?? ''}`
        case 'lien':
          return b.titre
      }
    })
    .join(' ')
}

/**
 * Recherche : chaque mot cherché commence un mot du titre de la fiche, de son
 * parcours, de son chapitre ou de son degré (« aire » ne trouve pas « soustraire »),
 * ou un mot de son contenu ; les fiches trouvées par leur titre d'abord.
 */
export function chercherFiches(fiches: FicheDuParcours[], recherche: string) {
  const cherches = mots(recherche)
  if (!cherches.length) return []
  const trouve = (texte: string) => {
    const debuts = mots(texte)
    return cherches.every((m) => debuts.some((d) => d.startsWith(m)))
  }
  const parTitre = fiches.filter((f) => trouve(`${f.fiche.titre} ${f.parcours} ${f.theme} ${f.niveau}`))
  const parContenu = fiches.filter((f) => !parTitre.includes(f) && trouve(`${f.fiche.titre} ${f.parcours} ${f.theme} ${f.niveau} ${texteFiche(f.fiche)}`))
  return [...parTitre, ...parContenu]
}

/**
 * Exercices d'un chapitre à imprimer (onglet Fiches, ticket #2 de la forge) :
 * ceux de tous les parcours de l'élève de ce chapitre, sans fiche de cours,
 * chacun une fois (même exercice et mêmes réglages). Un parcours fait pour
 * l'impression seulement : titre du chapitre, titres que l'élève voit déjà.
 */
export function exercicesDuChapitre(parcours: Parcours[], chapitre: { niveau: string; theme: string }): Parcours | null {
  const cle = cleChapitre(chapitre)
  const duChapitre = parcours.filter((p) => cleChapitre(p) === cle)
  if (!duChapitre.length) return null
  const vus = new Set<string>()
  const etapes = duChapitre.flatMap((p) =>
    p.etapes.flatMap((e) => {
      const empreinte = JSON.stringify([e.uuid, e.nbQuestions, e.sup, e.sup2, e.sup3, e.sup4, ...(e.sup5 === undefined ? [] : [e.sup5])])
      if (vus.has(empreinte)) return []
      vus.add(empreinte)
      return [{ ...e, titreMasque: !titreVisible(p, e) }]
    }),
  )
  const { fiche: _f, paliers: _p, ...base } = duChapitre[0]
  return { ...base, id: `impression-chapitre-${cle}`, titre: chapitre.theme || 'Sans chapitre', titresVisibles: true, etapes }
}
