"""Exercise staging test-bridge seeding with a local fake Vault KV v2 store."""

from __future__ import annotations

import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "vault-seed-paths.sh"
AI_PATH = "aivo-staging/ai"
BRIDGE_PATH = "aivo-staging/test-bridge"
TENANTS = "AIVO_TEST_BRIDGE_TENANTS"
CUTOVER = "AIVO_TEST_BRIDGE_CUTOVER_TENANTS"
SIGNING_KEY = "AIVO_REDTEAM_VERDICT_SECRET"
GENERATED_HEX = bytes(range(32)).hex()

FAKE_VAULT = r"""
import json
import os
import sys
from pathlib import Path

args = sys.argv[1:]
with Path(os.environ["FAKE_VAULT_CALLS"]).open("a") as log:
    print(json.dumps(args), file=log)
store_path = Path(os.environ["FAKE_VAULT_STORE"])
store = json.loads(store_path.read_text())
if args[:4] == ["kv", "get", "-mount=secret", "-format=json"] and len(args) == 5:
    path = args[4]
    if path == os.environ.get("FAKE_VAULT_READ_DENIED"):
        print("Error reading data: permission denied", file=sys.stderr)
        sys.exit(2)
    if path not in store:
        print(f"No value found at secret/data/{path}", file=sys.stderr)
        sys.exit(2)
    print(json.dumps({"data": {"data": store[path], "metadata": {"version": 1}}}))
elif args == ["kv", "put", "-mount=secret", "-cas=0", "aivo-staging/test-bridge", "-"]:
    path = args[4]
    racing_doc = os.environ.get("FAKE_VAULT_RACING_DOCUMENT")
    if racing_doc:
        store[path] = json.loads(racing_doc)
        store_path.write_text(json.dumps(store))
    if path in store:
        print("check-and-set parameter did not match the current version", file=sys.stderr)
        sys.exit(2)
    store[path] = json.load(sys.stdin)
    store_path.write_text(json.dumps(store))
else:
    print("Unexpected fake Vault invocation", file=sys.stderr)
    sys.exit(3)
"""

FAKE_OPENSSL = r"""
import json
import os
import sys
from pathlib import Path

args = sys.argv[1:]
with Path(os.environ["FAKE_OPENSSL_CALLS"]).open("a") as log:
    print(json.dumps(args), file=log)
if args == ["rand", "-hex", "32"]:
    print(bytes(range(32)).hex())
else:
    print("Unexpected fake OpenSSL invocation", file=sys.stderr)
    sys.exit(3)
"""


class TestBridgeSeedTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory(prefix="vault-seed-test-bridge-")
        self.addCleanup(directory.cleanup)
        fixture = Path(directory.name)
        self.store = fixture / "store.json"
        self.vault_calls = fixture / "vault-calls.jsonl"
        self.openssl_calls = fixture / "openssl-calls.jsonl"
        for name, script in (("vault", FAKE_VAULT), ("openssl", FAKE_OPENSSL)):
            fake = fixture / name
            fake.write_text(f"#!{sys.executable}\n" + script, encoding="utf-8")
            fake.chmod(0o700)
        self.env = {
            "PATH": f"{fixture}{os.pathsep}{os.environ['PATH']}",
            "LC_ALL": "C",
            "VAULT_ADDR": "http://vault.invalid",
            "VAULT_TOKEN": "synthetic-vault-token",
            "FAKE_VAULT_STORE": str(self.store),
            "FAKE_VAULT_CALLS": str(self.vault_calls),
            "FAKE_OPENSSL_CALLS": str(self.openssl_calls),
        }

    def run_seed(self, docs, *args, **overrides):
        self.store.write_text(json.dumps(docs), encoding="utf-8")
        for log in (self.vault_calls, self.openssl_calls):
            log.write_text("", encoding="utf-8")
        return subprocess.run(
            ["bash", str(SCRIPT), *args],
            env=self.env | overrides,
            capture_output=True,
            text=True,
            check=False,
        )

    def requests(self):
        return [json.loads(line) for line in self.vault_calls.read_text().splitlines()]

    def writes(self):
        return [request for request in self.requests() if request[:2] != ["kv", "get"]]

    def assert_no_writes(self, docs):
        self.assertEqual(self.writes(), [])
        self.assertEqual(self.openssl_calls.read_text(), "")
        self.assertEqual(json.loads(self.store.read_text()), docs)

    def test_copies_approved_scope_and_generates_one_secret_in_one_cas_write(self):
        source = {
            TENANTS: "staged-synthetic-alpha,staged-synthetic-beta",
            CUTOVER: "staged-synthetic-beta",
            "ANTHROPIC_API_KEY": "fictional-source-provider-key",
        }
        result = self.run_seed({AI_PATH: source}, "staging", "--test-bridge-only")
        self.assertEqual(result.returncode, 0, result.stderr)
        writes = self.writes()
        self.assertEqual(writes, [["kv", "put", "-mount=secret", "-cas=0", BRIDGE_PATH, "-"]])
        store = json.loads(self.store.read_text())
        self.assertEqual(store[AI_PATH], source)
        created = store[BRIDGE_PATH]
        self.assertEqual(created[SIGNING_KEY], GENERATED_HEX)
        self.assertEqual(set(created), {TENANTS, CUTOVER, SIGNING_KEY})
        self.assertEqual(created[TENANTS], source[TENANTS])
        self.assertEqual(created[CUTOVER], source[CUTOVER])
        self.assertEqual(len(self.openssl_calls.read_text().splitlines()), 1)
        for value in [*source.values(), created[SIGNING_KEY], self.env["VAULT_TOKEN"]]:
            self.assertNotIn(value, result.stdout + result.stderr)
            self.assertNotIn(value, self.vault_calls.read_text())

    def test_creates_without_optional_cutover(self):
        approved = {TENANTS: "staged-synthetic-alpha"}
        result = self.run_seed({AI_PATH: approved}, "staging", "--test-bridge-only")
        self.assertEqual(result.returncode, 0, result.stderr)
        created = json.loads(self.store.read_text())[BRIDGE_PATH]
        self.assertEqual(created, approved | {SIGNING_KEY: GENERATED_HEX})

    def test_missing_destination_check_leaves_the_store_untouched(self):
        docs = {AI_PATH: {TENANTS: "staged-synthetic-alpha"}}
        result = self.run_seed(docs, "staging", "--test-bridge-only", "--check")
        self.assertNotEqual(result.returncode, 0)
        self.assertTrue(any(call[-1] == BRIDGE_PATH for call in self.requests()))
        self.assert_no_writes(docs)

    def test_existing_valid_or_incomplete_documents_never_get_overwritten(self):
        valid_verdict = "f6" * 32
        for extra_args in ((), ("--check",)):
            for verdict in (valid_verdict, None, "REPLACE_ME"):
                with self.subTest(extra_args=extra_args, valid=verdict == valid_verdict):
                    existing = {TENANTS: "staged-synthetic-alpha"}
                    if verdict is not None:
                        existing[SIGNING_KEY] = verdict
                    docs = {AI_PATH: {TENANTS: "staged-synthetic-alpha"}, BRIDGE_PATH: existing}
                    result = self.run_seed(docs, "staging", "--test-bridge-only", *extra_args)
                    if verdict == valid_verdict:
                        self.assertEqual(result.returncode, 0, result.stderr)
                        self.assertNotIn(verdict, result.stdout + result.stderr)
                    else:
                        self.assertNotEqual(result.returncode, 0)
                    self.assert_no_writes(docs)

    def test_requires_nonempty_active_scope_from_staging_ai(self):
        for source in (
            None,
            {},
            {TENANTS: ""},
            {TENANTS: "REPLACE_ME"},
            {TENANTS: 17},
            {TENANTS: "x,y", CUTOVER: "x,y"},
        ):
            with self.subTest(source=source):
                docs = {} if source is None else {AI_PATH: source}
                result = self.run_seed(docs, "staging", "--test-bridge-only")
                self.assertNotEqual(result.returncode, 0)
                self.assert_no_writes(docs)

    def test_cas_refuses_to_overwrite_a_concurrent_create(self):
        approved = {TENANTS: "staged-synthetic-alpha"}
        concurrent = approved | {SIGNING_KEY: "f6" * 32}
        docs = {AI_PATH: approved}
        result = self.run_seed(
            docs,
            "staging",
            "--test-bridge-only",
            FAKE_VAULT_RACING_DOCUMENT=json.dumps(concurrent),
        )
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(
            self.writes(), [["kv", "put", "-mount=secret", "-cas=0", BRIDGE_PATH, "-"]]
        )
        self.assertEqual(json.loads(self.store.read_text()), docs | {BRIDGE_PATH: concurrent})
        self.assertNotIn(concurrent[SIGNING_KEY], result.stdout + result.stderr)

    def test_permission_denied_is_not_a_missing_document(self):
        docs = {AI_PATH: {TENANTS: "staged-synthetic-alpha"}}
        result = self.run_seed(
            docs, "staging", "--test-bridge-only", FAKE_VAULT_READ_DENIED=BRIDGE_PATH
        )
        self.assertNotEqual(result.returncode, 0)
        self.assert_no_writes(docs)

    def test_production_mode_refuses_before_touching_vault(self):
        for extra_args in ((), ("--check",)):
            with self.subTest(extra_args=extra_args):
                result = self.run_seed({}, "production", "--test-bridge-only", *extra_args)
                self.assertNotEqual(result.returncode, 0)
                self.assertEqual(self.requests(), [])
                self.assert_no_writes({})


if __name__ == "__main__":
    unittest.main()
