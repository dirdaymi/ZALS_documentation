#!/usr/bin/env bash
set -u

cd "$(dirname "$0")/.." || exit 1
shopt -s nullglob globstar

pattern='^(P[0-6]|BA|BB)(-[SCB]?[0-9]+)?-[0-9]{2}(-[A-Za-z_]+)?_[A-Za-z0-9.-]+_[0-9]{8}_(soufiane|louki|zakaria|anouar)\.(png|txt|html|csv|json|pdf)$'
failed=0
count=0

for file in evidence/**/*; do
  [[ -f "$file" && "${file##*/}" != .gitkeep && "$file" != evidence/INDEX.md ]] || continue
  ((count += 1))
  name=${file##*/}
  if [[ ! "$name" =~ $pattern ]]; then
    printf 'Nom non conforme : %s\n' "$file"
    failed=1
  fi
  if ! grep -Fq -- "$file" evidence/INDEX.md; then
    printf 'Absent de evidence/INDEX.md : %s\n' "$file"
    failed=1
  fi
done

if (( failed == 0 )); then
  printf '%s preuve(s) vérifiée(s).\n' "$count"
fi
exit "$failed"
