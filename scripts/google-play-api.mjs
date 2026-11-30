// Accès à l'API Google Play (Play Console) avec le compte de service, sans
// action tierce : le compte ne passe que par ce module et ceux de Node.
// Partagé par envoyer-google-play.mjs et promouvoir-google-play.mjs.
import { createSign } from 'node:crypto'

export const PAQUET = 'fr.coopmaths.mathalea'
export const API = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PAQUET}`
export const API_ENVOI = `https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications/${PAQUET}`
export const PISTES = ['internal', 'alpha', 'beta', 'production']

// Note de version de Google Play : 1 à 500 caractères
export const controlerNote = (note) => {
  if (!note || [...note].length > 500) throw new Error('La note de version doit faire de 1 à 500 caractères')
  return note
}

export const json = (corps) => ({ headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) })

// Session de l'API : appeler(url, options) avec le jeton du compte de service
// (variable GOOGLE_PLAY_SERVICE_ACCOUNT, JSON de la clé)
export const ouvrirSession = async () => {
  const compte = JSON.parse(process.env.GOOGLE_PLAY_SERVICE_ACCOUNT ?? '')
  const b64url = (x) => Buffer.from(x).toString('base64url')
  const maintenant = Math.floor(Date.now() / 1000)
  const corps = b64url(JSON.stringify({
    iss: compte.client_email,
    scope: 'https://www.googleapis.com/auth/androidpublisher',
    aud: 'https://oauth2.googleapis.com/token',
    iat: maintenant,
    exp: maintenant + 600
  }))
  const entete = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const signature = createSign('RSA-SHA256').update(`${entete}.${corps}`).sign(compte.private_key, 'base64url')
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${entete}.${corps}.${signature}`
    })
  })
  if (!r.ok) throw new Error(`Jeton : HTTP ${r.status}`)
  const acces = (await r.json()).access_token
  return async (url, options = {}) => {
    const rep = await fetch(url, { ...options, headers: { Authorization: `Bearer ${acces}`, ...options.headers } })
    if (!rep.ok) throw new Error(`${options.method ?? 'GET'} ${url.split('?')[0]} : HTTP ${rep.status} ${await rep.text()}`)
    return rep.status === 204 ? null : rep.json()
  }
}

// Modification (« edit ») de la Play Console : faire(id) prépare les
// changements ; ils sont validés, ou seulement contrôlés puis abandonnés si
// essai. En cas d'erreur, la modification est abandonnée.
export const modifier = async (appeler, faire, { essai = false } = {}) => {
  const id = (await appeler(`${API}/edits`, { method: 'POST', ...json({}) })).id
  try {
    await faire(id)
    if (essai) {
      await appeler(`${API}/edits/${id}:validate`, { method: 'POST' })
      await appeler(`${API}/edits/${id}`, { method: 'DELETE' })
      console.log('Essai : modification contrôlée puis abandonnée, rien n\'est publié')
      return false
    }
    await appeler(`${API}/edits/${id}:commit`, { method: 'POST' })
    return true
  } catch (e) {
    await appeler(`${API}/edits/${id}`, { method: 'DELETE' }).catch(() => {})
    throw e
  }
}
