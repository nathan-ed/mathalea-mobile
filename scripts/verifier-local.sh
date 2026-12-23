#!/usr/bin/env bash
# Vérification complète d'une version sur l'ordinateur de Nathan (Mac), au lieu
# des 55 minutes de GitHub (Nathan, 23 décembre 2026 : « ne plus tout faire
# tourner sur gh mais en local »). Mêmes étapes que scripts/verifier-release.sh,
# dans cinq machines Linux isolées en parallèle (environ 10 min).
#   bash scripts/verifier-local.sh
# Vérifie HEAD : tout doit être commité, sauf publication/demande.json. Tout
# vert : l'empreinte du code vérifié est ajoutée à cette demande si elle
# existe ; publication.yml saute alors sa propre vérification. Reste à
# commiter la demande et à la pousser.
# Il faut Docker (colima start). Journaux et captures dans $SORTIE. Garder le
# capot ouvert : fermé, le Mac s'endort et les suites dépassent leurs délais.
set -euo pipefail
cd "$(dirname "$0")/.."
SORTIE="${SORTIE:-${TMPDIR:-/tmp}/verification-locale}"
demande=publication/demande.json
docker info > /dev/null 2>&1 || { echo "Docker ne répond pas : colima start"; exit 1; }
test -z "$(git status --porcelain --untracked-files=no -- . ":!$demande")" || { echo "Des modifications ne sont pas commitées."; exit 1; }
if [ -z "${EVEILLE:-}" ] && command -v caffeinate > /dev/null; then EVEILLE=1 exec caffeinate -i bash "$0" "$@"; fi

commit="$(git rev-parse HEAD)"
image="mathalea-verification:${commit:0:12}"
rm -rf "$SORTIE"
mkdir -p "$SORTIE"
contexte="$(mktemp -d)"
lots=(longues code ecrans-a ecrans-b appareils)
# Seulement les machines de ce commit : une autre session peut vérifier le sien
nettoyer() {
  rm -rf "$contexte"
  for l in "${lots[@]}"; do docker rm -f "verification-${commit:0:12}-$l" > /dev/null 2>&1 || true; done
  # La dernière image reste sous le nom « derniere » : dépendances et moteur en cache
  docker image rm "$image" > /dev/null 2>&1 || true
}
trap nettoyer EXIT

echo "Commit $(git log -1 --format='%h %s')"
git archive "$commit" package.json pnpm-lock.yaml moteur | tar -xf - -C "$contexte"
git show "$commit:scripts/moteur.sh" > "$contexte/moteur.sh"
git bundle create -q "$contexte/depot.bundle" HEAD
# Disque de la machine Docker : une app compilée par lot. Plein, des suites
# échouent sans rapport avec l'app (23 décembre 2026).
libre="$(docker run --rm ubuntu:24.04 df -BG --output=avail / | tail -1 | tr -dc 0-9)"
[ "$libre" -ge 45 ] || { echo "Disque de Docker presque plein : $libre Go libres, il en faut 45 (colima stop, puis colima start --disk <taille plus grande>, sans perte)."; exit 1; }
typst="$(sed -nE 's/^typst = "([0-9.]+)"/\1/p' src-tauri/Cargo.toml)"
echo "Préparation (dépendances, moteur) : $SORTIE/image.log"
docker build --build-arg "TYPST=$typst" -t "$image" -f scripts/verification-locale/Dockerfile "$contexte" > "$SORTIE/image.log" 2>&1 \
  || { tail -30 "$SORTIE/image.log"; echo "Préparation en échec : $SORTIE/image.log"; exit 1; }

ancienne="$(docker image inspect -f '{{.Id}}' mathalea-verification:derniere 2> /dev/null || true)"
docker tag "$image" mathalea-verification:derniere
if [ -n "$ancienne" ] && [ "$ancienne" != "$(docker image inspect -f '{{.Id}}' "$image")" ]; then docker image rm "$ancienne" > /dev/null 2>&1 || true; fi

# Une étape absente de ces listes n'est jouée par aucun lot : le bilan le voit
lot_de() {
  case "$1" in
    longues) echo 'az-1|az-2|az-3|formats|formats-fin' ;;
    code) echo 'check|test|cargo|claviers|compat-ios15|saisie-champs' ;;
    ecrans-a) echo 'reponses-elements|defilement|un-toucher|terminer-passees|barre-clavier|regressions|changer-appareil|classe-qr|fiches|exercice-inconnu|mise-a-jour|session-qr|ouverture-paliers|paliers|parties|papier|correction-parcours|revisions' ;;
    ecrans-b) echo 'evaluation-annoncee|evaluation-gardee|test-niveau|test-niveau-reel|couleurs-reponse|reessayer|etapes|bilan-ceinture|barrettes|accueil-action|reprise-ecran|retour|auteurs|signalement|references|catalogue-moteur|impression|impression-parcours|recherche-impression-chapitre|interface|esquisse-doigt' ;;
    appareils) echo 'complet|explorer|defilement-ecrans|explorer-pays|app-bureau|mise-a-jour-moteur' ;;
  esac
}
jouer() {
  local l="$1" nom="verification-${commit:0:12}-$1" code=0
  docker run --name "$nom" --init --shm-size=2g --security-opt seccomp=unconfined \
    -e TOUT=1 -e SORTIE=/home/essai/sortie -e LOT="$(lot_de "$l")" "$image" \
    bash -c 'cd app && bash scripts/verifier-release.sh' > "$SORTIE/$l.log" 2>&1 || code=$?
  docker cp -q "$nom:/home/essai/sortie" "$SORTIE/$l" 2> /dev/null || true
  echo "$code" > "$SORTIE/$l.code"
  echo "  $l : $([ "$code" = 0 ] && echo vert || echo "ÉCHEC, $SORTIE/$l.log") ($(date +%H:%M))"
}
echo "Vérification en cinq lots ($(date +%H:%M))"
pids=()
for l in "${lots[@]}"; do jouer "$l" & pids+=($!); done
wait "${pids[@]}"

# Bilan : chaque étape de verifier-release.sh doit avoir été jouée et verte
cat "$SORTIE"/*/etapes.txt 2> /dev/null | sort -u > "$SORTIE/attendues.txt"
cat "$SORTIE"/*/vertes.txt 2> /dev/null | sort -u > "$SORTIE/vertes.txt"
manquantes="$(comm -23 "$SORTIE/attendues.txt" "$SORTIE/vertes.txt" | tr '\n' ' ')"
codes="$(cat "$SORTIE"/*.code | sort -u | tr '\n' ' ')"
n="$(grep -c . "$SORTIE/vertes.txt" || true)"
if [ -n "$manquantes" ] || [ "$codes" != "0 " ] || [ "$n" -lt 50 ]; then
  echo "À CORRIGER AVANT LA PUBLICATION ($n vertes) : ${manquantes:-voir les journaux de $SORTIE}"
  exit 1
fi
echo "TOUT VERT : $n étapes."
verifie="$(node -e 'console.log(JSON.stringify({ empreinte: process.argv[1], etapes: Number(process.argv[2]), le: new Date().toISOString() }))' "$(bash scripts/empreinte-code.sh "$commit")" "$n")"
echo "$verifie" > "$SORTIE/verifie.json"
if [ -f "$demande" ]; then
  node -e '
    const fs = require("fs"), [f, v] = process.argv.slice(1)
    fs.writeFileSync(f, JSON.stringify({ ...JSON.parse(fs.readFileSync(f, "utf8")), verifie: JSON.parse(v) }, null, 2) + "\n")
  ' "$demande" "$verifie"
  echo "$demande complétée : la commiter seule, puis pousser la branche."
else
  echo "Pas de demande ($demande) ; à y ajouter le moment venu : \"verifie\": $verifie"
fi
