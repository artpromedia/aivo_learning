#!/usr/bin/env bash
# X-08: Pinned, SHA-256-verified Syft installer (no mutable branch `install.sh`).
#
# Downloads the pinned Anchore Syft release tarball, verifies its SHA-256 digest
# strictly before extraction, installs the binary, and optionally writes a JSON
# provenance record identifying the verified tool digest and candidate SHA.
# A digest mismatch aborts before extraction or installation (fail closed).
set -euo pipefail

SYFT_VERSION="${SYFT_VERSION:-1.51.1}"
SYFT_SHA256="${SYFT_SHA256:-8fcb33017a0dc1058298c923c436d19dfa68ae93968e0b423248542e3afb9fc3}"
DEST_DIR="/usr/local/bin"
LOCAL_TARBALL=""
PROVENANCE_OUT=""
CANDIDATE_SHA="${GITHUB_SHA:-}"
TARGET_REF="${TARGET_REF:-monorepo}"

while [ "$#" -gt 0 ]; do
  case "$1" in
    --version) SYFT_VERSION="$2"; shift 2 ;;
    --expected-sha256) SYFT_SHA256="$2"; shift 2 ;;
    --dest) DEST_DIR="$2"; shift 2 ;;
    --tarball) LOCAL_TARBALL="$2"; shift 2 ;;
    --provenance-out) PROVENANCE_OUT="$2"; shift 2 ;;
    --candidate-sha) CANDIDATE_SHA="$2"; shift 2 ;;
    --target) TARGET_REF="$2"; shift 2 ;;
    *) echo "Unknown argument: $1" >&2; exit 2 ;;
  esac
done

if [[ ! "${SYFT_VERSION}" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "::error title=Invalid SYFT_VERSION::Expected semver X.Y.Z, got '${SYFT_VERSION}'" >&2
  exit 1
fi
if [[ ! "${SYFT_SHA256}" =~ ^[0-9a-f]{64}$ ]]; then
  echo "::error title=Invalid SYFT_SHA256::Expected 64 lowercase hex chars, got '${SYFT_SHA256}'" >&2
  exit 1
fi

WORK_DIR="$(mktemp -d)"
trap 'rm -rf "${WORK_DIR}"' EXIT

TARBALL_NAME="syft_${SYFT_VERSION}_linux_amd64.tar.gz"
TARBALL_PATH="${WORK_DIR}/${TARBALL_NAME}"

if [ -n "${LOCAL_TARBALL}" ]; then
  cp "${LOCAL_TARBALL}" "${TARBALL_PATH}"
else
  URL="https://github.com/anchore/syft/releases/download/v${SYFT_VERSION}/${TARBALL_NAME}"
  curl -sSfL --retry 3 -o "${TARBALL_PATH}" "${URL}"
fi

if ! printf '%s  %s\n' "${SYFT_SHA256}" "${TARBALL_PATH}" | sha256sum --check --strict - >/dev/null; then
  ACTUAL_SHA256="$(sha256sum "${TARBALL_PATH}" | awk '{print $1}')"
  echo "::error title=Syft digest mismatch::Expected ${SYFT_SHA256}, got ${ACTUAL_SHA256} for ${TARBALL_NAME}. Refusing to install or sign." >&2
  exit 1
fi

tar -xzf "${TARBALL_PATH}" -C "${WORK_DIR}" syft
mkdir -p "${DEST_DIR}"
if [ -w "${DEST_DIR}" ]; then
  install -m 0755 "${WORK_DIR}/syft" "${DEST_DIR}/syft"
else
  sudo install -m 0755 "${WORK_DIR}/syft" "${DEST_DIR}/syft"
fi

BINARY_SHA256="$(sha256sum "${DEST_DIR}/syft" | awk '{print $1}')"

if [ -n "${PROVENANCE_OUT}" ]; then
  mkdir -p "$(dirname "${PROVENANCE_OUT}")"
  node -e '
    const fs = require("node:fs");
    const [out, version, tarballSha256, binarySha256, candidateSha, target] = process.argv.slice(1);
    const doc = {
      schema: "aivo.sbom-tool-provenance/v1",
      tool: "syft",
      version,
      tarballSha256,
      binarySha256,
      candidateSha: candidateSha || null,
      target,
      verifiedAt: new Date().toISOString(),
    };
    fs.writeFileSync(out, JSON.stringify(doc, null, 2) + "\n");
  ' "${PROVENANCE_OUT}" "${SYFT_VERSION}" "${SYFT_SHA256}" "${BINARY_SHA256}" "${CANDIDATE_SHA}" "${TARGET_REF}"
fi

echo "Verified syft v${SYFT_VERSION} (tarball sha256:${SYFT_SHA256}, binary sha256:${BINARY_SHA256})"
