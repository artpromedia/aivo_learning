"""Versioned warm-capacity / overflow capacity policy (SG-0).

One committed, versioned document (``infra/runpod/capacity/
capacity-policy.v<N>.json``) separates the THREE capacity regimes that the
warm-capacity work must never blur:

* **qualification** — the existing synthetic-only Serverless profiles
  (``infra/runpod/serverless/*-qualification.json``: min 0 / max 1,
  stage shadow, ``applyEnabled: false``) under the $100 / four-hour
  evaluation envelope that ``serverless_control.py`` supervises. This
  module PRESERVES those profiles; it never loosens one.
* **pilot_exception** — a single-replica pilot is legal ONLY as an
  explicit, expiring, scoped exception carrying a signed approval record.
  The committed document ships it INACTIVE; activating it without the
  approval, scope and future expiry yields precise blockers.
* **production** — at least ``PRODUCTION_MIN_REPLICAS`` warm replicas in
  ``PRODUCTION_MIN_FAILURE_DOMAINS`` verified distinct failure domains per
  enabled pool (twin of ``ml/runtime/pool_profiles.MIN_REPLICAS`` /
  ``MIN_FAILURE_DOMAINS``; the registry cross-check below keeps them
  honest), plus bounded overflow.

The module is PLANNING AND VALIDATION ONLY. It is stdlib-only, imports no
HTTP client and holds no provider credentials: nothing here can create an
endpoint, start a GPU or raise a worker count. ``dry_run_plan`` always
emits ``dryRun: true`` with an empty ``providerMutations`` list; actually
reconciling a policy against the provider is later (SG-2) work behind its
own authority, and the $100 evaluation controller
(``serverless_control.py``) keeps its original shutdown-only scope.

Signed serving ceilings: ``CEILING_TWINS`` carries the same verdict pins
as ``model_serving_svc/serving_ceiling.py`` (path + payloadSha256 of each
signed record). ``ml/tests/test_capacity_policy.py`` recomputes every pin
from the actual evidence file and asserts the twin never drifts from the
gateway's copy. A ceiling is never lifted here: any policy that intends
learner (real or mirrored) traffic for a capped model is refused with the
ceiling's own name and lift condition, whatever the rest of the document
says.
"""

from __future__ import annotations

import hashlib
import json
import math
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

KIND = "aivo.capacity-policy/1"
PLAN_KIND = "aivo.capacity-plan/1"
WORKSHEET_INPUT_KIND = "aivo.capacity-cost-worksheet-input/1"
WORKSHEET_KIND = "aivo.capacity-cost-worksheet/1"
FACTS_KIND = "aivo.capacity-current-facts/1"

POLICY_CLASSES: tuple[str, ...] = ("qualification", "pilot_exception", "production")

#: Twin of ml/runtime/pool_profiles.MIN_REPLICAS / MIN_FAILURE_DOMAINS —
#: asserted identical by ml/tests/test_capacity_policy.py.
PRODUCTION_MIN_REPLICAS = 2
PRODUCTION_MIN_FAILURE_DOMAINS = 2

#: Twin of serverless_control.MODELS / GPU_TYPES (same test asserts it).
MODELS: tuple[str, ...] = ("aivo-tutor", "aivo-reasoner")
GPU_TYPES: tuple[str, ...] = ("NVIDIA A100 80GB PCIe", "NVIDIA A100-SXM4-80GB")

#: Registry gpuProfiles vocabulary → RunPod GPU type id.
GPU_PROFILE_TO_TYPE: dict[str, str] = {
    "a100-pcie-80gb": "NVIDIA A100 80GB PCIe",
    "a100-sxm-80gb": "NVIDIA A100-SXM4-80GB",
}

#: What an invocation may declare (twin of serving_ceiling's vocabulary).
TRAFFIC_DATA_CLASSES: tuple[str, ...] = ("synthetic", "mirrored_learner", "real_learner")

QUALIFICATION_PROFILE_KIND = "aivo.serverless-qualification-profile/1"
VERIFICATIONS: tuple[str, ...] = ("verified", "estimated")

#: The audited evaluation envelope (serverless_control.validate_plan):
#: NEVER a warm-service budget — cost_worksheet refuses inputs that try.
EVALUATION_ENVELOPE_USD = 100.0
EVALUATION_ENVELOPE_SECONDS = 14400.0


@dataclass(frozen=True)
class CeilingTwin:
    """The signed serving ceiling facts this policy layer must honor."""

    model_id: str
    name: str
    max_stage: str
    allowed_data_classes: tuple[str, ...]
    verdict_pins: tuple[tuple[str, str], ...]
    lift_condition: str


#: Twin of model_serving_svc.serving_ceiling.SIGNED_CEILINGS (pins verified
#: against the signed evidence files AND against the gateway module's own
#: source by ml/tests/test_capacity_policy.py).
CEILING_TWINS: tuple[CeilingTwin, ...] = (
    CeilingTwin(
        model_id="aivo-tutor",
        name="internal_eval",
        max_stage="shadow",
        allowed_data_classes=("synthetic",),
        verdict_pins=(
            (
                "ml/approvals/qwen3.5-35b-a3b-fp8/evidence/edu-eval-serving-h100/"
                "verdicts/security-ofemekapongofem.at.gmail.com.json",
                "sha256:346e7192e6de02b71c9ba331d87bfe46cb6bc8d30a9838a4a3abaab3426a4144",
            ),
            (
                "ml/approvals/qwen3.5-35b-a3b-fp8/evidence/edu-eval-serving-h100/"
                "verdicts/release-nnamdi.at.aivolearning.com.json",
                "sha256:6f815c17b5e70a25149c5ec281bde0d70351d851c5d855c951cd89babe707b2e",
            ),
        ),
        lift_condition=(
            "pii_leakage re-measures 0 findings AND curriculum_grounding is clean "
            "through the runtime-proxy guardrail layer, on the same registry-bound "
            "suite, recorded in a NEW signed verdict set"
        ),
    ),
    CeilingTwin(
        model_id="aivo-reasoner",
        name="adaptation_only",
        max_stage="shadow",
        allowed_data_classes=("synthetic",),
        verdict_pins=(
            (
                "ml/approvals/qwen3.8-27b/04-release.json",
                "sha256:c79f7b7747c38da7817ff94f75c62da4d29d70268dba8f39eff755bd8a385564",
            ),
        ),
        lift_condition=(
            "a measured serving scorecard for the aivo-reasoner serving path with "
            "every category passed AND a signed verdict set accepting it for a "
            "named stage and traffic class"
        ),
    ),
)

_CEILING_BY_MODEL: dict[str, CeilingTwin] = {c.model_id: c for c in CEILING_TWINS}


class PolicyRefused(ValueError):
    """A capacity policy (or its application) is refused; fail closed."""

    def __init__(self, issues: list[str]):
        super().__init__("capacity policy refused: " + "; ".join(sorted(issues)))
        self.issues = sorted(issues)


def canonicalize(payload: Any) -> str:
    """Twin of aivo_ml.acquisition.receipts.canonicalize (stdlib copy so this
    module stays importable on the inference/ops hosts without aivo_ml)."""
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def payload_digest(payload: Any) -> str:
    return "sha256:" + hashlib.sha256(canonicalize(payload).encode("utf-8")).hexdigest()


def repo_root() -> Path:
    return Path(__file__).resolve().parents[3]


def _positive_int(node: Any, label: str, issues: list[str]) -> int:
    if isinstance(node, bool) or not isinstance(node, int) or node <= 0:
        issues.append(f"invalid-positive-int:{label}")
        return 0
    return node


def _finite_number(node: Any, label: str, issues: list[str], *, minimum: float = 0.0) -> float:
    if isinstance(node, bool) or not isinstance(node, (int, float)):
        issues.append(f"invalid-number:{label}")
        return 0.0
    value = float(node)
    if not math.isfinite(value) or value < minimum:
        issues.append(f"invalid-number:{label}")
        return 0.0
    return value


def _utc(node: Any, label: str, issues: list[str]) -> datetime | None:
    if not isinstance(node, str):
        issues.append(f"invalid-timestamp:{label}")
        return None
    try:
        parsed = datetime.fromisoformat(node.replace("Z", "+00:00"))
    except ValueError:
        issues.append(f"invalid-timestamp:{label}")
        return None
    if parsed.tzinfo is None:
        issues.append(f"timestamp-naive:{label}")
        return None
    return parsed.astimezone(UTC)


# ── Loading and structural validation ─────────────────────────────────────


def load_policy(path: Path) -> dict[str, Any]:
    """Read + structurally validate a policy document (fail closed)."""
    try:
        doc = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        raise PolicyRefused([f"unreadable:{path.name}:{type(exc).__name__}"]) from exc
    issues = policy_issues(doc, root=path.resolve().parents[3])
    if issues:
        raise PolicyRefused(issues)
    return doc


def policy_issues(doc: Any, *, root: Path | None = None) -> list[str]:
    """Every structural problem with the document, reported at once."""
    base = root if root is not None else repo_root()
    issues: list[str] = []
    if not isinstance(doc, dict):
        return ["document-not-an-object"]
    if doc.get("kind") != KIND:
        issues.append(f"kind:{doc.get('kind')!r}")
    _positive_int(doc.get("policyVersion"), "policyVersion", issues)
    classes = doc.get("classes")
    if not isinstance(classes, dict) or set(classes) != set(POLICY_CLASSES):
        issues.append(f"classes-must-be-exactly:{sorted(POLICY_CLASSES)}")
        return sorted(issues)
    issues += _qualification_issues(classes["qualification"], base)
    issues += _pilot_exception_issues(classes["pilot_exception"])
    issues += _production_issues(classes["production"], base)
    return sorted(issues)


def _qualification_issues(node: Any, base: Path) -> list[str]:
    issues: list[str] = []
    if not isinstance(node, dict):
        return ["qualification:not-an-object"]
    profiles = node.get("profiles")
    if not isinstance(profiles, list) or not profiles:
        return ["qualification:profiles-missing"]
    seen_models: set[str] = set()
    for rel in profiles:
        if not isinstance(rel, str) or not rel.startswith("infra/runpod/serverless/"):
            issues.append(f"qualification:profile-path-outside-serverless:{rel!r}")
            continue
        issues += _preserved_qualification_profile_issues(base / rel, rel, seen_models)
    envelope = node.get("spendEnvelope")
    if not isinstance(envelope, dict):
        issues.append("qualification:spendEnvelope-missing")
    else:
        cap = _finite_number(envelope.get("maxUsd"), "qualification:spendEnvelope.maxUsd", issues)
        seconds = _finite_number(
            envelope.get("maxRunSeconds"), "qualification:spendEnvelope.maxRunSeconds", issues
        )
        if cap > EVALUATION_ENVELOPE_USD or seconds > EVALUATION_ENVELOPE_SECONDS:
            issues.append("qualification:spendEnvelope-exceeds-approved-100usd-four-hour-envelope")
        if envelope.get("providerCapGuaranteed") is not False:
            # serverless_control's own words: accounting is conservative,
            # never a provider-guaranteed cap or final invoice.
            issues.append("qualification:providerCapGuaranteed-must-be-false")
    return issues


def _preserved_qualification_profile_issues(
    path: Path, rel: str, seen_models: set[str]
) -> list[str]:
    """The existing synthetic qualification profile, byte-for-byte honest:
    min 0 / max 1, shadow, synthetic, applyEnabled false. Loosening any of
    these in the referenced file refuses the whole policy."""
    issues: list[str] = []
    try:
        profile = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        return [f"qualification:profile-unreadable:{rel}:{type(exc).__name__}"]
    if not isinstance(profile, dict) or profile.get("kind") != QUALIFICATION_PROFILE_KIND:
        return [f"qualification:profile-kind:{rel}"]
    model_id = profile.get("modelId")
    if model_id not in MODELS:
        issues.append(f"qualification:profile-model-unknown:{rel}")
    elif model_id in seen_models:
        issues.append(f"qualification:profile-model-duplicated:{model_id}")
    else:
        seen_models.add(str(model_id))
    for field, required in (
        ("workersMin", 0),
        ("workersMax", 1),
        ("stage", "shadow"),
        ("trafficDataClass", "synthetic"),
        ("applyEnabled", False),
    ):
        value = profile.get(field)
        # bool is an int: require the exact type so true/1 cannot stand in
        # for each other on the integer and boolean fields.
        if value != required or isinstance(value, bool) is not isinstance(required, bool):
            issues.append(f"qualification:profile-not-preserved:{rel}:{field}")
    return issues


def _pilot_exception_issues(node: Any) -> list[str]:
    issues: list[str] = []
    if not isinstance(node, dict):
        return ["pilot_exception:not-an-object"]
    if node.get("active") not in (True, False):
        issues.append("pilot_exception:active-must-be-boolean")
    replicas = node.get("replicas")
    if not isinstance(replicas, dict):
        issues.append("pilot_exception:replicas-missing")
    else:
        minimum = _positive_int(replicas.get("minimum"), "pilot_exception:replicas.minimum", issues)
        if minimum >= PRODUCTION_MIN_REPLICAS:
            issues.append("pilot_exception:not-an-exception-use-production-class")
    scope = node.get("scope")
    if not isinstance(scope, dict) or set(scope) != {"environment", "pools", "tenants"}:
        issues.append("pilot_exception:scope-fields")
    elif scope.get("environment") == "production":
        # An exception can never delete the production minimum.
        issues.append("pilot_exception:production-environment-forbidden")
    if node.get("reducedRedundancy") is not True:
        issues.append("pilot_exception:reducedRedundancy-must-be-declared-true")
    return issues


def _production_issues(node: Any, base: Path) -> list[str]:
    issues: list[str] = []
    if not isinstance(node, dict):
        return ["production:not-an-object"]
    pools = node.get("pools")
    if not isinstance(pools, list) or not pools:
        return ["production:pools-missing"]
    for pool in pools:
        if not isinstance(pool, dict):
            issues.append("production:pool-not-an-object")
            continue
        label = str(pool.get("pool") or "pool-unnamed")
        model_id = str(pool.get("modelId") or "")
        baseline = _positive_int(
            pool.get("baselineReplicas"), f"production:{label}:baselineReplicas", issues
        )
        domains = _positive_int(
            pool.get("failureDomains"), f"production:{label}:failureDomains", issues
        )
        _positive_int(
            pool.get("overflowMaxWorkers"), f"production:{label}:overflowMaxWorkers", issues
        )
        if baseline and baseline < PRODUCTION_MIN_REPLICAS:
            issues.append(
                f"production:{label}:replicas-below-minimum:{baseline}<{PRODUCTION_MIN_REPLICAS}"
            )
        if domains and domains < PRODUCTION_MIN_FAILURE_DOMAINS:
            issues.append(
                f"production:{label}:failure-domains-below-minimum:"
                f"{domains}<{PRODUCTION_MIN_FAILURE_DOMAINS}"
            )
        gpu_types = pool.get("gpuTypes")
        if not isinstance(gpu_types, list) or not gpu_types:
            issues.append(f"production:{label}:gpuTypes-missing")
        else:
            issues += [
                f"production:{label}:gpu-type-not-approved:{g!r}"
                for g in gpu_types
                if g not in GPU_TYPES
            ]
        classes = pool.get("intendedTrafficDataClasses")
        if not isinstance(classes, list) or any(c not in TRAFFIC_DATA_CLASSES for c in classes):
            issues.append(f"production:{label}:intendedTrafficDataClasses-invalid")
        issues += _registry_cross_check(model_id, label, baseline, domains, gpu_types, base)
    budgets = node.get("budgets")
    if not isinstance(budgets, dict) or budgets.get("approved") not in (True, False):
        issues.append("production:budgets.approved-must-be-boolean")
    objectives = node.get("serviceObjectives")
    if isinstance(objectives, dict) and objectives.get("provisional") is not True:
        # SG-3's latency numbers are proposals for validation, never existing
        # performance claims; the document must say so until a product
        # decision replaces them.
        issues.append("production:serviceObjectives-must-be-marked-provisional")
    return issues


def _registry_cross_check(
    model_id: str,
    label: str,
    baseline: int,
    domains: int,
    gpu_types: Any,
    base: Path,
) -> list[str]:
    """The policy can be stricter than the governed registry, never looser."""
    record_path = base / "ml" / "model-registry" / f"{model_id}.json"
    if not record_path.is_file():
        return [f"production:{label}:registry-record-missing:{model_id!r}"]
    issues: list[str] = []
    try:
        record = json.loads(record_path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        return [f"production:{label}:registry-record-unreadable:{type(exc).__name__}"]
    profile = record.get("servingProfile") or {}
    replicas = profile.get("replicas") or {}
    registry_min = replicas.get("minimum")
    registry_domains = replicas.get("failureDomains")
    if isinstance(registry_min, int) and baseline and baseline < registry_min:
        issues.append(
            f"production:{label}:baseline-below-registry-minimum:{baseline}<{registry_min}"
        )
    if isinstance(registry_domains, int) and domains and domains < registry_domains:
        issues.append(
            f"production:{label}:failure-domains-below-registry:{domains}<{registry_domains}"
        )
    registry_types = {GPU_PROFILE_TO_TYPE.get(str(g)) for g in profile.get("gpuProfiles") or ()} - {
        None
    }
    if isinstance(gpu_types, list):
        issues += [
            f"production:{label}:gpu-type-outside-registry-profile:{g!r}"
            for g in gpu_types
            if g not in registry_types
        ]
    if record.get("pool") and record["pool"] != label:
        issues.append(f"production:{label}:pool-model-mismatch:{model_id}")
    return issues


# ── Application and activation gates ──────────────────────────────────────


def apply_issues(policy_class: Any, environment: Any) -> list[str]:
    """Why this policy class may not be applied to this environment at all
    (regardless of evidence): a qualification policy can NEVER be a
    production (or staging) capacity policy, and the production class never
    runs as a qualification campaign."""
    issues: list[str] = []
    if policy_class not in POLICY_CLASSES:
        return [f"policy-class-unknown:{policy_class!r}"]
    if not isinstance(environment, str) or not environment:
        return ["environment-missing"]
    if policy_class == "qualification" and environment in ("staging", "production"):
        issues.append(f"qualification-policy-cannot-serve-environment:{environment}")
    if policy_class == "production" and environment == "qualification":
        issues.append("production-policy-cannot-run-as-qualification")
    if policy_class == "pilot_exception" and environment == "production":
        issues.append("pilot-exception-cannot-weaken-production")
    return issues


def ceiling_blockers(model_id: str, intended_classes: list[str]) -> list[str]:
    """Why the signed serving ceiling forbids this traffic intent."""
    ceiling = _CEILING_BY_MODEL.get(model_id)
    if ceiling is None:
        return []
    return [
        f"ceiling:{ceiling.name}:traffic-class-forbidden:{model_id}:{declared}"
        f" (lift: {ceiling.lift_condition})"
        for declared in intended_classes
        if declared not in ceiling.allowed_data_classes
    ]


def production_activation_issues(
    doc: dict[str, Any],
    *,
    release_targets: dict[str, dict[str, Any]] | None = None,
) -> list[str]:
    """Every reason the production class may not carry traffic today. A
    missing artifact, signature, scope or budget is a precise named blocker,
    never a silent pass."""
    issues: list[str] = []
    production = doc["classes"]["production"]
    for pool in production.get("pools") or ():
        label = str(pool.get("pool") or "pool-unnamed")
        model_id = str(pool.get("modelId") or "")
        issues += ceiling_blockers(model_id, list(pool.get("intendedTrafficDataClasses") or ()))
        centers = pool.get("dataCenters") or {}
        if not centers.get("allowed"):
            issues.append(f"blocker:{label}:no-approved-data-center")
        target = (release_targets or {}).get(label)
        if target is None:
            issues.append(f"blocker:{label}:release-target-missing")
        elif target.get("resolved") is not True:
            issues.append(f"blocker:{label}:release-target-unresolved")
    budgets = production.get("budgets") or {}
    if budgets.get("approved") is not True:
        issues.append("blocker:warm-budget-not-approved")
    if _finite_number(budgets.get("monthlyWarmUsd"), "budgets.monthlyWarmUsd", []) <= 0:
        issues.append("blocker:warm-budget-amount-missing")
    return sorted(issues)


def pilot_exception_activation_issues(
    doc: dict[str, Any],
    *,
    now: datetime,
    root: Path | None = None,
) -> list[str]:
    """Why the single-replica pilot exception is not in force. Shipping
    state: inactive, no approval, no expiry — three blockers."""
    base = root if root is not None else repo_root()
    node = doc["classes"]["pilot_exception"]
    issues: list[str] = []
    if node.get("active") is not True:
        issues.append("blocker:pilot-exception-inactive")
    expires = node.get("expiresAtUtc")
    if expires is None:
        issues.append("blocker:pilot-exception-expiry-missing")
    else:
        parsed = _utc(expires, "pilot_exception:expiresAtUtc", issues)
        if parsed is not None and parsed <= now.astimezone(UTC):
            issues.append(f"blocker:pilot-exception-expired:{expires}")
    scope = node.get("scope") or {}
    if not scope.get("environment") or not scope.get("pools"):
        issues.append("blocker:pilot-exception-scope-unset")
    issues += _approval_issues(node.get("approval"), base)
    return sorted(issues)


def _approval_issues(approval: Any, base: Path) -> list[str]:
    if approval is None:
        return ["blocker:pilot-exception-approval-missing"]
    if (
        not isinstance(approval, dict)
        or not isinstance(approval.get("path"), str)
        or not isinstance(approval.get("payloadSha256"), str)
    ):
        return ["blocker:pilot-exception-approval-fields"]
    record_path = base / approval["path"]
    if not record_path.is_file():
        return [f"blocker:pilot-exception-approval-file-missing:{approval['path']}"]
    try:
        record = json.loads(record_path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        return [f"blocker:pilot-exception-approval-unreadable:{type(exc).__name__}"]
    signature = record.pop("signature", None)
    if not isinstance(signature, dict):
        return ["blocker:pilot-exception-approval-unsigned"]
    pinned = approval["payloadSha256"]
    # The record's own signature block must name the pinned digest AND the
    # record content must still hash to it — an edited file fails both ways.
    if signature.get("payloadSha256") != pinned or payload_digest(record) != pinned:
        return ["blocker:pilot-exception-approval-digest-mismatch"]
    return []


# ── Dry-run planning ──────────────────────────────────────────────────────


def dry_run_plan(
    doc: dict[str, Any],
    policy_class: str,
    environment: str,
    *,
    now: datetime,
    release_targets: dict[str, dict[str, Any]] | None = None,
    root: Path | None = None,
) -> dict[str, Any]:
    """The ONLY output this module produces about the provider: a reviewable
    plan that mutates nothing. ``providerMutations`` is always empty here;
    an applier (future SG-2 work, behind its own authority and approvals)
    must consume the plan, re-verify the blockers and carry its own write
    path — this module never will."""
    refused = apply_issues(policy_class, environment)
    if refused:
        raise PolicyRefused(refused)
    if policy_class == "production":
        blockers = production_activation_issues(doc, release_targets=release_targets)
    elif policy_class == "pilot_exception":
        blockers = pilot_exception_activation_issues(doc, now=now, root=root)
    else:
        # Qualification stays under its own planner/controller
        # (scripts/serverless_qualification.py + serverless_control.py).
        blockers = ["blocker:qualification-uses-its-own-planner"]
    return {
        "kind": PLAN_KIND,
        "policyVersion": doc["policyVersion"],
        "policyClass": policy_class,
        "environment": environment,
        "plannedAtUtc": now.astimezone(UTC).isoformat(),
        "dryRun": True,
        "providerMutations": [],
        "activationBlockers": blockers,
        "activatable": not blockers,
    }


# ── Cost worksheet ────────────────────────────────────────────────────────


def cost_worksheet(inputs: dict[str, Any]) -> dict[str, Any]:
    """Monthly cost estimate from explicit, verification-marked quotes.

    Every quote carries ``verification``: ``verified`` (a current account
    quote read at a named time) or ``estimated`` (anything else — ADR 0023's
    historical table, a catalog read, a guess). One estimated input marks
    the WHOLE worksheet an estimate. The $100 evaluation envelope is
    reported separately and never offsets warm service cost."""
    issues: list[str] = []
    if not isinstance(inputs, dict) or inputs.get("kind") != WORKSHEET_INPUT_KIND:
        raise PolicyRefused(["worksheet:kind"])
    hours = _finite_number(inputs.get("billingHours"), "worksheet:billingHours", issues)
    if hours and not 1 <= hours <= 744:
        issues.append("worksheet:billingHours-out-of-range")
    quotes: dict[str, dict[str, Any]] = {}
    for quote in inputs.get("quotes") or ():
        if not isinstance(quote, dict) or not isinstance(quote.get("label"), str):
            issues.append("worksheet:quote-invalid")
            continue
        label = quote["label"]
        _finite_number(quote.get("usdPerHour"), f"worksheet:quote:{label}:usdPerHour", issues)
        if quote.get("verification") not in VERIFICATIONS:
            issues.append(f"worksheet:quote:{label}:verification")
        if quote.get("verification") == "verified" and not quote.get("observedAtUtc"):
            issues.append(f"worksheet:quote:{label}:verified-needs-observedAtUtc")
        quotes[label] = quote
    line_items: list[dict[str, Any]] = []
    estimated = False

    def _quote(label: Any, context: str) -> dict[str, Any] | None:
        nonlocal estimated
        if not isinstance(label, str) or label not in quotes:
            issues.append(f"worksheet:{context}:quote-unknown:{label!r}")
            return None
        quote = quotes[label]
        if quote.get("verification") != "verified":
            estimated = True
        return quote

    for warm in inputs.get("warm") or ():
        if not isinstance(warm, dict):
            issues.append("worksheet:warm-invalid")
            continue
        pool = str(warm.get("pool") or "pool-unnamed")
        replicas = _positive_int(warm.get("replicas"), f"worksheet:warm:{pool}:replicas", issues)
        duty = _finite_number(warm.get("dutyCycleFraction"), f"worksheet:warm:{pool}:duty", issues)
        if duty > 1:
            issues.append(f"worksheet:warm:{pool}:duty-above-1")
        quote = _quote(warm.get("quoteLabel"), f"warm:{pool}")
        if quote and not issues:
            rate = float(quote["usdPerHour"])
            line_items.append(
                {
                    "kind": "warm",
                    "pool": pool,
                    "formula": f"{replicas} replicas x {rate} USD/h x {hours} h x {duty} duty",
                    "usd": round(replicas * rate * hours * duty, 2),
                }
            )
    for overflow in inputs.get("overflow") or ():
        if not isinstance(overflow, dict):
            issues.append("worksheet:overflow-invalid")
            continue
        pool = str(overflow.get("pool") or "pool-unnamed")
        active = _finite_number(
            overflow.get("expectedActiveHours"), f"worksheet:overflow:{pool}:activeHours", issues
        )
        overhead = _finite_number(
            overflow.get("startupDrainOverheadFraction"),
            f"worksheet:overflow:{pool}:overheadFraction",
            issues,
        )
        quote = _quote(overflow.get("quoteLabel"), f"overflow:{pool}")
        if quote and not issues:
            rate = float(quote["usdPerHour"])
            line_items.append(
                {
                    "kind": "overflow",
                    "pool": pool,
                    "formula": f"{active} active h x {rate} USD/h x (1 + {overhead} startup/drain)",
                    "usd": round(active * rate * (1 + overhead), 2),
                }
            )
    for fixed_kind in ("storage", "other"):
        for item in inputs.get(fixed_kind) or ():
            if not isinstance(item, dict) or not isinstance(item.get("label"), str):
                issues.append(f"worksheet:{fixed_kind}-invalid")
                continue
            usd = _finite_number(
                item.get("usdPerMonth"), f"worksheet:{fixed_kind}:{item['label']}", issues
            )
            if item.get("verification") not in VERIFICATIONS:
                issues.append(f"worksheet:{fixed_kind}:{item['label']}:verification")
            elif item["verification"] != "verified":
                estimated = True
            if not issues:
                line_items.append({"kind": fixed_kind, "pool": item["label"], "usd": round(usd, 2)})
    if issues:
        raise PolicyRefused(sorted(set(issues)))
    total = round(sum(item["usd"] for item in line_items), 2)
    return {
        "kind": WORKSHEET_KIND,
        "billingHours": hours,
        "lineItems": line_items,
        "monthlyTotalUsd": total,
        "allInputsVerified": not estimated,
        "totalIsEstimate": estimated,
        "evaluationEnvelope": {
            "maxUsd": EVALUATION_ENVELOPE_USD,
            "maxRunSeconds": EVALUATION_ENVELOPE_SECONDS,
            "separateFromWarmBudget": True,
            "providerCapGuaranteed": False,
            "note": (
                "The $100 / four-hour qualification envelope authorizes evaluation "
                "shutdown control only; it is not a warm-service budget and its "
                "accounting is conservative, never a provider-guaranteed cap."
            ),
        },
    }
