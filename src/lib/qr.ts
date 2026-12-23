// QR codes : dessin (qrcode-generator) et lecture (ZXing), sans réseau, la même
// sur toutes les plateformes. Pas de BarcodeDetector : dans le WebView
// d'Android, il passe par les services Google Play et fait planter l'app
// (GooglePlayServicesMissingManifestValueException, constaté sur Android 16).
import jsQR from 'jsqr'
import qrcode from 'qrcode-generator'
import type { readBarcodes } from 'zxing-wasm/reader'
import moduleZxing from 'zxing-wasm/reader/zxing_reader.wasm?url'

/**
 * SVG d'un QR code, à la taille de son conteneur (correction L : un écran est
 * net, des modules plus gros se lisent mieux de loin). Vide si le texte ne
 * tient pas dans un QR code : l'écran le dit au lieu de ne rien afficher.
 */
export function dessinerQr(texte: string) {
  try {
    const qr = qrcode(0, 'L')
    qr.addData(texte, 'Byte')
    qr.make()
    return qr.createSvgTag({ cellSize: 4, margin: 4, scalable: true })
  } catch {
    return ''
  }
}

/**
 * Image PNG d'un QR code (octets en base64), à envoyer par mail ou à déposer
 * sur un drive pour la projeter : modules nets, fond blanc, et sous le code
 * des lignes de texte (code de session, titre du parcours).
 */
export function imageQr(texte: string, lignes: { texte: string; taille: number; espace?: number }[] = []) {
  const qr = qrcode(0, 'L')
  qr.addData(texte, 'Byte')
  qr.make()
  const n = qr.getModuleCount()
  const marge = 4
  const cellule = Math.max(4, Math.ceil(1000 / (n + 2 * marge)))
  const cote = (n + 2 * marge) * cellule
  const hauteurTexte = lignes.reduce((h, l) => h + l.taille * 1.5, lignes.length ? cellule * 2 : 0)
  const canvas = document.createElement('canvas')
  canvas.width = cote
  canvas.height = cote + hauteurTexte
  const c = canvas.getContext('2d')!
  c.fillStyle = '#fff'
  c.fillRect(0, 0, canvas.width, canvas.height)
  c.fillStyle = '#000'
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (qr.isDark(i, j)) c.fillRect((j + marge) * cellule, (i + marge) * cellule, cellule, cellule)
  // Police de l'app (celle de MathALÉA), texte centré, coupé s'il est trop long
  const police = getComputedStyle(document.body).fontFamily || 'sans-serif'
  let y = cote
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  for (const l of lignes) {
    y += l.taille * 1.5
    c.font = `${l.taille}px ${police}`
    c.letterSpacing = `${l.espace ?? 0}px`
    let t = l.texte
    while (t.length > 1 && c.measureText(t).width > cote - 2 * marge * cellule) t = t.slice(0, -2) + '…'
    c.fillText(t, cote / 2, y - l.taille * 0.6)
  }
  return canvas.toDataURL('image/png').split(',')[1]
}

/** Partie de l'image de la caméra à lire (x, y, l, h) et taille à laquelle la réduire */
export interface VueVideo {
  x: number
  y: number
  l: number
  h: number
  largeur: number
  hauteur: number
}

/**
 * Vues lues l'une après l'autre : centre réduit (le grain et la trame de
 * l'écran filmé s'effacent), image entière (code décentré), centre en pleine
 * résolution (code petit ou loin).
 */
export function vuesDeLaVideo(l: number, h: number): VueVideo[] {
  const centre = (cote: number, taille: number): VueVideo => {
    const t = Math.min(cote, taille)
    return { x: (l - cote) / 2, y: (h - cote) / 2, l: cote, h: cote, largeur: t, hauteur: t }
  }
  const petit = Math.min(l, h)
  const echelle = Math.min(1, 960 / l)
  return [
    centre(petit, 540),
    { x: 0, y: 0, l, h, largeur: Math.round(l * echelle), hauteur: Math.round(h * echelle) },
    centre(petit, 360),
    centre(Math.min(petit, 1080), 1080),
  ]
}

type Lecteur = (image: ImageData) => Promise<string[]>
let lecteur: Promise<Lecteur> | undefined

/**
 * Lecteur ZXing (WebAssembly, embarqué dans l'app : sans adresse donnée, la
 * bibliothèque le prendrait sur un CDN). jsQR, seul jusqu'à la 0.8.10, mettait
 * 25 fois plus de temps par image et n'en lisait aucune un peu granuleuse : sur
 * un téléphone, 15 s devant un QR code bien cadré (vidéo d'un collègue de
 * Nathan, 23 décembre 2026). Il reste en secours si le module ne se charge pas.
 */
export function preparerLecteur(): Promise<Lecteur> {
  lecteur ??= (async (): Promise<Lecteur> => {
    try {
      const reponse = await fetch(moduleZxing)
      if (!reponse.ok) throw new Error(`module de lecture : ${reponse.status}`)
      const wasmBinary = await reponse.arrayBuffer()
      const zxing = await import('zxing-wasm/reader')
      await zxing.prepareZXingModule({ overrides: { wasmBinary }, fireImmediately: true })
      const options: Parameters<typeof readBarcodes>[1] = { formats: ['QRCode'], tryHarder: true, tryInvert: false }
      return async (image) => (await zxing.readBarcodes(image, options)).filter((r) => r.isValid).map((r) => r.text)
    } catch (e) {
      console.warn('Lecteur ZXing indisponible, jsQR à la place', e)
      return async (image) => {
        const r = jsQR(image.data, image.width, image.height, { inversionAttempts: 'dontInvert' })
        return r ? [r.data] : []
      }
    }
  })()
  return lecteur
}

/** Codes lus dans une image de la caméra */
export async function lireImageVideo(canvas: HTMLCanvasElement): Promise<string[]> {
  const lire = await preparerLecteur()
  const c = canvas.getContext('2d', { willReadFrequently: true })!
  return lire(c.getImageData(0, 0, canvas.width, canvas.height))
}
