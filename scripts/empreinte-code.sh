#!/usr/bin/env bash
# Empreinte du code d'un commit, sans la demande de publication elle-même :
# la vérification locale (scripts/verifier-local.sh) l'écrit dans la demande,
# publication.yml la recalcule. Un seul fichier changé depuis, et la demande
# est refusée.
#   bash scripts/empreinte-code.sh [commit]
set -euo pipefail
cd "$(dirname "$0")/.."
git -c core.quotePath=true ls-tree -r --full-tree "${1:-HEAD}" | LC_ALL=C awk -F '\t' '$2 != "publication/demande.json"' | { sha256sum 2>/dev/null || shasum -a 256; } | cut -d' ' -f1
