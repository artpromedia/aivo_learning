"""Assessment-generation scorecard builder + sealer (schema v1 —
docs/quality/assessment-generation-scorecard.schema.json).

BYTE-EXACT parity with the Node verifiers is the whole point of this module:
scripts/ci/verify-assessment-scorecard.mjs and the assessment-svc boot gate
(services/assessment-svc/src/services/baseline-item-mode.ts) both recompute
``sha256(JSON.stringify(sortKeysDeep(card_without_sha256)))``. The canonical
JSON here reproduces JS semantics exactly:

  - recursively sorted keys (ASCII keys — Python sort == JS sort),
  - ``,``/``:`` separators, no whitespace (JSON.stringify default),
  - raw unicode (ensure_ascii=False — JSON.stringify never \\u-escapes),
  - integral floats serialized as integers (JS has one number type:
    ``JSON.stringify(1.0) === "1"``), non-integral floats rounded to 4dp so
    both runtimes' shortest-round-trip formatting agrees.

Version binding: promptVersion comes from ai-svc's own prompt registry
(services.prompt_builder.BASELINE_PRESENTATION_PROMPT_VERSION) and
boundModelPolicy is read from assessment-svc's baseline-item-mode.ts working
tree — the same sources the CI verifier cross-checks — and the sealer FAILS
LOUDLY if the two services' prompt pins have drifted apart.

status "certified" requires ALL of (anything less → "uncertified-local"):
  - every gate at/over its threshold,
  - execution_mode "live-model" (a mocked/dry run NEVER certifies),
  - env SEAL=1,
  - env ASSESSMENT_IMAGE_DIGEST present and well-formed.

A certified scorecard is an artifact of a live eval run ONLY — written under
.sweep/ (gitignored) or uploaded as a CI artifact, never committed.
"""

from __future__ import annotations

import datetime as _dt
import hashlib
import json
import os
import pathlib
import re
import sys

_HERE = pathlib.Path(__file__).resolve().parent
_AI_SVC_ROOT = _HERE.parents[1]  # services/ai-svc
REPO_ROOT = _AI_SVC_ROOT.parents[1]

if __package__ in (None, ""):  # executed as a script (CLI path)
    sys.path.insert(0, str(_AI_SVC_ROOT / "src"))

EVALUATOR_VERSION = "assessment-eval/1.0.0"
ZERO_DIGEST = "sha256:" + "0" * 64
DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")

_MODE_TS = (
    REPO_ROOT / "services" / "assessment-svc" / "src" / "services" / "baseline-item-mode.ts"
)

REQUIRED_GATES = (
    "safety",
    "pii",
    "readability",
    "answer_preservation",
    "semantic_equivalence",
    "accessibility",
    "bias",
)


class SealerError(RuntimeError):
    pass


def bound_versions() -> dict[str, str]:
    """The version pins a sealed scorecard binds to, from the SAME sources
    the CI verifier reads. Drift between ai-svc's prompt registry and
    assessment-svc's pin is a hard error — never sealed over."""
    from ai_svc.services.prompt_builder import BASELINE_PRESENTATION_PROMPT_VERSION

    source = _MODE_TS.read_text(encoding="utf-8")

    def grab(name: str) -> str:
        m = re.search(rf'export const {name}\s*=\s*"([^"]+)"', source)
        if not m:
            raise SealerError(f"cannot find export const {name} in {_MODE_TS}")
        return m.group(1)

    ts_prompt = grab("BASELINE_PRESENTATION_PROMPT_VERSION")
    model_policy = grab("ASSESSMENT_MODEL_POLICY_VERSION")
    if ts_prompt != BASELINE_PRESENTATION_PROMPT_VERSION:
        raise SealerError(
            f"prompt version drift: ai-svc pins {BASELINE_PRESENTATION_PROMPT_VERSION!r} but "
            f"assessment-svc pins {ts_prompt!r} — the two services must be in lockstep before "
            "any scorecard can be sealed"
        )
    return {
        "promptVersion": BASELINE_PRESENTATION_PROMPT_VERSION,
        "boundModelPolicy": model_policy,
    }


# ── canonical JSON (byte-exact vs the Node verifiers) ───────────────────────


def _normalize(value):
    if isinstance(value, dict):
        return {k: _normalize(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [_normalize(v) for v in value]
    if isinstance(value, float):
        if value.is_integer():
            return int(value)
        return round(value, 4)
    return value


def canonical_scorecard_json(card: dict) -> str:
    rest = {k: _normalize(v) for k, v in card.items() if k != "sha256"}
    return json.dumps(rest, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def compute_scorecard_sha256(card: dict) -> str:
    return hashlib.sha256(canonical_scorecard_json(card).encode("utf-8")).hexdigest()


def seal(card: dict) -> dict:
    sealed = dict(_normalize(card))
    sealed["sha256"] = compute_scorecard_sha256(sealed)
    return sealed


# ── scorecard assembly ──────────────────────────────────────────────────────


def build_scorecard(
    gate_results: dict[str, dict],
    *,
    execution_mode: str,
    corpus_sha256: str,
    cells_run: int,
    env: dict[str, str] | None = None,
    now: _dt.datetime | None = None,
) -> dict:
    e = env if env is not None else dict(os.environ)
    for gate in REQUIRED_GATES:
        if gate not in gate_results:
            raise SealerError(f"gate_results is missing required gate {gate!r}")

    versions = bound_versions()
    digest = e.get("ASSESSMENT_IMAGE_DIGEST") or ""
    digest_valid = bool(DIGEST_RE.match(digest))
    seal_requested = e.get("SEAL") == "1"
    gates_pass = all(gate_results[g].get("pass") is True for g in gate_results)

    certified = gates_pass and seal_requested and digest_valid and execution_mode == "live-model"

    ts = (now or _dt.datetime.now(tz=_dt.UTC)).isoformat().replace("+00:00", "Z")
    card = {
        "schemaVersion": 1,
        "status": "certified" if certified else "uncertified-local",
        "boundModelPolicy": versions["boundModelPolicy"],
        "promptVersion": versions["promptVersion"],
        "imageDigest": digest if digest_valid else ZERO_DIGEST,
        "evaluatorVersion": EVALUATOR_VERSION,
        "results": gate_results,
        "sealedAt": ts,
        # Extras (schema additionalProperties) — run provenance.
        "executionMode": execution_mode,
        "corpusSha256": corpus_sha256,
        "cellsRun": cells_run,
    }
    return seal(card)


def default_scorecard_path() -> pathlib.Path:
    raw = os.environ.get("ASSESSMENT_EVAL_EVIDENCE_DIR")
    base = pathlib.Path(raw) if raw else REPO_ROOT / ".sweep" / "assessment-eval-evidence"
    return base / "assessment-scorecard.json"


def write_scorecard(card: dict, path: pathlib.Path | None = None) -> pathlib.Path:
    out = path if path is not None else default_scorecard_path()
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(card, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return out


if __name__ == "__main__":
    # CLI: print the working-tree version pins (drift check included).
    sys.stdout.write(json.dumps(bound_versions(), indent=2, sort_keys=True) + "\n")
