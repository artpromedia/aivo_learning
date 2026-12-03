#!/usr/bin/env bash
# =============================================================================
# scripts/aivoos/fetch-release-apk.sh — fetch AND VERIFY the signed AIVO
# release APK before it is allowed into an AivoOS image.
# -----------------------------------------------------------------------------
# An image without the verified app is not AivoOS, and an image with an
# UNVERIFIED app is worse — so every path here FAILS CLOSED. This script
# never fabricates a verification result: each check either runs with real
# tooling or the script refuses with the exact reason and remedy.
#
# Verification performed (strongest available, in order):
#   Signature  — apksigner verify --print-certs (APK Signature Scheme v2/v3,
#                the real check) when apksigner is available; otherwise a
#                v1-only fallback: extract META-INF/*.{RSA,DSA,EC} with unzip
#                and print the signer cert via openssl pkcs7. BOTH paths
#                compare the signer cert SHA-256 against the REQUIRED
#                expected fingerprint (env AIVO_PAD_APK_CERT_SHA256) —
#                printing a cert without comparing it verifies nothing.
#                An APK signed only with v2/v3 has no META-INF signature
#                entries: the fallback cannot see it and FAILS CLOSED
#                telling the operator to install apksigner.
#   Package    — must be exactly com.aivo.mobile, via aapt2/aapt dump
#                badging or apkanalyzer. Without any of those, the best a
#                plain unzip/strings parse can do is prove the UTF-16 string
#                pool of AndroidManifest.xml and resources.arsc both contain
#                the exact string — that is treated as a WEAK check and the
#                script still FAILS CLOSED (a string-pool hit is not the
#                manifest package attribute), telling the operator to
#                install aapt2. No silent downgrade.
#
# Usage:
#   fetch-release-apk.sh <dest-path>
#     dest-path: where the verified APK is installed, e.g.
#       os/aivoos/device/aivo/pad/prebuilts/AivoLearning/AivoLearning.apk
#
# Environment:
#   AIVO_PAD_APK_URL          https URL of the signed release APK (EAS build
#                             artifact / release store), OR
#   AIVO_PAD_APK_FILE         local path to an already-downloaded APK.
#                             (exactly one source is required)
#   AIVO_PAD_APK_CERT_SHA256  REQUIRED. Expected signing-cert SHA-256, hex,
#                             case/colon-insensitive. From the EAS Android
#                             keystore (same cert the Play listing pins);
#                             related: AIVO_PAD_APK_CHECKSUM used by the QR
#                             payload is the URL-SAFE BASE64 of this digest.
#   AIVO_PAD_APK_SHA256       optional whole-file SHA-256 to pin an exact
#                             artifact byte-for-byte.
# =============================================================================
set -euo pipefail

PKG="com.aivo.mobile"

say()  { printf '[fetch-release-apk] %s\n' "$*"; }
fail() { printf '[fetch-release-apk] FAIL: %s\n' "$*" >&2; exit 1; }

[ $# -eq 1 ] || {
  say "usage: fetch-release-apk.sh <dest-path>"
  say "env:   AIVO_PAD_APK_URL or AIVO_PAD_APK_FILE (source, one required)"
  say "       AIVO_PAD_APK_CERT_SHA256 (expected signer cert sha256, required)"
  say "       AIVO_PAD_APK_SHA256 (optional whole-file pin)"
  exit 1
}
DEST="$1"

# ---- required inputs (fail closed with remedies) ----------------------------
EXPECTED_CERT="${AIVO_PAD_APK_CERT_SHA256:-}"
[ -n "$EXPECTED_CERT" ] || fail \
  "AIVO_PAD_APK_CERT_SHA256 is unset — the expected signing-cert SHA-256 is \
what makes signature verification meaningful. Get it from the EAS Android \
credentials (expo.dev → project → credentials → keystore) and export it. \
Refusing to fetch an APK we cannot pin."
# normalize: lowercase, strip colons/spaces
EXPECTED_CERT="$(printf '%s' "$EXPECTED_CERT" | tr -d ': ' | tr '[:upper:]' '[:lower:]')"
printf '%s' "$EXPECTED_CERT" | grep -Eq '^[0-9a-f]{64}$' \
  || fail "AIVO_PAD_APK_CERT_SHA256 is not a 64-hex-char SHA-256"

SRC_URL="${AIVO_PAD_APK_URL:-}"
SRC_FILE="${AIVO_PAD_APK_FILE:-}"
if [ -z "$SRC_URL" ] && [ -z "$SRC_FILE" ]; then
  fail "no APK source: set AIVO_PAD_APK_URL (EAS release artifact URL) or \
AIVO_PAD_APK_FILE (local path). Refusing to invent an APK."
fi
if [ -n "$SRC_URL" ] && [ -n "$SRC_FILE" ]; then
  fail "both AIVO_PAD_APK_URL and AIVO_PAD_APK_FILE set — pick one source"
fi

command -v unzip >/dev/null 2>&1 || fail "unzip is required (apt-get install unzip)"

workdir="$(mktemp -d)"
trap 'rm -rf "$workdir"' EXIT
APK="$workdir/candidate.apk"

# ---- fetch ------------------------------------------------------------------
if [ -n "$SRC_URL" ]; then
  case "$SRC_URL" in
    https://*) : ;;
    *) fail "AIVO_PAD_APK_URL must be https:// (got: ${SRC_URL%%:*}://…)" ;;
  esac
  command -v curl >/dev/null 2>&1 || fail "curl is required to fetch AIVO_PAD_APK_URL"
  say "fetching $SRC_URL"
  curl -sSfL --proto '=https' --max-time 600 -o "$APK" "$SRC_URL" \
    || fail "download failed: $SRC_URL"
else
  [ -f "$SRC_FILE" ] || fail "AIVO_PAD_APK_FILE not found: $SRC_FILE"
  cp -- "$SRC_FILE" "$APK"
fi

# ---- basic shape ------------------------------------------------------------
# A listing or a string dump is read in full before grep looks at it. Piped
# into `grep -q`, the writer is cut off at the first hit and dies of SIGPIPE,
# and under pipefail that reads as "not found". AndroidManifest.xml is an
# early entry, so a real APK's listing was refused that way.
[ "$(head -c 2 "$APK" | tr -d '\000')" = "PK" ] || fail "not a zip/APK (bad magic)"
apk_listing="$(unzip -l "$APK" 2>/dev/null)" || fail "corrupt zip/APK"
grep -q 'AndroidManifest.xml' <<< "$apk_listing" || fail "no AndroidManifest.xml — not an APK"

apk_sha256="$(sha256sum "$APK" | awk '{print $1}')"
say "candidate sha256=$apk_sha256"
if [ -n "${AIVO_PAD_APK_SHA256:-}" ]; then
  want="$(printf '%s' "$AIVO_PAD_APK_SHA256" | tr '[:upper:]' '[:lower:]')"
  [ "$apk_sha256" = "$want" ] || fail "whole-file sha256 mismatch: got $apk_sha256 want $want"
  say "whole-file sha256 pin OK"
fi

# ---- locate optional Android tooling ---------------------------------------
find_build_tool() {
  # $1 = tool name; searches PATH then the newest ANDROID build-tools dir.
  if command -v "$1" >/dev/null 2>&1; then command -v "$1"; return 0; fi
  local sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
  if [ -n "$sdk" ] && [ -d "$sdk/build-tools" ]; then
    local hit
    hit="$(find "$sdk/build-tools" -maxdepth 2 -name "$1" -type f 2>/dev/null | sort -V | tail -n1)"
    [ -n "$hit" ] && { printf '%s\n' "$hit"; return 0; }
  fi
  return 1
}

# ---- signature verification (fail closed) -----------------------------------
verified_sig=0
if APKSIGNER="$(find_build_tool apksigner)"; then
  say "verifying signature with apksigner ($APKSIGNER)"
  sig_out="$("$APKSIGNER" verify --print-certs "$APK")" \
    || fail "apksigner verify FAILED — APK signature invalid"
  # apksigner prints: Signer #1 certificate SHA-256 digest: <hex>
  got_cert="$(printf '%s\n' "$sig_out" \
    | sed -n 's/^Signer #1 certificate SHA-256 digest: \([0-9a-fA-F]*\)$/\1/p' \
    | head -n1 | tr '[:upper:]' '[:lower:]')"
  [ -n "$got_cert" ] || fail "could not parse signer cert digest from apksigner output"
  [ "$got_cert" = "$EXPECTED_CERT" ] \
    || fail "signer cert mismatch: got $got_cert want $EXPECTED_CERT — this is NOT the AIVO release keystore"
  say "signature OK (apksigner, signer cert sha256 matches)"
  verified_sig=1
else
  command -v openssl >/dev/null 2>&1 \
    || fail "neither apksigner nor openssl available — cannot verify the APK signature. \
Install Android build-tools (apksigner) or openssl. Refusing unverified APK."
  say "apksigner not found — v1 (JAR) signature cert fallback via unzip+openssl"
  sig_entry="$(unzip -l "$APK" | awk '{print $4}' \
    | grep -Ei '^META-INF/.*\.(RSA|DSA|EC)$' | head -n1 || true)"
  if [ -z "$sig_entry" ]; then
    fail "APK has no META-INF v1 signature block (v2/v3-only signing — normal \
for modern release APKs). The openssl fallback CANNOT verify scheme v2/v3; \
install apksigner (Android build-tools). Refusing unverified APK."
  fi
  unzip -p "$APK" "$sig_entry" > "$workdir/sig.der" || fail "cannot extract $sig_entry"
  openssl pkcs7 -inform DER -in "$workdir/sig.der" -print_certs -out "$workdir/certs.pem" \
    || fail "openssl could not parse the signature block"
  got_cert="$(openssl x509 -in "$workdir/certs.pem" -noout -fingerprint -sha256 \
    | sed 's/^.*=//' | tr -d ':' | tr '[:upper:]' '[:lower:]')"
  [ -n "$got_cert" ] || fail "could not compute signer cert fingerprint"
  [ "$got_cert" = "$EXPECTED_CERT" ] \
    || fail "signer cert mismatch (v1 block): got $got_cert want $EXPECTED_CERT"
  say "signature cert OK (v1 fallback — NOTE: cert identity checked; full v2/v3"
  say "block integrity requires apksigner and was NOT checked here)"
  verified_sig=1
fi
[ "$verified_sig" = "1" ] || fail "signature unverified (unreachable)"

# ---- package name verification (fail closed) --------------------------------
pkg_verified=0
if AAPT="$(find_build_tool aapt2)" || AAPT="$(find_build_tool aapt)"; then
  say "verifying package name with $(basename "$AAPT")"
  got_pkg="$("$AAPT" dump badging "$APK" 2>/dev/null \
    | sed -n "s/^package: name='\([^']*\)'.*/\1/p" | head -n1)"
  [ "$got_pkg" = "$PKG" ] || fail "package name mismatch: got '${got_pkg:-<none>}' want '$PKG'"
  pkg_verified=1
elif APKANALYZER="$(find_build_tool apkanalyzer)"; then
  say "verifying package name with apkanalyzer"
  got_pkg="$("$APKANALYZER" manifest application-id "$APK" 2>/dev/null | tr -d '[:space:]')"
  [ "$got_pkg" = "$PKG" ] || fail "package name mismatch: got '${got_pkg:-<none>}' want '$PKG'"
  pkg_verified=1
else
  # Best possible with plain unzip/strings: exact-string presence in the
  # binary manifest AND resources.arsc string pools (UTF-16LE or UTF-8).
  # Deliberately NOT accepted as verification — presence is not the package
  # attribute — so this branch reports what it found and still fails closed.
  in_manifest=no; in_arsc=no
  if command -v strings >/dev/null 2>&1; then
    if grep -qx "$PKG" <<< "$(unzip -p "$APK" AndroidManifest.xml | strings -e l)" \
       || grep -qx "$PKG" <<< "$(unzip -p "$APK" AndroidManifest.xml | strings)"; then
      in_manifest=yes
    fi
    if grep -q resources.arsc <<< "$apk_listing"; then
      if grep -qx "$PKG" <<< "$(unzip -p "$APK" resources.arsc | strings -e l)" \
         || grep -qx "$PKG" <<< "$(unzip -p "$APK" resources.arsc | strings)"; then
        in_arsc=yes
      fi
    fi
  fi
  fail "no aapt2/aapt/apkanalyzer available — cannot STRONGLY verify the \
package name. Weak string-pool probe: manifest=$in_manifest resources=$in_arsc \
(informational only). Install Android build-tools (aapt2) and re-run. \
Refusing to install an APK whose package identity is unproven."
fi
[ "$pkg_verified" = "1" ] || fail "package unverified (unreachable)"

# ---- install ----------------------------------------------------------------
mkdir -p "$(dirname "$DEST")"
cp -- "$APK" "$DEST"
printf '%s  %s\n' "$apk_sha256" "$(basename "$DEST")" > "${DEST}.sha256"
say "OK — verified APK installed at $DEST"
say "    sha256=$apk_sha256 (recorded in ${DEST}.sha256)"
say "    signer-cert sha256=$EXPECTED_CERT package=$PKG"
