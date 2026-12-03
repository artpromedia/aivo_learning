#!/usr/bin/env bash
# =============================================================================
# scripts/aivoos/check-sepolicy.sh — static CI gate: no permissive SELinux
# can ever reach a -user (production) AivoOS build.
# -----------------------------------------------------------------------------
# Enforced invariants (see os/aivoos/device/aivo/pad/sepolicy/):
#   1. Every `permissive <domain>;` statement in any .te file under os/aivoos
#      must be wrapped in userdebug_or_eng(`…') — that is the ONLY sanctioned
#      bring-up mechanism, and it is compiled out of -user policy.
#   2. No file under os/aivoos may put selinux=permissive /
#      androidboot.selinux=permissive on a kernel cmdline or bootconfig
#      (androidboot.selinux is left at its default: enforcing).
#   3. No *-user product config may set a SELinux-weakening board/kernel
#      variable (BOARD_KERNEL_CMDLINE/BOARD_BOOTCONFIG with permissive).
#
# Exit 0 = clean. Exit 1 = violation(s), each printed as file:line.
# Runs in .github/workflows/aivoos-ci.yml on every PR touching os/aivoos.
# =============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" >/dev/null 2>&1 && pwd)"
REPO_ROOT="$(cd -- "${SCRIPT_DIR}/../.." >/dev/null 2>&1 && pwd)"
AIVOOS="${REPO_ROOT}/os/aivoos"

[ -d "$AIVOOS" ] || { echo "[check-sepolicy] FAIL: $AIVOOS missing" >&2; exit 1; }

violations=0
violate() { printf '[check-sepolicy] VIOLATION %s\n' "$*" >&2; violations=$((violations + 1)); }
say()     { printf '[check-sepolicy] %s\n' "$*"; }

# ---- 1. permissive statements in .te files outside userdebug_or_eng ---------
# Line-based scan tracking the userdebug_or_eng(` … ') m4 block. The wrapped
# form is the sanctioned bring-up escape hatch; anything else fails.
while IFS= read -r te; do
  awk -v file="${te#"$REPO_ROOT"/}" '
    BEGIN { inside = 0; bad = 0 }
    {
      line = $0
      sub(/#.*$/, "", line)                       # strip comments
      if (line ~ /userdebug_or_eng\(/) { inside = 1 }
      if (inside == 0 && line ~ /(^|[[:space:];])permissive[[:space:]]+[A-Za-z0-9_]+[[:space:]]*;/) {
        printf "%s:%d: unguarded `permissive` (must be userdebug_or_eng-wrapped): %s\n", file, NR, $0
        bad = 1
      }
      # closing quote of the m4 block: '"'"')'"'"' possibly with trailing text
      if (inside == 1 && line ~ /'\''\)/) { inside = 0 }
    }
    END { exit bad }
  ' "$te" || violate "in $te"
done < <(find "$AIVOOS" -name '*.te' -type f | sort)

# ---- 2. selinux=permissive anywhere under os/aivoos -------------------------
# Scans everything a build can consume (mk/rc/te/contexts/sh/yml/Dockerfile);
# markdown docs are excluded and `#` comments are stripped — prose ABOUT the
# ban is not a violation, code carrying it is.
while IFS= read -r hit; do
  file="${hit%%:*}"; rest="${hit#*:}"; line="${rest%%:*}"; content="${rest#*:}"
  code="${content%%#*}"
  if grep -Eq '(androidboot\.)?selinux=permissive' <<< "$code"; then
    violate "kernel-cmdline permissive: ${file#"$REPO_ROOT"/}:$line: $code"
  fi
done < <(grep -RIn --exclude-dir=.git --exclude='*.md' \
          -E '(androidboot\.)?selinux=permissive' "$AIVOOS" || true)

# ---- 3. -user product configs must not weaken SELinux -----------------------
# Any mk that a *-user lunch combo can reach (the whole device tree — user
# and userdebug share these files, so NONE of them may carry a weakening
# variable; variant-conditional weakening would need ifeq TARGET_BUILD_VARIANT
# which we also reject for selinux settings). `#` comments stripped as above.
while IFS= read -r hit; do
  file="${hit%%:*}"; rest="${hit#*:}"; line="${rest%%:*}"; content="${rest#*:}"
  code="${content%%#*}"
  if grep -Eq \
      '(BOARD_KERNEL_CMDLINE|BOARD_BOOTCONFIG|PRODUCT_DEFAULT_PROPERTY_OVERRIDES).*permissive' <<< "$code"; then
    violate "board/kernel SELinux weakening in product config: ${file#"$REPO_ROOT"/}:$line: $code"
  fi
done < <(grep -RIn --include='*.mk' -E \
          '(BOARD_KERNEL_CMDLINE|BOARD_BOOTCONFIG|PRODUCT_DEFAULT_PROPERTY_OVERRIDES).*permissive' \
          "$AIVOOS" || true)

# ---- 4. sanity: the guarded bring-up permissive still exists (informational)
# Captured, then searched: piped into `grep -q`, the first grep could be cut
# off at the hit, and pipefail would print the note for a permissive that is
# there.
guarded="$(grep -RIn -A2 'userdebug_or_eng(' "$AIVOOS/device/aivo/pad/sepolicy" 2>/dev/null || true)"
if ! grep -q 'permissive aivoos_provision' <<< "$guarded"; then
  say "note: no userdebug_or_eng-guarded bring-up permissive found (fine if the"
  say "      domain has been fully tightened; smoke.sh enforcing gate still applies)"
fi

if [ "$violations" -gt 0 ]; then
  say "FAIL: $violations violation(s) — a -user AivoOS build must be fully enforcing"
  exit 1
fi
say "PASS: no unguarded permissive domains, no permissive kernel cmdline;"
say "      -user builds are SELinux-enforcing by construction"
