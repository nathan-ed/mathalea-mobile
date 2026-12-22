<script lang="ts">
  // Séance d'entraînement relue depuis le Suivi. Le moteur refait la question
  // d'origine ; s'il ne la redonne plus à l'identique, son texte enregistré suffit.
  import { retrouver } from '$lib/entrainement/exercices'
  import { tentativesDe } from '$lib/entrainement/journal'
  import { estNotation, ORIGINES, remarque, RESULTATS } from '$lib/entrainement/libelles'
  import { resultatDe } from '$lib/entrainement/progression'
  import type { SeanceEntrainement } from '$lib/entrainement/types'
  import type { Moteur } from '$lib/moteur'
  import { texteReponses } from '$lib/signalement'
  import BlocQuestion from './BlocQuestion.svelte'
  import { pastille, pastilleIncorrecte, pastilleNeutre } from './classes'
  import EnTete from './EnTete.svelte'
  import TexteFormules from './TexteFormules.svelte'
  import type { RenduFormule } from '$lib/texteRiche'
  import TitreFormules from './TitreFormules.svelte'

  let { seance, moteur, formule, onretour }: { seance: SeanceEntrainement; moteur: Moteur; formule: RenduFormule | null; onretour: () => void } = $props()
  const questions = $derived(seance.questions.filter((q) => tentativesDe(seance, q.id).length))
  let rang = $state(0)
  const q = $derived(questions[rang])
  const premiere = $derived(q && tentativesDe(seance, q.id)[0])
  const suites = $derived(q ? tentativesDe(seance, q.id).slice(1) : [])
  const etatDe = (id: string) => resultatDe(tentativesDe(seance, id)[0])
  const discret = 'text-sm font-light text-coopmaths-corpus-lightest dark:text-coopmathsdark-corpus-lightest'
</script>

<div class="flex flex-col min-h-screen bg-coopmaths-canvas dark:bg-coopmathsdark-canvas">
  <EnTete titre={ORIGINES[seance.mode]} {onretour} />
  <main class="flex-1 px-4 pt-2 zone-sure-bas">
    <p class={discret}>{seance.titre} · {new Date(seance.debut).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })}</p>
    {#if questions.length > 1}
      <ul class="flex flex-row flex-wrap gap-2 pt-3" aria-label="Questions de cette séance">
        {#each questions as x, i (x.id)}
          {@const r = etatDe(x.id)}
          <li>
            <button
              type="button"
              aria-pressed={i === rang}
              aria-label="Question {i + 1} : {RESULTATS[r]}"
              class="{r === 'reussi' ? pastille : r === 'echec' ? pastilleIncorrecte : pastilleNeutre} gap-0.5"
              style="min-height: 32px; min-width: 40px; outline: {i === rang ? '2px solid currentColor' : 'none'}; outline-offset: 2px"
              onclick={() => (rang = i)}
            >
              {i + 1}<i aria-hidden="true" class="bx {r === 'reussi' ? 'bx-check' : r === 'echec' ? 'bx-x' : 'bx-minus'}"></i>
            </button>
          </li>
        {/each}
      </ul>
    {/if}
    {#if q && premiere}
      {#key q.id}
        <h2 class="pt-4 font-bold text-coopmaths-struct dark:text-coopmathsdark-struct"><TitreFormules texte={q.libelles.savoir} {formule} /></h2>
        <p class="{discret} pb-3">{RESULTATS[resultatDe(premiere)]}{#each suites as t (t.id)}{' · puis '}{resultatDe(t) === 'reussi' ? 'réussi avec aide' : RESULTATS[resultatDe(t)].toLowerCase()}{/each}</p>
        {#if remarque(premiere)}<p class="pb-3">{remarque(premiere)}</p>{/if}
        {#await retrouver(moteur, q)}
          <p class={discret} role="status" aria-busy="true">Préparation de la question…</p>
        {:then e}
          {#if e}
            <BlocQuestion
              {moteur}
              exercice={e}
              question={q.indice}
              avecContexte
              lectureSeule
              notation={estNotation(premiere)}
              essai={premiere.statut === 'repondue' ? { etape: 0, question: q.indice, juste: premiere.points >= premiere.total, points: premiere.points, total: premiere.total, reponses: premiere.reponses, le: premiere.le } : undefined}
              brouillon={undefined}
              onverifiee={() => {}}
              onbrouillon={() => {}}
            />
          {:else}
            <p class="pb-3"><TexteFormules {moteur} texte={q.enonce} /></p>
            {#if premiere.statut === 'repondue'}
              <p class="pb-3">Réponse donnée : <TexteFormules {moteur} texte={`$${texteReponses(premiere.reponses)}$`} /></p>
              <p class="pb-3">Correction : <TexteFormules {moteur} texte={q.correction} /></p>
            {/if}
          {/if}
        {/await}
      {/key}
    {/if}
  </main>
</div>
