"""Serving plan A6 / E2E-12: the read-only operator check of the hosted-AI
tenant lists and guardian consent records.

The command is run through its real entry point (``main``) against a real SQL
database file holding the two tables it reads, with fictional rows only.
"""

import json
import sqlite3

import pytest

from ai_svc.ops import hosted_tenant_consent_check as check

LEGACY_MODEL = "anthropic/claude-sonnet-4-6"
SECRET = "sk-test-only-secret-value"


@pytest.fixture
def consent_db(tmp_path):
    path = tmp_path / "consent.db"
    conn = sqlite3.connect(path)
    conn.executescript(
        """
        CREATE TABLE learners (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, first_name TEXT);
        CREATE TABLE consents (
            id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, learner_id TEXT NOT NULL,
            scope TEXT NOT NULL, status TEXT NOT NULL, revoked_at TEXT
        );
        """
    )
    learners = [
        ("learner-a1", "tenant-a", "Fictional-Ada"),
        ("learner-a2", "tenant-a", "Fictional-Ben"),
        ("learner-b1", "tenant-b", "Fictional-Cy"),
        ("learner-b2", "tenant-b", "Fictional-Dee"),
        ("learner-b3", "tenant-b", "Fictional-Eli"),
        ("learner-c1", "tenant-c", "Fictional-Fay"),
    ]
    consents = [
        (
            "c1",
            "tenant-a",
            "learner-a1",
            "ai_tutoring,data_processing,third_party_ai",
            "active",
            None,
        ),
        ("c2", "tenant-a", "learner-a2", "ai_tutoring, third_party_ai", "active", None),
        ("c3", "tenant-b", "learner-b1", "third_party_ai", "active", None),
        # None of these three is a grant: wrong scope, revoked, superseded.
        ("c4", "tenant-b", "learner-b2", "ai_tutoring,data_processing", "active", None),
        ("c5", "tenant-b", "learner-b3", "third_party_ai", "active", "2026-11-20T00:00:00Z"),
        ("c6", "tenant-b", "learner-b3", "third_party_ai", "superseded", None),
        ("c7", "tenant-c", "learner-c1", "third_party_ai", "active", None),
    ]
    conn.executemany("INSERT INTO learners VALUES (?, ?, ?)", learners)
    conn.executemany("INSERT INTO consents VALUES (?, ?, ?, ?, ?, ?)", consents)
    conn.commit()
    conn.close()
    return f"sqlite:///{path}"


def env_for(database_url, **overrides):
    env = {
        "NODE_ENV": "staging",
        "DATABASE_URL": database_url,
        "ANTHROPIC_API_KEY": SECRET,
        "AIVO_ANTHROPIC_FALLBACK_ENABLED": "true",
        "AIVO_ANTHROPIC_FALLBACK_MODEL": LEGACY_MODEL,
        "AIVO_ANTHROPIC_FALLBACK_TENANTS": "tenant-a",
        "AIVO_TEST_BRIDGE_ENABLED": "true",
        "AIVO_TEST_BRIDGE_TENANTS": "tenant-a",
    }
    env.update(overrides)
    return {k: v for k, v in env.items() if v is not None}


def run(capsys, env, *args, environment="staging"):
    status = check.main(["--environment", environment, *args], env=env)
    return status, capsys.readouterr().out


def test_every_listed_learner_consented_and_lists_as_expected_is_ok(consent_db, capsys):
    status, out = run(
        capsys,
        env_for(consent_db),
        "--expect-fallback-tenants",
        "tenant-a",
        "--expect-bridge-tenants",
        "tenant-a",
    )
    assert status == check.EXIT_OK, out
    assert "tenant-a  2  2  0" in out
    assert "result: OK" in out
    assert out.count("matches the expected list") == 2


def test_learners_without_consent_are_counted_never_named(consent_db, capsys):
    status, out = run(
        capsys, env_for(consent_db, AIVO_ANTHROPIC_FALLBACK_TENANTS="tenant-a,tenant-b")
    )
    assert status == check.EXIT_FINDINGS
    assert "tenant-b  3  1  2" in out
    assert (
        "tenant tenant-b: 2 of 3 learner(s) have no active guardian third_party_ai consent" in out
    )
    # Counts and tenant ids only: no learner id, no name, no key, no database URL.
    for private in ("learner-", "Fictional", SECRET, consent_db, "sqlite"):
        assert private not in out


def test_a_list_that_differs_from_the_intended_one_is_a_finding(consent_db, capsys):
    status, out = run(
        capsys,
        env_for(consent_db, AIVO_ANTHROPIC_FALLBACK_TENANTS="tenant-a,tenant-c"),
        "--expect-fallback-tenants",
        "tenant-a,tenant-b",
    )
    assert status == check.EXIT_FINDINGS
    assert "AIVO_ANTHROPIC_FALLBACK_TENANTS is missing expected tenant(s): tenant-b" in out
    assert "AIVO_ANTHROPIC_FALLBACK_TENANTS lists tenant(s) that were not expected: tenant-c" in out


def test_without_an_expected_list_the_report_says_it_was_not_compared(consent_db, capsys):
    status, out = run(capsys, env_for(consent_db))
    assert status == check.EXIT_OK
    assert out.count("not compared (no expected list was given)") == 2


def test_an_expected_list_can_be_read_from_a_file(consent_db, capsys, tmp_path):
    expected = tmp_path / "tenants.txt"
    expected.write_text("tenant-a\n", encoding="utf-8")
    status, out = run(capsys, env_for(consent_db), "--expect-fallback-tenants", f"@{expected}")
    assert status == check.EXIT_OK and "AIVO_ANTHROPIC_FALLBACK_TENANTS: matches" in out


def test_a_listed_tenant_with_no_learner_is_a_finding(consent_db, capsys):
    status, out = run(capsys, env_for(consent_db, AIVO_TEST_BRIDGE_TENANTS="tenant-a,tenant-typo"))
    assert status == check.EXIT_FINDINGS
    assert "tenant tenant-typo is listed but has no learner in the consent database" in out


def test_an_enabled_path_with_an_empty_list_is_a_finding(consent_db, capsys):
    status, out = run(capsys, env_for(consent_db, AIVO_ANTHROPIC_FALLBACK_TENANTS=""))
    assert status == check.EXIT_FINDINGS
    assert "AIVO_ANTHROPIC_FALLBACK_TENANTS is empty while its path is enabled" in out


def test_a_cut_over_tenant_is_not_checked_for_consent(consent_db, capsys):
    status, out = run(
        capsys,
        env_for(
            consent_db,
            AIVO_ANTHROPIC_FALLBACK_TENANTS="tenant-a,tenant-b",
            AIVO_ANTHROPIC_FALLBACK_CUTOVER_TENANTS="tenant-b",
        ),
    )
    assert status == check.EXIT_OK, out
    assert "tenant-b  3" not in out
    assert "listed but cut over to owned serving" in out


def test_the_staging_wildcard_covers_every_tenant_that_has_learners(consent_db, capsys):
    status, out = run(
        capsys,
        env_for(consent_db, AIVO_TEST_BRIDGE_TENANTS="*"),
        "--expect-bridge-tenants",
        "*",
    )
    assert status == check.EXIT_FINDINGS
    assert "tenant-a  2  2  0" in out and "tenant-b  3  1  2" in out and "tenant-c  1  1  0" in out
    assert "in production" not in out


def test_the_wildcard_in_production_is_a_finding(consent_db, capsys):
    status, out = run(
        capsys,
        env_for(
            consent_db,
            NODE_ENV="production",
            AIVO_TEST_BRIDGE_TENANTS="*",
            AIVO_HOSTED_VENDORS_PRODUCTION_UNTIL="2999-01-01",
        ),
        environment="production",
    )
    assert status == check.EXIT_FINDINGS
    assert "contains '*' in production" in out
    # 2999 is far outside the 14-day limit, so the window is not open either.
    assert "ai-svc refuses to boot with these settings" in out


def test_the_named_environment_must_match_the_process(consent_db, capsys):
    status, out = run(capsys, env_for(consent_db), environment="production")
    assert status == check.EXIT_COULD_NOT_CHECK
    assert "does not match this process" in out and "result: COULD NOT CHECK" in out


def test_no_consent_database_is_could_not_check_not_ok(capsys):
    status, out = run(capsys, env_for(""))
    assert status == check.EXIT_COULD_NOT_CHECK
    assert "consent coverage was not read" in out


def test_an_unreadable_database_reports_only_the_error_type(tmp_path, capsys):
    url = f"sqlite:///{tmp_path}/missing-dir/none.db"
    status, out = run(capsys, env_for(url))
    assert status == check.EXIT_COULD_NOT_CHECK
    assert "could not be read (" in out and "missing-dir" not in out


def test_a_configuration_ai_svc_rejects_is_a_finding_without_the_key(consent_db, capsys):
    status, out = run(capsys, env_for(consent_db, AIVO_ANTHROPIC_FALLBACK_MODEL="openai/example"))
    assert status == check.EXIT_FINDINGS
    assert "ai-svc rejects this configuration" in out and SECRET not in out


def test_a_replaced_timeout_knob_is_reported(consent_db, capsys):
    status, out = run(
        capsys, env_for(consent_db, AIVO_ANTHROPIC_FALLBACK_OWNED_TIMEOUT_SECONDS="5")
    )
    assert status == check.EXIT_FINDINGS
    assert "was replaced by AIVO_OWNED_FIRST_TIMEOUT_SECONDS" in out


def test_both_paths_disabled_needs_no_database(capsys):
    status, out = run(
        capsys,
        env_for("", AIVO_ANTHROPIC_FALLBACK_ENABLED="false", AIVO_TEST_BRIDGE_ENABLED="false"),
    )
    assert status == check.EXIT_OK
    assert out.count("path disabled") == 2 and "(no tenant to check)" in out


def test_json_output_carries_the_same_counts_and_no_learner_data(consent_db, capsys):
    status, out = run(
        capsys,
        env_for(consent_db, AIVO_ANTHROPIC_FALLBACK_TENANTS="tenant-a,tenant-b"),
        "--json",
    )
    body = json.loads(out)
    assert status == check.EXIT_FINDINGS and body["exit_status"] == check.EXIT_FINDINGS
    rows = {row["tenant_id"]: row for row in body["coverage"]}
    assert rows["tenant-b"]["learners"] == 3 and rows["tenant-b"]["without_consent"] == 2
    assert "learner-" not in out and SECRET not in out


def test_a_consent_for_a_learner_missing_from_the_directory_is_a_finding():
    coverage = check.tally(
        [("tenant-a", "learner-a1")],
        [
            ("tenant-a", "learner-a1", "third_party_ai"),
            ("tenant-a", "learner-gone", "third_party_ai"),
        ],
    )
    assert coverage["tenant-a"] == check.TenantCoverage(
        "tenant-a", learners=1, with_consent=1, consent_without_directory_row=1
    )
