"""C02 — separation of duties across the BFF and the service.

1. PARITY: the service's operation catalogue and role x capability matrix
   (human_delegation.py) are pinned against the TypeScript sources the
   platform-admin BFF enforces — packages/security (permissions,
   capabilities, HIGH_RISK_OPERATIONS) and the BFF allowlist table
   (model-program-operations.ts). Drift on either side fails here.
2. ROLE MATRIX AT THE SERVICE: a delegation minted for a SALES / SUPPORT /
   read-only user is refused for every mutation even though it is a
   perfectly signed assertion — the BFF is not the only door.
3. The stolen-credential cases the pack's acceptance names.
"""

from __future__ import annotations

import re
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from model_serving_svc import human_delegation as hd, workload_identity as wi
from tests.test_auth_negative_suite import passed_gate, reason
from tests.test_human_delegation import (
    APPROVER,
    AUTHOR,
    CAMPAIGNS,
    MANIFESTS,
    SOURCES,
    GovernanceRealm,
    accept_step_up,
)

REPO_ROOT = Path(__file__).resolve().parents[3]
SECURITY = REPO_ROOT / "packages/security/src"
BFF_OPERATIONS = REPO_ROOT / "apps/platform-admin/src/lib/platform-api/model-program-operations.ts"

PLATFORM_ROLES = (
    "PLATFORM_ADMIN",
    "SALES",
    "MARKETING",
    "CUSTOMER_CARE",
    "SUPPORT",
    "FINANCE",
    "DEVOPS",
    "ENGINEERING",
    "SECURITY",
)
MUTATION_CAPABILITIES = (
    "model_program.author",
    "model_program.approve",
    "model_program.qualify",
    "model_program.operate",
    "model_program.revoke",
)


def _ts_block(source: str, header: str) -> str:
    """The `= {…}` / `= […]` literal after `header` (type annotations before
    the `=` may themselves carry brackets, so counting starts at the `=`)."""
    start = source.index(header)
    begin = source.index("=", start)
    depth = 0
    for i in range(begin, len(source)):
        if source[i] in "[{":
            depth += 1
        elif source[i] in "]}":
            depth -= 1
            if depth == 0:
                return source[start : i + 1]
    raise AssertionError(f"unterminated block after {header!r}")


def _role_permissions() -> dict[str, set[str]]:
    """rolePermissions from permissions.ts, resolved to wire strings."""
    source = (SECURITY / "permissions.ts").read_text()
    enum = dict(re.findall(r'^\s*([A-Za-z]+) = "([a-z_*:]+)",', source, re.M))
    block = _ts_block(source, "export const rolePermissions")
    out: dict[str, set[str]] = {}
    for role, raw_body in re.findall(r"\[Role\.([A-Z_]+)\]: \[(.*?)\],", block, re.S):
        body = re.sub(r"//.*", "", raw_body)
        out[role] = {enum[m] for m in re.findall(r"Permission\.([A-Za-z]+)", body)}
    assert set(PLATFORM_ROLES) <= set(out), sorted(out)
    return out


def _capability_permissions() -> dict[str, tuple[str, str | None]]:
    """model_program.* → (wire permission, stepUpScope) from platform-capabilities.ts."""
    source = (SECURITY / "platform-capabilities.ts").read_text()
    enum = dict(
        re.findall(
            r'^\s*([A-Za-z]+) = "([a-z_*:]+)",', (SECURITY / "permissions.ts").read_text(), re.M
        )
    )
    out: dict[str, tuple[str, str | None]] = {}
    for name, body in re.findall(r'"(model_program\.[a-z]+)": \{(.*?)\n  \},', source, re.S):
        permission = re.search(r"permission: Permission\.([A-Za-z]+)", body)
        assert permission, name
        scope = re.search(r'stepUpScope: "([a-z:]+)"', body)
        out[name] = (enum[permission.group(1)], scope.group(1) if scope else None)
    assert set(out) == set(hd.CAPABILITY_ROLES), sorted(out)
    return out


def _high_risk_operations() -> dict[str, str]:
    source = (SECURITY / "platform.ts").read_text()
    block = _ts_block(source, "export const HIGH_RISK_OPERATIONS")
    return dict(
        re.findall(
            r'"(model_program\.[a-z]+)": \{ permission: Permission\.[A-Za-z]+, scope: "([a-z:]+)" \}',
            block,
        )
    )


def _bff_rules() -> list[dict[str, str]]:
    source = BFF_OPERATIONS.read_text()
    block = _ts_block(source, "export const MODEL_PROGRAM_MUTATIONS")
    out = []
    for entry in re.findall(r"\{[^{}]*operationId[^{}]*\}", block):
        fields = dict(re.findall(r'(\w+): "([^"]*)"', entry))
        step_up = re.search(r"stepUp: (true|false)", entry)
        assert step_up, entry
        fields["stepUp"] = step_up.group(1)
        out.append(fields)
    assert out, "no BFF rules parsed"
    return out


def _bff_transitions() -> dict[str, tuple[str, str]]:
    source = BFF_OPERATIONS.read_text()
    block = _ts_block(source, "export const TRANSITION_OPERATIONS")
    return {
        state: (capability, step_up)
        for state, capability, step_up in re.findall(
            r'(\w+): \{ capability: "([a-z_.]+)", stepUp: (true|false) \}', block
        )
    }


# ── 1. Parity with the TypeScript policy ──────────────────────────────────


def test_service_role_matrix_mirrors_the_security_package():
    permissions = _role_permissions()
    capabilities = _capability_permissions()
    expected: dict[str, set[str]] = {cap: set() for cap in capabilities}
    for role in PLATFORM_ROLES:
        held = permissions[role]
        for cap, (permission, _scope) in capabilities.items():
            if "*" in held or permission in held:
                expected[cap].add(role)
    assert {cap: set(roles) for cap, roles in hd.CAPABILITY_ROLES.items()} == expected
    # The pack's acceptance, pinned on BOTH sides: no customer-facing or
    # finance seat holds a mutation; ENGINEERING stays read-only.
    for role in ("SALES", "SUPPORT", "MARKETING", "CUSTOMER_CARE", "FINANCE", "ENGINEERING"):
        for cap in MUTATION_CAPABILITIES:
            assert not hd.role_holds(role, cap), (role, cap)
    assert hd.role_holds("PLATFORM_ADMIN", "model_program.qualify")
    assert hd.role_holds("DEVOPS", "model_program.author") and hd.role_holds(
        "DEVOPS", "model_program.operate"
    )
    assert hd.role_holds("SECURITY", "model_program.revoke") and not hd.role_holds(
        "SECURITY", "model_program.author"
    )
    assert not hd.role_holds(None, "model_program.read") and not hd.role_holds(
        "DISTRICT_ADMIN", "model_program.read"
    )


def test_step_up_gated_operations_mirror_high_risk_operations():
    high_risk = _high_risk_operations()
    capabilities = _capability_permissions()
    step_up_capabilities = {cap for cap, (_p, scope) in capabilities.items() if scope}
    assert (
        set(high_risk)
        == step_up_capabilities
        == {
            "model_program.approve",
            "model_program.qualify",
            "model_program.revoke",
        }
    )
    assert set(high_risk.values()) == {hd.STEP_UP_SCOPE}
    for op in hd.OPERATIONS.values():
        assert op.step_up == (op.capability in step_up_capabilities), op.operation_id
        # Every human-only decision is step-up gated; automation may never take it.
        if op.human_only:
            assert op.step_up, op.operation_id


def test_bff_allowlist_table_mirrors_the_service_catalogue():
    rules = _bff_rules()
    assert rules, "no BFF rules parsed"
    seen = set()
    for rule in rules:
        op = hd.OPERATIONS.get(rule["operationId"])
        assert op is not None, rule
        assert op.capability == rule["capability"], rule
        assert op.step_up == (rule["stepUp"] == "true"), rule
        assert rule["method"] == "POST"
        seen.add(op.operation_id)
    transitions = _bff_transitions()
    assert transitions, "no BFF transition rules parsed"
    for state, (capability, step_up) in transitions.items():
        op = hd.OPERATIONS[hd.TRANSITION_OPERATIONS[state]]
        assert op.capability == capability and op.step_up == (step_up == "true"), state
        seen.add(op.operation_id)
    # The console is NOT allowlisted for the ladder promotions the release
    # process owns, nor for evaluation start; the service still knows them.
    console_excluded = set(hd.OPERATIONS) - seen
    assert console_excluded == {
        "model_program.campaign.transition.evaluating",
        "model_program.campaign.transition.registered",
        "model_program.campaign.transition.shadow",
        "model_program.campaign.transition.production",
    }
    assert all(hd.OPERATIONS[o].human_only or o.endswith("evaluating") for o in console_excluded)


# ── 2. The role matrix is enforced AT THE SERVICE ─────────────────────────


@pytest.fixture
def realm(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    yield GovernanceRealm(tmp_path, monkeypatch, delegation_mode="required")
    wi.reset_state_for_tests()
    hd.set_step_up_verifier_for_tests(None)


@pytest.fixture
def client():
    from model_serving_svc.main import app

    with TestClient(app) as test_client:
        yield test_client


MUTATIONS = [
    ("model_program.source.register", "POST", SOURCES, {"sourceKey": "repo:x"}, False),
    ("model_program.manifest.create", "POST", MANIFESTS, {"datasetName": "d", "version": 1}, False),
    (
        "model_program.manifest.decide",
        "POST",
        f"{MANIFESTS}/m1/decision",
        {"decision": "approved"},
        True,
    ),
    ("model_program.source.revoke", "POST", f"{SOURCES}/s1/revoke", {"reason": "withdrawn"}, True),
    (
        "model_program.campaign.transition.queued",
        "POST",
        f"{CAMPAIGNS}/c1/transition",
        {"toStatus": "queued"},
        False,
    ),
    (
        "model_program.campaign.transition.qualified",
        "POST",
        f"{CAMPAIGNS}/c1/transition",
        {"toStatus": "qualified"},
        True,
    ),
]


@pytest.mark.parametrize(
    "role", ["SALES", "SUPPORT", "MARKETING", "CUSTOMER_CARE", "FINANCE", "ENGINEERING"]
)
@pytest.mark.parametrize("operation,method,path,body,step_up", MUTATIONS)
def test_non_governance_roles_are_refused_for_every_mutation(
    client: TestClient, realm: GovernanceRealm, role, operation, method, path, body, step_up
):
    hd.set_step_up_verifier_for_tests(accept_step_up)
    response = realm.govern(
        client, method, path, body, sub=AUTHOR, role=role, operation=operation,
        step_up="grant" if step_up else None,
    )  # fmt: skip
    assert response.status_code == 403, response.text
    assert reason(response) == "capability-not-held"


def test_devops_authors_and_operates_but_never_decides(client: TestClient, realm: GovernanceRealm):
    hd.set_step_up_verifier_for_tests(accept_step_up)
    ok = realm.govern(client, "POST", SOURCES, {"sourceKey": "repo:x"}, sub=AUTHOR, role="DEVOPS",
                      operation="model_program.source.register")  # fmt: skip
    assert passed_gate(ok), ok.text
    ok = realm.govern(client, "POST", f"{CAMPAIGNS}/c1/transition", {"toStatus": "queued"}, sub=AUTHOR,
                      role="DEVOPS", operation="model_program.campaign.transition.queued")  # fmt: skip
    assert passed_gate(ok), ok.text
    for operation, path, body in (
        ("model_program.manifest.decide", f"{MANIFESTS}/m1/decision", {"decision": "approved"}),
        (
            "model_program.campaign.transition.approved",
            f"{CAMPAIGNS}/c1/transition",
            {"toStatus": "approved"},
        ),
        ("model_program.source.revoke", f"{SOURCES}/s1/revoke", {"reason": "x"}),
    ):
        response = realm.govern(client, "POST", path, body, sub=AUTHOR, role="DEVOPS", operation=operation,
                                step_up="grant")  # fmt: skip
        assert response.status_code == 403 and reason(response) == "capability-not-held", (
            response.text
        )


def test_security_revokes_but_never_authors(client: TestClient, realm: GovernanceRealm):
    hd.set_step_up_verifier_for_tests(accept_step_up)
    ok = realm.govern(client, "POST", f"{SOURCES}/s1/revoke", {"reason": "rights withdrawn"}, sub=APPROVER,
                      role="SECURITY", operation="model_program.source.revoke", step_up="grant")  # fmt: skip
    assert passed_gate(ok), ok.text
    response = realm.govern(client, "POST", SOURCES, {"sourceKey": "repo:x"}, sub=APPROVER, role="SECURITY",
                            operation="model_program.source.register")  # fmt: skip
    assert response.status_code == 403 and reason(response) == "capability-not-held"


def test_platform_admin_needs_a_step_up_for_every_decision(
    client: TestClient, realm: GovernanceRealm
):
    hd.set_step_up_verifier_for_tests(accept_step_up)
    for operation, path, body in (
        ("model_program.manifest.decide", f"{MANIFESTS}/m1/decision", {"decision": "approved"}),
        (
            "model_program.campaign.transition.qualified",
            f"{CAMPAIGNS}/c1/transition",
            {"toStatus": "qualified"},
        ),
        ("model_program.source.revoke", f"{SOURCES}/s1/revoke", {"reason": "x"}),
    ):
        without = realm.govern(client, "POST", path, body, sub=APPROVER, operation=operation)
        assert without.status_code == 403 and reason(without) == "step-up-required", without.text
        # Delegation bound to a grant, but the grant not forwarded.
        missing = realm.govern(client, "POST", path, body, sub=APPROVER, operation=operation,
                               step_up="grant", forward_step_up=False)  # fmt: skip
        assert missing.status_code == 403 and reason(missing) == "step-up-required"
        with_grant = realm.govern(client, "POST", path, body, sub=APPROVER, operation=operation,
                                  step_up="grant")  # fmt: skip
        assert passed_gate(with_grant), with_grant.text


def test_missing_delegation_in_required_mode_is_401_even_for_a_valid_workload(
    client: TestClient, realm: GovernanceRealm
):
    for operation, method, path, body, _step_up in MUTATIONS:
        response = realm.govern(client, method, path, {**body, "actorId": AUTHOR}, sub=None)
        assert response.status_code == 401, (operation, response.text)
        assert reason(response) == "human-delegation-required"


def test_a_delegation_for_one_operation_cannot_be_replayed_into_another(
    client: TestClient, realm: GovernanceRealm
):
    # Minted for `sources` (author), presented on `manifests` (author too):
    # the operation, path AND body bind — every one of them mismatches.
    response = realm.govern(
        client, "POST", MANIFESTS, {"datasetName": "d", "version": 1}, sub=AUTHOR, role="DEVOPS",
        operation="model_program.source.register",
    )  # fmt: skip
    assert response.status_code == 403 and reason(response) == "delegation-operation-mismatch"
