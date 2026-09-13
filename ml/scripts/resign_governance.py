"""Re-sign V1-signed governance documents with the ACTIVE receipt key (A2).

Key rotation (V1 exposed → V2) left the CC-29 ladder, the CC-28 dataset
release and their approvals verifying as ``unknown-key-version:1``. This
tool refreshes ONLY the HMAC block of each document; the attested payload is
proven byte-identical (``payloadSha256`` of the old block must equal the
digest of the payload being re-signed) so no decision, date, rationale or
digest can change under a new signature.

Fail closed:
  * refuses without an active keyring, or when the active key IS the version
    being retired (a re-sign with the same key is a no-op that hides nothing);
  * refuses if any payload digest does not match its superseded signature;
  * refuses a human-attributed document without a written re-confirmation
    reference in the plan (the key is a shared secret; attribution is the
    ``reviewer``/``approver`` field plus the recorded confirmation);
  * refuses to touch a document signed by an unexpected identity;
  * verifies the whole ladder / release with the program's own verifiers
    before anything is written; writes atomically, all-or-nothing;
  * archives every superseded signature block OUTSIDE the repository.

Usage:
  export AIVO_TRAINING_RECEIPT_KEY_V2=…          # custodian shell only
  python3 ml/scripts/resign_governance.py --plan <plan.json> --archive-dir <outside-repo> [--execute]

Same-version re-key (``"sameVersionRekey": true`` in the plan): the key
VALUE behind one version was rotated without bumping the version, so a
document signed with the old value carries the active version number yet
fails to verify. Allowed ONLY for tool-signed documents (snapshot-root,
tool-receipt) — a human rung must be re-signed by its human — and only when
the superseded block genuinely fails under the active key (re-signing a
valid block is a no-op that hides nothing and is refused).
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import tempfile
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

ML_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = ML_ROOT.parent
sys.path.insert(0, str(ML_ROOT / "src"))

from aivo_ml.acquisition.approvals import APPROVAL_STATES, verify_ladder  # noqa: E402
from aivo_ml.acquisition.receipts import (  # noqa: E402
    payload_digest,
    sign_document,
    verify_document_signature,
)
from aivo_ml.acquisition.service import CAPTURED_BY  # noqa: E402
from aivo_ml.receipts import SigningKeyring, keyring_from_env  # noqa: E402

PLAN_KIND = "governance-resign-plan/1"
RECORD_KIND = "governance-resign-record/1"
LADDER_RUNG_PAYLOAD = (
    "snapshotId",
    "weightsDigest",
    "fromState",
    "toState",
    "reviewKind",
    "reviewer",
    "decidedAt",
    "rationale",
)
RELEASE_APPROVAL_PAYLOAD = (
    "approvalKind",
    "releaseId",
    "kind",
    "approver",
    "decidedAt",
    "rationale",
    "releaseManifestDigestSeen",
    "reportsDigestSeen",
)
TOOL_SIGNERS = frozenset(
    {CAPTURED_BY, "aivo_ml.corpus.release_families", "aivo_ml.corpus.release_gates"}
)
_REF_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._:/#@ -]{5,199}$")


class ResignRefused(ValueError):
    """A fail-closed precondition did not hold; nothing was written."""


@dataclass
class Item:
    path: Path
    kind: str  # ladder-rung | snapshot-root | release-approval | tool-receipt
    confirmation: str | None
    document: dict[str, Any] = field(default_factory=dict)
    old_signature: dict[str, Any] | None = None
    new_signature: dict[str, Any] | None = None

    @property
    def human(self) -> bool:
        return self.kind in ("ladder-rung", "release-approval")


def _load(path: Path) -> dict[str, Any]:
    doc = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(doc, dict):
        raise ResignRefused(f"not-an-object:{path}")
    return doc


def signed_payload(item: Item) -> tuple[dict[str, Any], str]:
    """The exact bytes each verifier MACs, and the identity the signature names."""
    doc = item.document
    if item.kind == "ladder-rung":
        payload = {k: doc.get(k) for k in LADDER_RUNG_PAYLOAD}
        return payload, str(doc.get("reviewer", ""))
    if item.kind == "release-approval":
        payload = {k: doc.get(k) for k in RELEASE_APPROVAL_PAYLOAD}
        return payload, str(doc.get("approver", ""))
    if item.kind == "snapshot-root":
        payload = {k: v for k, v in doc.items() if k not in ("signature", "approvals")}
        payload["approvalState"] = APPROVAL_STATES[0]
        return payload, CAPTURED_BY
    if item.kind == "tool-receipt":
        payload = {k: v for k, v in doc.items() if k not in ("signature", "unsignedAllowed")}
        signer = str((doc.get("signature") or {}).get("signer", ""))
        return payload, signer
    raise ResignRefused(f"unknown-item-kind:{item.kind}")


def check_item(
    item: Item, ring: SigningKeyring, retire_version: int, *, same_version: bool = False
) -> None:
    payload, signer = signed_payload(item)
    if not signer or (item.kind == "tool-receipt" and signer not in TOOL_SIGNERS):
        raise ResignRefused(f"unexpected-signer:{item.path.name}:{signer!r}")
    if same_version and item.human:
        raise ResignRefused(f"same-version-rekey-refused-for-human-document:{item.path.name}")
    if item.human and "@" in signer and item.kind == "release-approval":
        raise ResignRefused(f"approver-must-be-opaque-id:{item.path.name}")
    old = item.document.get("signature")
    digest = payload_digest(payload)
    if item.kind == "snapshot-root" and old is None:
        # the only document allowed to be unsigned: the capture ran with allow_unsigned
        item.old_signature = None
    else:
        if not isinstance(old, dict):
            raise ResignRefused(f"document-unsigned:{item.path.name}")
        if old.get("keyVersion") != retire_version:
            raise ResignRefused(
                f"not-signed-by-retired-key:{item.path.name}:v{old.get('keyVersion')}"
            )
        if old.get("payloadSha256") != digest:
            raise ResignRefused(f"payload-digest-mismatch:{item.path.name}: the document changed")
        if old.get("signer") != signer:
            raise ResignRefused(f"signer-drift:{item.path.name}:{old.get('signer')!r}!={signer!r}")
        if same_version and not verify_document_signature(payload, dict(old), ring):
            raise ResignRefused(f"already-verifies-under-active-key:{item.path.name}")
        item.old_signature = dict(old)
    if item.human and not (item.confirmation and _REF_RE.match(item.confirmation)):
        raise ResignRefused(f"missing-written-reconfirmation:{item.path.name}")
    item.new_signature = sign_document(payload, signer, ring)
    if item.new_signature["payloadSha256"] != digest:
        raise ResignRefused(f"resign-digest-drift:{item.path.name}")
    if verify_document_signature(payload, item.new_signature, ring):
        raise ResignRefused(f"resigned-block-does-not-verify:{item.path.name}")


def resigned_document(item: Item) -> dict[str, Any]:
    if item.new_signature is None:
        raise ResignRefused(f"not-signed:{item.path.name}")
    return {**item.document, "signature": item.new_signature}


def embed_rungs(snapshot: dict[str, Any], rungs: list[Item]) -> dict[str, Any]:
    """Replace the embedded copies' signature blocks; the rung payloads must
    already be present verbatim in ``approvals`` (never appended here)."""
    approvals = snapshot.get("approvals")
    if approvals is None and not rungs:
        # a freshly captured root carries no approvals[] yet; nothing to embed
        return dict(snapshot)
    if not isinstance(approvals, list):
        raise ResignRefused("snapshot-approvals-not-list")
    updated = [dict(a) for a in approvals]
    for rung in rungs:
        payload, _ = signed_payload(rung)
        matches = [
            i
            for i, a in enumerate(updated)
            if {k: a.get(k) for k in LADDER_RUNG_PAYLOAD} == payload
        ]
        if len(matches) != 1:
            raise ResignRefused(f"embedded-rung-not-found-once:{rung.path.name}:{len(matches)}")
        updated[matches[0]]["signature"] = rung.new_signature
    return {**snapshot, "approvals": updated}


def verify_outputs(
    items: list[Item], outputs: dict[Path, dict[str, Any]], ring: SigningKeyring
) -> None:
    """The program's own verifiers must accept every re-signed document."""
    for item in items:
        doc = outputs[item.path]
        payload, _ = signed_payload(Item(item.path, item.kind, None, doc))
        problems = verify_document_signature(payload, doc["signature"], ring)
        if problems:
            raise ResignRefused(f"output-does-not-verify:{item.path.name}:{problems}")
    snapshots = [i for i in items if i.kind == "snapshot-root"]
    for snap in snapshots:
        verdict = verify_ladder(outputs[snap.path], ring)
        if verdict.structural_issues or verdict.signature_issues:
            raise ResignRefused(
                f"ladder-does-not-verify:{verdict.structural_issues}{verdict.signature_issues}"
            )
        if verdict.verified_state != outputs[snap.path].get("approvalState"):
            raise ResignRefused(
                f"ladder-state-drift:{verdict.verified_state}!={outputs[snap.path].get('approvalState')}"
            )


def load_plan(path: Path) -> tuple[int, bool, list[Item]]:
    plan = _load(path)
    if plan.get("kind") != PLAN_KIND:
        raise ResignRefused(f"plan-kind:{plan.get('kind')!r}")
    retire = plan.get("retireKeyVersion")
    if not isinstance(retire, int) or retire < 1:
        raise ResignRefused("plan-retireKeyVersion-missing")
    same_version = plan.get("sameVersionRekey", False)
    if same_version is not True and same_version is not False:
        raise ResignRefused("plan-sameVersionRekey-must-be-boolean")
    if same_version and not str(plan.get("reason", "")).strip():
        raise ResignRefused("plan-same-version-rekey-needs-reason")
    items: list[Item] = []
    for raw in plan.get("documents") or []:
        rel = str(raw.get("path", ""))
        target = (REPO_ROOT / rel).resolve()
        if not target.is_relative_to(REPO_ROOT.resolve()) or not target.is_file():
            raise ResignRefused(f"plan-path-outside-repo-or-missing:{rel}")
        items.append(
            Item(
                path=target,
                kind=str(raw.get("kind", "")),
                confirmation=raw.get("reconfirmation"),
                document=_load(target),
            )
        )
    if not items:
        raise ResignRefused("plan-has-no-documents")
    return retire, same_version, items


def run(
    plan_path: Path, archive_dir: Path, *, execute: bool, environ: dict[str, str]
) -> dict[str, Any]:
    archive_dir = archive_dir.expanduser().resolve()
    if archive_dir.is_relative_to(REPO_ROOT.resolve()):
        raise ResignRefused("archive-dir-must-be-outside-repository")
    ring = keyring_from_env(environ)
    if ring is None:
        raise ResignRefused("no-active-receipt-keyring")
    retire, same_version, items = load_plan(plan_path)
    if same_version:
        if ring.active_version != retire:
            raise ResignRefused(
                f"same-version-rekey-requires-active-v{ring.active_version}==retired-v{retire}"
            )
    elif ring.active_version <= retire:
        raise ResignRefused(
            f"active-key-v{ring.active_version}-is-not-newer-than-retired-v{retire}"
        )
    for item in items:
        check_item(item, ring, retire, same_version=same_version)
    outputs: dict[Path, dict[str, Any]] = {}
    rungs = [i for i in items if i.kind == "ladder-rung"]
    for item in items:
        if item.kind == "snapshot-root":
            outputs[item.path] = embed_rungs(resigned_document(item), rungs)
        else:
            outputs[item.path] = resigned_document(item)
    verify_outputs(items, outputs, ring)
    record = {
        "kind": RECORD_KIND,
        "at": datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "retiredKeyVersion": retire,
        "activeKeyVersion": ring.active_version,
        "sameVersionRekey": same_version,
        "executed": execute,
        "documents": [
            {
                "path": str(item.path.relative_to(REPO_ROOT)),
                "kind": item.kind,
                "signer": item.new_signature["signer"] if item.new_signature else None,
                "payloadSha256": item.new_signature["payloadSha256"]
                if item.new_signature
                else None,
                "supersededSignature": item.old_signature,
                "reconfirmation": item.confirmation,
            }
            for item in items
        ],
    }
    if not execute:
        return record
    archive_dir.mkdir(parents=True, exist_ok=True, mode=0o700)
    stamp = record["at"].replace(":", "")
    archive = archive_dir / f"governance-resign-{stamp}.json"
    with archive.open("x", encoding="utf-8") as handle:
        json.dump(record, handle, indent=2, sort_keys=True)
        handle.write("\n")
    os.chmod(archive, 0o600)
    # all-or-nothing: stage every file, then rename
    staged: list[tuple[Path, Path]] = []
    try:
        for path, doc in outputs.items():
            fd, tmp = tempfile.mkstemp(dir=path.parent, prefix="." + path.name + ".")
            with os.fdopen(fd, "w", encoding="utf-8") as handle:
                json.dump(doc, handle, indent=2, ensure_ascii=False)
                handle.write("\n")
            staged.append((Path(tmp), path))
        for tmp, path in staged:
            os.replace(tmp, path)
    except Exception:
        for tmp, _ in staged:
            tmp.unlink(missing_ok=True)
        raise
    record["archive"] = str(archive)
    return record


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--plan", type=Path, required=True)
    parser.add_argument("--archive-dir", type=Path, required=True)
    parser.add_argument("--execute", action="store_true", help="write; default is a dry run")
    args = parser.parse_args(argv)
    try:
        record = run(args.plan, args.archive_dir, execute=args.execute, environ=dict(os.environ))
    except ResignRefused as exc:
        print(json.dumps({"outcome": "refused", "reason": str(exc)}))
        return 1
    summary = {
        "outcome": "resigned" if args.execute else "dry_run",
        "retiredKeyVersion": record["retiredKeyVersion"],
        "activeKeyVersion": record["activeKeyVersion"],
        "sameVersionRekey": record["sameVersionRekey"],
        "documents": [
            {k: d[k] for k in ("path", "kind", "signer", "payloadSha256")}
            for d in record["documents"]
        ],
        "archive": record.get("archive"),
    }
    print(json.dumps(summary, indent=2, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
