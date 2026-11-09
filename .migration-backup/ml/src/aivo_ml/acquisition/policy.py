"""Acquisition policy — what may be fetched, from where, in what form.

Ported from the educore-production branch and HARDENED for the secure-
intake program (Prompt 02). The policy is the single fail-closed contract
every acquisition is checked against:

  * providers are a CLOSED allowlist (adding one is a reviewed contract
    change, never a config knob);
  * a revision is acceptable only as an immutable 40-hex commit sha —
    ``main``/``master``/``latest``, tags, and short shas are refused by
    regex, not by convention;
  * safetensors weights are the only acceptable weight format; the whole
    pickle family (``*.bin``/``*.pt``/``*.pth``/``*.pkl``/``*.pickle``/
    ``*.ckpt``/``*.joblib``) is refused with an issue naming the security
    review it would require;
  * archives (``*.zip``/``*.tar*``/``*.tgz``) are refused outright, and a
    forbidden extension anywhere in the suffix chain refuses the file
    (``model.safetensors.zip`` is an archive, not a weight file);
  * executable scripts and shared libraries (``*.py``/``*.sh``/``*.so``/
    ``*.dll``/…) TAINT the acquisition — a repo carrying unreviewed code
    is not partially trusted (custom architectures require the review
    path, never a knob);
  * path tricks are refused per listing entry: absolute paths, ``..``
    traversal, backslashes, and empty components;
  * file-count, per-file-size, total-size and per-JSON-size quotas are
    enforced against the DECLARED listing before a byte moves and again
    against real bytes;
  * ``trust_remote_code`` is a module CONSTANT — there is no field, no
    environment variable, and no configuration that turns it on.

Stdlib-only; issue-list ``validate()`` (house convention).
"""

from __future__ import annotations

import fnmatch
import hashlib
import json
import re
from dataclasses import dataclass
from typing import Any
from urllib.parse import urlsplit

# ── Closed literals ───────────────────────────────────────────────────

#: Closed provider allowlist; a reviewed contract change only.
BASE_MODEL_PROVIDERS: tuple[str, ...] = ("huggingface",)

#: Never a knob. There is deliberately no policy field, CLI flag, or
#: environment variable that can change this constant; loading with
#: remote code requires the human security-review path, not configuration.
TRUST_REMOTE_CODE: bool = False

#: Immutable revision: a full 40-hex git commit sha. Branch and tag names
#: ("main", "master", "latest", release tags) and SHORT shas never match.
IMMUTABLE_REVISION_RE = re.compile(r"^[0-9a-f]{40}$")

# ── Format posture defaults ───────────────────────────────────────────

#: Reviewed, acquirable file shapes: safetensors weights, JSON metadata,
#: tokenizer assets, license/notice/model-card text.
DEFAULT_ALLOWED_FILE_PATTERNS: tuple[str, ...] = (
    "*.safetensors",
    "tokenizer*",
    "*.json",
    "LICENSE*",
    "README*",
    "NOTICE*",
    "*.md",
    "*.txt",
    "merges.txt",
    "vocab*",
)
# CC-29 (recorded decision, not a knob): ``chat_template.jinja`` is NOT
# acquirable. The CC-10 runtime file set refuses it (test-pinned), so a
# snapshot carrying it would never pass the Pod startup gate. Post-trained
# checkpoints whose template lives only in that file (mistralai's 2512
# series; tokenizer_config.json carries no `chat_template` key) are served
# through vLLM's mistral tokenizer mode over the acquired ``tekken.json``;
# Qwen3.5 carries the identical template inside tokenizer_config.json. The
# upstream recheck records where each candidate's template lives.

#: CC-38 listing finding (recorded decision, not a knob): ModelScope ships a
#: ``configuration.json`` sidecar beside config.json in Qwen3.5 repositories.
#: It matches the ``*.json`` allowlist pattern but is NOT in the runtime
#: accepted file set (RUNTIME_CONFIG_FILES), so the Pod startup gate would
#: refuse a snapshot carrying it as unexpected-file. Excluded at acquisition
#: — skipped and recorded like any not-allowlisted file, never fatal.
RUNTIME_REFUSED_SIDECAR_FILES: tuple[str, ...] = ("configuration.json",)

#: SPDX identifiers a model card's YAML front matter may declare to satisfy
#: the license role when the repository ships NO standalone LICENSE file
#: (mistralai's 2512 repos are the motivating case: Apache-2.0, declared in
#: README front matter only). CLOSED and deliberately short — a permissive,
#: well-known license whose canonical text legal can review. Anything else
#: (llama*, gemma, "other", absent) still refuses the acquisition: a
#: declaration we cannot review is the same as no license.
MODEL_CARD_LICENSE_DECLARATION_ALLOWLIST: tuple[str, ...] = (
    "apache-2.0",
    "mit",
    "bsd-3-clause",
)

#: Mistral-native full-weight duplicates. When sharded HF weights exist in
#: the same listing these are REDUNDANT — acquiring both doubles the
#: transfer and the immutable cache for zero verification value. Skipped
#: with a recorded note; still acquired when they are the ONLY weights.
REDUNDANT_WEIGHT_PATTERNS: tuple[str, ...] = ("consolidated*.safetensors",)

#: Pickle-family weight formats, refused always.
DEFAULT_FORBIDDEN_WEIGHT_PATTERNS: tuple[str, ...] = (
    "*.bin",
    "*.pt",
    "*.pth",
    "*.pkl",
    "*.pickle",
    "*.ckpt",
    "*.joblib",
    "*.h5",
    "*.msgpack",
)

#: Archives, refused always — they defeat per-file policy.
DEFAULT_FORBIDDEN_ARCHIVE_PATTERNS: tuple[str, ...] = (
    "*.zip",
    "*.tar",
    "*.tar.*",
    "*.tgz",
    "*.7z",
    "*.rar",
    "*.gz",
)

#: Executable scripts / shared libraries / native code. Their PRESENCE in
#: a listing taints the whole acquisition (unreviewed custom code), unless
#: the exact path is in the policy's reviewed_code_files.
DEFAULT_FORBIDDEN_EXECUTABLE_PATTERNS: tuple[str, ...] = (
    "*.py",
    "*.pyc",
    "*.sh",
    "*.bash",
    "*.bat",
    "*.cmd",
    "*.ps1",
    "*.so",
    "*.so.*",
    "*.dll",
    "*.dylib",
    "*.exe",
    "*.com",
    "*.whl",
    "*.egg",
    "*.jar",
)

#: Issue texts the security posture hangs on; tests pin them verbatim.
PICKLE_REFUSAL_REASON = "pickle-format weights require security review"
EXECUTABLE_REFUSAL_REASON = "unreviewed executable/custom code taints the acquisition"

_GIB = 1024**3
_MIB = 1024**2

# ── Runtime weight-set posture (CC-10, weights supply chain) ──────────
# Closed literals consumed by ``aivo_ml.acquisition.weights_validation``
# and the Pod startup gate. They are NOT AcquisitionPolicy fields so the
# policy digest of every recorded acquisition stays stable; changing one
# is a reviewed contract change.

#: safetensors dtypes a runtime may load, with their byte width. Anything
#: else in a header (unknown dtype string, custom width) is refused.
SAFETENSORS_DTYPE_BYTES: dict[str, int] = {
    "BOOL": 1,
    "U8": 1,
    "I8": 1,
    "F8_E5M2": 1,
    "F8_E4M3": 1,
    "I16": 2,
    "U16": 2,
    "F16": 2,
    "BF16": 2,
    "I32": 4,
    "U32": 4,
    "F32": 4,
    "F64": 8,
    "I64": 8,
    "U64": 8,
}

#: Shard/tensor/header ceilings for one served snapshot.
DEFAULT_MAX_WEIGHT_SHARDS = 128
DEFAULT_MAX_TENSORS_PER_FILE = 8192
DEFAULT_MAX_TENSORS_TOTAL = 65536
DEFAULT_MAX_SAFETENSORS_HEADER_BYTES = 32 * _MIB
DEFAULT_MAX_TENSOR_RANK = 8
DEFAULT_MAX_TENSOR_ELEMENTS = 1 << 40

#: Accepted weight file names: one unsharded file, or ``<stem>-NNNNN-of-NNNNN``
#: shards with their ``<stem>.safetensors.index.json``. ``consolidated`` is
#: the Mistral-native stem the cache acquires when it is the ONLY weight set.
WEIGHT_FILE_STEMS: tuple[str, ...] = ("model", "consolidated")
#: CC-29: Qwen names its shards ``model.safetensors-NNNNN-of-NNNNN.safetensors``
#: (the stem carries the extension). The acquired Qwen3.5-9B-Base snapshot
#: (ml/approvals/qwen3.5-9b-base) is named that way; the previous pattern
#: classified all four shards as ``unexpected`` and the runtime gate would
#: have refused the very snapshot the ladder cleared. The optional
#: ``.safetensors`` infix is the only widening; stem and numbering are unchanged.
WEIGHT_SHARD_RE = re.compile(
    r"^(model|consolidated)(?:\.safetensors)?-(\d{5})-of-(\d{5})\.safetensors$"
)
WEIGHT_INDEX_SUFFIX = ".safetensors.index.json"

#: Config / tokenizer files a stock (no custom code) load may read.
RUNTIME_CONFIG_FILES: tuple[str, ...] = (
    "config.json",
    "generation_config.json",
    "params.json",
    # CC-29: every portfolio candidate is a vision-language checkpoint whose
    # processor configuration ships beside config.json; the snapshots
    # acquired under Prompt 02 carry these files and the runtime gate must
    # classify what acquisition accepted (they get the same remote-code
    # inspection as config.json).
    "processor_config.json",
    "preprocessor_config.json",
    "video_preprocessor_config.json",
)
RUNTIME_TOKENIZER_FILES: tuple[str, ...] = (
    "tokenizer.json",
    "tokenizer_config.json",
    "special_tokens_map.json",
    "tokenizer.model",
    "vocab.json",
    "vocab.txt",
    "merges.txt",
    "added_tokens.json",
    "chat_template.json",
    "tekken.json",
)
#: License/notice/model-card text the mirror carries; never executed.
#: CC-29: ``*.txt`` — the acquisition allowlist already admits plain text
#: (mistralai ships SYSTEM_PROMPT.txt); the runtime set accepts what
#: acquisition accepted, still through the suffix-chain check.
RUNTIME_DOC_FILE_PATTERNS: tuple[str, ...] = ("LICENSE*", "NOTICE*", "README*", "*.md", "*.txt")
#: Sidecars the cache writes beside the acquired files.
RUNTIME_SIDECAR_FILES: tuple[str, ...] = ("acquisition_manifest.json", "sbom.json")


def _canonical(payload: Any) -> str:
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def check_listed_path(name: str) -> list[str]:
    """Path-shape safety for ONE listed file name (relative-only posture).

    Refuses absolute paths, drive letters, backslashes, ``..`` traversal,
    empty components, and NUL bytes — before any byte is fetched.
    """
    issues: list[str] = []
    if not name or name.strip() != name:
        issues.append(f"unsafe-path:{name!r}: empty or whitespace-padded")
        return issues
    if "\x00" in name:
        return [f"unsafe-path:{name!r}: NUL byte"]
    if name.startswith("/") or name.startswith("~"):
        issues.append(f"unsafe-path:{name!r}: absolute or home-relative path")
    if "\\" in name:
        issues.append(f"unsafe-path:{name!r}: backslash separator")
    if re.match(r"^[A-Za-z]:", name):
        issues.append(f"unsafe-path:{name!r}: drive-letter path")
    parts = name.split("/")
    if any(part in ("", ".", "..") for part in parts):
        issues.append(f"unsafe-path:{name!r}: traversal or empty component")
    return issues


@dataclass
class AcquisitionPolicy:
    """The fail-closed contract every acquisition is checked against."""

    provider_allowlist: tuple[str, ...] = BASE_MODEL_PROVIDERS
    https_only: bool = True
    require_immutable_revision: bool = True
    max_file_count: int = 512
    max_file_bytes: int = 25 * _GIB
    max_total_bytes: int = 64 * _GIB
    #: Per-JSON-document size ceiling (config/tokenizer/generation JSON).
    max_json_bytes: int = 64 * _MIB
    allowed_file_patterns: tuple[str, ...] = DEFAULT_ALLOWED_FILE_PATTERNS
    forbidden_weight_patterns: tuple[str, ...] = DEFAULT_FORBIDDEN_WEIGHT_PATTERNS
    forbid_archives: bool = True
    archive_patterns: tuple[str, ...] = DEFAULT_FORBIDDEN_ARCHIVE_PATTERNS
    executable_patterns: tuple[str, ...] = DEFAULT_FORBIDDEN_EXECUTABLE_PATTERNS
    #: Exact listed paths a HUMAN security review has approved despite an
    #: executable pattern (e.g. a reviewed processor helper). Empty by
    #: default; populating it is a reviewed change with an audit trail.
    reviewed_code_files: tuple[str, ...] = ()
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
            issues.append("mutable-revisions-enabled: a branch/tag acquisition is unreproducible")
        if self.max_file_count <= 0:
            issues.append("non-positive:maxFileCount")
        if self.max_file_bytes <= 0:
            issues.append("non-positive:maxFileBytes")
        if self.max_total_bytes <= 0:
            issues.append("non-positive:maxTotalBytes")
        if self.max_json_bytes <= 0:
            issues.append("non-positive:maxJsonBytes")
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
        """Refuse anything that is not an immutable full 40-hex commit sha."""
        if not self.require_immutable_revision:
            return []  # unreachable through require_valid(); kept explicit
        if revision is None or not str(revision).strip():
            return ["missing-revision: an acquisition without a pinned revision is mutable"]
        if not IMMUTABLE_REVISION_RE.match(str(revision)):
            return [
                f"mutable-revision:{revision!r}: only a full 40-hex commit sha is "
                "immutable; 'main'/'master'/'latest', tags and short shas are refused"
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
        """Format + path posture for ONE listed file.

        Returns TAINTING issues for forbidden formats, unsafe paths, and
        unreviewed executable code; ``file-not-allowlisted`` for a file
        outside the allowlist (the caller skips those rather than failing
        the acquisition — they are simply not acquired, and recorded so).
        """
        issues = check_listed_path(filename)
        if issues:
            return issues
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
        if filename not in self.reviewed_code_files:
            for pattern in self.executable_patterns:
                if any(fnmatch.fnmatch(tail, pattern) for tail in tails):
                    issues.append(f"forbidden-executable:{filename}: {EXECUTABLE_REFUSAL_REASON}")
                    break
        if issues:
            return issues
        if name in RUNTIME_REFUSED_SIDECAR_FILES:
            return [
                f"file-not-allowlisted:{filename}: runtime-refused sidecar "
                "(not in the Pod startup gate's accepted file set)"
            ]
        if not any(fnmatch.fnmatch(name, p.lower()) for p in self.allowed_file_patterns):
            return [f"file-not-allowlisted:{filename}"]
        return []

    # ── Content addressing ────────────────────────────────────────────

    def to_dict(self) -> dict[str, Any]:
        return {
            "providerAllowlist": list(self.provider_allowlist),
            "httpsOnly": self.https_only,
            "requireImmutableRevision": self.require_immutable_revision,
            "maxFileCount": self.max_file_count,
            "maxFileBytes": self.max_file_bytes,
            "maxTotalBytes": self.max_total_bytes,
            "maxJsonBytes": self.max_json_bytes,
            "allowedFilePatterns": list(self.allowed_file_patterns),
            "forbiddenWeightPatterns": list(self.forbidden_weight_patterns),
            "forbidArchives": self.forbid_archives,
            "archivePatterns": list(self.archive_patterns),
            "executablePatterns": list(self.executable_patterns),
            "reviewedCodeFiles": list(self.reviewed_code_files),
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
