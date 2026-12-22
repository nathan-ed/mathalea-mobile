#!/usr/bin/env bash
# Construit le moteur MathALÉA embarquable et le copie dans static/moteur.
# Source : MathALÉA au commit moteur/COMMIT, plus les fichiers de moteur/
# (voir moteur/README.md). Le clone est gardé dans MATHALEA_CACHE pour les
# constructions suivantes.
set -euo pipefail
racine="$(cd "$(dirname "$0")/.." && pwd)"
commit="$(cat "$racine/moteur/COMMIT")"
mathalea="${MATHALEA_CACHE:-${XDG_CACHE_HOME:-$HOME/.cache}/mathalea-mobile/mathalea}"

if [ ! -e "$mathalea/.git" ]; then
  mkdir -p "$(dirname "$mathalea")"
  git clone --filter=blob:none --no-checkout https://forge.apps.education.fr/coopmaths/mathalea.git "$mathalea"
fi
cd "$mathalea"
git cat-file -e "$commit^{commit}" 2>/dev/null || git fetch origin "$commit"
# Clone réservé à ce script : remis à l'état exact du commit à chaque fois
git checkout -q -f "$commit"
git clean -q -fd -e node_modules
cp -r "$racine/moteur/fichiers/." .

# Version : date, commit de MathALÉA, empreinte des fichiers de moteur/
empreinte="$(cd "$racine/moteur" && find . -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum | sha256sum | cut -c1-7)"
export MOTEUR_VERSION="$(date -u +%F)+${commit:0:9}.$empreinte"

# millesimaths : historique réécrit le 22 décembre 2026, le commit demandé par
# MathALÉA n'est plus dans aucune branche et le clone de pnpm ne le trouve pas.
# La forge le donne encore par son numéro : copie locale où une branche le garde.
millesimaths=https://forge.apps.education.fr/buchetsandrine/millesimaths.git
voulu="$(grep -om1 'millesimaths\.git#[0-9a-f]\{40\}' package.json | cut -d'#' -f2 || true)"
copie="$(dirname "$mathalea")/millesimaths.git"
if [ -n "$voulu" ] && ! git --git-dir="$copie" cat-file -e "$voulu^{commit}" 2>/dev/null; then
  [ -d "$copie" ] || git init -q --bare "$copie"
  git --git-dir="$copie" fetch -q "$millesimaths" "+$voulu:refs/heads/moteur-$voulu"
fi
[ -n "$voulu" ] || copie="$millesimaths"

# instrumenpoche a quitté git.sesamath.net pour la forge (MathALÉA 786037853a,
# 18 décembre 2026) : les commits d'avant gardent l'ancienne adresse, où leur
# version n'existe plus. Même dépôt, même commit.
GIT_CONFIG_COUNT=2 \
GIT_CONFIG_KEY_0=url.https://forge.apps.education.fr/sesamath/instrumenpoche.git.insteadOf \
GIT_CONFIG_VALUE_0=https://git.sesamath.net/sesamath/instrumenpoche.git \
GIT_CONFIG_KEY_1="url.$copie.insteadOf" \
GIT_CONFIG_VALUE_1="$millesimaths" \
  pnpm install --frozen-lockfile
pnpm makeJson
pnpm build:moteur

rm -rf "$racine/static/moteur"
cp -r "$mathalea/dist-moteur" "$racine/static/moteur"
echo "Moteur $(node -p "require('$racine/static/moteur/manifest.json').version") copié dans static/moteur."
