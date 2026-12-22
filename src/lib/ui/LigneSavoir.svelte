<script lang="ts">
  // Un savoir-faire dans une liste : son état en toutes lettres, jamais un pourcentage
  import { resume, type EtatSavoir } from '$lib/entrainement/progression'
  import type { RenduFormule } from '$lib/texteRiche'
  import { elementListe } from './classes'
  import TitreFormules from './TitreFormules.svelte'
  let { titre, formule, etat, texte, onclick }: { titre: string; formule: RenduFormule | null; etat: EtatSavoir | undefined; texte?: string; onclick: () => void } = $props()
  const r = $derived(resume(etat))
  const ICONES = { reussi: 'bx-check-circle', 'a-revoir': 'bx-revision', aide: 'bx-help-circle', partiel: 'bx-circle', 'a-decouvrir': 'bx-circle' }
</script>

<button type="button" class={elementListe} {onclick}>
  <span class="flex flex-row items-center gap-3 min-w-0">
    <i
      aria-hidden="true"
      class="bx {ICONES[r.etat]} text-2xl shrink-0 {r.etat === 'a-decouvrir' || r.etat === 'partiel'
        ? 'text-coopmaths-corpus-lightest dark:text-coopmathsdark-corpus-lightest'
        : 'text-coopmaths-struct dark:text-coopmathsdark-struct'}"
    ></i>
    <span class="flex flex-col min-w-0">
      <span class="text-coopmaths-corpus dark:text-coopmathsdark-corpus"><TitreFormules texte={titre} formule={formule} /></span>
      <span class="text-sm font-light text-coopmaths-corpus-lightest dark:text-coopmathsdark-corpus-lightest">{texte ?? r.texte}</span>
    </span>
  </span>
  <i aria-hidden="true" class="bx bx-chevron-right text-2xl shrink-0 text-coopmaths-action dark:text-coopmathsdark-action"></i>
</button>
