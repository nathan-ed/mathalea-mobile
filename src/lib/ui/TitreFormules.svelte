<script lang="ts">
  // Intitulé d'un savoir-faire ou d'un exercice : formules composées par KaTeX
  // dès que le moteur est là, en texte simple avant
  import { enFormules } from '$lib/entrainement/formules'
  import { titreRiche, type RenduFormule } from '$lib/texteRiche'
  let { texte, formule }: { texte: string; formule: RenduFormule | null } = $props()
  const riche = $derived(enFormules(texte))
</script>

{#if formule && riche.includes('$')}<span class="sr-only">{texte}</span><span aria-hidden="true">{@html titreRiche(riche, formule)}</span>{:else}{texte}{/if}
