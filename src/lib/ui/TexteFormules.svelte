<script lang="ts">
  // Texte enregistré (jamais du HTML) dont les formules sont entre $
  import type { Moteur } from '$lib/moteur'
  let { moteur, texte }: { moteur: Moteur; texte: string } = $props()
  function rendre(noeud: HTMLElement, t: string) {
    const ecrire = (x: string) => {
      noeud.textContent = x
      void moteur.afficher(noeud)
    }
    ecrire(t)
    return { update: ecrire }
  }
</script>

<span class="text-coopmaths-corpus dark:text-coopmathsdark-corpus" use:rendre={texte}></span>
