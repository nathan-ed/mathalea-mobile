<script lang="ts">
  // Attente d'un travail du moteur (préparation d'une séance) : le dé du
  // lancement tourne, au lieu d'une page vide (Nathan, 7 décembre 2026 :
  // « ajouter un écran de chargement et pas juste un écran noir ou blanc »).
  // Affiché d'emblée : la préparation occupe le fil principal, une apparition
  // retardée (fondu) ne se jouait jamais. Le dé tourne par une transformation,
  // animée même pendant ce travail.
  let { texte }: { texte: string } = $props()
</script>

<div class="chargement" role="status" aria-busy="true">
  <img src="/logo_mathalea.svg" alt="" />
  <p class="font-light text-coopmaths-corpus-lightest dark:text-coopmathsdark-corpus-lightest">{texte}</p>
</div>

<style>
  .chargement {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1.5rem;
    padding-top: 25vh;
  }
  .chargement img {
    width: 4rem;
  }
  @media (prefers-reduced-motion: no-preference) {
    .chargement img {
      animation: de-tourne 1.2s cubic-bezier(0.5, 0, 0.5, 1) infinite;
    }
  }
  @keyframes de-tourne {
    to {
      transform: rotate(360deg);
    }
  }
</style>
