// Fait passer une version déjà envoyée à la Play Console d'une piste à une
// autre (par exemple du test interne à la production) : le même bundle, déjà
// testé, sans rien reconstruire ni renvoyer.
//   GOOGLE_PLAY_SERVICE_ACCOUNT='<json>' node scripts/promouvoir-google-play.mjs \
//     <vX.Y.Z> <de> <vers> <fichier-note> [--essai]
// Pistes : internal, alpha, beta, production. La version est cherchée par son
// nom dans la piste <de> (nom donné par la Play Console : versionName, « 0.8.3 »).
// --essai : prépare et fait contrôler la modification par Google Play, puis
// l'abandonne (rien n'est publié).
import { readFileSync } from 'node:fs'
import { API, PISTES, controlerNote, json, modifier, ouvrirSession } from './google-play-api.mjs'

const [version, de, vers, fichierNote] = process.argv.slice(2).filter((a) => !a.startsWith('--'))
const essai = process.argv.includes('--essai')
if (!version || !de || !vers || !fichierNote) {
  throw new Error('Usage : promouvoir-google-play.mjs <vX.Y.Z> <de> <vers> <fichier-note> [--essai]')
}
if (!/^v\d+\.\d+\.\d+$/.test(version)) throw new Error(`Version attendue sous la forme vX.Y.Z, pas « ${version} »`)
for (const p of [de, vers]) if (!PISTES.includes(p)) throw new Error(`Piste inconnue « ${p} » (${PISTES.join(', ')})`)
if (de === vers) throw new Error('Pistes de départ et d\'arrivée identiques')

const numero = version.slice(1)
const note = controlerNote(readFileSync(fichierNote, 'utf8').trim())
const appeler = await ouvrirSession()

// Nom de release « 0.8.3 » ou « 26112812 (0.8.3) », jamais « 0.8.30 »
const motif = new RegExp(`(^|[^0-9.])${numero.replaceAll('.', '\\.')}($|[^0-9.])`)

const publie = await modifier(appeler, async (modification) => {
  const depart = await appeler(`${API}/edits/${modification}/tracks/${de}`)
  const releases = depart.releases ?? []
  const trouvees = releases.filter((r) => r.status === 'completed' && motif.test(r.name ?? ''))
  if (trouvees.length === 0) {
    const vues = releases.map((r) => `« ${r.name ?? 'sans nom'} » (${r.status}, ${(r.versionCodes ?? []).join(', ')})`)
    throw new Error(`Aucune version ${numero} publiée sur la piste ${de}. Vu : ${vues.join(' ; ') || 'rien'}`)
  }
  // Plusieurs envois de la même version : le plus récent (versionCode daté)
  const code = (r) => Math.max(...(r.versionCodes ?? []).map(Number))
  const release = trouvees.sort((a, b) => code(b) - code(a))[0]
  console.log(`Trouvée sur ${de} : « ${release.name} », versionCode ${release.versionCodes.join(', ')}`)

  await appeler(`${API}/edits/${modification}/tracks/${vers}`, {
    method: 'PUT',
    ...json({
      track: vers,
      releases: [{
        name: release.name,
        status: 'completed',
        versionCodes: release.versionCodes,
        releaseNotes: [{ language: 'fr-FR', text: note }]
      }]
    })
  })
}, { essai })
if (publie) console.log(`${version} publiée sur la piste ${vers} (venue de ${de})`)
