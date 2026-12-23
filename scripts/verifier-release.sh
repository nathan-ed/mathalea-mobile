#!/usr/bin/env bash
# Vérification complète avant une release, sur l'ordinateur de qui publie :
# pnpm check, pnpm test, cargo test, compatibilité iOS 15 du JavaScript
# construit, puis toutes les suites e2e jouées comme
# un élève (dont tous les formats de réponse, les parcours de l'Explorer de
# A à Z et les champs remplis au doigt, e2e/saisie-champs.mjs) et le contrôle des claviers (scripts/verifier-claviers.sh), sur la
# version construite de l'app (vite build, comme chez les
# élèves) servie par vite preview, jamais sur le serveur de développement.
#   bash scripts/verifier-release.sh   (tout ; tous les parcours de explorer/
#   et la démonstration sont joués de A à Z, sans exception)
# Lancé par scripts/publier.sh, qui ne pose le tag que si tout est vert.
# Ordre : les suites qui échouent le plus souvent d'abord (parcours de A à Z,
# formats de réponse), et arrêt au premier échec, avec la fin de son journal
# (Nathan, 8 décembre 2026 : être prévenu plus vite).
#   TOUT=1 bash scripts/verifier-release.sh   joue tout malgré les échecs
#   LOT='check|test' …   ne joue que ces étapes (expression régulière) : lots
#   parallèles de scripts/verifier-local.sh. Toutes les étapes sont listées dans
#   $SORTIE/etapes.txt, les vertes dans $SORTIE/vertes.txt
# Il faut static/moteur (pnpm moteur), Chromium à /usr/bin/chromium, python3,
# ffmpeg (fausse caméra des suites QR), Xvfb, xdotool et ImageMagick (app de
# bureau de e2e/mise-a-jour-moteur.mjs). Captures et journaux dans $SORTIE.
set -uo pipefail
cd "$(dirname "$0")/.."
SORTIE="${SORTIE:-${TMPDIR:-/tmp}/verification-mathalea}"
rm -rf "$SORTIE"
mkdir -p "$SORTIE"
export CAPTURES="$SORTIE"
echecs=()
# Notification du bureau (scripts/prevenir.sh) : un test qui échoue, la fin
prevenir() { bash scripts/prevenir.sh "$@" || true; }
# Échec d'une suite : fin de son journal à l'écran (lisible dans le journal de
# la CI sans télécharger l'artefact), puis arrêt sauf avec TOUT=1
echec() {
  local nom="$1"
  echo "   ÉCHEC (voir $SORTIE/$nom.log)"
  echecs+=("$nom")
  prevenir echec "Test en échec : $nom" "$SORTIE/$nom.log"
  { grep -E -A3 '✘|ÉCHEC|Error|erreur' "$SORTIE/$nom.log" | head -40; echo '   …'; tail -15 "$SORTIE/$nom.log"; } | cut -c1-400 | sed 's/^/   | /'
  if [ "${TOUT:-0}" != 1 ]; then
    echo
    echo "À CORRIGER AVANT LA RELEASE : $nom (arrêt au premier échec ; TOUT=1 pour tout jouer)"
    exit 1
  fi
}
# Étape du lot demandé (toutes sans LOT) ; notée dans tous les cas
dans_le_lot() {
  echo "$1" >> "$SORTIE/etapes.txt"
  [[ -z "${LOT:-}" || "$1" =~ ^($LOT)$ ]]
}
verte() {
  echo "$1" >> "$SORTIE/vertes.txt"
  echo "   vert"
}
etape() {
  local nom="$1"
  shift
  dans_le_lot "$nom" || return 0
  echo "== $nom"
  if "$@" > "$SORTIE/$nom.log" 2>&1; then verte "$nom"; else echec "$nom"; fi
}

test -s static/moteur/manifest.json || { echo "static/moteur manquant : pnpm moteur"; exit 1; }
# Moteur construit à partir de moteur/ tel qu'il est (sinon suites faussées)
bash scripts/moteur-a-jour.sh || exit 1

# Dossier partagé local (complet, retour) et catalogue Explorer de test
dossier="$SORTIE/partage/s/Xk42demo"
mkdir -p "$dossier/classe-3a"
npx tsx e2e/preparer.mts "$dossier" > /dev/null
(cd "$SORTIE/partage" && exec python3 -m http.server 8702 --bind 127.0.0.1) > "$SORTIE/partage.log" 2>&1 &
partage=$!

demarrer() {
  # Un serveur déjà ouvert sur 1420 (pnpm dev d'une autre session) ferait jouer
  # les suites sur un autre code : vu le 2026-11-02
  if curl -s -o /dev/null localhost:1420/; then echo "port 1420 déjà occupé : l'arrêter, ou lancer dans un réseau isolé (unshare -rn, voir docs/developpement.md)"; exit 1; fi
  # Version construite, servie avec les relais de vite.config.js (téléchargement,
  # heure). NODE_ENV=development garde le relais de téléchargement des drives
  # (partage.ts), comme dans un navigateur en développement
  NODE_ENV=development VITE_URL_EXPLORER="$1" npx vite build > "$SORTIE/build.log" 2>&1 || { echo "vite build échoue (voir $SORTIE/build.log)"; exit 1; }
  # Groupe de processus à part : arrêté d'un coup par arreter()
  setsid npx vite preview --port 1420 --strictPort > "$SORTIE/preview.log" 2>&1 &
  serveur=$!
  for _ in $(seq 60); do curl -sf http://localhost:1420/ > /dev/null && break; sleep 0.5; done
  curl -sf http://localhost:1420/ > /dev/null || { echo "vite preview ne démarre pas"; exit 1; }
}
arreter() { kill -- -"$serveur" 2>/dev/null; sleep 2; }
trap 'kill -- -"${serveur:-0}" 2>/dev/null; kill "$partage" 2>/dev/null' EXIT

# Adresse de l'Explorer de l'app (bloquée par les suites : elles gardent leur
# catalogue en cache), imposée même si .env.development.local en donne une autre
demarrer "https://coopmaths.fr/alea/parcours/"
# Longues suites, les plus souvent en échec, en premier et en parallèle :
# formats de réponse et parcours de l'Explorer. Le premier échec arrête les
# autres (sauf TOUT=1)
paralleles=()
for s in az-1 az-2 az-3 formats formats-fin; do if dans_le_lot "$s"; then paralleles+=("$s"); fi; done
declare -A pids=()
for s in "${paralleles[@]}"; do
  (node "e2e/$s.mjs" > "$SORTIE/$s.log" 2>&1; echo $? > "$SORTIE/$s.code") &
  pids[$s]=$!
done
for s in "${paralleles[@]}"; do echo "== $s (en parallèle)"; done
while [ ${#pids[@]} -gt 0 ]; do
  wait -n "${pids[@]}" 2>/dev/null
  for s in "${!pids[@]}"; do
    [ -s "$SORTIE/$s.code" ] || continue
    unset "pids[$s]"
    if [ "$(cat "$SORTIE/$s.code")" = 0 ]; then echo "== $s"; verte "$s"; else
      echo "== $s"
      [ "${TOUT:-0}" = 1 ] || for p in "${pids[@]}"; do pkill -P "$p" 2>/dev/null; kill "$p" 2>/dev/null; done
      echec "$s"
    fi
  done
done
etape check pnpm check
etape test pnpm test
etape cargo bash -c 'cd src-tauri && cargo test'
# Réponses impossibles à taper au clavier de MathALÉA (parcours du kDrive de
# l'Explorer, explorer/, démonstration, Tester son niveau)
etape claviers env SORTIE="$SORTIE" bash scripts/verifier-claviers.sh
# Compatibilité iOS 15 (Safari 15.4) du moteur et de l'app tout juste
# construite : aucun constat nouveau (scripts/compat-ios15.mjs)
etape compat-ios15 node scripts/compat-ios15.mjs --verifier static/moteur build/_app
# Champs remplis au doigt avec le clavier de MathALÉA (téléphone tactile) :
# exercices à listes « Ajouter » et parcours des classes 4M1, 1re du Collège et
# 3M2 de Nathan (fichier publié des élèves). Décembre 2026 : ces champs
# restaient vides sur iOS et Android, alors qu'ils marchaient à l'ordinateur
curl -sf -o "$SORTIE/classes-gemaths.json" https://parcours.gemaths.net/p/avd5jZQI_dz4filzWVpUjQ.json \
  || echo "   (parcours des classes non téléchargés : seuls les exercices à listes sont contrôlés)"
etape saisie-champs env PARCOURS_EN_PLUS="$SORTIE/classes-gemaths.json" node e2e/saisie-champs.mjs
for s in reponses-elements defilement un-toucher terminer-passees barre-clavier regressions changer-appareil classe-qr \
  fiches exercice-inconnu mise-a-jour session-qr ouverture-paliers paliers parties papier correction-parcours \
  revisions evaluation-annoncee evaluation-gardee test-niveau test-niveau-reel couleurs-reponse reessayer etapes bilan-ceinture barrettes accueil-action reprise-ecran retour \
  auteurs signalement references catalogue-moteur impression impression-parcours recherche-impression-chapitre interface esquisse-doigt; do
  etape "$s" node "e2e/$s.mjs"
done
arreter
# Bout en bout à trois appareils : catalogue Explorer du dossier de test
demarrer "http://127.0.0.1:8702/s/Xk42demo/explorer/"
etape complet env DOSSIER="$dossier" node e2e/complet.mjs
arreter
kill "$partage" 2>/dev/null
sleep 1

# Explorer : la suite sert elle-même son catalogue sur 8702
demarrer "http://127.0.0.1:8702/explorer.json"
etape explorer node e2e/explorer.mjs
etape defilement-ecrans node e2e/defilement-ecrans.mjs
arreter

# Explorer lu sur son dossier kDrive (simulé par la suite) : sans adresse d'essai
demarrer ""
etape explorer-pays node e2e/explorer-pays.mjs
arreter

# Mise à jour du moteur dans la vraie app de bureau, sans la relancer (bogue
# de la 0.8.5) : app de développement, écran virtuel, moteur signé par une
# clé jetable et publié sur 8811
etape app-bureau env VITE_URL_EXPLORER=http://127.0.0.1:8811/explorer.json pnpm tauri build --debug --no-bundle
etape mise-a-jour-moteur node e2e/mise-a-jour-moteur.mjs

echo
if [ ${#echecs[@]} -gt 0 ]; then
  echo "À CORRIGER AVANT LA RELEASE : ${echecs[*]}"
  prevenir echec "Vérification terminée : ${#echecs[@]} échec(s)" "${echecs[*]}"
  exit 1
fi
echo "TOUT VERT : la release peut partir ($(git rev-parse --short HEAD))."
prevenir fin "Vérification terminée : tout est vert" "La release peut partir ($(git rev-parse --short HEAD))."
