#!/usr/bin/env bash
set -euo pipefail

if [[ "${1:-}" != --apply || ! "${2:-}" =~ ^GRP[0-9]{2}$ || $# -ne 2 ]]; then
  printf 'Usage : tools/render.sh --apply GRP03\n' >&2
  exit 2
fi

cd "$(dirname "$0")/.."
group=$2
number=${group#GRP}
lower=${group,,}

# Seuls les fichiers de configuration dans vars/ sont modifiés. Les guides
# gardent leurs exemples et leurs noms de fichiers génériques.
for file in vars/*; do
  [[ -f "$file" ]] || continue
  sed -i \
    -e "s/{{GRPnn}}/$group/g" \
    -e "s/{{nn}}/$number/g" \
    -e "s/{{grpnn}}/$lower/g" \
    "$file"
done
printf 'Variables du groupe mises à jour dans vars/ : %s\n' "$group"
