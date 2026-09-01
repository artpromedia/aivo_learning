"""Redact a raw RunPod Pod/template record into the commit-safe
``runpod-pod-qualification.redacted.json`` (CC-02 §2).

Input is the raw JSON the control plane returned (``deploy.py inspect``
output, or the SDK record itself) — read from a file in the PRIVATE
evidence store, never from Git. Output keeps cloud type, region, GPU
type/count/VRAM, image reference + digest, disks, volume kind/size/mount,
port COUNT and auth method, cost per hour, spend/idle controls and secret
NAMES; strips Pod id, machine id, public IP, SSH/public/private ports,
endpoint URLs and every key-shaped value; and records a
``privateEvidenceRef`` plus the sha256 of the raw record. A final leak scan
refuses to write if any stripped value survived.

Usage:
  python3 infra/runpod/scripts/redact_pod_record.py --input <private>/pod-raw.json \
      --output docs/aivo-model-program/evidence/cc-02/runpod-pod-qualification.redacted.json \
      --private-evidence-ref "private-evidence://runpod/<label>" \
      [--template infra/runpod/deployments/aivo-ali-training-a100.json]
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from aivo_runpod.redact import redact_pod_record


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("--input", required=True, help="raw record JSON (private evidence store)")
    parser.add_argument("--output", required=True)
    parser.add_argument(
        "--private-evidence-ref",
        required=True,
        help="label/URI of the raw record in the private store (no id, no URL with credentials)",
    )
    parser.add_argument("--template", help="deployment template JSON for expected values")
    args = parser.parse_args(argv)

    raw = json.loads(Path(args.input).read_text(encoding="utf-8"))
    template = (
        json.loads(Path(args.template).read_text(encoding="utf-8")) if args.template else None
    )
    try:
        doc = redact_pod_record(raw, args.private_evidence_ref, template)
    except ValueError as exc:
        print(json.dumps({"outcome": "refused", "detail": str(exc)}, indent=2))
        return 1
    out = Path(args.output)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(doc, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    print(
        json.dumps(
            {"outcome": "ok", "output": str(out), "rawRecordSha256": doc["rawRecordSha256"]},
            indent=2,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
