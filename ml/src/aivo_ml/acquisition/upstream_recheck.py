"""Metadata-only re-check of a candidate's CURRENT upstream repository (CC-29).

Before any acquisition, and periodically afterwards, the registry record is
re-checked against the live registry WITHOUT moving a weight byte:

  * the pinned revision must still be reachable and is compared with the
    repository HEAD (a moved HEAD is recorded, never followed — the pin is
    immutable);
  * the file listing at the pinned revision is captured with sizes, git
    blob ids and — for LFS-stored files — the upstream sha256 from the LFS
    pointer, so every weight shard is digest-pinned from METADATA;
  * small metadata/text files (config, tokenizer config, model card,
    licence, safetensors index, params, generation/processor configs) are
    fetched under a size ceiling and hashed here — they are the files the
    security and legal rungs read, and they are what drift is measured on;
  * ``*.safetensors`` (and any pickle/archive/executable shape) is REFUSED
    by the client itself: there is no code path in this module that can
    download a weight file;
  * architecture, context length, quantization, tokenizer class, chat
    template location, vision tower, remote-code posture, licence
    declaration and the safetensors-index census are extracted from those
    bytes and compared with the committed record (``driftFindings``);
  * the licence text, when the repository ships one, is compared with the
    canonical Apache-2.0 text by a whitespace- and copyright-line-
    insensitive digest (:data:`APACHE_2_0_NORMALIZED_SHA256`).

Nothing here approves anything, and nothing here PERSISTS anything: the
result is a plain ``upstreamRecheck`` document the CLI writes into the
registry record and the evidence bundle. This is a metadata client of the
model registry (like the runner protocol client and the eval harness), not
a corpus downloader — corpus bytes go through ``corpus_downloader`` and the
CC-11 raw-zone gate only.

Stdlib-only (``urllib`` for the https client); tests use a static client.
"""

from __future__ import annotations

import fnmatch
import hashlib
import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Callable, Mapping
from datetime import UTC, datetime
from typing import Any, Protocol

from aivo_ml.acquisition.cache import (
    LICENSE_FILE_PATTERNS,
    MODEL_CARD_PATTERNS,
    NOTICE_FILE_PATTERNS,
    TOKENIZER_FILE_PATTERNS,
    WEIGHT_FILE_PATTERNS,
)
from aivo_ml.acquisition.candidate_registry import (
    DIGEST_SOURCES,
    MODEL_TYPE_ARCHITECTURES,
    VISION_SUBTREE_MARKERS,
    as_mapping,
    pinned_manifest_digest,
    target_module_coverage,
)
from aivo_ml.acquisition.inspection import REVIEWED_TOKENIZER_CLASSES, inspect_json_document
from aivo_ml.acquisition.policy import (
    MODEL_CARD_LICENSE_DECLARATION_ALLOWLIST,
    REDUNDANT_WEIGHT_PATTERNS,
    AcquisitionPolicy,
)
from aivo_ml.acquisition.service import _front_matter_license, parse_model_ref
from aivo_ml.acquisition.video_layout import (
    classify_video_listing,
    inspect_video_document,
    video_layout_for_record,
)

HF_ENDPOINT = "https://huggingface.co"
HF_TOKEN_ENV = "HF_TOKEN"  # noqa: S105 — environment variable NAME, not a secret

#: Ceiling for a metadata file fetched and hashed here. Every file the
#: recheck reads is well under it (the largest, tokenizer_config.json for
#: the Ministral base, is ~200 KiB; Qwen's vocab.json is 6.7 MiB).
SMALL_FILE_MAX_BYTES = 8 * 1024 * 1024
#: Ceiling for one API document (model info / tree page).
API_DOCUMENT_MAX_BYTES = 4 * 1024 * 1024
#: Tree pagination guard.
MAX_TREE_PAGES = 16

#: sha256 of https://www.apache.org/licenses/LICENSE-2.0.txt (11358 bytes,
#: fetched 2026-09-02) after :func:`normalize_license_text` — which is the
#: identity transform for the canonical file, so this is also its raw sha256.
APACHE_2_0_NORMALIZED_SHA256 = "cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30"
APACHE_2_0_CANONICAL_URL = "https://www.apache.org/licenses/LICENSE-2.0.txt"

#: Files the recheck fetches and hashes when they are small enough.
METADATA_FETCH_PATTERNS: tuple[str, ...] = (
    "*.json",
    "README*",
    "LICENSE*",
    "NOTICE*",
    "*.md",
    "*.txt",
    "*.jinja",
    "merges.txt",
    "vocab*",
    "tokenizer*",
)

_LICENSE_STATEMENT_RE = re.compile(r"licen[sc]ed under|Apache 2\.0 License|Apache License", re.I)
_COPYRIGHT_LINE_RE = re.compile(r"^\s*Copyright\s")
_HEX40_RE = re.compile(r"^[0-9a-f]{40}$")


class WeightDownloadRefused(RuntimeError):
    """The recheck asked for a weight (or forbidden-shape) file. Never."""


class MetadataTooLarge(RuntimeError):
    """A metadata document exceeded its ceiling; the fetch stopped early."""


class MetadataUnavailable(RuntimeError):
    """The registry could not be read (network, 4xx/5xx, malformed)."""


def refuse_weight_download(path: str) -> None:
    """Structural guard shared by every client: a weight file, a pickle,
    an archive or an executable is never fetched by the recheck."""
    base = path.rsplit("/", 1)[-1]
    if any(fnmatch.fnmatch(base, p) for p in WEIGHT_FILE_PATTERNS):
        raise WeightDownloadRefused(f"{path}: the upstream recheck never downloads weights")
    blockers = [
        i
        for i in AcquisitionPolicy().check_filename(path)
        if not i.startswith("file-not-allowlisted")
    ]
    if blockers:
        raise WeightDownloadRefused(f"{path}: {blockers[0]}")


class HubMetadataClient(Protocol):
    def model_info(self, repo: str) -> Mapping[str, Any]: ...

    def tree(self, repo: str, revision: str) -> list[Mapping[str, Any]]: ...

    def raw_file(self, repo: str, revision: str, path: str, max_bytes: int) -> bytes: ...


class HttpsHubMetadataClient:
    """``urllib`` client over the Hugging Face Hub REST API. https only; the
    token (``$HF_TOKEN``) is read at call time and never stored."""

    def __init__(self, endpoint: str = HF_ENDPOINT, timeout_seconds: float = 60.0):
        if not endpoint.startswith("https://"):
            raise ValueError(f"non-https hub endpoint refused: {endpoint!r}")
        self.endpoint = endpoint.rstrip("/")
        self.timeout = timeout_seconds

    @staticmethod
    def _headers() -> dict[str, str]:
        headers = {"User-Agent": "aivo-model-program-recheck/1.0", "Accept": "*/*"}
        token = os.environ.get(HF_TOKEN_ENV) or ""
        if token:
            headers["Authorization"] = f"Bearer {token}"
        return headers

    def _get(self, url: str, max_bytes: int) -> tuple[bytes, dict[str, str]]:
        if urllib.parse.urlsplit(url).scheme != "https":
            raise ValueError(f"refusing non-https url: {url!r}")
        req = urllib.request.Request(url, headers=self._headers(), method="GET")  # noqa: S310
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as resp:  # noqa: S310
                chunks: list[bytes] = []
                total = 0
                while True:
                    chunk = resp.read(min(1 << 20, max_bytes + 1 - total))
                    if not chunk:
                        break
                    total += len(chunk)
                    if total > max_bytes:
                        raise MetadataTooLarge(f"{url.split('?', 1)[0]}: exceeds {max_bytes} bytes")
                    chunks.append(chunk)
                return b"".join(chunks), {k.lower(): v for k, v in resp.headers.items()}
        except urllib.error.HTTPError as exc:
            raise MetadataUnavailable(f"HTTP {exc.code}") from None
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            raise MetadataUnavailable(type(exc).__name__) from None

    def model_info(self, repo: str) -> Mapping[str, Any]:
        body, _ = self._get(f"{self.endpoint}/api/models/{repo}", API_DOCUMENT_MAX_BYTES)
        doc = json.loads(body.decode("utf-8"))
        if not isinstance(doc, dict):
            raise MetadataUnavailable("model-info-not-an-object")
        return doc

    def tree(self, repo: str, revision: str) -> list[Mapping[str, Any]]:
        url: str | None = f"{self.endpoint}/api/models/{repo}/tree/{revision}?recursive=true"
        entries: list[Mapping[str, Any]] = []
        pages = 0
        while url and pages < MAX_TREE_PAGES:
            body, headers = self._get(url, API_DOCUMENT_MAX_BYTES)
            page = json.loads(body.decode("utf-8"))
            if not isinstance(page, list):
                raise MetadataUnavailable("tree-not-a-list")
            entries.extend(e for e in page if isinstance(e, dict))
            pages += 1
            url = None
            link = headers.get("link", "")
            match = re.search(r'<([^>]+)>;\s*rel="next"', link)
            if match and match.group(1).startswith("https://"):
                url = match.group(1)
        return entries

    def raw_file(self, repo: str, revision: str, path: str, max_bytes: int) -> bytes:
        refuse_weight_download(path)
        quoted = "/".join(urllib.parse.quote(p) for p in path.split("/"))
        body, _ = self._get(f"{self.endpoint}/{repo}/resolve/{revision}/{quoted}", max_bytes)
        return body


class StaticHubMetadataClient:
    """Offline client over pre-captured documents (tests, replay)."""

    def __init__(
        self,
        info: Mapping[str, Mapping[str, Any]],
        trees: Mapping[tuple[str, str], list[Mapping[str, Any]]],
        files: Mapping[tuple[str, str, str], bytes],
    ):
        self._info = dict(info)
        self._trees = dict(trees)
        self._files = dict(files)
        self.fetched: list[str] = []

    def model_info(self, repo: str) -> Mapping[str, Any]:
        if repo not in self._info:
            raise MetadataUnavailable("HTTP 404")
        return self._info[repo]

    def tree(self, repo: str, revision: str) -> list[Mapping[str, Any]]:
        if (repo, revision) not in self._trees:
            raise MetadataUnavailable("HTTP 404")
        return list(self._trees[(repo, revision)])

    def raw_file(self, repo: str, revision: str, path: str, max_bytes: int) -> bytes:
        refuse_weight_download(path)
        self.fetched.append(path)
        body = self._files.get((repo, revision, path))
        if body is None:
            raise MetadataUnavailable("HTTP 404")
        if len(body) > max_bytes:
            raise MetadataTooLarge(f"{path}: exceeds {max_bytes} bytes")
        return body


# ── Licence text ──────────────────────────────────────────────────────


def normalize_license_text(text: str) -> str:
    """CRLF→LF, trailing whitespace stripped, trailing blank lines dropped,
    the appendix copyright line reset to its placeholder — so a verbatim
    Apache-2.0 with the copyright line filled in digests like the canonical."""
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    lines = [line.rstrip() for line in text.split("\n")]
    while lines and lines[-1] == "":
        lines.pop()
    out: list[str] = []
    for line in lines:
        placeholder = "   Copyright [yyyy] [name of copyright owner]"
        out.append(placeholder if _COPYRIGHT_LINE_RE.match(line) else line)
    return "\n".join(out) + "\n"


def apache2_text_match(text: str) -> dict[str, Any]:
    normalized = hashlib.sha256(normalize_license_text(text).encode("utf-8")).hexdigest()
    copyright_lines = [
        line.strip()
        for line in text.replace("\r\n", "\n").split("\n")
        if _COPYRIGHT_LINE_RE.match(line) and "[yyyy]" not in line
    ]
    return {
        "normalizedSha256": normalized,
        "canonicalNormalizedSha256": APACHE_2_0_NORMALIZED_SHA256,
        "canonicalUrl": APACHE_2_0_CANONICAL_URL,
        "matchesCanonicalApache2": normalized == APACHE_2_0_NORMALIZED_SHA256,
        "copyrightLine": copyright_lines[0] if copyright_lines else None,
    }


# ── Recheck ───────────────────────────────────────────────────────────


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _matches(name: str, patterns: tuple[str, ...]) -> bool:
    base = name.rsplit("/", 1)[-1]
    return any(fnmatch.fnmatch(base, p) for p in patterns)


def _sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _json_or_none(data: bytes | None) -> Any:
    if data is None:
        return None
    try:
        return json.loads(data.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        return None


def _quoted_lines(text: str, pattern: re.Pattern[str], limit: int = 6) -> list[str]:
    out: list[str] = []
    for line in text.splitlines():
        stripped = line.strip()
        if pattern.search(stripped):
            out.append(stripped[:240])
        if len(out) >= limit:
            break
    return out


def _front_matter(text: str) -> dict[str, str]:
    lines = text.splitlines()
    if not lines or lines[0].strip() != "---":
        return {}
    out: dict[str, str] = {}
    for line in lines[1:]:
        if line.strip() == "---":
            break
        key, sep, value = line.partition(":")
        if sep and key.strip() and not key.startswith((" ", "-")):
            out[key.strip()] = value.strip().strip("\"'")
    return out


def _config_facts(config: Any) -> dict[str, Any]:
    if not isinstance(config, Mapping):
        return {"available": False}
    config = dict(config)
    text_cfg = as_mapping(config.get("text_config")) or config
    vision_cfg = as_mapping(config.get("vision_config"))
    rope = as_mapping(text_cfg.get("rope_scaling") or text_cfg.get("rope_parameters"))
    quant = as_mapping(config.get("quantization_config"))

    return {
        "available": True,
        "architectures": list(config.get("architectures") or []),
        "modelType": config.get("model_type"),
        "transformersVersionDeclared": config.get("transformers_version"),
        "dtype": text_cfg.get("dtype")
        or text_cfg.get("torch_dtype")
        or config.get("dtype")
        or config.get("torch_dtype"),
        "maxPositionEmbeddings": text_cfg.get("max_position_embeddings"),
        "numHiddenLayers": text_cfg.get("num_hidden_layers"),
        "hiddenSize": text_cfg.get("hidden_size"),
        "numAttentionHeads": text_cfg.get("num_attention_heads"),
        "numKeyValueHeads": text_cfg.get("num_key_value_heads"),
        "vocabSize": text_cfg.get("vocab_size"),
        "ropeType": rope.get("rope_type"),
        "ropeFactor": rope.get("factor"),
        "ropeOriginalMaxPositionEmbeddings": rope.get("original_max_position_embeddings"),
        "visionConfigPresent": isinstance(config.get("vision_config"), Mapping),
        "visionModelType": vision_cfg.get("model_type"),
        "quantizationConfig": (
            {
                "quantMethod": quant.get("quant_method"),
                "activationScheme": quant.get("activation_scheme"),
                "modulesToNotConvert": sorted(set(quant.get("modules_to_not_convert") or [])),
            }
            if quant
            else None
        ),
    }


def _index_census(index: Any, model_type: str | None) -> dict[str, Any]:
    if not isinstance(index, Mapping) or not isinstance(index.get("weight_map"), Mapping):
        return {"available": False}
    weight_map: Mapping[str, Any] = index["weight_map"]
    names = [str(k) for k in weight_map]
    vision = [n for n in names if any(seg in VISION_SUBTREE_MARKERS for seg in n.split("."))]
    scale = [
        n for n in names if n.split(".")[-1] in ("weight_scale", "weight_scale_inv", "input_scale")
    ]
    metadata = as_mapping(index.get("metadata"))
    census: dict[str, Any] = {
        "available": True,
        "totalSizeBytes": metadata.get("total_size"),
        "tensors": len(names),
        "visionTensors": len(vision),
        "weightScaleTensors": len(scale),
        "shards": sorted({str(v) for v in weight_map.values()}),
    }
    if model_type:
        coverage = target_module_coverage(names, str(model_type))
        census["targetModuleCoverage"] = {k: v for k, v in coverage.items() if k != "targetModules"}
        census["targetModuleCoverage"]["targetModuleCount"] = len(coverage["targetModules"])
    return census


def recheck_candidate(
    record: Mapping[str, Any],
    client: HubMetadataClient,
    now: Callable[[], str] = _now,
    small_file_max_bytes: int = SMALL_FILE_MAX_BYTES,
    snapshot: Mapping[str, Any] | None = None,
) -> dict[str, Any]:
    """Re-check one registry record against the live registry. Metadata only.

    Returns the ``upstreamRecheck`` block (plus ``issues``, ``driftFindings``
    and ``status``); never mutates the record, never downloads weights.
    """
    policy = AcquisitionPolicy()
    issues: list[str] = []
    drift: list[str] = []
    slug = str(record.get("candidateSlug") or "")
    repo, _ = parse_model_ref(str(record.get("modelRef") or ""))
    revision = str(record.get("revision") or "")
    layout = video_layout_for_record(record)
    result: dict[str, Any] = {
        "recheckVersion": "1.0.0",
        "candidateSlug": slug,
        "repo": repo,
        "pinnedRevision": revision,
        "recheckedAtUtc": now(),
        "weightsDownloaded": False,
        "metadataFilesFetched": [],
    }
    rev_issues = policy.check_revision(revision)
    if rev_issues and not (layout is not None and record.get("revision") is None):
        result.update({"issues": rev_issues, "driftFindings": [], "status": "FAIL"})
        return result

    # 1. Model info (HEAD, gating, declared licence).
    try:
        info = client.model_info(repo)
    except (MetadataUnavailable, MetadataTooLarge) as exc:
        issues.append(f"model-info-unavailable:{exc}")
        info = {}
    card = as_mapping(info.get("cardData"))
    safetensors_info = as_mapping(info.get("safetensors"))
    head = info.get("sha") if isinstance(info.get("sha"), str) else None
    if layout is not None and record.get("revision") is None:
        if head is None or not _HEX40_RE.fullmatch(head):
            issues.append("video-upstream-head-not-an-immutable-revision")
            result.update({"issues": issues, "driftFindings": [], "status": "FAIL"})
            return result
        revision = head
        result["pinnedRevision"] = revision
    result.update(
        {
            "headCommitAtRecheck": head if head and _HEX40_RE.match(head) else None,
            "pinnedRevisionIsHead": bool(head) and head == revision,
            "gated": info.get("gated"),
            "private": info.get("private"),
            "disabled": info.get("disabled"),
            "lastModifiedUpstream": info.get("lastModified"),
            "upstreamDeclaredLicense": card.get("license"),
            "upstreamLicenseLink": card.get("license_link"),
            "upstreamLicenseTags": sorted(
                t
                for t in (info.get("tags") or [])
                if isinstance(t, str) and t.startswith("license:")
            ),
            "pipelineTag": info.get("pipeline_tag"),
            "libraryName": info.get("library_name"),
            "safetensorsParameters": (
                dict(safetensors_info.get("parameters") or {}) if safetensors_info else None
            ),
            "safetensorsParameterTotal": safetensors_info.get("total"),
        }
    )
    if info.get("gated") not in (False, None):
        issues.append(
            f"gated-repository:{info.get('gated')!r}: acquisition cannot freeze its licence"
        )
    if info.get("private") is True or info.get("disabled") is True:
        issues.append("repository-private-or-disabled")

    # 2. Listing at the pinned revision.
    try:
        entries = client.tree(repo, revision)
    except (MetadataUnavailable, MetadataTooLarge) as exc:
        issues.append(f"pinned-revision-unreachable:{exc}")
        result.update({"issues": issues, "driftFindings": drift, "status": "FAIL"})
        return result
    files = [e for e in entries if e.get("type") == "file" and isinstance(e.get("path"), str)]
    weight_names = [str(e["path"]) for e in files if _matches(str(e["path"]), WEIGHT_FILE_PATTERNS)]
    has_sharded = any(not _matches(n, REDUNDANT_WEIGHT_PATTERNS) for n in weight_names)
    fetched: dict[str, bytes] = {}
    rows: list[dict[str, Any]] = []
    listed_paths: set[str] = set()
    for entry in files:
        path = str(entry["path"])
        if layout is not None and path in listed_paths:
            issues.append(f"duplicate-video-listing-path:{path}")
            continue
        listed_paths.add(path)
        size = int(entry.get("size") or 0)
        lfs = entry.get("lfs") if isinstance(entry.get("lfs"), Mapping) else None
        file_issues = policy.check_filename(path)
        blockers = [i for i in file_issues if not i.startswith("file-not-allowlisted")]
        if layout is not None:
            disposition, blockers = classify_video_listing(layout, path, policy)
            if blockers:
                disposition = f"tainting:{blockers[0]}"
                issues.extend(f"listing-taints-acquisition:{problem}" for problem in blockers)
        elif blockers:
            disposition = f"tainting:{blockers[0]}"
            issues.append(f"listing-taints-acquisition:{blockers[0]}")
        elif file_issues:
            disposition = "not-allowlisted"
        elif has_sharded and _matches(path, REDUNDANT_WEIGHT_PATTERNS):
            disposition = "redundant-not-acquired"
        else:
            disposition = "acquirable"
        sha: str | None = None
        source = "not-obtainable-without-download"
        if lfs and isinstance(lfs.get("oid"), str) and re.fullmatch(r"[0-9a-f]{64}", lfs["oid"]):
            sha = lfs["oid"]
            source = "lfs-pointer"
        elif (
            not blockers
            and not _matches(path, WEIGHT_FILE_PATTERNS)
            and (layout is None or disposition == "acquirable")
            and _matches(path, METADATA_FETCH_PATTERNS)
            and size <= small_file_max_bytes
        ):
            try:
                data = client.raw_file(repo, revision, path, small_file_max_bytes)
            except (MetadataUnavailable, MetadataTooLarge, WeightDownloadRefused) as exc:
                issues.append(f"metadata-fetch-failed:{path}:{exc}")
            else:
                if len(data) != size:
                    issues.append(f"metadata-size-mismatch:{path}:{len(data)}!={size}")
                sha = _sha256(data)
                source = "fetched-metadata-file"
                fetched[path] = data
                result["metadataFilesFetched"].append(path)
        if size > policy.max_file_bytes and (layout is None or disposition == "acquirable"):
            issues.append(f"file-exceeds-max-file-bytes:{path}:{size}")
        if source not in DIGEST_SOURCES:  # pragma: no cover - vocabulary guard
            raise AssertionError(source)
        rows.append(
            {
                "path": path,
                "byteSize": size,
                "sha256": sha,
                "digestSource": source,
                "gitBlobOid": entry.get("oid"),
                "lfsSize": lfs.get("size") if lfs else None,
                "policyDisposition": disposition,
            }
        )
    rows.sort(key=lambda r: r["path"])
    result["fileManifestPinned"] = rows
    result["pinnedManifestDigest"] = pinned_manifest_digest(rows)
    acquirable = [r["path"] for r in rows if r["policyDisposition"] == "acquirable"]
    result["acquirableFiles"] = acquirable
    result["declaredAcquirableBytes"] = sum(
        r["byteSize"] for r in rows if r["policyDisposition"] == "acquirable"
    )
    weight_rows = [
        row
        for row in rows
        if _matches(row["path"], WEIGHT_FILE_PATTERNS)
        and (layout is None or row["policyDisposition"] == "acquirable")
    ]
    result["weightFilesDigestPinned"] = bool(weight_rows) and all(
        row["sha256"] and (layout is None or row["digestSource"] == "lfs-pointer")
        for row in weight_rows
    )
    if not result["weightFilesDigestPinned"]:
        issues.append("weight-digests-not-pinned-from-metadata: an LFS pointer is missing")

    # Required roles (mirrors service._REQUIRED_ROLES + the licence role).
    roles = {
        "weights(*.safetensors)": WEIGHT_FILE_PATTERNS,
        "tokenizer": TOKENIZER_FILE_PATTERNS,
        "config.json": ("config.json",),
        "model-card(README*)": MODEL_CARD_PATTERNS,
    }
    if layout is not None:
        issues.extend(layout.missing_file_issues(set(acquirable)))
        if not any(_matches(path, MODEL_CARD_PATTERNS) for path in acquirable):
            issues.append("missing-required-file:model-card(README*)")
        inspected = {}
        for name in sorted(layout.required_metadata()):
            if not name.endswith(".json") or name == "tokenizer/tokenizer.json":
                continue
            # A JSON document held in LFS still needs to be inspected;
            # it cannot use the weight-byte download path.
            if name not in fetched and name in acquirable:
                try:
                    data = client.raw_file(repo, revision, name, small_file_max_bytes)
                except (MetadataUnavailable, MetadataTooLarge, WeightDownloadRefused) as exc:
                    issues.append(f"metadata-fetch-failed:{name}:{exc}")
                else:
                    pinned_row = next(row for row in rows if row["path"] == name)
                    if pinned_row["sha256"] not in (None, _sha256(data)) or pinned_row[
                        "byteSize"
                    ] != len(data):
                        issues.append(f"metadata-mismatch:{name}")
                    fetched[name] = data
                    result["metadataFilesFetched"].append(name)
            document = _json_or_none(fetched.get(name))
            issues.extend(inspect_video_document(layout, name, document))
            if name == "model_index.json":
                inspected[name] = document
        result["videoMetadata"] = {
            "kind": layout.kind,
            "pipeline": inspected.get("model_index.json"),
            "adapterPath": layout.adapter_path,
            "baseCandidate": layout.base_slug,
        }
    else:
        for role, patterns in roles.items():
            if not any(_matches(p, patterns) for p in acquirable):
                issues.append(f"missing-required-file:{role}")

    # 3. Facts from the fetched metadata.
    config = _json_or_none(fetched.get("config.json"))
    facts = _config_facts(config)
    result["config"] = facts
    if layout is None and isinstance(config, Mapping):
        for problem in inspect_json_document("config.json", config):
            issues.append(problem)
        model_type = facts.get("modelType")
        if model_type not in MODEL_TYPE_ARCHITECTURES:
            issues.append(f"unknown-architecture-family:{model_type!r}")
        else:
            allowed = MODEL_TYPE_ARCHITECTURES[str(model_type)]
            for arch in facts.get("architectures") or []:
                if arch not in allowed:
                    issues.append(f"unsupported-architecture:{arch!r}")
    tok_cfg = _json_or_none(fetched.get("tokenizer_config.json"))
    tokenizer_class = tok_cfg.get("tokenizer_class") if isinstance(tok_cfg, Mapping) else None
    template_in_cfg = isinstance(tok_cfg, Mapping) and bool(tok_cfg.get("chat_template"))
    template_file = "chat_template.jinja" in {r["path"] for r in rows}
    if template_in_cfg and template_file:
        location = "tokenizer_config.json+chat_template.jinja"
    elif template_in_cfg:
        location = "tokenizer_config.json"
    elif template_file:
        location = "chat_template.jinja"
    else:
        location = "none"
    template_identical: bool | None = None
    if template_in_cfg and template_file and "chat_template.jinja" in fetched:
        template_identical = (
            str(tok_cfg.get("chat_template"))
            == fetched["chat_template.jinja"].decode("utf-8", "replace")  # type: ignore[union-attr]
        )
    result["tokenizer"] = {
        "tokenizerClass": tokenizer_class,
        "tokenizerClassReviewed": tokenizer_class in REVIEWED_TOKENIZER_CLASSES
        if tokenizer_class
        else None,
        "modelMaxLength": tok_cfg.get("model_max_length") if isinstance(tok_cfg, Mapping) else None,
        "chatTemplateLocation": location,
        "chatTemplateFileAcquirableUnderPolicy": "chat_template.jinja" in acquirable,
        "chatTemplateIdenticalInBothLocations": template_identical,
        "mistralNativeTokenizerPresent": "tekken.json" in acquirable,
    }
    if isinstance(tok_cfg, Mapping):
        for problem in inspect_json_document("tokenizer_config.json", tok_cfg):
            issues.append(problem)
    for name in ("generation_config.json", "processor_config.json", "preprocessor_config.json"):
        doc = _json_or_none(fetched.get(name))
        if isinstance(doc, Mapping):
            issues.extend(inspect_json_document(name, doc))
    index_name = next((p for p in fetched if p.endswith(".safetensors.index.json")), None)
    result["safetensorsIndex"] = _index_census(
        _json_or_none(fetched.get(index_name)) if index_name else None, facts.get("modelType")
    )
    params = _json_or_none(fetched.get("params.json"))
    if isinstance(params, Mapping):
        result["paramsJson"] = {
            "maxPositionEmbeddings": params.get("max_position_embeddings"),
            "quantization": params.get("quantization"),
        }

    # 4. Licence evidence.
    readme_name = next((p for p in fetched if _matches(p, MODEL_CARD_PATTERNS)), None)
    readme = fetched[readme_name].decode("utf-8", "replace") if readme_name else ""
    front = _front_matter(readme)
    declared = _front_matter_license(readme) if readme else None
    license_name = next((p for p in fetched if _matches(p, LICENSE_FILE_PATTERNS)), None)
    license_block: dict[str, Any] | None = None
    if license_name:
        text = fetched[license_name].decode("utf-8", "replace")
        license_block = {
            "path": license_name,
            "byteSize": len(fetched[license_name]),
            "sha256": _sha256(fetched[license_name]),
            **apache2_text_match(text),
        }
    notice_name = next((p for p in fetched if _matches(p, NOTICE_FILE_PATTERNS)), None)
    result["license"] = {
        "licenseFile": license_block,
        "noticeFile": {"path": notice_name, "sha256": _sha256(fetched[notice_name])}
        if notice_name
        else None,
        "modelCardFrontMatter": {
            k: front.get(k)
            for k in ("license", "license_name", "license_link", "base_model", "library_name")
            if k in front
        },
        "modelCardDeclaresExtraGatedDescription": "extra_gated_description" in front,
        "modelCardLicenseStatements": _quoted_lines(readme, _LICENSE_STATEMENT_RE),
        "licenseRoleSatisfiedBy": (
            "LICENSE-file"
            if license_name
            else (
                "model-card-front-matter-declaration"
                if declared in MODEL_CARD_LICENSE_DECLARATION_ALLOWLIST
                else None
            )
        ),
        "modelCardSha256": _sha256(fetched[readme_name]) if readme_name else None,
    }
    if result["license"]["licenseRoleSatisfiedBy"] is None:
        issues.append("license-unresolvable: no LICENSE file and no allowlisted declaration")

    # 5. Drift against the committed record.
    if layout is None and facts.get("available"):
        if record.get("architectureFamily") != facts.get("modelType"):
            drift.append(
                f"architectureFamily:{record.get('architectureFamily')!r}!=model_type:"
                f"{facts.get('modelType')!r}"
            )
        ctx = record.get("contextLength")
        if ctx is not None and ctx != facts.get("maxPositionEmbeddings"):
            drift.append(
                f"contextLength:{ctx}!=max_position_embeddings:{facts.get('maxPositionEmbeddings')}"
            )
        if record.get("modelType") == "dense_causal_lm" and facts.get("visionConfigPresent"):
            drift.append(
                "modelType:dense_causal_lm-but-vision_config-present: the checkpoint is a "
                "vision-language model"
            )
        quant_facts = as_mapping(facts.get("quantizationConfig"))
        if quant_facts and not record.get("upstreamWeightFormat"):
            drift.append(
                "upstreamWeightFormat:unrecorded: config.json declares quantization_config "
                f"({quant_facts.get('quantMethod')})"
            )
    total = result.get("safetensorsParameterTotal")
    if (
        isinstance(total, int)
        and record.get("parameterCountM") is not None
        and abs(int(record["parameterCountM"]) - round(total / 1e6)) > 1
    ):
        drift.append(f"parameterCountM:{record['parameterCountM']}!=upstream:{round(total / 1e6)}")
    if tokenizer_class and record.get("tokenizerRef") not in (None, tokenizer_class):
        drift.append(f"tokenizerRef:{record.get('tokenizerRef')!r}!={tokenizer_class!r}")
    if record.get("upstreamDeclaredLicense") not in (None, card.get("license")):
        drift.append(
            f"upstreamDeclaredLicense:{record.get('upstreamDeclaredLicense')!r}!={card.get('license')!r}"
        )
    if not result["pinnedRevisionIsHead"] and head:
        drift.append(
            f"upstream-head-moved:{head}: the pin stays; re-resolve only by a reviewed change"
        )

    # 6. Cross-check with the acquired snapshot, when one exists.
    if snapshot is not None:
        pinned = {r["path"]: r["sha256"] for r in rows}
        matches: list[str] = []
        mismatches: list[str] = []
        unknown: list[str] = []
        for row in snapshot.get("fileManifest") or []:
            if not isinstance(row, Mapping):
                continue
            path = str(row.get("path"))
            expected = pinned.get(path)
            if expected is None:
                unknown.append(path)
            elif expected == row.get("sha256"):
                matches.append(path)
            else:
                mismatches.append(path)
                issues.append(f"snapshot-file-digest-mismatch:{path}")
        result["snapshotCrossCheck"] = {
            "snapshotId": snapshot.get("snapshotId"),
            "snapshotRevision": snapshot.get("immutableRevision"),
            "revisionMatches": snapshot.get("immutableRevision") == revision,
            "filesMatched": sorted(matches),
            "filesMismatched": sorted(mismatches),
            "snapshotFilesWithoutUpstreamDigest": sorted(unknown),
            "upstreamFilesNotInSnapshot": sorted(
                set(pinned)
                - {
                    str(r.get("path"))
                    for r in snapshot.get("fileManifest") or []
                    if isinstance(r, Mapping)
                }
            ),
        }
        if snapshot.get("immutableRevision") != revision:
            issues.append("snapshot-revision-differs-from-pinned-revision")

    result["issues"] = issues
    result["driftFindings"] = drift
    result["status"] = "FAIL" if issues else "PASS"
    return result


def recheck_block_for_record(recheck: Mapping[str, Any]) -> dict[str, Any]:
    """The subset of a recheck result that is committed into the registry
    record (deterministic, evidence-safe: no quoted card prose beyond the
    licence statements, no URLs with query strings)."""
    keep = (
        "recheckVersion",
        "recheckedAtUtc",
        "pinnedRevision",
        "headCommitAtRecheck",
        "pinnedRevisionIsHead",
        "gated",
        "upstreamDeclaredLicense",
        "upstreamLicenseLink",
        "safetensorsParameterTotal",
        "safetensorsParameters",
        "weightsDownloaded",
        "fileManifestPinned",
        "pinnedManifestDigest",
        "weightFilesDigestPinned",
        "config",
        "tokenizer",
        "safetensorsIndex",
        "license",
        "driftFindings",
        "issues",
        "status",
        "videoMetadata",
    )
    block = {k: recheck[k] for k in keep if k in recheck}
    if "paramsJson" in recheck:
        block["paramsJson"] = recheck["paramsJson"]
    if "snapshotCrossCheck" in recheck:
        block["snapshotCrossCheck"] = recheck["snapshotCrossCheck"]
    return block


__all__ = [
    "APACHE_2_0_CANONICAL_URL",
    "APACHE_2_0_NORMALIZED_SHA256",
    "HF_ENDPOINT",
    "METADATA_FETCH_PATTERNS",
    "SMALL_FILE_MAX_BYTES",
    "HttpsHubMetadataClient",
    "HubMetadataClient",
    "MetadataTooLarge",
    "MetadataUnavailable",
    "StaticHubMetadataClient",
    "WeightDownloadRefused",
    "apache2_text_match",
    "normalize_license_text",
    "recheck_block_for_record",
    "recheck_candidate",
    "refuse_weight_download",
]
