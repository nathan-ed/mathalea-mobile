// Télécharge les parcours officiels de l'Explorer (dossier kDrive partagé,
// sous-dossiers FR et CH), comme l'app les lit (lireKdrive de partage.ts),
// puis les parcours des classes publiés sur parcours.gemaths.net
// (parcours-publies.json : une classe par lien, sans le Préqualifiant).
//   node scripts/claviers/telecharger-explorer.mjs <dossier de sortie>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const sortie = process.argv[2]
if (!sortie) throw new Error('Dossier de sortie manquant.')
const source = readFileSync(new URL('../../src/lib/partage.ts', import.meta.url), 'utf8')
const lien = /DOSSIER_EXPLORER = '([^']+)'/.exec(source)?.[1]
const m = lien?.match(/share\/(\d+)\/([0-9a-f-]{36})/i)
if (!m) throw new Error('DOSSIER_EXPLORER introuvable dans partage.ts.')
const api = `https://kdrive.infomaniak.com/2/app/${m[1]}/share/${m[2]}`

async function json(url) {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`kDrive ${r.status} : ${url}`)
  return r.json()
}
async function lister(dossier) {
  const tout = []
  for (let page = 1; ; page++) {
    const liste = (await json(`${api}/files/${dossier}/files?per_page=200&page=${page}`)).data
    tout.push(...liste)
    if (liste.length < 200) break
  }
  return tout
}

const racine = (await json(`${api}/init`)).data.file_id
let n = 0
for (const d of (await lister(racine)).filter((x) => x.type === 'dir')) {
  const pays = d.name.toUpperCase()
  mkdirSync(join(sortie, pays), { recursive: true })
  for (const f of (await lister(d.id)).filter((x) => x.type !== 'dir' && /\.json$/i.test(x.name))) {
    const r = await fetch(`${api}/files/${f.id}/download`)
    if (!r.ok) throw new Error(`kDrive ${r.status} : ${f.name}`)
    writeFileSync(join(sortie, pays, f.name), Buffer.from(await r.arrayBuffer()))
    n++
  }
}
console.log(`${n} fichiers de l'Explorer dans ${sortie}`)

// Parcours publiés : le fichier du lien, réduit à la classe du lien
// (paramètre classe=), rangé sous <pays>/ comme ceux de l'Explorer
const publies = JSON.parse(readFileSync(new URL('./parcours-publies.json', import.meta.url), 'utf8'))
mkdirSync(join(sortie, publies.pays), { recursive: true })
const fichiers = new Map()
for (const lien of publies.liens) {
  const url = new URL(lien)
  const classe = url.searchParams.get('classe')
  url.search = ''
  if (!fichiers.has(url.href)) {
    const r = await fetch(url)
    if (!r.ok) throw new Error(`${r.status} : ${url.href}`)
    fichiers.set(url.href, await r.json())
  }
  const donnees = fichiers.get(url.href)
  const classes = donnees.classes.filter((c) => c.nom === classe)
  if (classes.length === 0) throw new Error(`classe « ${classe} » absente de ${url.href}`)
  const nom = `publie-${classe.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-')}.json`
  writeFileSync(join(sortie, publies.pays, nom), JSON.stringify({ ...donnees, classes }))
  console.log(`${classe} : ${classes[0].parcours.length} parcours (${url.host})`)
}
