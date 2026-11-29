"""Read-only operator check of the hosted-AI tenant lists and consent records.

Serving plan A6 (finding E2E-12). ai-svc sends a learner's text to Anthropic
only for a tenant named in ``AIVO_ANTHROPIC_FALLBACK_TENANTS`` or
``AIVO_TEST_BRIDGE_TENANTS`` (both arrive from Vault), and only when that
learner has an active guardian ``third_party_ai`` consent. Neither can be
checked from the repository. This command checks both where they live: the
environment of an ai-svc pod and the web consent database.

Run it inside an ai-svc pod of the environment being checked, so it reads the
same settings and reaches the same database the service does::

    python -m ai_svc.ops.hosted_tenant_consent_check --environment staging \\
        --expect-bridge-tenants '*' --expect-fallback-tenants ''

It prints tenant ids and counts only: no learner id, name or other learner
data, no key and no connection string. It runs ``SELECT`` statements in a
read-only transaction and changes nothing.

Exit status: 0 nothing found, 1 findings (listed below the tables), 2 the
check could not be completed (wrong environment, no database).
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from collections.abc import Callable, Iterable, Mapping, Sequence
from dataclasses import asdict, dataclass, field
from datetime import timedelta
from pathlib import Path

from ..services.anthropic_test_bridge import TENANT_WILDCARD, test_bridge_config
from ..services.hosted_vendor_window import (
    UNTIL_ENV,
    HostedVendorWindowError,
    hosted_vendors_permitted,
    is_production,
    production_window_end,
)
from ..services.owned_first_timeout import OwnedFirstTimeoutConfigError, owned_first_timeouts
from ..services.third_party_ai_permission import (
    _consent_database_url,
    scope_grants_third_party_ai,
)

EXIT_OK = 0
EXIT_FINDINGS = 1
EXIT_COULD_NOT_CHECK = 2

#: A statement that scans a large tenant may need longer than the per-request
#: lookup allows; it is still bounded.
STATEMENT_TIMEOUT_MS = 60_000


@dataclass(frozen=True)
class TenantList:
    """One hosted path's tenant setting, as ai-svc itself parses it."""

    name: str
    enabled: bool
    tenants: tuple[str, ...] = ()
    cutover_tenants: tuple[str, ...] = ()
    error: str | None = None

    @property
    def wildcard(self) -> bool:
        return TENANT_WILDCARD in self.tenants

    @property
    def active(self) -> tuple[str, ...]:
        """Listed, not cut over to owned serving, and not the wildcard."""
        cut = set(self.cutover_tenants)
        return tuple(t for t in self.tenants if t != TENANT_WILDCARD and t not in cut)


@dataclass(frozen=True)
class TenantCoverage:
    tenant_id: str
    learners: int
    with_consent: int
    #: Active third_party_ai consents whose learner is not in the learner
    #: directory of the consent database.
    consent_without_directory_row: int = 0

    @property
    def without_consent(self) -> int:
        return self.learners - self.with_consent


@dataclass
class Report:
    environment: str
    production: bool
    window: str
    fallback: TenantList
    bridge: TenantList
    comparisons: list[str] = field(default_factory=list)
    coverage: list[TenantCoverage] = field(default_factory=list)
    findings: list[str] = field(default_factory=list)
    could_not_check: list[str] = field(default_factory=list)

    @property
    def exit_status(self) -> int:
        if self.could_not_check:
            return EXIT_COULD_NOT_CHECK
        return EXIT_FINDINGS if self.findings else EXIT_OK


#: ``tenants`` is None for "every tenant" (the bridge wildcard). Returns the
#: learner directory rows ``(tenant_id, learner_id)`` and the active consent
#: rows ``(tenant_id, learner_id, scope)``.
ConsentReader = Callable[
    [frozenset[str] | None],
    tuple[Iterable[tuple[str, str]], Iterable[tuple[str, str, str | None]]],
]


def _sorted(values: Iterable[str]) -> tuple[str, ...]:
    return tuple(sorted(values))


def read_fallback_list(env: Mapping[str, str]) -> TenantList:
    name = "AIVO_ANTHROPIC_FALLBACK_TENANTS"
    try:
        from ..services.anthropic_fallback import anthropic_fallback_config
        from ..services.llm_gateway import COST_PER_1K_TOKENS

        cfg = anthropic_fallback_config(COST_PER_1K_TOKENS, env)
    except RuntimeError as exc:
        return TenantList(name=name, enabled=True, error=str(exc))
    if cfg is None:
        return TenantList(name=name, enabled=False)
    return TenantList(
        name=name,
        enabled=True,
        tenants=_sorted(cfg.tenants),
        cutover_tenants=_sorted(cfg.cutover_tenants),
    )


def read_bridge_list(env: Mapping[str, str]) -> TenantList:
    name = "AIVO_TEST_BRIDGE_TENANTS"
    try:
        cfg = test_bridge_config(env)
    except RuntimeError as exc:
        return TenantList(name=name, enabled=True, error=str(exc))
    if cfg is None:
        return TenantList(name=name, enabled=False)
    return TenantList(
        name=name,
        enabled=True,
        tenants=_sorted(cfg.tenants),
        cutover_tenants=_sorted(cfg.cutover_tenants),
    )


def describe_window(env: Mapping[str, str]) -> str:
    if not is_production(env):
        return "not applicable outside production"
    try:
        end = production_window_end(env)
    except HostedVendorWindowError as exc:
        return f"malformed: {exc}"
    if end is None:
        return f"closed ({UNTIL_ENV} is not set)"
    last_day = (end - timedelta(days=1)).date().isoformat()
    state = "open" if hosted_vendors_permitted(env) else "closed"
    return f"{state}; {UNTIL_ENV}={last_day} (inclusive, UTC)"


def parse_expected(raw: str | None) -> frozenset[str] | None:
    """``None`` when the operator gave no expectation. ``@path`` reads a file
    of tenant ids separated by commas or new lines."""
    if raw is None:
        return None
    text = Path(raw[1:]).read_text(encoding="utf-8") if raw.startswith("@") else raw
    return frozenset(
        item.strip()
        for line in text.splitlines() or [""]
        for item in line.split(",")
        if item.strip()
    )


def compare(actual: TenantList, expected: frozenset[str] | None, report: Report) -> None:
    if expected is None:
        report.comparisons.append(f"{actual.name}: not compared (no expected list was given)")
        return
    listed = set(actual.tenants) if actual.enabled else set()
    missing, unexpected = _sorted(expected - listed), _sorted(listed - expected)
    if not missing and not unexpected:
        report.comparisons.append(f"{actual.name}: matches the expected list")
        return
    report.comparisons.append(f"{actual.name}: differs from the expected list")
    if missing:
        report.findings.append(f"{actual.name} is missing expected tenant(s): {', '.join(missing)}")
    if unexpected:
        report.findings.append(
            f"{actual.name} lists tenant(s) that were not expected: {', '.join(unexpected)}"
        )


def tally(
    learners: Iterable[tuple[str, str]],
    consents: Iterable[tuple[str, str, str | None]],
) -> dict[str, TenantCoverage]:
    """Coverage per tenant. Learner ids never leave this function."""
    directory: dict[str, set[str]] = {}
    for tenant_id, learner_id in learners:
        directory.setdefault(str(tenant_id), set()).add(str(learner_id))
    consented: dict[str, set[str]] = {}
    for tenant_id, learner_id, scope in consents:
        if scope_grants_third_party_ai(scope):
            consented.setdefault(str(tenant_id), set()).add(str(learner_id))
    return {
        tenant_id: TenantCoverage(
            tenant_id=tenant_id,
            learners=len(directory.get(tenant_id, ())),
            with_consent=len(directory.get(tenant_id, set()) & consented.get(tenant_id, set())),
            consent_without_directory_row=len(
                consented.get(tenant_id, set()) - directory.get(tenant_id, set())
            ),
        )
        for tenant_id in sorted(set(directory) | set(consented))
    }


def build_report(
    env: Mapping[str, str],
    *,
    environment: str,
    reader: ConsentReader | None,
    expect_fallback: frozenset[str] | None = None,
    expect_bridge: frozenset[str] | None = None,
) -> Report:
    fallback, bridge = read_fallback_list(env), read_bridge_list(env)
    report = Report(
        environment=environment,
        production=is_production(env),
        window=describe_window(env),
        fallback=fallback,
        bridge=bridge,
    )

    if (environment == "production") != report.production:
        report.could_not_check.append(
            f"--environment {environment} does not match this process: its settings say it "
            f"{'is' if report.production else 'is not'} production. Run the check inside an "
            "ai-svc pod of the environment you mean."
        )
        return report

    for tenant_list in (fallback, bridge):
        if tenant_list.error:
            report.findings.append(
                f"{tenant_list.name}: ai-svc rejects this configuration: {tenant_list.error}"
            )
        elif tenant_list.enabled and not tenant_list.tenants:
            report.findings.append(
                f"{tenant_list.name} is empty while its path is enabled: it serves no tenant"
            )
        overlap = _sorted(set(tenant_list.tenants) & set(tenant_list.cutover_tenants))
        if overlap:
            report.comparisons.append(
                f"{tenant_list.name}: listed but cut over to owned serving (not served by the "
                f"backup): {', '.join(overlap)}"
            )
    if bridge.wildcard and report.production:
        report.findings.append(
            "AIVO_TEST_BRIDGE_TENANTS contains '*' in production: every tenant is admitted to "
            "the test bridge"
        )
    if report.production and bridge.enabled and not hosted_vendors_permitted(env):
        report.findings.append(
            f"the test bridge is enabled in production but the hosted window is {report.window}: "
            "ai-svc refuses to boot with these settings"
        )
    try:
        owned_first_timeouts(env)
    except OwnedFirstTimeoutConfigError as exc:
        report.findings.append(f"owned-first timeout: {exc}")

    compare(fallback, expect_fallback, report)
    compare(bridge, expect_bridge, report)

    served = set(fallback.active) | set(bridge.active)
    everyone = bridge.enabled and bridge.wildcard
    if not served and not everyone:
        return report
    if reader is None:
        report.could_not_check.append(
            "the consent database is not configured for this process (DATABASE_URL, "
            "AIVO_CONSENT_DATABASE_NAME), so consent coverage was not read"
        )
        return report
    try:
        learners, consents = reader(None if everyone else frozenset(served))
        coverage = tally(learners, consents)
    except Exception as exc:
        # The error text can carry a connection string, so only its type is shown.
        report.could_not_check.append(
            f"the consent database could not be read ({type(exc).__name__})"
        )
        return report

    cut_over = set(bridge.cutover_tenants) if everyone else set()
    tenants = sorted((set(coverage) - cut_over) | served) if everyone else sorted(served)
    for tenant_id in tenants:
        row = coverage.get(tenant_id) or TenantCoverage(tenant_id, learners=0, with_consent=0)
        report.coverage.append(row)
        if tenant_id in served and row.learners == 0:
            report.findings.append(
                f"tenant {tenant_id} is listed but has no learner in the consent database "
                "(a mistyped id, or the wrong database)"
            )
        if row.without_consent:
            report.findings.append(
                f"tenant {tenant_id}: {row.without_consent} of {row.learners} learner(s) have no "
                "active guardian third_party_ai consent (ai-svc refuses hosted AI for them)"
            )
        if row.consent_without_directory_row:
            report.findings.append(
                f"tenant {tenant_id}: {row.consent_without_directory_row} active third_party_ai "
                "consent(s) name a learner that is not in the learner directory"
            )
    return report


def _describe(tenant_list: TenantList) -> str:
    if tenant_list.error:
        return "configuration rejected"
    if not tenant_list.enabled:
        return "path disabled"
    listed = ", ".join(tenant_list.tenants) if tenant_list.tenants else "(none)"
    cut = ", ".join(tenant_list.cutover_tenants) if tenant_list.cutover_tenants else "(none)"
    return f"enabled; {len(tenant_list.tenants)} listed: {listed}; cut over: {cut}"


def render_text(report: Report) -> str:
    lines = [
        f"environment: {report.environment}",
        f"hosted window: {report.window}",
        f"legacy fallback ({report.fallback.name}): {_describe(report.fallback)}",
        f"test bridge ({report.bridge.name}): {_describe(report.bridge)}",
        "",
        "expected lists:",
        *(f"  {line}" for line in report.comparisons),
        "",
        "consent coverage (tenant id, learners, with third_party_ai consent, without):",
    ]
    if report.coverage:
        lines += [
            f"  {row.tenant_id}  {row.learners}  {row.with_consent}  {row.without_consent}"
            for row in report.coverage
        ]
    else:
        lines.append("  (no tenant to check)")
    lines += ["", "findings:"]
    lines += [f"  - {text}" for text in report.findings] or ["  (none)"]
    if report.could_not_check:
        lines += ["", "could not check:"] + [f"  - {text}" for text in report.could_not_check]
    result = {EXIT_OK: "OK", EXIT_FINDINGS: "FINDINGS", EXIT_COULD_NOT_CHECK: "COULD NOT CHECK"}
    lines += ["", f"result: {result[report.exit_status]}"]
    return "\n".join(lines)


def render_json(report: Report) -> str:
    body = asdict(report)
    body["coverage"] = [
        {**asdict(row), "without_consent": row.without_consent} for row in report.coverage
    ]
    body["exit_status"] = report.exit_status
    return json.dumps(body, indent=2, sort_keys=True)


def sql_reader(database_url: str) -> ConsentReader:
    """Reads the web consent database. PostgreSQL connections are opened
    read-only; every statement is a SELECT."""
    from sqlalchemy import bindparam, create_engine, text

    from ..auth import LOOKUP_CONNECT_TIMEOUT_S, _lookup_engine_url

    if database_url.startswith(("postgres://", "postgresql://", "postgresql+")):
        url, options = _lookup_engine_url(database_url)
        options = (
            f"{options} -c statement_timeout={STATEMENT_TIMEOUT_MS} "
            "-c default_transaction_read_only=on"
        )
        engine = create_engine(
            url,
            connect_args={"connect_timeout": LOOKUP_CONNECT_TIMEOUT_S, "options": options},
        )
    else:
        engine = create_engine(database_url)

    def read(
        tenants: frozenset[str] | None,
    ) -> tuple[list[tuple[str, str]], list[tuple[str, str, str | None]]]:
        where, params = "", {}
        learners_sql = "SELECT tenant_id, id FROM learners"
        consents_sql = (
            "SELECT tenant_id, learner_id, scope FROM consents "
            "WHERE status = 'active' AND revoked_at IS NULL"
        )
        learners_stmt, consents_stmt = text(learners_sql), text(consents_sql)
        if tenants is not None:
            where, params = "tenant_id IN :tenants", {"tenants": sorted(tenants)}
            learners_stmt = text(f"{learners_sql} WHERE {where}").bindparams(
                bindparam("tenants", expanding=True)
            )
            consents_stmt = text(f"{consents_sql} AND {where}").bindparams(
                bindparam("tenants", expanding=True)
            )
        with engine.connect() as conn:
            learners = [(str(r[0]), str(r[1])) for r in conn.execute(learners_stmt, params)]
            consents = [(str(r[0]), str(r[1]), r[2]) for r in conn.execute(consents_stmt, params)]
        return learners, consents

    return read


def main(argv: Sequence[str] | None = None, env: Mapping[str, str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="python -m ai_svc.ops.hosted_tenant_consent_check",
        description="Read-only check of the hosted-AI tenant lists and guardian consent records.",
    )
    parser.add_argument("--environment", required=True, choices=["staging", "production"])
    parser.add_argument(
        "--expect-fallback-tenants",
        help="the intended AIVO_ANTHROPIC_FALLBACK_TENANTS: comma-separated ids, '' for none, "
        "or @file",
    )
    parser.add_argument(
        "--expect-bridge-tenants",
        help="the intended AIVO_TEST_BRIDGE_TENANTS: comma-separated ids, '*' for every tenant, "
        "'' for none, or @file",
    )
    parser.add_argument("--json", action="store_true", help="print the report as JSON")
    args = parser.parse_args(argv)

    e = os.environ if env is None else env
    database_url = _consent_database_url() if env is None else str(e.get("DATABASE_URL", ""))
    report = build_report(
        e,
        environment=args.environment,
        reader=sql_reader(database_url) if database_url else None,
        expect_fallback=parse_expected(args.expect_fallback_tenants),
        expect_bridge=parse_expected(args.expect_bridge_tenants),
    )
    print(render_json(report) if args.json else render_text(report))
    return report.exit_status


if __name__ == "__main__":
    sys.exit(main())
