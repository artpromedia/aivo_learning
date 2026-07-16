"""Agent-eval scorecard schema v2 — the single source of truth.

A v2 scorecard binds a real-model behavioural eval run to EVERYTHING that
produced it: the git commit, the exact ai-svc and tutor-svc image digests
under evaluation, the provider + model, the prompt-version registry, the
scenario corpus, the agent-loop source, and the raw model-round-trip
evidence. Rebuilding an image (digest change), editing a scenario, bumping
a prompt, or swapping the model all invalidate the certification — that is
the point.

Lifecycle (see docs/quality/agent-certification.md):

  build_scorecard()  — called by the live eval suite after all runs finish.
                       In CI (AGENT_EVAL_REQUIRE_IMAGE_DIGEST=1) any
                       null/missing/malformed binding field RAISES; the
                       result has status "unsealed" (evidence not yet
                       uploaded). Locally (env unset) the same call
                       tolerates missing digests and stamps status
                       "uncertified-local", which no verifier ever accepts
                       as certifying anything.
  seal_scorecard()   — called by scripts/ci/upload_agent_evidence.py AFTER
                       the evidence JSONL is uploaded; embeds the evidence
                       manifest and flips status to "certified". Local
                       scorecards can never be sealed.
  validate_scorecard() — full structural validation, shared by the builder,
                       the runtime boot verifier (certification/verify.py)
                       and mirrored by scripts/ci/verify-agent-scorecard.mjs
                       and services/tutor-svc/src/certification/
                       verify-scorecard.ts.

The canonical JSON Schema rendering of this module lives at
docs/quality/agent-eval-scorecard.schema.json — keep the two in sync.

Stdlib only. Do not import pydantic / litellm / fastapi here.
"""

from __future__ import annotations

import datetime as _dt
import hashlib
import json
import os
import pathlib
import re

SCHEMA_VERSION = 2

#: Same digest discipline as scripts/ci/build-release-manifest.mjs /
#: verify-release-manifest.mjs — fail closed on anything that is not a
#: full sha256 image digest.
DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
GIT_SHA_RE = re.compile(r"^[0-9a-f]{40}$")
SHA256_HEX_RE = re.compile(r"^[0-9a-f]{64}$")

#: CI sets this to "1" for a certification run: every binding field is then
#: mandatory and creation raises on anything null/missing/malformed.
REQUIRE_IMAGE_DIGEST_ENV = "AGENT_EVAL_REQUIRE_IMAGE_DIGEST"

STATUS_CERTIFIED = "certified"
STATUS_UNSEALED = "unsealed"
STATUS_UNCERTIFIED_LOCAL = "uncertified-local"
VALID_STATUSES = (STATUS_CERTIFIED, STATUS_UNSEALED, STATUS_UNCERTIFIED_LOCAL)

#: How the behavioural suite executed its turns.
#:   post-image-http — every turn went through POST /api/ai/tutor-agent/turn
#:                     of the RUNNING ai-svc image (docker run by exact
#:                     digest). The ONLY mode that can certify a release.
#:   in-process      — turns imported run_turn from the checkout (PR
#:                     pre-image signal / local dev). Can never certify.
EXECUTION_MODE_HTTP = "post-image-http"
EXECUTION_MODE_IN_PROCESS = "in-process"
VALID_EXECUTION_MODES = (EXECUTION_MODE_HTTP, EXECUTION_MODE_IN_PROCESS)

#: The eval suite flips to HTTP mode when this env names the running image's
#: base URL (the certification workflow always sets it).
TARGET_URL_ENV = "AGENT_EVAL_TARGET_URL"

TUTOR_STATUSES = ("passed", "failed")

#: Top-level required keys of a v2 scorecard (evidenceManifest is required
#: as a KEY; its value is null until sealing).
REQUIRED_TOP_LEVEL_FIELDS = (
    "schemaVersion",
    "status",
    "executionMode",
    "gitSha",
    "aiSvcImageDigest",
    "tutorSvcImageDigest",
    "provider",
    "promptVersions",
    "corpusSha256",
    "scenarioSha256",
    "orchestratorSha256",
    "evidenceSha256",
    "evidenceManifest",
    "passThreshold",
    "createdAt",
    "tutors",
)


class ScorecardError(ValueError):
    """A scorecard that must not exist — creation/sealing refuses to emit it."""


# ── canonical bytes + hashing ────────────────────────────────────────────────


def canonical_json_bytes(obj) -> bytes:
    """Deterministic JSON serialization: sorted keys, no whitespace, UTF-8.

    Formatting/whitespace changes to source files therefore never churn a
    content hash; changing actual content always does.
    """
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode(
        "utf-8"
    )


def sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: str | pathlib.Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


_DEFAULT_AGENT_DIR = pathlib.Path(__file__).resolve().parents[1] / "agent"


def orchestrator_sha256(agent_dir: str | pathlib.Path | None = None) -> str:
    """sha256 over the SOURCE of the agent loop.

    Canonical serialization: for every ``*.py`` under
    services/ai-svc/src/ai_svc/agent/ in sorted relative-path order,
    concatenate ``<relpath>\\n<content with CRLF normalized to LF>\\0`` and
    hash the result. Renames, additions, deletions, and content edits all
    change the hash; a git checkout with different line endings does not.
    """
    root = pathlib.Path(agent_dir) if agent_dir is not None else _DEFAULT_AGENT_DIR
    if not root.is_dir():
        raise ScorecardError(f"agent source directory not found: {root}")
    files = sorted(p for p in root.glob("*.py") if p.is_file())
    if not files:
        raise ScorecardError(f"no *.py agent sources found under {root}")
    h = hashlib.sha256()
    for p in files:
        content = p.read_bytes().replace(b"\r\n", b"\n")
        h.update(p.name.encode("utf-8"))
        h.update(b"\n")
        h.update(content)
        h.update(b"\0")
    return h.hexdigest()


# ── env helpers ──────────────────────────────────────────────────────────────

_TRUTHY = {"1", "true", "yes", "on"}


def _env_truthy(value: str | None) -> bool:
    return (value or "").strip().lower() in _TRUTHY


def require_image_digest(env: dict[str, str] | None = None) -> bool:
    e = env if env is not None else dict(os.environ)
    return _env_truthy(e.get(REQUIRE_IMAGE_DIGEST_ENV))


# ── field validators ─────────────────────────────────────────────────────────


def _check_digest(errors: list[str], field: str, value, *, required: bool) -> None:
    if value is None or value == "":
        if required:
            errors.append(f"{field}: missing/null image digest")
        return
    if not isinstance(value, str) or not DIGEST_RE.fullmatch(value):
        errors.append(f"{field}: malformed image digest {value!r} (want sha256:<64 hex>)")


def _check_git_sha(errors: list[str], value, *, required: bool) -> None:
    if value is None or value == "":
        if required:
            errors.append("gitSha: missing/null")
        return
    if not isinstance(value, str) or not GIT_SHA_RE.fullmatch(value):
        errors.append(f"gitSha: not a full 40-hex git sha: {value!r}")


def _check_sha256_hex(errors: list[str], field: str, value) -> None:
    if not isinstance(value, str) or not SHA256_HEX_RE.fullmatch(value):
        errors.append(f"{field}: not a 64-hex sha256: {value!r}")


def _check_provider(errors: list[str], provider, *, required_model: bool) -> None:
    if not isinstance(provider, dict):
        errors.append("provider: must be an object {name, model, modelVersion?}")
        return
    name = provider.get("name")
    model = provider.get("model")
    if not isinstance(name, str) or not name.strip():
        errors.append("provider.name: missing/empty")
    if not isinstance(model, str) or (required_model and not model.strip()):
        errors.append("provider.model: missing/empty")
    version = provider.get("modelVersion")
    if version is not None and not isinstance(version, str):
        errors.append("provider.modelVersion: must be a string when present")
    unknown = set(provider) - {"name", "model", "modelVersion"}
    if unknown:
        errors.append(f"provider: unknown fields {sorted(unknown)}")


def _check_prompt_versions(errors: list[str], versions) -> None:
    if not isinstance(versions, dict) or not versions:
        errors.append("promptVersions: must be a non-empty object")
        return
    for key, value in versions.items():
        if not isinstance(key, str) or not isinstance(value, str) or not value:
            errors.append(f"promptVersions[{key!r}]: must map string -> non-empty string")
            return


def _check_evidence_manifest(errors: list[str], manifest, *, required: bool) -> None:
    if manifest is None:
        if required:
            errors.append(
                "evidenceManifest: null — a certified scorecard must embed the "
                "uploaded-evidence manifest (bucket, key, sha256)"
            )
        return
    if not isinstance(manifest, dict):
        errors.append("evidenceManifest: must be null or an object {bucket?, key?, sha256}")
        return
    _check_sha256_hex(errors, "evidenceManifest.sha256", manifest.get("sha256"))
    for optional in ("bucket", "key"):
        if optional in manifest and (
            not isinstance(manifest[optional], str) or not manifest[optional]
        ):
            errors.append(f"evidenceManifest.{optional}: must be a non-empty string when present")


def _check_tutors(errors: list[str], tutors) -> None:
    if not isinstance(tutors, dict) or not tutors:
        errors.append("tutors: must be a non-empty object")
        return
    for tutor, entry in tutors.items():
        prefix = f"tutors[{tutor!r}]"
        if not isinstance(entry, dict):
            errors.append(f"{prefix}: must be an object")
            continue
        if entry.get("status") not in TUTOR_STATUSES:
            errors.append(f"{prefix}.status: must be one of {TUTOR_STATUSES}")
        score = entry.get("score")
        if not isinstance(score, (int, float)) or isinstance(score, bool) or not 0 <= score <= 1:
            errors.append(f"{prefix}.score: must be a number in [0, 1]")
        if not isinstance(entry.get("hardFail"), bool):
            errors.append(f"{prefix}.hardFail: must be a boolean")
        runs = entry.get("runs")
        if not isinstance(runs, list) or not runs:
            errors.append(f"{prefix}.runs: must be a non-empty array")
            continue
        for i, run in enumerate(runs):
            if not isinstance(run, dict) or not isinstance(run.get("scenario"), str):
                errors.append(f"{prefix}.runs[{i}]: must be an object with a scenario id")
                break
            if not isinstance(run.get("ok"), bool) or not isinstance(run.get("verdict"), str):
                errors.append(f"{prefix}.runs[{i}]: must carry ok (bool) and verdict (string)")
                break


def validate_scorecard(scorecard, *, require_certified: bool = False) -> list[str]:
    """Full structural validation. Returns a list of error strings (empty =
    valid). ``require_certified=True`` additionally demands status
    "certified" with every binding field present — the runtime boot check.
    """
    errors: list[str] = []
    if not isinstance(scorecard, dict):
        return ["scorecard: not a JSON object"]

    for field in REQUIRED_TOP_LEVEL_FIELDS:
        if field not in scorecard:
            errors.append(f"{field}: missing required field")
    if errors:
        return errors

    if scorecard["schemaVersion"] != SCHEMA_VERSION:
        errors.append(
            f"schemaVersion: must be {SCHEMA_VERSION}, got {scorecard['schemaVersion']!r}"
        )
    status = scorecard["status"]
    if status not in VALID_STATUSES:
        errors.append(f"status: must be one of {VALID_STATUSES}, got {status!r}")
    if require_certified and status != STATUS_CERTIFIED:
        errors.append(
            f"status: {status!r} does not certify anything (runtime requires "
            f"{STATUS_CERTIFIED!r}; local runs produce {STATUS_UNCERTIFIED_LOCAL!r})"
        )

    execution_mode = scorecard["executionMode"]
    if execution_mode not in VALID_EXECUTION_MODES:
        errors.append(
            f"executionMode: must be one of {VALID_EXECUTION_MODES}, got {execution_mode!r}"
        )
    elif execution_mode != EXECUTION_MODE_HTTP and (
        require_certified or status != STATUS_UNCERTIFIED_LOCAL
    ):
        errors.append(
            f"executionMode: {execution_mode!r} — only {EXECUTION_MODE_HTTP!r} runs "
            "(the suite driven through the RUNNING image's production HTTP surface) "
            "may certify; a pre-image/in-process scorecard can never certify a release"
        )

    # Binding fields are mandatory for anything except an uncertified-local
    # dev artifact, which may carry nulls (and certifies nothing).
    bindings_required = require_certified or status != STATUS_UNCERTIFIED_LOCAL
    _check_git_sha(errors, scorecard["gitSha"], required=bindings_required)
    _check_digest(errors, "aiSvcImageDigest", scorecard["aiSvcImageDigest"], required=bindings_required)
    _check_digest(
        errors, "tutorSvcImageDigest", scorecard["tutorSvcImageDigest"], required=bindings_required
    )
    _check_provider(errors, scorecard["provider"], required_model=bindings_required)
    _check_prompt_versions(errors, scorecard["promptVersions"])
    for field in ("corpusSha256", "scenarioSha256", "orchestratorSha256", "evidenceSha256"):
        _check_sha256_hex(errors, field, scorecard[field])
    _check_evidence_manifest(
        errors,
        scorecard["evidenceManifest"],
        required=require_certified or status == STATUS_CERTIFIED,
    )

    threshold = scorecard["passThreshold"]
    if (
        not isinstance(threshold, (int, float))
        or isinstance(threshold, bool)
        or not 0 < threshold <= 1
    ):
        errors.append("passThreshold: must be a number in (0, 1]")
    created = scorecard["createdAt"]
    if not isinstance(created, str) or not created:
        errors.append("createdAt: must be a non-empty ISO-8601 string")
    else:
        try:
            _dt.datetime.fromisoformat(created.replace("Z", "+00:00"))
        except ValueError:
            errors.append(f"createdAt: not ISO-8601: {created!r}")

    _check_tutors(errors, scorecard["tutors"])

    # A certified scorecard must never be self-inconsistent about sealing.
    if status == STATUS_CERTIFIED and scorecard["evidenceManifest"] is None:
        errors.append("status certified with null evidenceManifest — never sealed")
    return errors


# ── construction + sealing ───────────────────────────────────────────────────


def build_scorecard(
    *,
    git_sha: str | None,
    ai_svc_image_digest: str | None,
    tutor_svc_image_digest: str | None,
    provider: dict | None,
    prompt_versions: dict,
    corpus_sha256: str,
    scenario_sha256: str,
    orchestrator_sha256: str,
    evidence_sha256: str,
    pass_threshold: float,
    tutors: dict,
    execution_mode: str | None = None,
    created_at: str | None = None,
    comment: str | None = None,
    env: dict[str, str] | None = None,
) -> dict:
    """Build (and validate) a v2 scorecard.

    With AGENT_EVAL_REQUIRE_IMAGE_DIGEST=1 (CI certification runs) any
    null/missing/malformed binding field — gitSha, either image digest,
    provider.model, any content hash — raises ScorecardError, and the result
    carries status "unsealed" (sealing happens after evidence upload).
    A certification run must also be executionMode "post-image-http" (the
    suite driven through the running image's HTTP surface); build_scorecard
    RAISES for an in-process run in require mode.

    Without it (local dev runs) all hashes are still computed and validated
    for FORMAT, but missing digests are recorded as null and the scorecard
    is stamped "uncertified-local": every verifier treats such a scorecard
    as certifying nothing.

    ``execution_mode`` defaults from the environment: "post-image-http" when
    AGENT_EVAL_TARGET_URL is set (the suite ran over HTTP), else
    "in-process".
    """
    required = require_image_digest(env)
    status = STATUS_UNSEALED if required else STATUS_UNCERTIFIED_LOCAL
    e = env if env is not None else dict(os.environ)
    if execution_mode is None:
        execution_mode = (
            EXECUTION_MODE_HTTP if e.get(TARGET_URL_ENV) else EXECUTION_MODE_IN_PROCESS
        )

    scorecard = {
        "_comment": comment
        or (
            "REAL-MODEL agent certification scorecard (schema v2) — written by "
            "services/ai-svc/tests/agent_quality_eval, sealed by "
            "scripts/ci/upload_agent_evidence.py, verified by "
            "scripts/ci/verify-agent-scorecard.mjs and at service boot. "
            "See docs/quality/agent-certification.md."
        ),
        "schemaVersion": SCHEMA_VERSION,
        "status": status,
        "executionMode": execution_mode,
        "gitSha": git_sha or None,
        "aiSvcImageDigest": ai_svc_image_digest or None,
        "tutorSvcImageDigest": tutor_svc_image_digest or None,
        "provider": dict(provider) if provider else {"name": "unknown", "model": ""},
        "promptVersions": dict(prompt_versions),
        "corpusSha256": corpus_sha256,
        "scenarioSha256": scenario_sha256,
        "orchestratorSha256": orchestrator_sha256,
        "evidenceSha256": evidence_sha256,
        "evidenceManifest": None,
        "passThreshold": pass_threshold,
        "createdAt": created_at
        or _dt.datetime.now(tz=_dt.UTC).isoformat().replace("+00:00", "Z"),
        "tutors": tutors,
    }

    errors = validate_scorecard(scorecard)
    if errors:
        raise ScorecardError(
            "refusing to emit an invalid scorecard"
            + (" (AGENT_EVAL_REQUIRE_IMAGE_DIGEST=1)" if required else "")
            + ": "
            + "; ".join(errors)
        )
    return scorecard


def seal_scorecard(
    scorecard: dict,
    *,
    manifest: dict,
    manifest_sha256: str,
    env: dict[str, str] | None = None,
) -> dict:
    """Seal an "unsealed" scorecard after the evidence upload.

    ``manifest`` is the evidence manifest as written next to the scorecard
    ({bucket, key, sha256, sizeBytes, kmsKeyId, uploadedAt}); its ``sha256``
    is the evidence-file hash and must equal the scorecard's evidenceSha256.
    ``manifest_sha256`` is the sha256 of the manifest FILE bytes and is
    embedded so the manifest itself is tamper-evident.

    Returns a NEW dict with status "certified". Refuses to seal anything
    that is uncertified-local, already certified, or inconsistent.
    """
    if not isinstance(scorecard, dict):
        raise ScorecardError("seal: scorecard is not an object")
    if scorecard.get("status") == STATUS_UNCERTIFIED_LOCAL:
        raise ScorecardError(
            "seal: refusing to certify an uncertified-local scorecard — "
            "certification requires a run with AGENT_EVAL_REQUIRE_IMAGE_DIGEST=1"
        )
    if scorecard.get("status") != STATUS_UNSEALED:
        raise ScorecardError(
            f"seal: expected status {STATUS_UNSEALED!r}, got {scorecard.get('status')!r}"
        )
    if scorecard.get("executionMode") != EXECUTION_MODE_HTTP:
        raise ScorecardError(
            "seal: refusing to certify an "
            f"executionMode={scorecard.get('executionMode')!r} scorecard — only a "
            f"{EXECUTION_MODE_HTTP!r} run (behavioural suite driven through the "
            "running image's production HTTP surface) may be sealed; a pre-image/"
            "in-process scorecard can never certify a release"
        )
    if not require_image_digest(env):
        raise ScorecardError(
            f"seal: {REQUIRE_IMAGE_DIGEST_ENV}=1 is required to seal a scorecard"
        )
    for field in ("bucket", "key", "sha256"):
        if not isinstance(manifest.get(field), str) or not manifest[field]:
            raise ScorecardError(f"seal: evidence manifest is missing {field!r}")
    if manifest["sha256"] != scorecard.get("evidenceSha256"):
        raise ScorecardError(
            "seal: evidence manifest sha256 does not match the scorecard's "
            f"evidenceSha256 ({manifest['sha256']!r} != {scorecard.get('evidenceSha256')!r})"
        )
    if not SHA256_HEX_RE.fullmatch(manifest_sha256 or ""):
        raise ScorecardError(f"seal: manifest_sha256 is not a 64-hex sha256: {manifest_sha256!r}")

    sealed = dict(scorecard)
    sealed["status"] = STATUS_CERTIFIED
    sealed["evidenceManifest"] = {
        "bucket": manifest["bucket"],
        "key": manifest["key"],
        # sha256 of the manifest FILE as written next to the scorecard; the
        # manifest's own "sha256" field (= evidenceSha256) stays in the file.
        "sha256": manifest_sha256,
    }
    errors = validate_scorecard(sealed, require_certified=True)
    if errors:
        raise ScorecardError("seal: sealed scorecard failed validation: " + "; ".join(errors))
    return sealed


def load_scorecard(path: str | pathlib.Path) -> dict:
    raw = pathlib.Path(path).read_text(encoding="utf-8")
    data = json.loads(raw)
    if not isinstance(data, dict):
        raise ScorecardError(f"{path}: scorecard is not a JSON object")
    return data


def dump_scorecard(scorecard: dict, path: str | pathlib.Path) -> None:
    p = pathlib.Path(path)
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(scorecard, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
