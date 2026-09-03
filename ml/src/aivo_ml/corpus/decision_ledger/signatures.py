"""Approval signatures — separation of duties on top of the CC-24 plan
contract (CC-23).

The CC-24 verifier (:mod:`aivo_ml.acquisition.plan_verification`) already
refuses an unsigned plan, an unpinned digest, a tampered payload, an
approval whose signature does not verify, and a training plan with fewer
than two distinct rights reviewers. This module adds what the verifier
cannot know on its own — WHO may sit in a seat:

  * a discovery agent, extractor, importer, the consolidator or the plan
    signer can never approve (``discovery-identity-cannot-approve``,
    ``issuer-cannot-approve``);
  * one person holds ONE role in a plan (``approver-holds-multiple-roles``);
  * every role the ledger routed the plan's entries to must have signed
    (``routed-role-unsigned:<role>``);
  * an empty signature slot is never an approval
    (``slot-empty-not-an-approval``);
  * a training-like plan needs ``TRAINING_GRANT_REQUIRED_APPROVALS`` distinct
    approvers in ``RIGHTS_REVIEWER_ROLES`` (mirrors CC-24; stated here too so
    a policy-only caller gets the same answer);
  * the set of routed roles can never be empty (``required-roles-empty``):
    a plan whose seats nobody named is not approvable — the roles come from
    the source-decision ledger the plan was drafted from, and that ledger is
    BOUND to the plan by digest (``ledger:digest-mismatch`` when the ledger
    offered is not the one named by ``plan.sourceDecisionLedgerDigest``, which
    sits inside the signed payload).

Signing itself is CC-24's :func:`make_plan_approval` / :func:`sign_plan`
under the HMAC keyring (``AIVO_TRAINING_RECEIPT_KEY_V<N>``) — no key, no
signature, never an "assumed" approval. Honesty about what a signature
proves: the keyring is a SHARED program secret, not a per-reviewer key. An
approval therefore proves that a holder of the program key vouched for
``(planId, entriesDigest)`` under the self-declared approver id and role; it
does not cryptographically bind a person to that id. Person-binding comes
from key custody and the governed console path (the session's real role),
not from this module — see ``ACQUISITION_APPROVAL_RUNBOOK.md`` §2.
"""

from __future__ import annotations

from collections.abc import Iterable, Mapping
from typing import Any

from aivo_ml.acquisition.plan_verification import (
    PLAN_APPROVAL_ROLES,
    TRAINING_LIKE_PURPOSES,
    entries_digest,
    make_plan_approval,
    plan_digest,
    sign_plan,
    verify_plan,
)
from aivo_ml.acquisition.receipts import SigningRequired, payload_digest
from aivo_ml.corpus.decision_ledger.routing import REVIEWER_ROLES, is_discovery_identity
from aivo_ml.corpus.source_cards import RIGHTS_REVIEWER_ROLES, TRAINING_GRANT_REQUIRED_APPROVALS
from aivo_ml.receipts import SigningKeyring

SLOT_STATUS_EMPTY = "EMPTY — awaiting a human reviewer; NOT an approval"
SLOT_STATUS_SIGNED = "SIGNED"
LEDGER_KIND = "source-decision-ledger"
ENVELOPE_KIND = "acquisition-plan-envelope"


def ledger_binding_issues(
    plan_doc: Mapping[str, Any], ledger_doc: Mapping[str, Any] | None
) -> list[str]:
    """Why ``ledger_doc`` is NOT the source-decision ledger ``plan_doc`` was
    drafted from. The anchor is ``plan.sourceDecisionLedgerDigest`` — part of
    the signed plan payload — compared with the digest of the ledger offered.
    ``None`` (no ledger at all) is itself a refusal: the ledger names the
    seats and the tool identities; without it the policy has nothing to
    enforce and would fail OPEN."""
    if ledger_doc is None:
        return ["ledger:missing (the ledger the plan was drafted from is required)"]
    if ledger_doc.get("kind") != LEDGER_KIND:
        return [f"ledger:not-a-source-decision-ledger:{ledger_doc.get('kind')!r}"]
    expected = str(plan_doc.get("sourceDecisionLedgerDigest") or "")
    actual = payload_digest(dict(ledger_doc))
    if not expected:
        return ["ledger:plan-names-no-ledger-digest"]
    if actual != expected:
        return [f"ledger:digest-mismatch:{actual}!={expected}"]
    return []


def required_roles_for(
    doc: Mapping[str, Any], ledger_doc: Mapping[str, Any] | None
) -> tuple[str, ...]:
    """The seats that must sign: the UNION of the envelope's
    ``requiredApprovalRoles`` (when ``doc`` is an envelope) and the ledger's
    ``reviewerRoles.requiredForThisPlan`` — a role dropped from either source
    is still required — in the reviewer-role order."""
    roles: set[str] = set()
    if doc.get("kind") == ENVELOPE_KIND:
        roles.update(str(r) for r in doc.get("requiredApprovalRoles") or [])
    if ledger_doc is not None:
        roles.update(
            str(r)
            for r in ((ledger_doc.get("reviewerRoles") or {}).get("requiredForThisPlan") or [])
        )
    known = [r for r in REVIEWER_ROLES if r in roles]
    unknown = sorted(r for r in roles if r not in REVIEWER_ROLES)
    return (*known, *unknown)


class ApprovalPolicyRefused(ValueError):
    def __init__(self, issues: list[str]):
        super().__init__("approval policy refused: " + "; ".join(issues))
        self.issues = issues


def forbidden_identities(
    ledger_doc: Mapping[str, Any] | None, plan_doc: Mapping[str, Any]
) -> set[str]:
    """Every identity the ledger / plan records as a TOOL: discoverers,
    extractors, importers, the consolidator, the plan issuer and signer."""
    out: set[str] = set()
    if ledger_doc:
        for name in ledger_doc.get("toolIdentities") or []:
            out.add(str(name))
        for row in ledger_doc.get("rows") or []:
            auto = row.get("automation") or {}
            for key in ("discoveredBy", "extractor"):
                if auto.get(key):
                    out.add(str(auto[key]))
            reg = row.get("registry") or {}
            if reg.get("importedBy"):
                out.add(str(reg["importedBy"]))
        if ledger_doc.get("consolidator"):
            out.add(str(ledger_doc["consolidator"]))
    if plan_doc.get("issuedBy"):
        out.add(str(plan_doc["issuedBy"]))
    sig = plan_doc.get("signature")
    if isinstance(sig, Mapping) and sig.get("signer"):
        out.add(str(sig["signer"]))
    return {i for i in out if i}


def empty_slot(plan_doc: Mapping[str, Any], role: str, index: int) -> dict[str, Any]:
    """A signature slot with NO signature. It documents which seat must be
    filled; it satisfies nothing until a human signs it in their own shell."""
    if role not in PLAN_APPROVAL_ROLES:
        raise ValueError(f"unknown approval role {role!r}")
    return {
        "slotKind": "acquisition-plan-approval-slot",
        "status": SLOT_STATUS_EMPTY,
        "planId": str(plan_doc.get("planId", "")),
        "entriesDigest": entries_digest(list(plan_doc.get("entries") or [])),
        "role": role,
        "slotIndex": index,
        "approver": None,
        "approvedAtUtc": None,
        "rationale": None,
        "signature": None,
        "howToSign": (
            "python ml/scripts/consolidate_source_decisions.py approve --plan <envelope> "
            f"--approver <your opaque reviewer id> --role {role} --rationale '<why>' "
            "--out <this slot path>  (AIVO_TRAINING_RECEIPT_KEY_V<N> exported in YOUR shell)"
        ),
    }


def slot_issues(slot: Mapping[str, Any], plan_doc: Mapping[str, Any]) -> list[str]:
    """Why a slot file is NOT an approval of this plan."""
    issues: list[str] = []
    if slot.get("slotKind") not in (
        None,
        "acquisition-plan-approval-slot",
        "acquisition-plan-approval",
    ):
        issues.append(f"slot:unknown-kind:{slot.get('slotKind')!r}")
    if not isinstance(slot.get("signature"), Mapping) or not slot.get("approver"):
        issues.append("slot-empty-not-an-approval")
    if slot.get("planId") not in (None, str(plan_doc.get("planId", ""))):
        issues.append(f"slot:plan-id-mismatch:{slot.get('planId')}")
    return issues


def approval_policy_issues(
    plan_doc: Mapping[str, Any],
    approvals: Iterable[Mapping[str, Any]],
    required_roles: Iterable[str] = (),
    forbidden: Iterable[str] = (),
) -> list[str]:
    """Every separation-of-duties reason these approvals do NOT approve
    ``plan_doc``. Empty = policy satisfied (signatures are verified by
    :func:`verify_signed_plan`, not here)."""
    issues: list[str] = []
    forbidden_set = {str(f) for f in forbidden}
    roles_by_approver: dict[str, set[str]] = {}
    rights_approvers: set[str] = set()
    signed_roles: set[str] = set()
    plan_id = str(plan_doc.get("planId", ""))
    dig = entries_digest(list(plan_doc.get("entries") or []))
    for i, approval in enumerate(approvals):
        where = f"approvals[{i}]"
        if not isinstance(approval.get("signature"), Mapping) or not approval.get("approver"):
            issues.append(f"{where}:slot-empty-not-an-approval")
            continue
        approver = str(approval.get("approver"))
        role = str(approval.get("role"))
        if role not in PLAN_APPROVAL_ROLES:
            issues.append(f"{where}.role:unknown:{role}")
        if is_discovery_identity(approver, forbidden_set):
            issues.append(f"{where}.approver:discovery-identity-cannot-approve:{approver}")
        if approver in forbidden_set:
            issues.append(f"{where}.approver:issuer-or-tool-cannot-approve:{approver}")
        if approval.get("planId") not in (None, plan_id):
            issues.append(f"{where}:plan-id-mismatch")
        if approval.get("entriesDigest") != dig:
            issues.append(f"{where}:entries-digest-mismatch (approval is for other entries)")
        roles_by_approver.setdefault(approver, set()).add(role)
        signed_roles.add(role)
        if role in RIGHTS_REVIEWER_ROLES:
            rights_approvers.add(approver)
    for approver, roles in sorted(roles_by_approver.items()):
        if len(roles) > 1:
            issues.append(
                f"approver-holds-multiple-roles:{approver}:{','.join(sorted(roles))} "
                "(separation of duties: one person, one seat)"
            )
    training_like = any(
        str(e.get("purpose")) in TRAINING_LIKE_PURPOSES for e in plan_doc.get("entries") or []
    )
    if training_like and len(rights_approvers) < TRAINING_GRANT_REQUIRED_APPROVALS:
        issues.append(
            f"training-acquisition-needs-{TRAINING_GRANT_REQUIRED_APPROVALS}-distinct-rights-reviewers:"
            f"{len(rights_approvers)}"
        )
    required = [str(r) for r in required_roles]
    if not required:
        issues.append(
            "required-roles-empty (no routed reviewer seats on record: the plan's ledger "
            "reviewerRoles.requiredForThisPlan / the envelope's requiredApprovalRoles must name them)"
        )
    for role in required:
        if role not in signed_roles:
            issues.append(f"routed-role-unsigned:{role}")
    if not roles_by_approver:
        issues.append("approvals:empty")
    return list(dict.fromkeys(issues))


def approve(
    plan_doc: Mapping[str, Any],
    approver: str,
    role: str,
    now_iso: str,
    rationale: str,
    keyring: SigningKeyring | None,
    forbidden: Iterable[str] = (),
) -> dict[str, Any]:
    """One SIGNED approval by a human reviewer in their own shell. Refuses a
    discovery / tool identity, an unknown role, an empty rationale, and
    fails closed without a keyring (CC-24 :func:`make_plan_approval`)."""
    issues: list[str] = []
    forbidden_set = {str(f) for f in forbidden}
    if not str(rationale or "").strip():
        issues.append("rationale:required")
    if role not in PLAN_APPROVAL_ROLES:
        issues.append(f"role:unknown:{role}")
    if is_discovery_identity(approver, forbidden_set):
        issues.append(f"approver:discovery-identity-cannot-approve:{approver}")
    if approver in forbidden_set:
        issues.append(f"approver:issuer-or-tool-cannot-approve:{approver}")
    if "@" in str(approver):
        issues.append("approver:email-forbidden (use an opaque id)")
    if issues:
        raise ApprovalPolicyRefused(issues)
    try:
        approval = make_plan_approval(plan_doc, approver, role, now_iso, rationale, keyring)
    except SigningRequired as exc:
        raise ApprovalPolicyRefused([f"signing-unavailable:{exc}"]) from None
    approval["slotKind"] = "acquisition-plan-approval"
    approval["status"] = SLOT_STATUS_SIGNED
    approval["planId"] = str(plan_doc.get("planId", ""))
    return approval


def _strip_slot_fields(approval: Mapping[str, Any]) -> dict[str, Any]:
    """The plan schema's approval object (no slot bookkeeping fields)."""
    keep = ("approver", "role", "approvedAtUtc", "entriesDigest", "rationale", "signature")
    return {k: approval[k] for k in keep if k in approval}


def assemble_signed_plan(
    plan_draft: Mapping[str, Any],
    approvals: Iterable[Mapping[str, Any]],
    signer: str,
    keyring: SigningKeyring | None,
    signed_at: str,
    required_roles: Iterable[str] = (),
    forbidden: Iterable[str] = (),
) -> tuple[dict[str, Any], str]:
    """Attach approvals, enforce the policy, sign the plan, return
    ``(signed plan, pinned digest)``. Refuses to re-sign a signed plan."""
    if plan_draft.get("signature") is not None:
        raise ApprovalPolicyRefused(["plan-already-signed"])
    approvals_list = [dict(a) for a in approvals]
    forbidden_set = {str(f) for f in forbidden} | {signer, str(plan_draft.get("issuedBy", ""))}
    issues = approval_policy_issues(plan_draft, approvals_list, required_roles, forbidden_set)
    if issues:
        raise ApprovalPolicyRefused(issues)
    doc = dict(plan_draft)
    doc["approvals"] = [_strip_slot_fields(a) for a in approvals_list]
    try:
        signed = sign_plan(doc, signer, keyring, signed_at)
    except SigningRequired as exc:
        raise ApprovalPolicyRefused([f"signing-unavailable:{exc}"]) from None
    return signed, plan_digest(signed)


def verify_signed_plan(
    plan_doc: Mapping[str, Any],
    expected_digest: str | None,
    now_iso: str,
    keyring: SigningKeyring | None,
    required_roles: Iterable[str] = (),
    forbidden: Iterable[str] = (),
) -> list[str]:
    """CC-24 verification (schema, pin, signature, approvals, window) PLUS the
    separation-of-duties policy. Empty = the downloader may act on it."""
    issues = [f"cc24:{i}" for i in verify_plan(plan_doc, expected_digest, now_iso, keyring)]
    forbidden_set = {str(f) for f in forbidden} | forbidden_identities(None, plan_doc)
    issues.extend(
        f"policy:{i}"
        for i in approval_policy_issues(
            plan_doc, list(plan_doc.get("approvals") or []), required_roles, forbidden_set
        )
    )
    return list(dict.fromkeys(issues))
