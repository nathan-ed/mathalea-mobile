<script lang="ts">
  // Onglet S'entraîner : les chapitres de l'année, avec ce qui est déjà réussi
  import type { EtatEntrainement } from '$lib/entrainement/etat.svelte'
  import { objectifsDe, type Chapitre } from '$lib/entrainement/contenu'
  import { nbReussis } from '$lib/entrainement/progression'
  import ChoixRadio from './ChoixRadio.svelte'
  import { elementListe, listeGroupee, titreSection } from './classes'

  let { etat, onouvrir }: { etat: EtatEntrainement; onouvrir: (c: Chapitre) => void } = $props()
  const contenu = $derived(etat.contenu)
  const niveaux = $derived([...new Set(contenu?.chapitres.map((c) => c.niveau) ?? [])])
  // Année choisie ici, sans rapport avec le degré ouvert dans l'Explorer
  const niveau = $derived(niveaux.includes(etat.reglage.niveau ?? '') ? etat.reglage.niveau! : niveaux[0])
  const nom = (n: string) => contenu?.niveaux[n] ?? n
</script>

<div class="flex flex-col gap-3 p-4">
  {#if !contenu}
    <p class="py-8 text-center font-light text-coopmaths-corpus-lightest dark:text-coopmathsdark-corpus-lightest" role="status">
      Chapitres indisponibles dans cette version. Les réponses déjà données restent dans le Suivi.
    </p>
  {:else}
    {#if niveaux.length > 1}
      <h2 class={titreSection}>Année</h2>
      <ChoixRadio nom="annee-entrainement" valeur={niveau} options={niveaux.map((n) => ({ libelle: nom(n), valeur: n }))} onchange={(v) => void etat.regler({ niveau: v })} />
    {/if}
    <h2 class={titreSection}>{niveaux.length > 1 ? 'Chapitres' : nom(niveau)}</h2>
    <ul class={listeGroupee}>
      {#each contenu.chapitres.filter((c) => c.niveau === niveau) as c (c.id)}
        {@const pause = etat.enPause(c).length > 0}
        <li>
          <button type="button" class={elementListe} onclick={() => onouvrir(c)}>
            <span class="flex flex-col gap-1 min-w-0">
              <span class="font-semibold text-coopmaths-struct dark:text-coopmathsdark-struct" style="font-size: 1.0625rem">{c.titre}</span>
              <span class="text-sm font-light text-coopmaths-corpus-lightest dark:text-coopmathsdark-corpus-lightest">
                {nbReussis(c, etat.etats)} savoir-faire réussi{nbReussis(c, etat.etats) > 1 ? 's' : ''} sur {objectifsDe(c).length}{pause ? ' · En pause' : ''}
              </span>
            </span>
            <i aria-hidden="true" class="bx bx-chevron-right text-2xl shrink-0 text-coopmaths-action dark:text-coopmathsdark-action"></i>
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</div>
