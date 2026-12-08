// Envoie un .aab à la Play Console par l'API Google Play (sans action tierce :
// le compte de service ne passe que par ce script, google-play-api.mjs et les
// modules de Node).
//   GOOGLE_PLAY_SERVICE_ACCOUNT='<json>' node scripts/envoyer-google-play.mjs \
//     <fichier.aab> <piste> <fichier-note> [--essai]
// --essai : fait tout sauf valider (la modification est abandonnée).
import { readFileSync } from 'node:fs'
import { API, API_ENVOI, controlerNote, json, modifier, ouvrirSession } from './google-play-api.mjs'

const [aab, piste, fichierNote] = process.argv.slice(2).filter((a) => !a.startsWith('--'))
const essai = process.argv.includes('--essai')
if (!aab || !piste || !fichierNote) throw new Error('Usage : envoyer-google-play.mjs <aab> <piste> <fichier-note> [--essai]')

const note = controlerNote(readFileSync(fichierNote, 'utf8').trim())
const appeler = await ouvrirSession()

const publie = await modifier(appeler, async (modification) => {
  const envoi = await appeler(
    `${API_ENVOI}/edits/${modification}/bundles?uploadType=media`,
    { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: readFileSync(aab) }
  )
  console.log(`Bundle envoyé : versionCode ${envoi.versionCode}`)
  await appeler(`${API}/edits/${modification}/tracks/${piste}`, {
    method: 'PUT',
    ...json({
      track: piste,
      releases: [{
        status: 'completed',
        versionCodes: [String(envoi.versionCode)],
        releaseNotes: [{ language: 'fr-FR', text: note }]
      }]
    })
  })
}, { essai })
if (publie) console.log(`Publié sur la piste ${piste}`)
