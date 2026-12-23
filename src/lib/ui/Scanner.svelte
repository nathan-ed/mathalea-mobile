<script lang="ts">
  // Lecture à la caméra du QR code d'une session partagée ou d'une classe,
  // depuis l'accueil. Même code sur toutes les plateformes (flux vidéo de la
  // page, lecture par ZXing) ; un QR code court se lit bien (invitation.ts).
  // Un QR code de MathALÉA lu : la caméra se ferme et l'écran de chargement la
  // remplace (Nathan, 25 novembre 2026 : « pas que l'appareil photo soit
  // bloqué juste sur chargement des données »).
  // Rien de lu au bout de quelques secondes : l'écran le dit et propose de
  // coller le lien (23 décembre 2026 : « on avait l'impression que rien ne se
  // passait »).
  import { onDestroy, onMount, tick } from 'svelte'
  import { retourSi } from '$lib/navigation.svelte'
  import { estQrMathalea } from '$lib/invitation'
  import { lireImageVideo, preparerLecteur, vuesDeLaVideo } from '$lib/qr'
  import ChampTexte from './ChampTexte.svelte'
  import { boutonAction, boutonInverse, boutonLien, desactive } from './classes'

  let {
    onlu,
    onfermer,
  }: {
    onlu: (texte: string) => Promise<'nouveau' | 'autre' | { erreur: string }>
    onfermer: () => void
  } = $props()

  const VISER = 'Viser le QR code de la session ou de la classe.'
  const AUTRE = 'Ce n’est pas un QR code de session ou de classe MathALÉA.'
  const NON_LU = 'QR code non lu : se placer bien en face, reculer un peu, ou coller le lien.'
  const AUTRE_LIEN = 'Ce n’est pas un lien de classe MathALÉA.'
  /** Sans lecture au bout de ce délai (ms), l'aide remplace la consigne */
  const DELAI_AIDE = 8000
  let video: HTMLVideoElement | undefined = $state()
  let flux: MediaStream | null = null
  let ecran: 'camera' | 'lien' | 'chargement' | 'echec' = $state('camera')
  let erreur = $state('') // caméra indisponible
  let message = $state(VISER)
  let echec = $state('') // QR code lu, mais il ne mène nulle part
  let aide = $state(false) // caméra ouverte depuis un moment, rien de lu
  let minuterieAide: ReturnType<typeof setTimeout> | undefined
  let lien = $state('')
  let parLien = $state(false) // dernier essai : le lien collé, pas la caméra
  let detruit = false
  // Chaque ouverture de la caméra a son numéro : une boucle d'une ouverture précédente s'arrête
  let tour = 0

  retourSi(() => true, () => onfermer())

  function messageErreur(e: unknown) {
    const nom = (e as { name?: string })?.name
    if (nom === 'NotAllowedError' || nom === 'SecurityError') return 'Accès à la caméra refusé : l’autoriser dans les réglages de l’appareil.'
    if (nom === 'NotFoundError' || nom === 'OverconstrainedError' || nom === 'NotReadableError') return 'Aucune caméra disponible.'
    return 'La caméra ne peut pas s’ouvrir ici.'
  }

  async function ouvrirCamera() {
    const t = ++tour
    void preparerLecteur() // pendant que la caméra s'ouvre
    ecran = 'camera'
    erreur = ''
    message = VISER
    aide = false
    if (!navigator.mediaDevices?.getUserMedia) {
      erreur = 'La caméra n’est pas disponible ici.'
      return
    }
    try {
      const f = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      })
      if (detruit || t !== tour) return f.getTracks().forEach((x) => x.stop())
      flux = f
      await tick()
      video!.srcObject = f
      await video!.play()
      if (t !== tour) return
      minuterieAide = setTimeout(() => (aide = true), DELAI_AIDE)
      void boucle(t)
    } catch (e) {
      if (t === tour) erreur = messageErreur(e)
    }
  }

  function fermerCamera() {
    tour++
    clearTimeout(minuterieAide)
    flux?.getTracks().forEach((x) => x.stop())
    flux = null
  }

  onMount(ouvrirCamera)
  onDestroy(() => {
    detruit = true
    fermerCamera()
  })

  async function boucle(t: number) {
    const canvas = document.createElement('canvas')
    const c = canvas.getContext('2d', { willReadFrequently: true })!
    let n = 0
    while (t === tour && !detruit) {
      // Une image illisible ou une lecture qui échoue ne doit jamais arrêter la boucle sans rien dire
      try {
        const v = video
        if (v && v.readyState >= 2 && v.videoWidth) {
          const vues = vuesDeLaVideo(v.videoWidth, v.videoHeight)
          const { x, y, l, h, largeur, hauteur } = vues[n++ % vues.length]
          canvas.width = largeur
          canvas.height = hauteur
          c.imageSmoothingQuality = 'high'
          c.drawImage(v, x, y, l, h, 0, 0, largeur, hauteur)
          const textes = await lireImageVideo(canvas)
          if (t !== tour) return
          const texte = textes.find(estQrMathalea)
          if (texte) {
            parLien = false
            return void charger(texte)
          }
          if (textes.length) message = AUTRE
        }
      } catch (e) {
        console.warn('Lecture du QR code', e)
        message = `Lecture impossible : ${(e as Error)?.message ?? e}`
      }
      await new Promise((r) => setTimeout(r, 120))
    }
  }

  function ouvrirLien() {
    fermerCamera()
    ecran = 'lien'
  }

  function envoyerLien(e: SubmitEvent) {
    e.preventDefault()
    if (!lien.trim()) return
    parLien = true
    void charger(lien.trim())
  }

  async function charger(texte: string) {
    fermerCamera()
    ecran = 'chargement'
    let r: Awaited<ReturnType<typeof onlu>>
    try {
      r = await onlu(texte)
    } catch (e) {
      r = { erreur: `Lecture impossible : ${(e as Error)?.message ?? e}` }
    }
    // Entré dans la session ou la classe : l'accueil referme le scanner
    if (detruit || r === 'nouveau') return
    echec = typeof r === 'object' ? r.erreur : parLien ? AUTRE_LIEN : AUTRE
    ecran = 'echec'
  }
</script>

{#if ecran === 'camera'}
  <div class="fixed inset-0 z-50 flex flex-col bg-black text-white" role="dialog" aria-label="Lecture du QR code de la session ou de la classe">
    <div class="relative flex-1 overflow-hidden">
      <!-- svelte-ignore a11y_media_has_caption -->
      <video bind:this={video} class="absolute inset-0 w-full h-full object-cover" playsinline muted></video>
      {#if !erreur}
        <div class="cadre absolute rounded-2xl" aria-hidden="true"></div>
      {/if}
    </div>
    <div class="flex flex-col gap-3 p-4 zone-sure-bas">
      <p class="text-center" role="status" aria-live="polite">{erreur || (aide && message === VISER ? NON_LU : message)}</p>
      {#if aide || erreur}
        <button type="button" class="{boutonAction} w-full" style="min-height: 44px" onclick={ouvrirLien}>Coller le lien</button>
      {/if}
      <button type="button" class="{aide || erreur ? boutonLien : boutonAction} w-full" style="min-height: 44px" onclick={() => onfermer()}>Annuler</button>
    </div>
  </div>
{:else if ecran === 'lien'}
  <div
    class="fixed inset-0 z-50 flex flex-col bg-coopmaths-canvas dark:bg-coopmathsdark-canvas text-coopmaths-corpus dark:text-coopmathsdark-corpus"
    role="dialog"
    aria-label="Lien de la classe"
  >
    <div class="zone-sure-haut"></div>
    <!-- En haut de l'écran : le clavier du téléphone ne cache ni le champ ni les boutons -->
    <form class="flex flex-col gap-3 p-4" onsubmit={envoyerLien}>
      <ChampTexte id="lien-scanner" titre="Lien donné par l’enseignant" bind:valeur={lien} type="url" />
      <button type="submit" class="{boutonAction} {desactive} w-full" style="min-height: 44px" disabled={!lien.trim()}>Ajouter le lien</button>
      <button type="button" class="{boutonLien} w-full" style="min-height: 44px" onclick={ouvrirCamera}>Scanner à nouveau</button>
      <button type="button" class="{boutonLien} w-full" style="min-height: 44px" onclick={() => onfermer()}>Annuler</button>
    </form>
  </div>
{:else}
  <div
    class="fixed inset-0 z-50 flex flex-col bg-coopmaths-canvas dark:bg-coopmathsdark-canvas text-coopmaths-corpus dark:text-coopmathsdark-corpus"
    role="dialog"
    aria-label="Lecture du QR code de la session ou de la classe"
  >
    <div class="flex-1 flex flex-col items-center justify-center gap-4 p-4 zone-sure-haut">
      {#if ecran === 'chargement'}
        <i aria-hidden="true" class="bx bx-loader-alt bx-spin text-coopmaths-action dark:text-coopmathsdark-action" style="font-size: 3rem"></i>
        <p class="text-center" role="status" aria-busy="true">Chargement des données…</p>
      {:else}
        <p class="text-center" role="alert">{echec}</p>
      {/if}
    </div>
    <div class="flex flex-col gap-2 p-4 zone-sure-bas">
      {#if ecran === 'echec'}
        {#if parLien}
          <button type="button" class="{boutonAction} w-full" style="min-height: 44px" onclick={ouvrirLien}>Modifier le lien</button>
        {/if}
        <button type="button" class="{parLien ? boutonInverse : boutonAction} w-full" style="min-height: 44px" onclick={ouvrirCamera}>Scanner à nouveau</button>
      {/if}
      <button type="button" class="{boutonLien} w-full" style="min-height: 44px" onclick={() => onfermer()}>Annuler</button>
    </div>
  </div>
{/if}

<style>
  /* Le QR code se cale dans le cadre : sa taille règle la distance. À 70 % de la
     largeur, le téléphone était trop près (image floue, rien de lu) */
  .cadre {
    left: 50%;
    top: 50%;
    width: min(55vw, 45vh);
    height: min(55vw, 45vh);
    transform: translate(-50%, -50%);
    border: 3px solid rgba(255, 255, 255, 0.85);
    box-shadow: 0 0 0 100vmax rgba(0, 0, 0, 0.35);
  }
</style>
