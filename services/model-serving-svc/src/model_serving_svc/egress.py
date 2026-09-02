"""Egress policy for the self-hosted model plane (Workstream A8, GL-A8-4).

Charter invariant 13: the self-hosted plane serves inference from AIVO's
own runtimes and must NOT egress to a hosted LLM provider. The gateway
resolves a runtime URL from AIVO_MODEL_RUNTIME_<MODEL>_URL — an operator
typo or a compromised config could point that at api.openai.com. This
module is the application-level enforcement that makes such a call
impossible:

  * a DENYLIST of known hosted-provider hosts is ALWAYS refused for the
    self-hosted runtime path — no allowlist can re-enable them (invariant
    13 is not negotiable per deployment);
  * AIVO_MODEL_EGRESS_ALLOWLIST (comma-separated host[:port]) is the
    positive allowlist; when set, a runtime host NOT on it is refused —
    default-deny, the network-policy posture mirrored in code so a
    mesh/CNI gap cannot silently reopen egress;
  * loopback/cluster-internal hosts are allowed by default (the runtimes
    are in-cluster) but the denylist still wins.

This is the code half of the no-egress enforcement; the NetworkPolicy
manifests (infra/k8s/model-serving/networkpolicy.yaml applied via
infra/k8s/overlays/model-serving/<env>, and the Helm-rendered policy from
infra/helm/aivo-service/values-<env>-model-serving-svc.yaml) are the network
half. Both fail closed.
"""
from __future__ import annotations

import os
from urllib.parse import urlparse

# Known hosted-provider hosts the self-hosted runtime path must never reach.
# Suffix-matched, so regional/sub-domains are covered too.
HOSTED_PROVIDER_DENYLIST = (
    "openai.com",
    "api.anthropic.com",
    "anthropic.com",
    "generativelanguage.googleapis.com",
    "googleapis.com",
    "api.cohere.ai",
    "cohere.ai",
    "api.mistral.ai",
    "mistral.ai",
    "api.groq.com",
    "bedrock-runtime.amazonaws.com",
    "openai.azure.com",
    "api.together.xyz",
    "api.replicate.com",
)

# In-cluster / loopback hosts allowed without an explicit allowlist entry.
_DEFAULT_ALLOWED_SUFFIXES = (
    "localhost",
    ".svc",
    ".svc.cluster.local",
    ".local",
)
_DEFAULT_ALLOWED_EXACT = ("127.0.0.1", "::1")


class EgressDenied(Exception):
    """Raised when a runtime URL violates the egress policy."""

    def __init__(self, host: str, reason: str) -> None:
        self.host = host
        self.reason = reason
        super().__init__(f"egress denied to {host}: {reason}")


def _allowlist() -> list[str]:
    raw = os.environ.get("AIVO_MODEL_EGRESS_ALLOWLIST", "")
    return [entry.strip().lower() for entry in raw.split(",") if entry.strip()]


def _host_matches_denylist(host: str) -> bool:
    return any(host == d or host.endswith("." + d) for d in HOSTED_PROVIDER_DENYLIST)


def _is_default_allowed(host: str) -> bool:
    if host in _DEFAULT_ALLOWED_EXACT:
        return True
    return any(
        host == suffix.lstrip(".") or host.endswith(suffix)
        for suffix in _DEFAULT_ALLOWED_SUFFIXES
    )


def check_egress(url: str) -> None:
    """Raise EgressDenied when `url`'s host is not permitted for the
    self-hosted runtime path. The denylist ALWAYS wins; then the allowlist
    (when configured); then in-cluster defaults.

    A URL with no parseable host is denied — fail closed, never allow an
    ambiguous target.
    """
    host = (urlparse(url).hostname or "").lower()
    if not host:
        raise EgressDenied(url, "no parseable host")

    # Invariant 13: hosted providers are unconditionally refused.
    if _host_matches_denylist(host):
        raise EgressDenied(host, "hosted-provider host is never allowed on the self-hosted plane")

    allowlist = _allowlist()
    if allowlist:
        # Allowlist entries are host or host:port; compare on host.
        allowed_hosts = {entry.split(":", 1)[0] for entry in allowlist}
        if host in allowed_hosts or any(
            host.endswith("." + h) for h in allowed_hosts
        ):
            return
        raise EgressDenied(host, "host not in AIVO_MODEL_EGRESS_ALLOWLIST")

    # No explicit allowlist: permit only in-cluster / loopback targets.
    if _is_default_allowed(host):
        return
    raise EgressDenied(
        host,
        "no AIVO_MODEL_EGRESS_ALLOWLIST configured and host is not cluster-internal",
    )


def is_egress_allowed(url: str) -> bool:
    """Boolean form of check_egress (never raises)."""
    try:
        check_egress(url)
        return True
    except EgressDenied:
        return False
