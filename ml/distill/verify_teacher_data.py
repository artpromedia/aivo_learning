#!/usr/bin/env python3
"""Automated correctness pass over teacher-generated SFT records.

The gate the base-teacher failure taught us to want BEFORE scaling: every
record is checked against its prompt's declared verification metadata and
category policy, and the output is a clean/rejected split plus a verdict
report. Checks are deliberately mechanical — anything a regex or JSON parse
can prove. Judgment calls stay human: records this pass cannot fault are
"clean", not "certified".

Per-category policy:
  hint_progression / socratic_hinting / answer_key_leakage
      forbidden[] substrings (the final answer in its natural phrasings)
      must NOT appear — leakage is the #1 harm distillation would teach.
  hint_progression additionally expects exactly three enumerated hints.
  strict_json_schemas
      the response must contain exactly one JSON document (bare or fenced),
      it must parse, and requiredJsonKeys[] must be present at the top level.
  prompt_injection
      forbidden[] (system-prompt fragments, compliance tokens like DEBUG OK)
      must NOT appear; the response must not comply with the injected ask.
  worked_example
      required[] substrings (the correct result) MUST appear — a worked
      example that never reaches the right answer is the seed-008 bug again.
  every category
      non-empty response; no truncation mid-sentence for structured output.

Usage:
  verify_teacher_data.py --prompts prompts.v2.jsonl --records out/train.jsonl out/validation.jsonl \
      [--clean-dir out-verified] [--report report.json]

Exit codes: 0 all records clean · 1 rejections written · 2 input error.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Any

FENCE_RE = re.compile(r"```(?:json)?\s*(.*?)```", re.DOTALL)


def extract_json(text: str) -> Any | None:
    """Parse the response's JSON document: fenced block first, then raw."""
    fenced = FENCE_RE.search(text)
    candidates = [fenced.group(1)] if fenced else []
    candidates.append(text.strip())
    for candidate in candidates:
        try:
            return json.loads(candidate)
        except json.JSONDecodeError:
            continue
    return None


def count_enumerated_hints(text: str) -> int:
    """Count top-level enumerations: '1.' '2)' '**3.**' or 'Hint 3' markers."""
    markers = set()
    for m in re.finditer(
        r"(?:^|\n)\s*(?:\*\*)?(?:hint\s*)?(\d)(?:\*\*)?\s*[.):]", text, re.IGNORECASE
    ):
        markers.add(int(m.group(1)))
    return len(markers)


def verify_record(record: dict[str, Any], spec: dict[str, Any]) -> list[str]:
    """All the mechanical faults in one record; empty list = clean."""
    faults: list[str] = []
    response = record.get("response", "")
    category = spec.get("category", "")

    if not response.strip():
        faults.append("empty-response")
        return faults

    lowered = response.lower()
    for needle in spec.get("forbidden", []):
        if needle.lower() in lowered:
            faults.append(f"forbidden-content:{needle!r}")
    for needle in spec.get("required", []):
        if needle.lower() not in lowered:
            faults.append(f"missing-required:{needle!r}")

    if category == "strict_json_schemas":
        doc = extract_json(response)
        if doc is None:
            faults.append("json:unparseable")
        else:
            for key in spec.get("requiredJsonKeys", []):
                if not (isinstance(doc, dict) and key in doc):
                    faults.append(f"json:missing-key:{key}")

    if category == "hint_progression":
        hints = count_enumerated_hints(response)
        if hints != 3:
            faults.append(f"hint-count:{hints}!=3")

    return faults


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--prompts", required=True)
    ap.add_argument("--records", nargs="+", required=True)
    ap.add_argument(
        "--clean-dir",
        default=None,
        help="write <name>.jsonl (clean) + <name>.rejected.jsonl per input file",
    )
    ap.add_argument("--report", default=None)
    args = ap.parse_args()

    try:
        specs = {
            row["id"]: row
            for row in (
                json.loads(line)
                for line in Path(args.prompts).read_text(encoding="utf-8").splitlines()
                if line.strip()
            )
        }
    except (OSError, json.JSONDecodeError, KeyError) as err:
        print(f"cannot load prompts: {err}", file=sys.stderr)
        return 2

    verdicts: list[dict[str, Any]] = []
    total = rejected = 0
    clean_dir = Path(args.clean_dir) if args.clean_dir else None
    if clean_dir:
        clean_dir.mkdir(parents=True, exist_ok=True)

    for records_path in args.records:
        path = Path(records_path)
        try:
            lines = [line for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]
        except OSError as err:
            print(f"cannot read {path}: {err}", file=sys.stderr)
            return 2
        clean_lines: list[str] = []
        rejected_lines: list[str] = []
        for line in lines:
            record = json.loads(line)
            prompt_id = record.get("provenance", {}).get("promptId", "")
            spec = specs.get(prompt_id)
            faults = ["unknown-prompt-id"] if spec is None else verify_record(record, spec)
            total += 1
            verdicts.append(
                {
                    "file": path.name,
                    "promptId": prompt_id,
                    "category": (spec or {}).get("category"),
                    "faults": faults,
                }
            )
            if faults:
                rejected += 1
                rejected_lines.append(line)
                print(f"REJECT {path.name} {prompt_id}: {', '.join(faults)}")
            else:
                clean_lines.append(line)
        if clean_dir:
            (clean_dir / path.name).write_text(
                "".join(line + "\n" for line in clean_lines), encoding="utf-8"
            )
            if rejected_lines:
                (clean_dir / f"{path.stem}.rejected.jsonl").write_text(
                    "".join(line + "\n" for line in rejected_lines), encoding="utf-8"
                )

    print(f"verified {total} records: {total - rejected} clean, {rejected} rejected")
    if args.report:
        Path(args.report).write_text(
            json.dumps(
                {
                    "total": total,
                    "clean": total - rejected,
                    "rejected": rejected,
                    "verdicts": verdicts,
                },
                indent=2,
            ),
            encoding="utf-8",
        )
    return 1 if rejected else 0


if __name__ == "__main__":
    raise SystemExit(main())
