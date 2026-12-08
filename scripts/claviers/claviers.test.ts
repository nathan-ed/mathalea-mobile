/**
 * Contrôle des claviers : chaque réponse attendue peut-elle être tapée au
 * clavier virtuel de MathALÉA affiché pour son champ ? Lancé par
 * scripts/verifier-claviers.sh dans le clone du moteur (MathALÉA au commit
 * moteur/COMMIT), jamais dans le dépôt de l'app.
 * Entrée : FICHIERS (chemins séparés par « : », fichiers de parcours ou
 * questionsCan.json), GRAINES. Sortie : RAPPORT (JSON).
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { basename } from 'node:path'
import { it, vi } from 'vitest'
import { keyboardBlocks } from '../src/components/keyboard/layouts/keysBlocks'
import { buildDataKeyboardFromStyle } from '../src/lib/interactif/claviers/keyboard'
import { fonctionComparaison } from '../src/lib/interactif/comparisonFunctions'
import { alphanumericLayouts } from '../src/components/keyboard/layouts/alphanumericRows'
import { keys } from '../src/components/keyboard/lib/keycaps'
import { toucheDepuisCle } from '../src/components/keyboard/lib/touchesPersonnalisees'
import {
  mathaleaHandleExerciceSimple,
  mathaleaHandleParamOfOneExercice,
  mathaleaLoadExerciceFromUuid,
} from '../src/lib/mathalea'
import { referentielLocale } from '../src/lib/stores/languagesStore'
import seedrandom from 'seedrandom'

vi.mock('../src/lib/renderScratch', () => ({ renderScratch: vi.fn() }))
vi.mock('../src/lib/components/version', () => ({ checkForServerUpdate: vi.fn() }))

const CAN = import.meta.glob('../src/exercices/can/**/*.ts')
const GRAINES = Number(process.env.GRAINES ?? 10)

// Atomes d'une chaîne LaTeX : commandes, lettres, chiffres, symboles
function atomes(s: string): string[] {
  const t = s
    .replace(/\\(dfrac|tfrac)/g, '\\frac')
    .replace(/\{,\}/g, ',')
    .replace(/\\(,|;|:|!| )|~/g, '')
    .replace(/\\(left|right|displaystyle)/g, '')
    .replace(/#[@?0-9]/g, '')
    .replace(/\\(text|mathrm|textrm|operatorname)\{([^}]*)\}/g, '$2')
  // Habillage des unités (\operatorname{\mathrm{cm}} comme \operatorname{ cm})
  return (t.match(/\\[a-zA-Z]+|\\.|[^\s{}]/g) ?? []).filter((a) => !['\\operatorname', '\\mathrm', '\\text', '\\textrm'].includes(a))
}
// Jamais bloquants : parenthèses (la touche en insère une paire), point
// décimal (réponse numérique écrite 2.5, la virgule est acceptée)
const NEUTRES = new Set(['(', ')', '[', ']', '.'])

function touches(clavier: string | null, perso: string | null) {
  const blocs = clavier === null ? ['numbers', 'fullOperations', 'variables'] : clavier.split(' ').filter(Boolean)
  const dispo = new Set<string>()
  const ajoute = (k: { display?: string; insert?: string }) => atomes(k.insert ?? k.display ?? '').forEach((a) => dispo.add(a))
  for (const b of blocs) {
    if (b === 'alphanumeric') {
      for (const n of Object.values(alphanumericLayouts).flat(2)) ajoute((keys as Record<string, object>)[String(n)] ?? { display: String(n) })
      continue
    }
    const bloc = (keyboardBlocks as Record<string, { keycaps: { inline: unknown[] } }>)[b]
    // Mode en ligne : celui du téléphone
    for (const n of bloc?.keycaps.inline ?? []) ajoute((keys as Record<string, object>)[String(n)] ?? { display: String(n) })
  }
  if (perso) {
    try { (JSON.parse(perso) as string[] | string[][]).flat().forEach((c) => ajoute(toucheDepuisCle(c))) } catch { /* illisible : aucune */ }
  }
  // Une barre de fraction se tape avec la touche fraction
  if (dispo.has('\\frac')) dispo.add('/')
  // « \ » (privé de) : les corrections acceptent \backslash comme \setminus
  if (dispo.has('\\backslash')) dispo.add('\\setminus')
  return dispo
}

// Fraction de deux entiers à écriture décimale finie : on peut taper le décimal
const decimalFini = (f: string) => {
  const m = /^-?\\[dt]?frac\{(\d+)\}\{(\d+)\}$/.exec(f.replace(/\s/g, ''))
  if (!m) return false
  let d = Number(m[2]) / gcd(Number(m[1]), Number(m[2]))
  for (const p of [2, 5]) while (d % p === 0) d /= p
  return d === 1
}
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a)

function valeurs(v: unknown): string[] {
  if (v == null) return []
  if (Array.isArray(v)) return v.flatMap(valeurs)
  if (typeof v === 'object') return 'value' in (v as object) ? valeurs((v as { value: unknown }).value) : []
  // Nombre : jamais d'écriture 4.07e-5 de JavaScript
  if (typeof v === 'number') return [v.toLocaleString('en', { useGrouping: false, maximumSignificantDigits: 21 })]
  if (typeof v === 'function') return []
  // 2e4 : écriture scientifique, tapée 2\times10^{4}
  return [String(v).replace(/^(-?[\d.,]+)e([-+]?\d+)$/, '$1\\times10^{$2}')]
}

type Etape = { uuid?: string; source?: string; params: Record<string, unknown>; ou: string; langue: 'fr-FR' | 'fr-CH' }

function etapes(fichier: string): Etape[] {
  const d = JSON.parse(readFileSync(fichier, 'utf8'))
  const nom = basename(fichier)
  const langue = /\/CH\/|\bch-|prequalifiant|evacom/i.test(fichier) ? 'fr-CH' : 'fr-FR'
  if (!d.format) {
    // questionsCan.json : une question par source de MathALÉA
    const vues = new Map<string, Etape>()
    for (const [sujet, qs] of Object.entries(d as Record<string, { source: string; n: number }[]>))
      for (const q of qs) if (!vues.has(q.source)) vues.set(q.source, { source: q.source, params: {}, ou: `Tester son niveau › ${sujet} › Q${q.n}`, langue: 'fr-FR' })
    return [...vues.values()]
  }
  const res: Etape[] = []
  const parcoursDe = (o: unknown): unknown[] =>
    o && typeof o === 'object'
      ? Array.isArray(o) ? o.flatMap(parcoursDe) : 'etapes' in o ? [o] : Object.values(o).flatMap(parcoursDe)
      : []
  for (const p of parcoursDe(d) as { titre: string; etapes: Record<string, unknown>[]; paliers?: { titre: string; nb: number }[] }[]) {
    let k = 0, fin = p.paliers?.[0]?.nb ?? Infinity
    p.etapes.forEach((e, i) => {
      while (p.paliers && i >= fin && k < p.paliers.length - 1) fin += p.paliers[++k].nb
      const ceinture = p.paliers?.[k]?.titre
      if (typeof e.uuid === 'string')
        res.push({ uuid: e.uuid, params: e, ou: `${nom} › ${p.titre}${ceinture ? ` › ${ceinture}` : ''} › ${e.id ?? e.uuid}${e.titre ? ` (${e.titre})` : ''}`, langue })
    })
  }
  return res
}

it('claviers', { timeout: 7_200_000 }, async () => {
  window.notify = vi.fn()
  window.notifyLocal = vi.fn()
  const toutes = (process.env.FICHIERS ?? '').split(':').filter(Boolean).flatMap(etapes)
  // Même exercice, mêmes réglages : contrôlé une fois
  const uniques = new Map<string, Etape & { ous: string[] }>()
  for (const e of toutes) {
    const { titre, objectifs, id, ...reglages } = e.params as Record<string, unknown>
    const cle = JSON.stringify([e.uuid ?? e.source, reglages, e.langue])
    const u = uniques.get(cle)
    if (u) u.ous.push(e.ou)
    else uniques.set(cle, { ...e, ous: [e.ou] })
  }
  const problemes: unknown[] = []
  const erreurs: unknown[] = []
  let champs = 0
  for (const e of uniques.values()) {
    referentielLocale.set(e.langue)
    const manque = new Map<string, string>()
    for (let g = 1; g <= GRAINES; g++) {
      document.body.innerHTML = ''
      let ex: any
      try {
        if (e.source) {
          ex = new ((await CAN[`../src/exercices/${e.source}.ts`]()) as any).default()
          ex.nbQuestions = 1
          seedrandom(`${e.source}-${g}`, { global: true })
          ex.seed = `${e.source}-${g}`
        } else {
          ex = await mathaleaLoadExerciceFromUuid(e.uuid!)
          mathaleaHandleParamOfOneExercice(ex, { ...e.params, alea: `claviers-${g}`, interactif: '1' } as any)
        }
        ex.interactif = true
        ex.numeroExercice = 0
        if (ex.typeExercice === 'simple') mathaleaHandleExerciceSimple(ex, true, 0)
        else {
          seedrandom(String(ex.seed), { global: true })
          ex.nouvelleVersionWrapper ? ex.nouvelleVersionWrapper(0) : ex.nouvelleVersion()
        }
      } catch (err) {
        erreurs.push({ ou: e.ous[0], erreur: String((err as Error).message).slice(0, 120) })
        break
      }
      /**
       * Une réponse attendue `v` se tape-t-elle avec le clavier `clavier`
       * (blocs séparés par des espaces) et les touches propres `perso` ?
       * `donnees` : atomes fournis par le champ lui-même (« Ajouter » d'une
       * liste sépare les éléments, « ∅ aucune » donne l'ensemble vide).
       * `predefinies` : valeurs que les boutons de réponse prédéfinie de la
       * question écrivent dans le champ (« Pas factorisable »).
       */
      const controle = (v: unknown, clavier: string | null, perso: string | null, champ: string, donnees: string[] = [], predefinies: string[] = []) => {
        // Intervalle accepté (estDansIntervalle) : on tape un nombre
        if ((v as { options?: { estDansIntervalle?: boolean } })?.options?.estDansIntervalle) { champs++; return }
        if (String(JSON.stringify(v ?? {})).includes('"estDansIntervalle":true')) { champs++; return }
        const formes = valeurs(v).filter((f) => f !== '')
        if (!formes.length) return
        champs++
        // Comparaison de l'exercice : une autre écriture ne compte que si
        // elle l'accepte
        const accepte = (saisie: string, attendu: string) => {
          const o = v as { compare?: (s: string, a: string, opt?: unknown) => { isOk?: boolean }; options?: unknown }
          try { return Boolean((o?.compare ?? fonctionComparaison)(saisie, attendu, o?.options ?? {})?.isOk) } catch { return false }
        }
        // Bouton de réponse prédéfinie : il écrit la réponse dans le champ
        if (predefinies.some((p) => formes.some((f) => p === f || accepte(p, f)))) return
        // Puissance d'un entier (2^{2}\times5) : la forme développée
        // 2\times2\times5 se tape sans touche ^
        for (const f of [...formes]) {
          const d = f.replace(/(\d+)\^\{?(\d+)\}?/g, (m, b, n) => (Number(n) <= 12 ? Array(Number(n)).fill(b).join('\\times ') : m))
          if (d !== f && accepte(d, f)) formes.push(d)
        }
        const dispo = touches(clavier, perso)
        for (const a of donnees) dispo.add(a)
        // Une seule forme acceptée saisissable suffit
        if (formes.some((f) => decimalFini(f) && dispo.has(','))) return
        const sansCasse = JSON.stringify((v as { options?: unknown })?.options ?? {}).includes('SansCasse":true')
        const tapable = (a: string) => dispo.has(a) || (sansCasse && (dispo.has(a.toLowerCase()) || dispo.has(a.toUpperCase())))
        const manques = formes.map((f) => atomes(f).filter((a) => !NEUTRES.has(a) && !tapable(a)))
        const pire = manques.reduce((p, c) => (c.length < p.length ? c : p))
        for (const a of pire) if (!manque.has(a)) manque.set(a, `${formes[0]} (${champ}, clavier « ${clavier ?? 'par défaut'} »${perso ? ` et touches ${perso}` : ''})`)
      }
      // Réponses attendues de l'élément d'index i : directes, ou rangées dans
      // les `elements` d'un couteau suisse (index des parties décalés)
      const valeurDe = (ac: any): Record<string, unknown> => ac?.reponse?.valeur ?? ac?.valeur ?? {}
      const reponsesDe = (i: number): Record<string, unknown> => {
        const direct = ex.autoCorrection?.[i]
        if (direct != null && !Array.isArray(direct.elements)) return valeurDe(direct)
        for (const ac of ex.autoCorrection ?? []) {
          const el = (ac?.elements ?? []).find((x: { questionIndex?: number }) => x?.questionIndex === i)
          if (el != null) return valeurDe(el.autoCorrection)
        }
        return {}
      }
      ;(ex.listeQuestions ?? []).forEach((html: string, i: number) => {
        // Champ simple de la question : son id est champTexteEx0Q<i>
        const id = `champTexteEx0Q${i}`
        const tag = (html.match(/<(math-field|mathalea-mathfield)[^>]*>/g) ?? []).find((t) =>
          new RegExp(`(mathfield-id|id)="${id}"`).test(t),
        )
        if (tag) {
          const clavier = /data-keyboard="([^"]*)"/.exec(tag)?.[1] ?? (tag.startsWith('<mathalea') ? '' : null)
          const perso = /data-keys="([^"]*)"/.exec(tag)?.[1]?.replaceAll('&quot;', '"') ?? null
          const predefinies: string[] = []
          const boutons = document.createElement('template')
          boutons.innerHTML = html
          boutons.content.querySelectorAll('[action="bouton-reponse-predefinie"]').forEach((b) => {
            try {
              const p = JSON.parse(b.getAttribute('payload') ?? '') as { indiceQuestion?: number; valeur?: string }
              if (p.indiceQuestion === i && typeof p.valeur === 'string') predefinies.push(p.valeur)
            } catch { /* bouton illisible : ignoré */ }
          })
          for (const [k, v] of Object.entries(reponsesDe(i))) {
            if (k !== 'reponse' && !/^champ\d+$/.test(k)) continue
            controle(v, clavier, perso, 'champ', [], predefinies)
          }
        }
        // Éléments de la question (multi-champs, tableaux), lus sans être montés
        const modele = document.createElement('template')
        modele.innerHTML = html
        // Multi-champs (sous-questions, couteau suisse) : un clavier par champ,
        // listes à « Ajouter » comprises
        modele.content.querySelectorAll('multi-mathfield').forEach((mm) => {
          const q = Number(/Q(\d+)$/.exec(mm.id)?.[1] ?? i)
          let options: Record<string, { keyboard?: string; dataKeys?: unknown; choices?: unknown[]; qcm?: unknown[]; liste?: { aucune?: string } }> = {}
          try { options = JSON.parse(decodeURIComponent(mm.getAttribute('data-options') ?? '%7B%7D')) } catch { return }
          const reps = reponsesDe(q)
          for (const [nom, o] of Object.entries(options)) {
            if ((o.choices?.length ?? 0) > 0 || (o.qcm?.length ?? 0) > 0) continue
            const clavier = buildDataKeyboardFromStyle(o.keyboard ?? '').join(' ')
            const perso = o.dataKeys != null && (o.dataKeys as unknown[]).length > 0 ? JSON.stringify(o.dataKeys) : null
            const donnees = o.liste ? [';', ...(o.liste.aucune !== undefined ? ['\\emptyset'] : [])] : []
            controle(reps[nom], clavier, perso, o.liste ? `liste ${nom}` : `champ ${nom}`, donnees)
          }
        })
        // Tableaux de signes et de variations : cases de valeur (antécédents,
        // valeurs, limites, extremums), avec le clavier de la case, sinon
        // celui du tableau, sinon le clavier de base
        modele.content.querySelectorAll('tableau-signes-variations').forEach((t) => {
          const q = Number(/Q(\d+)$/.exec(t.id)?.[1] ?? i)
          type Case = { clavier?: string }
          let config: { clavier?: string; colonnesEditables?: boolean; colonnes: Case[]; lignes: { type: string; valeurs?: Case[] }[] }
          try { config = JSON.parse(t.getAttribute('config') ?? '') } catch { return }
          let attendu: Record<string, string> = {}
          const brut = (reponsesDe(q).reponse as { value?: unknown } | undefined)?.value
          try { attendu = typeof brut === 'string' ? JSON.parse(brut) : {} } catch { return }
          const n = Number(attendu.nbColonnes ?? config.colonnes.length)
          // Clavier de la case j sur n : même position sans colonnes ajoutées,
          // sinon seules la première et la dernière case existaient au départ
          const clavierDe = (cases: Case[] | undefined, j: number) => {
            const depart = cases == null ? undefined : !config.colonnesEditables ? cases[j] : j === 0 ? cases[0] : j === n - 1 ? cases[cases.length - 1] : undefined
            return buildDataKeyboardFromStyle(depart?.clavier ?? config.clavier ?? '').join(' ')
          }
          for (const [cle, v] of Object.entries(attendu)) {
            const m = /^L(\d+)C(\d+)(R?)$/.exec(cle)
            if (!m || v === '') continue
            const [l, j] = [Number(m[1]), Number(m[2])]
            if (l === 0) { controle(v, clavierDe(config.colonnes, j), null, `tableau, valeur de x ${j + 1}`); continue }
            const ligne = config.lignes[l - 1]
            if (ligne == null || ligne.type === 'signe') continue
            // Ligne de variations : les cases après les n valeurs sont les flèches
            if (ligne.type === 'variation' && j >= n) continue
            controle(v, clavierDe(ligne.valeurs, j), null, `tableau, ligne ${l + 1}, case ${j + 1}`)
          }
        })
      })
    }
    if (manque.size) problemes.push({ exercice: e.uuid ?? e.source, ou: e.ous, touches: [...manque.keys()], exemple: [...manque.values()][0] })
  }
  writeFileSync(process.env.RAPPORT ?? 'rapport-claviers.json', JSON.stringify({ exercices: uniques.size, champs, problemes, erreurs }, null, 1))
})
