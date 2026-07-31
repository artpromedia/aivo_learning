#!/usr/bin/env bash
# =============================================================================
# setup-ios-credentials.sh — one-time iOS signing setup for the EAS project.
# =============================================================================
# WHY: the Mobile Build workflow runs
#   eas build --platform all --profile preview --non-interactive
# and apps/mobile/eas.json declares preview as "distribution": "internal",
# which for iOS means AD HOC signing. Ad hoc needs two credential objects
# stored on EAS — an Apple Distribution Certificate and an ad hoc
# provisioning profile for the iOS bundle id (com.aivolearning.aivo, read
# from app.json below; com.aivo.mobile is the ANDROID package, not an Apple
# identity) — and an ad hoc profile is only
# valid for REGISTERED DEVICE UDIDs. Creating them requires an interactive
# Apple sign-in (2FA), which non-interactive CI cannot do, so native-build
# stays RED until an operator runs this once. Android is unaffected: its
# keystore already lives on EAS.
#
# WHAT: preflights the things that silently break this setup (wrong Expo
# account, no org access, zero registered devices), then hands off to the
# interactive `eas credentials` flow and verifies the result with the EXACT
# command CI runs. It never writes, echoes, or stores Apple secrets — the
# .p8 / Apple ID stay between you and Apple/EAS.
#
# RUN on a machine you trust, signed into Apple, from the repo root:
#   bash scripts/ops/setup-ios-credentials.sh
#
# Requires: Node (npx), an Expo account in the org that owns the project,
# and an Apple Developer Program membership with Admin or App Manager role.
# Do NOT run this in a shared/ephemeral container — it authenticates against
# your Apple account.
set -euo pipefail

PROFILE="${PROFILE:-preview}"
MOBILE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../apps/mobile" && pwd)"
EAS="npx --yes eas-cli@latest"

say()  { printf '\n\033[1m==> %s\033[0m\n' "$*"; }
warn() { printf '\033[33m!  %s\033[0m\n' "$*"; }
die()  { printf '\033[31m✖  %s\033[0m\n' "$*" >&2; exit 1; }

cd "$MOBILE_DIR"

# --- 0. Identity from the repo, not from memory -----------------------------
BUNDLE_ID="$(node -p "require('./app.json').expo.ios.bundleIdentifier")"
OWNER="$(node -p "require('./app.json').expo.owner || ''")"
PROJECT_ID="$(node -p "require('./app.json').expo.extra?.eas?.projectId || ''")"
DIST="$(node -p "require('./eas.json').build['${PROFILE}']?.distribution || ''")"

say "Target"
echo "  profile ........ ${PROFILE}  (distribution: ${DIST:-unset})"
echo "  bundle id ...... ${BUNDLE_ID}"
echo "  EAS owner ...... ${OWNER}"
echo "  EAS project .... ${PROJECT_ID}"

[ "${DIST}" = "internal" ] || warn "profile '${PROFILE}' is '${DIST}', not 'internal' — device registration may not apply."

# --- 1. Expo identity + org access ------------------------------------------
say "Checking Expo login"
if ! WHO="$(${EAS} whoami 2>/dev/null)"; then
  echo "Not logged in. Launching interactive login…"
  ${EAS} login
  WHO="$(${EAS} whoami 2>/dev/null)" || die "login did not complete"
fi
echo "  signed in as: ${WHO}"
echo
echo "  This account must be a member of the '${OWNER}' organization,"
echo "  or the credentials will be created on the wrong project and CI"
echo "  (which authenticates with EXPO_TOKEN) will still not find them."
read -r -p "  Is '${WHO}' a member of '${OWNER}'? [y/N] " ok
[[ "${ok}" =~ ^[Yy]$ ]] || die "Add the account to the org first (expo.dev → Organization → Members), then re-run."

# --- 2. Registered devices (the step that silently breaks ad hoc) -----------
say "Checking registered iOS devices"
echo "An ad hoc provisioning profile only installs on UDIDs registered BEFORE"
echo "the profile is created. Zero devices ⇒ a profile nobody can install."
${EAS} device:list || warn "could not list devices (continuing — the next prompt covers it)"
echo
read -r -p "Register a device now? (needed if the list above is empty) [y/N] " reg
if [[ "${reg}" =~ ^[Yy]$ ]]; then
  echo "Choose 'Website' and open the printed URL/QR on the iPhone or iPad."
  ${EAS} device:create
fi

# --- 3. The interactive Apple hand-off --------------------------------------
say "Creating the iOS build credentials"
cat <<'GUIDE'
In the menu that follows:
  1. select the build profile shown above (e.g. preview)
  2. choose  "Build Credentials"
  3. choose  "All: Set up all the required credentials to build your project"
  4. authenticate with Apple

Prefer an App Store Connect API key over an Apple ID password:
  App Store Connect → Users and Access → Integrations → App Store Connect API
  → generate a key with the Admin or App Manager role, download the .p8 ONCE.
(Upload the key to EAS when prompted — submissions use the EAS-MANAGED key.
eas.json carries only the non-secret identifiers "$ASC_APP_ID" /
"$APPLE_TEAM_ID", exported by mobile-release.yml from GitHub vars; no
ascApiKeyPath / key file ever appears in the repo or on a runner.)

Apple limits distribution certificates per team (2–3). If you are at the cap,
EAS offers to revoke one — check with your team first: revoking invalidates
builds signed with it.
GUIDE
read -r -p "Continue to the interactive credentials flow? [y/N] " go
[[ "${go}" =~ ^[Yy]$ ]] || die "Aborted before any Apple call was made. Nothing changed."
${EAS} credentials --platform ios

# --- 4. Verify with the EXACT command CI runs -------------------------------
say "Verifying the way CI will"
echo "Running the same command as .github/workflows/mobile-build.yml:"
echo "  eas build --platform ios --profile ${PROFILE} --non-interactive --no-wait"
read -r -p "Queue that verification build now? [y/N] " ver
if [[ "${ver}" =~ ^[Yy]$ ]]; then
  if ${EAS} build --platform ios --profile "${PROFILE}" --non-interactive --no-wait; then
    say "SUCCESS — iOS credentials resolve non-interactively."
    echo "Re-run the failed 'Mobile Build' job on GitHub; no code change and no"
    echo "new GitHub secret is needed (credentials live on EAS, CI reads them"
    echo "through the existing EXPO_TOKEN)."
  else
    die "Still failing. Capture the output above — if it repeats \"couldn't find
any credentials suitable for internal distribution\", the credentials were
created on a different account/project than '${OWNER}/${PROJECT_ID}'."
  fi
else
  warn "Skipped verification — CI remains unproven until a non-interactive build succeeds."
fi
