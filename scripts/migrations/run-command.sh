#!/usr/bin/env bash
set -euo pipefail

if [ "$#" -ne 1 ] || [ -z "$1" ] || [[ "$1" == *$'\n'* ]]; then
  echo "ERROR: expected one nonempty command without newlines" >&2
  exit 1
fi

read -r -a args <<< "$1"
if [ "${#args[@]}" -eq 0 ]; then
  echo "ERROR: empty command" >&2
  exit 1
fi
for arg in "${args[@]}"; do
  if [[ ! "$arg" =~ ^[a-zA-Z0-9_./:@%+=,-]+$ ]]; then
    echo "ERROR: command contains unsupported shell syntax" >&2
    exit 1
  fi
done
exec "${args[@]}"
