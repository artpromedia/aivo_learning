"""``http_bulk`` connector — exact URLs of stable bulk exports (CC-24).

Config shape (inside the signed plan entry, validated fail-closed):

    {
      "objects": [
        {
          "objectRef": "pg11-txt",            # stable per-entry id
          "url": "https://host/path/file",    # exact; must pass the entry's NetworkPolicy
          "method": "GET",                    # optional (GET)
          "expectedSha256": "<64 hex>",       # optional: plan-pinned digest (mismatch = refusal)
          "checksumUrl": "https://host/path/file.sha256",  # optional: sidecar to compare
          "signature": {"alg": "ed25519", "publicKeyHex": "...", "signatureHex" | "signatureUrl"},
          "mediaType": "text/plain",          # optional hint (the policy allowlist decides)
          "kindHint": "text", "declaredLanguage": "en", "structurallyImportant": false,
          "parserHints": {}
        }
      ]
    }

No listing, no crawling, no wildcards: every byte fetched was named, by
URL, in a plan two authorized reviewers signed.
"""

from __future__ import annotations

import re
from collections.abc import Mapping
from typing import TYPE_CHECKING, Any

if TYPE_CHECKING:
    from aivo_ml.acquisition.connectors import RequestSpec

HTTP_BULK_VERSION = "1.0.0"
MAX_OBJECTS_PER_ENTRY = 10_000

_REF_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._:@+-]{0,127}$")
_SHA256_RE = re.compile(r"^[0-9a-f]{64}$")
_HEX_RE = re.compile(r"^[0-9a-f]+$")
_LANG_RE = re.compile(r"^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$")
SIGNATURE_ALGS: tuple[str, ...] = ("ed25519",)


def validate_signature_spec(spec: Any, where: str) -> list[str]:
    issues: list[str] = []
    if not isinstance(spec, Mapping):
        return [f"{where}.signature:not-an-object"]
    if spec.get("alg") not in SIGNATURE_ALGS:
        issues.append(f"{where}.signature.alg:unsupported:{spec.get('alg')!r}")
    key = str(spec.get("publicKeyHex", ""))
    if not (_HEX_RE.match(key) and len(key) == 64):
        issues.append(f"{where}.signature.publicKeyHex:invalid")
    has_hex = "signatureHex" in spec
    has_url = "signatureUrl" in spec
    if has_hex == has_url:
        issues.append(f"{where}.signature:exactly-one-of-signatureHex-or-signatureUrl")
    if has_hex:
        sig = str(spec.get("signatureHex", ""))
        if not (_HEX_RE.match(sig) and len(sig) == 128):
            issues.append(f"{where}.signature.signatureHex:invalid")
    if has_url and not str(spec.get("signatureUrl", "")).startswith(("https://", "http://")):
        issues.append(f"{where}.signature.signatureUrl:invalid")
    return issues


def _validate_object(obj: Any, where: str) -> list[str]:
    issues: list[str] = []
    if not isinstance(obj, Mapping):
        return [f"{where}:not-an-object"]
    allowed = {
        "objectRef",
        "url",
        "method",
        "expectedSha256",
        "checksumUrl",
        "signature",
        "mediaType",
        "kindHint",
        "declaredLanguage",
        "structurallyImportant",
        "parserHints",
    }
    for key in obj:
        if key not in allowed:
            issues.append(f"{where}.{key}:unknown-field")
    if not _REF_RE.match(str(obj.get("objectRef", ""))):
        issues.append(f"{where}.objectRef:invalid")
    url = str(obj.get("url", ""))
    if not url.startswith(("https://", "http://")):
        issues.append(f"{where}.url:must-be-absolute-http(s)")
    if obj.get("method", "GET") not in ("GET",):
        issues.append(f"{where}.method:only-GET")
    if "expectedSha256" in obj and not _SHA256_RE.match(str(obj.get("expectedSha256", ""))):
        issues.append(f"{where}.expectedSha256:invalid")
    if "checksumUrl" in obj and not str(obj["checksumUrl"]).startswith(("https://", "http://")):
        issues.append(f"{where}.checksumUrl:invalid")
    if "signature" in obj:
        issues.extend(validate_signature_spec(obj["signature"], where))
    if "declaredLanguage" in obj and not _LANG_RE.match(str(obj["declaredLanguage"])):
        issues.append(f"{where}.declaredLanguage:invalid")
    if "structurallyImportant" in obj and not isinstance(obj["structurallyImportant"], bool):
        issues.append(f"{where}.structurallyImportant:not-boolean")
    if "parserHints" in obj and not isinstance(obj["parserHints"], Mapping):
        issues.append(f"{where}.parserHints:not-an-object")
    return issues


class HttpBulkConnector:
    kind = "http_bulk"
    version = HTTP_BULK_VERSION

    def validate_config(self, config: Mapping[str, Any]) -> list[str]:
        issues: list[str] = []
        if not isinstance(config, Mapping):
            return ["config:not-an-object"]
        for key in config:
            if key != "objects":
                issues.append(f"config.{key}:unknown-field")
        objects = config.get("objects")
        if not isinstance(objects, list) or not objects:
            return [*issues, "config.objects:required-non-empty-list"]
        if len(objects) > MAX_OBJECTS_PER_ENTRY:
            issues.append(f"config.objects:more-than-{MAX_OBJECTS_PER_ENTRY}")
        refs: set[str] = set()
        urls: set[str] = set()
        for i, obj in enumerate(objects):
            where = f"config.objects[{i}]"
            issues.extend(_validate_object(obj, where))
            if isinstance(obj, Mapping):
                ref, url = str(obj.get("objectRef", "")), str(obj.get("url", ""))
                if ref in refs:
                    issues.append(f"{where}.objectRef:duplicate:{ref}")
                if url in urls:
                    issues.append(f"{where}.url:duplicate")
                refs.add(ref)
                urls.add(url)
        return issues

    def initial_requests(
        self, config: Mapping[str, Any], card: Mapping[str, Any]
    ) -> list[RequestSpec]:
        from aivo_ml.acquisition.connectors import RequestSpec

        card_urls = {
            str(u)
            for u in (
                card.get("assetUrl"),
                card.get("sourceUrl"),
                (card.get("retrievalEvidence") or {}).get("finalUrl"),
            )
            if u
        }
        out: list[RequestSpec] = []
        for obj in config["objects"]:
            out.append(
                RequestSpec(
                    object_ref=str(obj["objectRef"]),
                    url=str(obj["url"]),
                    method=str(obj.get("method", "GET")),
                    expected_sha256=obj.get("expectedSha256"),
                    checksum_url=obj.get("checksumUrl"),
                    signature=obj.get("signature"),
                    media_type_hint=obj.get("mediaType"),
                    kind_hint=obj.get("kindHint"),
                    declared_language=obj.get("declaredLanguage"),
                    structurally_important=bool(obj.get("structurallyImportant", False)),
                    parser_hints=dict(obj.get("parserHints") or {}),
                    is_card_asset=str(obj["url"]) in card_urls,
                )
            )
        return out

    def follow_up(
        self, config: Mapping[str, Any], landed: RequestSpec, payload: bytes, page_index: int
    ) -> tuple[RequestSpec | None, int]:
        return None, 1
