#!/usr/bin/env bash
# Install the Kubernetes render tools the release gates need, at the SAME pins
# CI uses (ci.yml "Install kustomize + kubeconform", reusable-helm-deploy.yml),
# so `pnpm release:gate`, `pnpm audit:network-policy-render`,
# `pnpm audit:guardrail-flags-render` and `pnpm ci:k8s-validate` can be proven
# locally before a push instead of failing RENDER-TOOL-MISSING. helm is pinned
# here (CI takes the ubuntu runner's) and its sha256 is verified.
#
#   scripts/dev/install-k8s-render-tools.sh              # into /usr/local/bin
#   INSTALL_DIR=~/.local/bin scripts/dev/install-k8s-render-tools.sh
set -euo pipefail

KUSTOMIZE_VERSION="${KUSTOMIZE_VERSION:-5.6.0}"
KUBECONFORM_VERSION="${KUBECONFORM_VERSION:-0.6.7}"
HELM_VERSION="${HELM_VERSION:-3.16.4}"
INSTALL_DIR="${INSTALL_DIR:-/usr/local/bin}"

case "$(uname -s)-$(uname -m)" in
  Linux-x86_64) os=linux; arch=amd64 ;;
  Linux-aarch64) os=linux; arch=arm64 ;;
  Darwin-x86_64) os=darwin; arch=amd64 ;;
  Darwin-arm64) os=darwin; arch=arm64 ;;
  *) echo "unsupported platform: $(uname -s)-$(uname -m)" >&2; exit 1 ;;
esac

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
mkdir -p "$INSTALL_DIR"

echo "kustomize v${KUSTOMIZE_VERSION}"
curl -sSfL "https://github.com/kubernetes-sigs/kustomize/releases/download/kustomize%2Fv${KUSTOMIZE_VERSION}/kustomize_v${KUSTOMIZE_VERSION}_${os}_${arch}.tar.gz" \
  | tar -xz -C "$work" kustomize
install -m 0755 "$work/kustomize" "$INSTALL_DIR/kustomize"

echo "kubeconform v${KUBECONFORM_VERSION}"
curl -sSfL "https://github.com/yannh/kubeconform/releases/download/v${KUBECONFORM_VERSION}/kubeconform-${os}-${arch}.tar.gz" \
  | tar -xz -C "$work" kubeconform
install -m 0755 "$work/kubeconform" "$INSTALL_DIR/kubeconform"

echo "helm v${HELM_VERSION}"
curl -sSfL "https://get.helm.sh/helm-v${HELM_VERSION}-${os}-${arch}.tar.gz" -o "$work/helm.tgz"
curl -sSfL "https://get.helm.sh/helm-v${HELM_VERSION}-${os}-${arch}.tar.gz.sha256sum" -o "$work/helm.sha256"
(cd "$work" && echo "$(cut -d' ' -f1 helm.sha256)  helm.tgz" | sha256sum -c - >/dev/null)
tar -xzf "$work/helm.tgz" -C "$work" "${os}-${arch}/helm"
install -m 0755 "$work/${os}-${arch}/helm" "$INSTALL_DIR/helm"

echo "installed into $INSTALL_DIR:"
"$INSTALL_DIR/kustomize" version
"$INSTALL_DIR/kubeconform" -v
"$INSTALL_DIR/helm" version --short
