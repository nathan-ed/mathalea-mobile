<script lang="ts">
  // Bilan d'un diagnostic court : ce qui a été observé, rien de plus. Pas de
  // pourcentage ; une cause pas encore située reste « à préciser ».
  import type { EtatEntrainement } from '$lib/entrainement/etat.svelte'
  import { LIBELLES } from '$lib/entrainement/genere/erreurs'
  import { boutonAction, boutonInverse, listeGroupee, titreSection } from './classes'
  import EnTete from './EnTete.svelte'
  import TitreFormules from './TitreFormules.svelte'

  let { etat, onretour, onentrainer }: { etat: EtatEntrainement; onretour: () => void; onentrainer: (savoir: string) => void } = $props()
  const s = $derived(etat.seance)
  const b = $derived(etat.bilan)
  const discret = 'text-sm font-light text-coopmaths-corpus-lightest dark:text-coopmathsdark-corpus-lightest'
  const vide = $derived(!!b && !b.reussis.length && !b.aRevoir.length && !b.aPreciser.length)
</script>

{#snippet groupe(titre: string, icone: string, liste: { savoir: string; detail?: string }[])}
  {#if liste.length}
    <section>
      <h2 class={titreSection}>{titre}</h2>
      <ul class={listeGroupee}>
        {#each liste as x (x.savoir)}
          <li class="flex flex-row items-center gap-3 py-3">
            <i aria-hidden="true" class="bx {icone} text-2xl shrink-0 text-coopmaths-struct dark:text-coopmathsdark-struct"></i>
            <span class="flex flex-col min-w-0">
              <span class="text-coopmaths-corpus dark:text-coopmathsdark-corpus"><TitreFormules texte={etat.titreSavoir(x.savoir)} formule={etat.formule} /></span>
              {#if x.detail}<span class={discret}><TitreFormules texte={x.detail} formule={etat.formule} /></span>{/if}
            </span>
          </li>
        {/each}
      </ul>
    </section>
  {/if}
{/snippet}

<div class="flex flex-col min-h-screen bg-coopmaths-canvas dark:bg-coopmathsdark-canvas">
  <EnTete titre="Bilan" {onretour} />
  <main class="flex-1 flex flex-col gap-3 p-4 zone-sure-bas">
    {#if s && b}
      <p class={discret}>{s.titre}</p>
      {#if vide}<p>Aucune réponse à analyser. Les questions passées restent à découvrir.</p>{/if}
      {@render groupe('Réussi', 'bx-check-circle', b.reussis.map((savoir) => ({ savoir })))}
      {@render groupe('À revoir', 'bx-revision', b.aRevoir.map((savoir) => ({ savoir })))}
      {@render groupe(
        'À préciser',
        'bx-help-circle',
        b.aPreciser.map((x) => ({ savoir: x.savoir, detail: x.verifier.length ? `À vérifier la prochaine fois : ${x.verifier.map((v) => etat.titreSavoir(v)).join(', ')}` : 'D’autres questions le diront la prochaine fois' })),
      )}
      {#if b.signes || b.notations.length}
        <section>
          <h2 class={titreSection}>À surveiller</h2>
          <ul class="flex flex-col gap-1">
            {#if b.signes}<li>Les erreurs de signe</li>{/if}
            {#each b.notations as n (n)}<li>L’écriture : {LIBELLES[n]}</li>{/each}
          </ul>
        </section>
      {/if}
      <div class="flex flex-col gap-3 pt-3">
        {#if b.proposition}
          {@const p = b.proposition}
          <button type="button" class="{boutonAction} w-full" style="min-height: 44px" onclick={() => onentrainer(p)}><span>S’entraîner : <TitreFormules texte={etat.titreSavoir(p)} formule={etat.formule} /></span></button>
        {/if}
        <button type="button" class="{b.proposition ? boutonInverse : boutonAction} w-full" style="min-height: 44px" onclick={onretour}>Revenir au chapitre</button>
      </div>
    {/if}
  </main>
</div>
