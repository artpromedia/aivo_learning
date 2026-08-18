#!/usr/bin/env bash
# =============================================================================
# set-clerk-publishable-keys.sh — write Clerk publishable keys into eas.json
# -----------------------------------------------------------------------------
# Publishable keys are PUBLIC identifiers (they ship inside the app bundle),
# so input is visible. Mapping:
#   pk_test_… (staging Clerk instance)   -> development + preview profiles
#   pk_live_… (production Clerk instance) -> production profile
# Press Enter to skip either one. Ends by running the mobile guard tests.
#
# Usage:  bash apps/mobile/scripts/set-clerk-publishable-keys.sh
# =============================================================================
set -euo pipefail
cd "$(dirname "$0")/.."

printf 'Staging publishable key (pk_test_..., Enter to skip): '
IFS= read -r PK_TEST
printf 'Production publishable key (pk_live_..., Enter to skip): '
IFS= read -r PK_LIVE

if [ -n "${PK_TEST}" ]; then
  case "${PK_TEST}" in
    pk_test_??*) : ;;
    *)
      echo "ERROR: staging key must start with pk_test_" >&2
      exit 1
      ;;
  esac
fi
if [ -n "${PK_LIVE}" ]; then
  case "${PK_LIVE}" in
    pk_live_??*) : ;;
    *)
      echo "ERROR: production key must start with pk_live_" >&2
      exit 1
      ;;
  esac
fi
[ -n "${PK_TEST}${PK_LIVE}" ] || {
  echo "Nothing to do."
  exit 0
}

PK_TEST="${PK_TEST}" PK_LIVE="${PK_LIVE}" python3 - <<'PYEOF'
import json, os
eas = json.load(open('eas.json'))
pk_test, pk_live = os.environ.get('PK_TEST', ''), os.environ.get('PK_LIVE', '')
changed = []
for profile, key in [('development', pk_test), ('preview', pk_test), ('production', pk_live)]:
    if not key:
        continue
    env = eas['build'][profile].setdefault('env', {})
    env['EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY'] = key
    changed.append(profile)
json.dump(eas, open('eas.json', 'w'), indent=2, ensure_ascii=False)
print('updated profiles:', ', '.join(changed))
PYEOF

echo "Running guard tests..."
node --experimental-strip-types --test src/__tests__/clerk-native-exclusion.test.ts 2>&1 | tail -4
echo
echo "Next: commit eas.json, then EAS builds pick the keys up automatically."
