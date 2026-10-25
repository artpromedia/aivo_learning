"""Boot-time verification of the mounted agent certification scorecard.

Contract (mirrored for tutor-svc in
services/tutor-svc/src/certification/verify-scorecard.ts):

  IF tutorAgenticMode (AIVO_FEATURE_TUTOR_AGENTIC_MODE) is enabled in this
  environment, the deployment MUST mount a sealed scorecard (Helm:
  agentScorecard.* in infra/helm/aivo-service) and inject the image's own
  digest. Boot then requires ALL of:

    - AGENT_SCORECARD_PATH set and readable JSON
    - AGENT_IMAGE_DIGEST set, well-formed, and == scorecard.aiSvcImageDigest
      (the scorecard was produced against EXACTLY this image; a rebuilt or
      mutated image has a different digest and is therefore uncertified)
    - scorecard schema-valid (schema v2) with status "certified"
      ("uncertified-local" certifies nothing, ever)
    - GIT_SHA env, when set, == scorecard.gitSha
    - every tutor listed in AGENT_ENABLED_TUTORS has status "passed"

  On ANY mismatch: production/staging refuses to start (raises);
  dev logs and disables agentic mode in-process (flag env forced to "0").
  A null/absent digest env in production with the flag on is itself a
  refusal — fail closed, like assert_llm_keys_configured in main.py.

Stdlib only; safe to import at module import time in main.py.
"""

from __future__ import annotations

import logging
import os

from .scorecard import (
    DIGEST_RE,
    STATUS_UNCERTIFIED_LOCAL,
    load_scorecard,
    validate_scorecard,
)

logger = logging.getLogger("ai-svc.certification")

FLAG_ENV = "AIVO_FEATURE_TUTOR_AGENTIC_MODE"
SCORECARD_PATH_ENV = "AGENT_SCORECARD_PATH"
IMAGE_DIGEST_ENV = "AGENT_IMAGE_DIGEST"
GIT_SHA_ENV = "GIT_SHA"
ENABLED_TUTORS_ENV = "AGENT_ENABLED_TUTORS"

_TRUTHY = {"1", "true", "yes", "on"}

MODE_FLAG_OFF = "flag-off"
MODE_VERIFIED = "verified"
MODE_DISABLED_UNVERIFIED = "disabled-unverified"


class CertificationBootError(RuntimeError):
    """Agentic mode is enabled but the deployment is not certified for it."""


def _flag_enabled(env: dict[str, str]) -> bool:
    return (env.get(FLAG_ENV) or "").strip().lower() in _TRUTHY


def _is_prod_like(env: dict[str, str]) -> bool:
    values = {env.get("NODE_ENV"), env.get("ENV")}
    return bool(values & {"production", "staging"})


def enabled_tutors(env: dict[str, str] | None = None) -> list[str]:
    e = env if env is not None else dict(os.environ)
    raw = e.get(ENABLED_TUTORS_ENV, "")
    return [t.strip() for t in raw.split(",") if t.strip()]


def collect_certification_errors(env: dict[str, str]) -> list[str]:
    """All the reasons this environment is NOT certified for agentic mode.

    Pure with respect to ``env`` (reads the scorecard file from disk).
    Empty list = certified for every enabled tutor.
    """
    errors: list[str] = []

    image_digest = env.get(IMAGE_DIGEST_ENV)
    if not image_digest:
        errors.append(
            f"{IMAGE_DIGEST_ENV} is not set — the deploy pipeline must inject the "
            "running image's own digest (Helm sets it from .Values.image.digest)"
        )
    elif not DIGEST_RE.fullmatch(image_digest):
        errors.append(f"{IMAGE_DIGEST_ENV} is malformed: {image_digest!r}")

    scorecard_path = env.get(SCORECARD_PATH_ENV)
    if not scorecard_path:
        errors.append(
            f"{SCORECARD_PATH_ENV} is not set — a sealed scorecard must be mounted "
            "at deploy time (Helm agentScorecard.enabled), never baked into the image"
        )
        return errors

    try:
        scorecard = load_scorecard(scorecard_path)
    except FileNotFoundError:
        errors.append(f"scorecard not found at {scorecard_path}")
        return errors
    except (OSError, ValueError) as exc:
        errors.append(f"scorecard at {scorecard_path} unreadable/invalid JSON: {exc}")
        return errors

    schema_errors = validate_scorecard(scorecard, require_certified=True)
    errors.extend(f"scorecard: {e}" for e in schema_errors)
    if scorecard.get("status") == STATUS_UNCERTIFIED_LOCAL:
        errors.append(
            "scorecard status is uncertified-local — a local dev run certifies "
            "nothing; deploy a scorecard sealed by the agent-certification workflow"
        )
    if schema_errors:
        return errors

    if image_digest and scorecard.get("aiSvcImageDigest") != image_digest:
        errors.append(
            "image digest mismatch: this image is "
            f"{image_digest} but the scorecard certifies "
            f"{scorecard.get('aiSvcImageDigest')} — a rebuilt/mutated image "
            "invalidates certification"
        )

    # B08: a scorecard certifies the model it was run against. In
    # self_hosted_only mode that must be the self-hosted serving model, never
    # a vendor model (the release workflow fails before sealing one, too).
    from ..services.inference_policy import self_hosted_only, servable_aivo_model

    certified_model = (scorecard.get("provider") or {}).get("model")
    if self_hosted_only(env) and not servable_aivo_model(certified_model):
        errors.append(
            "agent certification must target the serving model: the scorecard "
            f"certifies {certified_model!r}, which is not a servable aivo-* model"
        )

    git_sha = env.get(GIT_SHA_ENV)
    if git_sha and scorecard.get("gitSha") != git_sha:
        errors.append(
            f"gitSha mismatch: running {git_sha}, scorecard certifies {scorecard.get('gitSha')}"
        )

    tutors = enabled_tutors(env)
    if not tutors:
        logger.warning(
            "agentic mode is enabled but %s lists no tutors — nothing to certify",
            ENABLED_TUTORS_ENV,
        )
    scorecard_tutors = scorecard.get("tutors") or {}
    for tutor in tutors:
        entry = scorecard_tutors.get(tutor)
        if entry is None:
            errors.append(f"tutor {tutor!r} is enabled but absent from the scorecard")
        elif entry.get("status") != "passed":
            errors.append(
                f"tutor {tutor!r} is enabled but its scorecard status is "
                f"{entry.get('status')!r} (hardFail={entry.get('hardFail')})"
            )
    return errors


def verify_agentic_boot(env: dict[str, str] | None = None) -> dict:
    """Run the boot check. Returns {"mode": ..., "errors": [...]}.

    - flag off              -> mode "flag-off" (no-op; the default)
    - flag on, certified    -> mode "verified"
    - flag on, NOT certified:
        production/staging  -> raises CertificationBootError (refuse to start)
        dev                 -> logs, forces the flag env to "0" in-process,
                               returns mode "disabled-unverified"
    """
    e = env if env is not None else dict(os.environ)
    if not _flag_enabled(e):
        return {"mode": MODE_FLAG_OFF, "errors": []}

    errors = collect_certification_errors(e)
    if not errors:
        logger.info(
            "agent certification verified: scorecard=%s image=%s tutors=%s",
            e.get(SCORECARD_PATH_ENV),
            e.get(IMAGE_DIGEST_ENV),
            ",".join(enabled_tutors(e)) or "<none>",
        )
        return {"mode": MODE_VERIFIED, "errors": []}

    detail = "; ".join(errors)
    if _is_prod_like(e):
        raise CertificationBootError(
            "ai-svc booted with tutorAgenticMode enabled but the deployment is "
            f"not certified: {detail}. Refusing to start — run the "
            "agent-certification workflow against these exact image digests and "
            "mount the sealed scorecard (docs/quality/agent-certification.md)."
        )

    logger.warning(
        "tutorAgenticMode requested but certification failed (%s) — disabling "
        "agentic mode for this dev process",
        detail,
    )
    # Best effort in dev: flip the in-process flag so downstream readers of
    # the env (this process only) see agentic mode OFF.
    os.environ[FLAG_ENV] = "0"
    if env is not None:
        env[FLAG_ENV] = "0"
    return {"mode": MODE_DISABLED_UNVERIFIED, "errors": errors}
