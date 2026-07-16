# =============================================================================
# external-secrets — ESO operator + Stakater reloader + ClusterSecretStore.
# Terraform equivalent of scripts/deploy/install-secrets-infra.sh steps 1/3/4;
# both consume the SAME values/manifest files so there is exactly one source
# of truth for the store definition (k8s-secret-store).
# =============================================================================

resource "helm_release" "external_secrets" {
  name             = "external-secrets"
  namespace        = "external-secrets"
  create_namespace = true
  repository       = "https://charts.external-secrets.io"
  chart            = "external-secrets"
  version          = var.eso_chart_version

  values = [file(var.eso_values_file)]
}

resource "helm_release" "reloader" {
  name       = "reloader"
  namespace  = "external-secrets"
  repository = "https://stakater.github.io/stakater-charts"
  chart      = "reloader"
  version    = var.reloader_chart_version

  set {
    name  = "reloader.reloadOnCreate"
    value = "true"
  }

  depends_on = [helm_release.external_secrets]
}

# The one cluster-wide store every ExternalSecret resolves against
# (infra/k8s/base/external-secrets/cluster-secret-store.yaml, Vault-backed,
# kubernetes auth via the external-secrets role created by modules/vault-core).
# kubernetes_manifest needs the ESO CRDs at plan time — the helm_release above
# is applied first in the phased bootstrap (README order).
resource "kubernetes_manifest" "cluster_secret_store" {
  manifest = yamldecode(file(var.cluster_secret_store_file))

  depends_on = [helm_release.external_secrets]
}
