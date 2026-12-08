// Thème clair ou sombre. Sans choix de l'élève, clair (Nathan, 7 décembre
// 2026 : « par défaut on met l'appli en clair ») ; « Comme le téléphone » se
// choisit dans les Réglages.
import { partageNatif } from './fichiers'
const CLE = 'theme'

export type PreferenceTheme = 'telephone' | 'clair' | 'sombre'

function lirePreference(): PreferenceTheme {
  try {
    const v = localStorage.getItem(CLE)
    return v === 'telephone' || v === 'sombre' ? v : 'clair'
  } catch {
    return 'clair'
  }
}

export const theme = $state({ sombre: false, preference: 'clair' as PreferenceTheme })

let appliquer = () => {}

export function initialiserTheme() {
  const systeme = matchMedia('(prefers-color-scheme: dark)')
  appliquer = () => {
    const pref = lirePreference()
    theme.preference = pref
    theme.sombre = pref === 'telephone' ? systeme.matches : pref === 'sombre'
    document.documentElement.classList.toggle('dark', theme.sombre)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.sombre ? '#282a36' : '#ffffff')
    // Téléphone : barre d'état lisible sur le fond de l'app ; iOS rend
    // l'apparence au téléphone quand l'app le suit
    if (partageNatif) void import('@tauri-apps/api/core').then(({ invoke }) => invoke('barre_etat', { sombre: theme.sombre, telephone: pref === 'telephone' }).catch(() => {}))
  }
  appliquer()
  systeme.addEventListener('change', appliquer)
  return () => systeme.removeEventListener('change', appliquer)
}

/** Réglage « Apparence » : appliqué aussitôt et mémorisé sur l'appareil */
export function choisirTheme(p: PreferenceTheme) {
  try {
    if (p === 'clair') localStorage.removeItem(CLE)
    else localStorage.setItem(CLE, p)
  } catch {
    /* préférence non mémorisée */
  }
  appliquer()
}
