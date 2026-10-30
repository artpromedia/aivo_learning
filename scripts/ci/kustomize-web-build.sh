#!/usr/bin/env bash
set -euo pipefail

shop_image="${1:-}"
if [ -n "${shop_image}" ]; then
  kustomize build .
  exit
fi

kustomize build . | awk '
  BEGIN { keep = 1; emitted = 0 }
  /^---[[:space:]]*$/ {
    if (keep && length(document)) {
      if (emitted) printf "---\n"
      printf "%s", document
      emitted = 1
    }
    document = ""
    keep = 1
    next
  }
  /^  name: (web-shop|aivo-shop-staging-ingress|aivo-shop-ingress)$/ { keep = 0 }
  { document = document $0 "\n" }
  END {
    if (keep && length(document)) {
      if (emitted) printf "---\n"
      printf "%s", document
    }
  }
'
