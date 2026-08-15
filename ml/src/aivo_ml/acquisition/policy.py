"""Acquisition policy — what may be fetched, from where, in what form.

Python twin of the acquisition-side literals in
``@aivo/aivo-intelligence-contracts`` (src/educore-production.ts):
``BASE_MODEL_PROVIDERS`` is a CLOSED allowlist (adding a provider is a
reviewed contract change, never a config knob), and a revision is only
acceptable when it is an immutable 40-hex commit sha — a branch or tag
name like ``main`` is a moving target and is refused by regex, not by
convention.

Format posture (fail-closed):
  * safetensors weights are the only acceptable weight format by
    default; pickle-family files (``*.bin``/``*.pt``/``*.pkl``/
    ``*.ckpt``) are refused with an issue naming the security review
    they would require;
  * archives (``*.zip``/``*.tar*``/``*.tgz``) are refused outright —
    an archive hides its contents from the per-file policy;
  * a forbidden extension anywhere in the suffix chain refuses the file
    (``model.safetensors.zip`` is an archive, not a weight file);
  * ``trust_remote_code`` is a module CONSTANT, not a field — there is
    no configuration that turns it on.

Stdlib-only; issue-list ``validate()`` (house convention).

CPU-proof status (honest): fully exercised by tests on CPU, no network.
"""
from __future__ import annotations

import fnmatch
import hashlib
import json
import re
from dataclasses import dataclass
from typing import Any
from urllib.parse import urlsplit

# ── Twin literals (educore-production.ts) ─────────────────────────────

#: Twin of BASE_MODEL_PROVIDERS. Closed; a reviewed contract change only.
BASE_MODEL_PROVIDERS: tuple[str, ...] = ("huggingface",)

#: Never a knob. Loading with remote code requires the security-review
#: path in the contracts (BaseModelSecurityReview.remoteCodeReview), not
#: a policy field here.
TRUST_REMOTE_CODE: bool = False

#: Immutable revision: a 40-hex git commit sha. Twin of the contract's
#: GIT_SHA_RE; "main"/"master"/tags never match.
IMMUTABLE_REVISION_RE = re.compile(r"^[0-9a-f]{40}$")

# ── Format posture defaults ───────────────────────────────────────────

#: safetensors preferred; metadata, tokenizer, license and card files.
DEFAULT_ALLOWED_FILE_PATTERNS: tuple[str, ...] = (
    "*.safetensors",
    "tokenizer*",
    "*.json",
    "LICENSE*",
    "README*",
    "NOTICE*",
    "*.md",
    "generation_config.json",
)

#: Pickle-family weight formats, refused by default.
DEFAULT_FORBIDDEN_WEIGHT_PATTERNS: tuple[str, ...] = (
    "*.bin",
    "*.pt",
    "*.pkl",
    "*.ckpt",
)

#: Archives, refused always — they defeat per-file policy.
DEFAULT_FORBIDDEN_ARCHIVE_PATTERNS: tuple[str, ...] = (
    "*.zip",
    "*.tar",
    "*.tar.*",
    "*.tgz",
)

#: The issue text the security posture hangs on; tests pin it verbatim.
PICKLE_REFUSAL_REASON = "pickle-format weights require security review"

_GIB = 1024**3


def _canonical(payload: Any) -> str:
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


@dataclass
class AcquisitionPolicy:
    """The fail-closed contract every acquisition is checked against."""

    provider_allowlist: tuple[str, ...] = BASE_MODEL_PROVIDERS
    https_only: bool = True
    require_immutable_revision: bool = True
    max_file_bytes: int = 25 * _GIB
    max_total_bytes: int = 64 * _GIB
    allowed_file_patterns: tuple[str, ...] = DEFAULT_ALLOWED_FILE_PATTERNS
    forbidden_weight_patterns: tuple[str, ...] = DEFAULT_FORBIDDEN_WEIGHT_PATTERNS
    forbid_archives: bool = True
    archive_patterns: tuple[str, ...] = DEFAULT_FORBIDDEN_ARCHIVE_PATTERNS
    #: Retry posture for transient fetch failures.
    max_retries: int = 3
    retry_base_delay_seconds: float = 1.0
    notes: str = ""

    # ── Validation (issue-list convention) ────────────────────────────

    def validate(self) -> list[str]:
        """Every problem with this policy at once; empty = acceptable."""
        issues: list[str] = []
        if not self.provider_allowlist:
            issues.append("empty-provider-allowlist")
        for provider in self.provider_allowlist:
            if provider not in BASE_MODEL_PROVIDERS:
                issues.append(f"unknown-provider:{provider!r}")
        if not self.https_only:
            issues.append("https-only-disabled: plaintext acquisition is never acceptable")
        if not self.require_immutable_revision:
            issues.append(
                "mutable-revisions-enabled: a branch/tag acquisition is unreproducible"
            )
        if self.max_file_bytes <= 0:
            issues.append("non-positive:maxFileBytes")
        if self.max_total_bytes <= 0:
            issues.append("non-positive:maxTotalBytes")
        if 0 < self.max_total_bytes < self.max_file_bytes:
            issues.append("maxTotalBytes-below-maxFileBytes")
        if not self.allowed_file_patterns:
            issues.append("empty-allowed-file-patterns")
        if not self.forbid_archives:
            issues.append("archive-refusal-disabled: archives defeat per-file policy")
        if self.max_retries < 0:
            issues.append("negative:maxRetries")
        if self.retry_base_delay_seconds < 0:
            issues.append("negative:retryBaseDelaySeconds")
        return issues

    def require_valid(self) -> None:
        issues = self.validate()
        if issues:
            raise PolicyInvalid(issues)

    # ── Per-item checks ───────────────────────────────────────────────

    def check_provider(self, provider: str) -> list[str]:
        if provider not in self.provider_allowlist:
            return [f"provider-not-allowlisted:{provider!r}"]
        return []

    def check_revision(self, revision: str | None) -> list[str]:
        """Refuse anything that is not an immutable 40-hex commit sha."""
        if not self.require_immutable_revision:
            return []  # unreachable through require_valid(); kept explicit
        if revision is None or not str(revision).strip():
            return ["missing-revision: an acquisition without a pinned revision is mutable"]
        if not IMMUTABLE_REVISION_RE.match(str(revision)):
            return [
                f"mutable-revision:{revision!r}: only a 40-hex commit sha is "
                "immutable; branch/tag names like 'main' are refused"
            ]
        return []

    def check_url(self, url: str) -> list[str]:
        """https-only, and NEVER credentials in the URL itself."""
        issues: list[str] = []
        parts = urlsplit(url)
        if self.https_only and parts.scheme != "https":
            issues.append(f"non-https-url-scheme:{parts.scheme!r}")
        if "@" in parts.netloc:
            issues.append("credentials-in-url: userinfo is never acceptable in a source URL")
        return issues

    def check_filename(self, filename: str) -> list[str]:
        """Format posture for ONE listed file.

        Returns issues for forbidden formats; ``file-not-allowlisted`` for
        a file outside the allowlist (the caller skips those rather than
        failing the acquisition — they are simply not acquired).
        """
        issues: list[str] = []
        name = filename.rsplit("/", 1)[-1].lower()
        # Every suffix in the chain is checked, so a double extension
        # (model.safetensors.zip) cannot smuggle a forbidden format past
        # a match on the inner extension.
        suffix_chain = ["." + part for part in name.split(".")[1:]]
        tails = {name} | {"x" + "".join(suffix_chain[i:]) for i in range(len(suffix_chain))}
        if self.forbid_archives:
            for pattern in self.archive_patterns:
                if any(fnmatch.fnmatch(tail, pattern) for tail in tails):
                    issues.append(f"forbidden-archive:{filename}")
                    break
        for pattern in self.forbidden_weight_patterns:
            if any(fnmatch.fnmatch(tail, pattern) for tail in tails):
                issues.append(f"forbidden-weight-format:{filename}: {PICKLE_REFUSAL_REASON}")
                break
        if issues:
            return issues
        if not any(fnmatch.fnmatch(name, p.lower()) for p in self.allowed_file_patterns):
            return [f"file-not-allowlisted:{filename}"]
        return []

    # ── Content addressing ────────────────────────────────────────────

    def to_dict(self) -> dict[str, Any]:
        return {
            "providerAllowlist": list(self.provider_allowlist),
            "httpsOnly": self.https_only,
            "requireImmutableRevision": self.require_immutable_revision,
            "maxFileBytes": self.max_file_bytes,
            "maxTotalBytes": self.max_total_bytes,
            "allowedFilePatterns": list(self.allowed_file_patterns),
            "forbiddenWeightPatterns": list(self.forbidden_weight_patterns),
            "forbidArchives": self.forbid_archives,
            "archivePatterns": list(self.archive_patterns),
            "trustRemoteCode": TRUST_REMOTE_CODE,
            "maxRetries": self.max_retries,
            "retryBaseDelaySeconds": self.retry_base_delay_seconds,
            "notes": self.notes,
        }

    def digest(self) -> str:
        return "sha256:" + hashlib.sha256(_canonical(self.to_dict()).encode("utf-8")).hexdigest()


class PolicyInvalid(ValueError):
    """Raised by require_valid; carries the full issue list."""

    def __init__(self, issues: list[str]):
        super().__init__("invalid acquisition policy: " + "; ".join(issues))
        self.issues = issues
