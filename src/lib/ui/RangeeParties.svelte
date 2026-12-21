<script lang="ts">
  // Une ceinture en plusieurs parties, comprise d'un coup d'œil (Nathan, 21
  // décembre 2026) : une case par partie, reliée par un fil au morceau de
  // ceinture qu'elle remplit juste en dessous. Même image sur la page du
  // parcours et au bilan.
  import type { EtatPalier } from '$lib/objectifs'

  let {
    parties,
    couleur,
    ouvert,
    questions,
    enCours = null,
    nouvelle = -1,
    barrettes = 0,
    actif = true,
    refaire = true,
    onchoisir,
  }: {
    parties: EtatPalier['parties']
    couleur: string | null // ceinture : sa couleur ; palier numéroté : bleu du site
    ouvert: boolean
    questions: (etapes: number[]) => number
    enCours?: number[] | null // exercices de la tentative en cours
    nouvelle?: number // partie que la séance vient de faire réussir : son morceau se remplit
    barrettes?: number
    actif?: boolean // cases à toucher (jamais pendant le choix d'une session)
    refaire?: boolean // une partie réussie se refait en touchant sa case
    onchoisir: (j: number) => void
  } = $props()

  const claire = $derived(couleur?.toLowerCase() === '#ffffff')
  const nom = (j: number) => parties[j].titre.trim() || `Partie ${j + 1}`
  const etat = (j: number) => {
    const x = parties[j]
    const n = questions(x.etapes)
    if (!ouvert) return { icone: 'bx-lock-alt', texte: `${n} question${n > 1 ? 's' : ''}`, classe: 'fermee', dit: 'fermée' }
    if (enCours?.join() === x.etapes.join()) return { icone: 'bx-play-circle', texte: 'En cours', classe: '', dit: 'en cours, continuer' }
    if (x.reussie) return { icone: 'bx-check', texte: 'Réussi', classe: 'reussie', dit: refaire ? 'réussi, refaire' : 'réussi' }
    if (x.aRevoir) return { icone: 'bx-revision', texte: 'À refaire', classe: '', dit: 'à refaire' }
    return { icone: 'bx-play-circle', texte: `${n} question${n > 1 ? 's' : ''}`, classe: '', dit: `${n} question${n > 1 ? 's' : ''}, commencer` }
  }
</script>

<div class="rangee" style="--n: {parties.length}; --c: {couleur ?? 'var(--app-struct)'}; --bord: {!couleur ? 'var(--app-struct)' : claire ? 'var(--app-discret)' : couleur}" role="group" aria-label="Parties, dans l’ordre voulu">
  {#each parties as x, j (j)}
    {@const e = etat(j)}
    <button type="button" class="case {e.classe} {parties.length > 3 ? 'etroite' : ''} {j === nouvelle ? 'nouvelle' : ''}" disabled={!ouvert || !actif || (x.reussie && !refaire)} aria-label="{nom(j)} : {e.dit}" onclick={() => onchoisir(j)}>
      <i aria-hidden="true" class="bx {e.icone}"></i>
      <span class="nom">{nom(j)}</span>
      <span class="etat">{e.texte}</span>
    </button>
  {/each}
  {#each parties as x, j (j)}<span aria-hidden="true" class="fil {x.reussie ? 'plein' : ''}"></span>{/each}
  {#each parties as x, j (j)}
    <span aria-hidden="true" class="morceau {x.reussie ? 'plein' : ''} {j === nouvelle ? 'nouvelle' : ''}">
      {#if j === parties.length - 1 && x.reussie}{#each { length: barrettes } as _, i (i)}<i class="barrette"></i>{/each}{/if}
    </span>
  {/each}
</div>

<style>
  .rangee {
    display: grid;
    grid-template-columns: repeat(var(--n), minmax(0, 1fr));
    column-gap: 8px;
  }
  .case {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    width: 100%;
    min-width: 0;
    min-height: 116px;
    padding: 10px 4px;
    border: 2px solid var(--app-action);
    border-radius: 12px;
    background: var(--app-fond);
    text-align: center;
    line-height: 1.2;
    color: var(--app-gris);
  }
  .case i {
    font-size: 2rem;
    line-height: 1;
    color: var(--app-action);
  }
  .nom {
    max-width: 100%;
    font-size: 0.875rem;
    font-weight: 600;
    hyphens: auto;
    overflow-wrap: break-word;
  }
  .etroite .nom,
  .etat {
    font-size: 0.8125rem;
  }
  .case.reussie {
    border-color: var(--app-struct);
    background: var(--app-struct);
  }
  .case.reussie,
  .case.reussie i {
    color: var(--app-fond);
  }
  .case.fermee {
    border-color: var(--app-presse);
    background: transparent;
  }
  .case.fermee i {
    font-size: 1.5rem;
    color: var(--app-discret);
  }
  .fil {
    justify-self: center;
    width: 4px;
    height: 14px;
    background: var(--app-presse);
  }
  .fil.plein {
    background: var(--app-struct);
  }
  /* Morceaux jointifs : la ceinture se lit d'un seul tenant. Hachuré : à obtenir, comme Ceinture.svelte */
  .morceau {
    display: flex;
    justify-content: flex-end;
    gap: 3px;
    height: 24px;
    margin-inline: -4px;
    padding-right: 6px;
    border: 1.5px solid var(--bord);
    background: repeating-linear-gradient(-45deg, var(--bord) 0 2px, transparent 2px 7px);
  }
  .morceau.plein {
    background: var(--c);
  }
  .fil + .morceau {
    margin-left: 0;
    border-radius: 6px 0 0 6px;
  }
  .morceau:last-child {
    margin-right: 0;
    border-radius: 0 6px 6px 0;
  }
  .barrette {
    flex: none;
    width: 4px;
    background: var(--color-coopmaths-canvas);
    box-shadow: 0 0 0 1px var(--color-coopmaths-corpus-lightest);
  }
  .morceau.nouvelle {
    animation: remplir 0.7s ease-out;
  }
  @keyframes remplir {
    from {
      clip-path: inset(0 100% 0 0);
    }
    to {
      clip-path: inset(0);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .morceau.nouvelle {
      animation: none;
    }
  }
</style>
