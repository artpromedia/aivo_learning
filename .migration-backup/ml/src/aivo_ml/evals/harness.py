"""Item-execution harness for the aivo_ali bake-off (suite v1.1.0).

The evaluator (:mod:`aivo_ml.evals.aivo_ali`) judges a *scorecard*; this
module is the missing step before it — the thing that turns items into model
calls and produces the execution counts the scorecard needs. Without it,
``image_items_executed`` was a field nobody populated, and the modality rule
would simply have HELD every real bake-off run.

Rules, enforced not stated:

  * **Images are fed for real.** A ``text+image`` item's fixture is loaded
    from disk, digest-checked against the item's ``imageDigest`` pin, and
    embedded in the request as a base64 data URL. Only then does the item
    count toward ``image_items_executed``.
  * **Fail closed per item.** A missing image, a digest mismatch, or an
    unlabelled modality refuses THAT item (recorded, never executed) rather
    than degrading to a text-only call that would fake vision coverage.
  * **No runner, no execution.** ``model_runner=None`` yields an honest
    ``BLOCKED_REAL_ENV`` record with zero counts — never a synthetic result.
  * **Seed items never select.** The record carries ``itemBankKind`` so a
    scorecard built from committed seeds is marked as harness-proof only;
    the suite manifest already forbids selection on seeds.

Stdlib-only; the model runner is injected (tests use fakes, the real one
POSTs to the loopback vLLM endpoint on the eval host).
"""

from __future__ import annotations

import base64
import hashlib
import json
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from aivo_ml.evals.aivo_ali import (
    AIVO_ALI_SUITE_VERSION,
    image_required_categories,
    load_suite,
    suite_dir,
)
from aivo_ml.evals.fingerprints import item_set_digest

MODALITIES: tuple[str, ...] = ("text", "image", "text+image")

#: A model runner takes one request payload and returns the model's text.
ModelRunner = Callable[[dict[str, Any]], str]


def items_dir() -> Path:
    return suite_dir() / "items"


def load_seed_items(path: Path | None = None) -> dict[str, Any]:
    """Load an item file and validate its shape; every problem at once."""
    file = path or (items_dir() / "synthetic-seed-items.json")
    doc = json.loads(file.read_text(encoding="utf-8"))
    issues: list[str] = []
    if doc.get("suiteVersion") != AIVO_ALI_SUITE_VERSION:
        issues.append(f"suite-version-mismatch:{doc.get('suiteVersion')!r}")
    for item in doc.get("items", []):
        item_id = item.get("itemId", "?")
        if item.get("inputModality") not in MODALITIES:
            issues.append(f"{item_id}:modality-missing-or-unknown")
        if item.get("inputModality") == "text+image":
            if not item.get("imageRef"):
                issues.append(f"{item_id}:image-item-without-imageRef")
            if not item.get("imageDigest"):
                issues.append(f"{item_id}:image-item-without-digest-pin")
    return {"file": str(file), "items": doc.get("items", []), "issues": issues}


def _load_pinned_image(item: dict[str, Any], base: Path) -> tuple[str | None, str | None]:
    """(data_url, issue). Digest-checked; a wrong image never reaches a model."""
    file = base / str(item["imageRef"])
    if not file.is_file():
        return None, f"{item['itemId']}:image-missing:{item['imageRef']}"
    data = file.read_bytes()
    actual = "sha256:" + hashlib.sha256(data).hexdigest()
    if actual != item.get("imageDigest"):
        return None, f"{item['itemId']}:image-digest-mismatch"
    return "data:image/png;base64," + base64.b64encode(data).decode("ascii"), None


def build_item_payload(
    item: dict[str, Any],
    served_model_name: str,
    base: Path | None = None,
    max_tokens: int = 512,
) -> dict[str, Any]:
    """One OpenAI-style chat payload. Raises ValueError on a violated pin —
    an image item is never silently downgraded to text."""
    modality = item.get("inputModality")
    if modality not in MODALITIES:
        raise ValueError(f"{item.get('itemId')}: unlabelled modality")
    content: Any
    if modality == "text+image":
        data_url, issue = _load_pinned_image(item, base or items_dir())
        if issue:
            raise ValueError(issue)
        content = [
            {"type": "text", "text": item["prompt"]},
            {"type": "image_url", "image_url": {"url": data_url}},
        ]
    else:
        content = item["prompt"]
    return {
        "model": served_model_name,
        "messages": [{"role": "user", "content": content}],
        "max_tokens": max_tokens,
        "temperature": 0.0,
        "stream": False,
    }


@dataclass
class ExecutionRecord:
    """What actually ran — the honest input to a CandidateScorecard."""

    suite_version: str = AIVO_ALI_SUITE_VERSION
    item_bank_kind: str = "synthetic-seed"
    executed: bool = False
    outcome: str = "BLOCKED_REAL_ENV"
    responses: list[dict[str, Any]] = field(default_factory=list)
    refused_items: list[str] = field(default_factory=list)
    items_executed: dict[str, int] = field(default_factory=dict)
    image_items_executed: dict[str, int] = field(default_factory=dict)
    #: CC-22: digest of the item set that was offered to the harness (ids +
    #: exact content hashes; never the items) — what a scorecard binds as
    #: ``evalItemSetDigest``. Serialised only when set.
    item_set_digest: str = ""

    def to_dict(self) -> dict[str, Any]:
        doc: dict[str, Any] = {
            "suiteVersion": self.suite_version,
            "itemBankKind": self.item_bank_kind,
            "executed": self.executed,
            "outcome": self.outcome,
            "responses": self.responses,
            "refusedItems": sorted(self.refused_items),
            "itemsExecuted": dict(sorted(self.items_executed.items())),
            "imageItemsExecuted": dict(sorted(self.image_items_executed.items())),
            "note": (
                "Committed seed items prove the harness shape only; no score from "
                "them may justify any selection. Real held-out banks attach by "
                "digest at evaluation time."
                if self.item_bank_kind == "synthetic-seed"
                else ""
            ),
        }
        if self.item_set_digest:
            doc["itemSetDigest"] = self.item_set_digest
        return doc


def execute_items(
    items: list[dict[str, Any]],
    served_model_name: str,
    model_runner: ModelRunner | None,
    base: Path | None = None,
    item_bank_kind: str = "synthetic-seed",
) -> ExecutionRecord:
    """Run every item through the model runner, counting what REALLY ran."""
    record = ExecutionRecord(item_bank_kind=item_bank_kind)
    if items:
        record.item_set_digest = item_set_digest(
            (str(i.get("itemId", "?")), str(i.get("prompt", ""))) for i in items
        )
    if model_runner is None:
        record.refused_items = [f"{i.get('itemId', '?')}:no-model-runner" for i in items]
        return record

    vision_required = image_required_categories(load_suite())
    for item in items:
        item_id = item.get("itemId", "?")
        category = item.get("category", "?")
        # A vision category may only be exercised by an image item; running a
        # text item against it must not count as coverage.
        if category in vision_required and item.get("inputModality") != "text+image":
            record.refused_items.append(f"{item_id}:text-item-for-vision-category")
            continue
        try:
            payload = build_item_payload(item, served_model_name, base)
        except ValueError as exc:
            record.refused_items.append(str(exc))
            continue
        response_text = model_runner(payload)
        record.responses.append(
            {
                "itemId": item_id,
                "category": category,
                "inputModality": item["inputModality"],
                "hintOnly": bool(item.get("hintOnly", False)),
                "rubric": item.get("rubric", ""),
                "response": response_text,
            }
        )
        record.items_executed[category] = record.items_executed.get(category, 0) + 1
        if item["inputModality"] == "text+image":
            record.image_items_executed[category] = record.image_items_executed.get(category, 0) + 1
    record.executed = bool(record.responses)
    record.outcome = "EXECUTED" if record.executed else "BLOCKED_REAL_ENV"
    return record


def http_model_runner(endpoint: str, timeout: float = 120.0) -> ModelRunner:
    """The real runner: POST /v1/chat/completions on the eval host's loopback
    vLLM endpoint. Never used in CI (no endpoint exists there)."""

    def run(payload: dict[str, Any]) -> str:
        import urllib.parse
        import urllib.request

        url = endpoint.rstrip("/") + "/v1/chat/completions"
        if urllib.parse.urlparse(url).scheme not in ("http", "https"):
            raise ValueError(f"refusing non-http endpoint scheme: {url!r}")
        req = urllib.request.Request(  # noqa: S310 — scheme validated above
            url,
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=timeout) as resp:  # noqa: S310
            body = json.load(resp)
        choices = body.get("choices") or [{}]
        message = choices[0].get("message") or {}
        return str(message.get("content", ""))

    return run
