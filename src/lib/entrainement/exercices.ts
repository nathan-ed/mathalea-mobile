// Exercices natifs : préparation par le moteur, relecture d'un ancien tirage et
// petites erreurs reconnues. Un échec technique ne produit jamais de tentative.
import type { ExercicePrepare, Moteur, ParamsExercice, ResultatVerification } from '../moteur'
import type { Contenu } from './contenu'
import { reconnaitre } from './genere/erreurs'
import { facteurUn } from './genere/naviguer'
import { index, type Noeud, type Reglages } from './genere/orienter'
import { identifiant } from './journal'
import type { Reponse } from './journal'
import type { QuestionPresentee } from './types'

/** L'exercice ne se prépare pas dans ce moteur : on en choisit un autre */
export class ExerciceIndisponible extends Error {}

/** Champs de réponse de la question affichée : une seule à l'écran, toujours le même numéro */
export const NUMERO = 0
const NUMERO_BANC = 900
const ESSAIS_MAX = 20

export const parametres = (x: { uuid: string; ref: string; reglages: Reglages; nbQuestions: number }, graine: string): ParamsExercice => ({ uuid: x.uuid, id: x.ref, nbQuestions: x.nbQuestions, ...x.reglages, alea: graine })

/**
 * Texte d'un énoncé ou d'une correction (DOMParser : rien n'est chargé ni
 * exécuté), formules gardées entre $. Résolution par étapes : l'équation de
 * départ n'est que dans un attribut de l'élément.
 */
export function texteHtml(html: string): string {
  const corps = new DOMParser().parseFromString(html.replace(/<br\s*\/?>|<\/(?:div|p|li)>/gi, ' $&'), 'text/html').body
  for (const x of corps.querySelectorAll('[initial]')) x.textContent = `$${x.getAttribute('initial')}$`
  return (corps.textContent ?? '').replace(/\s+/g, ' ').trim()
}
const enonceDe = (e: ExercicePrepare, i: number) => texteHtml(`${e.questions[i].contexte} ${e.questions[i].enonce}`)

export interface Tirage {
  exercice: ExercicePrepare
  graine: string
}

/** Tirage jamais vu par l'élève, sans facteur 1. À défaut de tirage neuf, le dernier essayé. */
export async function tirer(moteur: Moteur, n: Noeud, nbQuestions: number, dejaVus: ReadonlySet<string>): Promise<Tirage> {
  let dernier: Tirage | null = null
  for (let k = 0; k < ESSAIS_MAX; k++) {
    const graine = identifiant().slice(0, 6)
    let exercice: ExercicePrepare
    try {
      exercice = await moteur.preparerExercice(parametres({ ...n, nbQuestions }, graine), NUMERO)
    } catch (e) {
      throw new ExerciceIndisponible(`${n.id} : ${(e as Error).message}`)
    }
    if (exercice.horsMoteur || exercice.questions.length < nbQuestions || exercice.questions.some((q) => !q.interactive)) throw new ExerciceIndisponible(n.id)
    if (exercice.questions.some((q) => facteurUn(q.enonce))) continue
    dernier = { exercice, graine: exercice.graine }
    if (!exercice.questions.some((_, i) => dejaVus.has(enonceDe(exercice, i)))) return dernier
  }
  if (!dernier) throw new ExerciceIndisponible(`${n.id} : aucun tirage convenable`)
  return dernier
}

/** De quoi enregistrer les questions d'un tirage, sans l'objet interne du moteur */
export function questionsDuTirage(t: Tirage, n: Noeud, nbQuestions: number, raison: string, contenu: Contenu, versionMoteur: string, le = new Date()): QuestionPresentee[] {
  const tirage = identifiant()
  return Array.from({ length: nbQuestions }, (_, indice) => ({
    id: `${tirage}-${indice}`,
    tirage,
    contenu: contenu.version,
    moteur: versionMoteur,
    noeud: n.id,
    ...(n.revision ? { revision: n.revision } : {}),
    savoir: n.savoir,
    necessaires: n.nbQuestions,
    uuid: n.uuid,
    ref: n.ref,
    reglages: { ...n.reglages },
    nbQuestions,
    graine: t.graine,
    indice,
    raison,
    libelles: { savoir: index(contenu.graphe).savoirs.get(n.savoir)?.titre ?? n.savoir, noeud: n.titre },
    enonce: enonceDe(t.exercice, indice),
    correction: texteHtml(t.exercice.questions[indice].correction),
    le: le.toISOString(),
  }))
}

/** Le même tirage, d'après ce qui a été enregistré ; null si le moteur ne redonne pas le même énoncé */
export async function retrouver(moteur: Moteur, q: QuestionPresentee): Promise<ExercicePrepare | null> {
  try {
    const e = await moteur.preparerExercice(parametres(q, q.graine), NUMERO)
    return e.questions[q.indice]?.interactive && enonceDe(e, q.indice) === q.enonce ? e : null
  } catch (e) {
    console.warn('Ancien tirage indisponible', q.noeud, e)
    return null
  }
}

/** Comparateur d'ensembles de solutions : un champ simple, pour les réponses écrites ligne à ligne */
const COMPARATEUR = '3075e/unitaires'
type Correction = { formatInteractif?: string; valeur?: { reponse?: { value?: unknown } } }

/** Défauts reconnus dans une réponse fausse (notation, signe), ou null : le vérificateur de MathALÉA tranche */
async function analyser(moteur: Moteur, contenu: Contenu, q: QuestionPresentee, e: ExercicePrepare, reponses: Record<string, string>): Promise<string[] | null> {
  const corrections = (x: ExercicePrepare) => (x.interne as { autoCorrection?: Correction[] }).autoCorrection ?? []
  const brute = Object.values(reponses)[0]
  const c = corrections(e)[q.indice]
  // QCM, plusieurs champs… : pas de réponse unique à réparer
  if (!brute || Object.keys(reponses).length !== 1 || c?.valeur?.reponse?.value === undefined) return null
  const lignes: unknown = brute.startsWith('["') ? JSON.parse(brute) : [brute]
  const derniere = Array.isArray(lignes) ? lignes.at(-1) : null
  if (typeof derniere !== 'string') return null
  const solveur = c.formatInteractif === 'mathalea-solveur'
  const attendu = String(([] as unknown[]).concat(c.valeur.reponse.value)[0])
  const ensemble = /^\\(left)?\\\{/.test(attendu)
  const comparateur = index(contenu.graphe).noeuds.get(COMPARATEUR)
  if (solveur && (!ensemble || !comparateur)) return null
  const banc = document.createElement('div')
  banc.style.cssText = 'position:absolute;left:-9999px;top:0;width:600px'
  banc.setAttribute('aria-hidden', 'true')
  banc.inert = true
  document.body.append(banc)
  const estJuste = async (texte: string) => {
    const t = await moteur.preparerExercice(solveur ? parametres(comparateur!, 'a1') : parametres(q, q.graine), NUMERO_BANC)
    const k = solveur ? 0 : q.indice
    if (solveur) corrections(t)[0].valeur!.reponse!.value = attendu
    banc.innerHTML = t.questions[k].enonce
    await moteur.afficher(banc)
    const champ = [...banc.querySelectorAll<HTMLElement & { value: string }>('math-field')].at(-1)
    if (!champ) return false
    champ.value = texte
    return moteur.verifier(t, k).juste
  }
  try {
    const signeMethode = index(contenu.graphe).savoirs.get(q.savoir)?.signeMethode
    return await reconnaitre(derniere, { ensemble, signe: !signeMethode }, estJuste)
  } finally {
    banc.remove()
  }
}

/**
 * Réponse à enregistrer. Seule la notation manque : elle compte comme juste.
 * L'analyse n'est qu'une aide : si elle échoue, le résultat du moteur reste.
 */
export async function evaluer(moteur: Moteur, contenu: Contenu, q: QuestionPresentee, e: ExercicePrepare, r: ResultatVerification): Promise<Reponse> {
  const cles = r.points === 0 && !r.juste ? await analyser(moteur, contenu, q, e, r.reponses).catch((x) => (console.warn('Analyse de la réponse', x), null)) : null
  const notation = !!cles?.length && cles.every((c) => c.startsWith('notation:'))
  return {
    points: notation ? r.total : r.points,
    total: r.total,
    reponses: r.reponses,
    ...(Object.values(r.reponses).some((v) => v.startsWith('[')) ? { detaillee: true } : {}),
    observations: (cles ?? []).map((cle) => ({ cle, reussi: false })),
  }
}
