"""Unit tests for the pure pieces of clerk_verify_instance.py.

Plain unittest (no third-party deps) so the seed workflow can run them with
`python3 -m unittest discover -s scripts/ops/tests` before touching Vault.
Network-touching paths are exercised only through their pure helpers.
"""
from __future__ import annotations

import base64
import importlib.util
import io
import json
import os
import pathlib
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from unittest import mock

MODULE_PATH = pathlib.Path(__file__).resolve().parents[1] / "clerk_verify_instance.py"
spec = importlib.util.spec_from_file_location("clerk_verify_instance", MODULE_PATH)
cvi = importlib.util.module_from_spec(spec)
assert spec.loader is not None
spec.loader.exec_module(cvi)


def pk_for(host: str, mode: str = "live") -> str:
    payload = base64.b64encode(f"{host}$".encode()).decode().rstrip("=")
    return f"pk_{mode}_{payload}"


ENV_DOC_FULL = {
    "user_settings": {
        "attributes": {
            "email_address": {"enabled": True, "used_for_first_factor": True, "verifications": ["email_code"]},
            "phone_number": {"enabled": True, "used_for_first_factor": True, "verifications": ["phone_code"]},
            "password": {"enabled": True},
            "passkey": {"enabled": True},
        },
        "social": {
            "oauth_google": {"enabled": True, "authenticatable": True},
            "oauth_apple": {"enabled": True, "authenticatable": True},
            "oauth_microsoft": {"enabled": False},
        },
    },
    "display_config": {"sign_in_url": "https://aivolearning.com/signin"},
}

ENV_DOC_NO_PHONE = {
    "user_settings": {
        "attributes": {
            "email_address": {"enabled": True, "used_for_first_factor": True, "verifications": ["email_code"]},
            "phone_number": {"enabled": False, "used_for_first_factor": False},
            "password": {"enabled": True},
        },
        "social": {},
    },
}


class FrontendHostTests(unittest.TestCase):
    def test_derives_and_strips_suffix(self):
        self.assertEqual(cvi.frontend_host(pk_for("clerk.aivolearning.com")), "clerk.aivolearning.com")
        self.assertEqual(
            cvi.frontend_host(pk_for("witty-osprey-12.clerk.accounts.dev", "test")),
            "witty-osprey-12.clerk.accounts.dev",
        )

    def test_malformed_key_exits_2(self):
        with self.assertRaises(SystemExit) as ctx, redirect_stdout(io.StringIO()):
            cvi.frontend_host("pk_live_!!!")
        self.assertEqual(ctx.exception.code, 2)


class MethodVerdictTests(unittest.TestCase):
    def test_full_instance_certifies_everything_but_disabled_microsoft(self):
        verdicts = cvi.method_verdicts(ENV_DOC_FULL)
        self.assertEqual(verdicts["email_code"], "ok")
        self.assertEqual(verdicts["phone_code"], "ok")
        self.assertEqual(verdicts["password"], "ok")
        self.assertEqual(verdicts["passkey"], "ok")
        self.assertEqual(verdicts["google"], "ok")
        self.assertEqual(verdicts["apple"], "ok")
        self.assertEqual(verdicts["microsoft"], "failed")
        self.assertEqual(verdicts["enterprise_sso"], "ok")

    def test_no_phone_factor_fails_phone_and_absent_socials(self):
        verdicts = cvi.method_verdicts(ENV_DOC_NO_PHONE)
        self.assertEqual(verdicts["phone_code"], "failed")
        # Absent connections are NOT certified — never rendered.
        self.assertEqual(verdicts["google"], "failed")
        self.assertEqual(verdicts["apple"], "failed")

    def test_legacy_sms_code_verification_name_also_certifies(self):
        doc = json.loads(json.dumps(ENV_DOC_FULL))
        doc["user_settings"]["attributes"]["phone_number"]["verifications"] = ["sms_code"]
        self.assertEqual(cvi.method_verdicts(doc)["phone_code"], "ok")

    def test_unreadable_shapes_yield_unknown_not_ok(self):
        verdicts = cvi.method_verdicts({})
        self.assertEqual(verdicts["email_code"], "unknown")
        self.assertNotEqual(verdicts["passkey"], "ok")


class FlagCrossCheckTests(unittest.TestCase):
    def _run(self, env_doc, env, out=None):
        with mock.patch.object(cvi, "fetch_environment", return_value=env_doc), \
             mock.patch.dict(os.environ, env, clear=False), \
             redirect_stdout(io.StringIO()) as captured:
            cvi.run_capability_checks("clerk.staging.aivolearning.com", out)
        return captured.getvalue()

    def test_sms_flag_on_without_phone_factor_fails_the_run(self):
        with self.assertRaises(SystemExit) as ctx:
            self._run(ENV_DOC_NO_PHONE, {"CLERK_SMS_ENABLED": "true", "CLERK_SOCIAL_ENABLED": "false"})
        self.assertEqual(ctx.exception.code, 1)

    def test_sms_flag_off_passes_with_failed_phone(self):
        output = self._run(ENV_DOC_NO_PHONE, {"CLERK_SMS_ENABLED": "false", "CLERK_SOCIAL_ENABLED": "false"})
        self.assertIn("phone_code: failed", output)

    def test_manifest_written_with_verdicts_and_no_secrets(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = os.path.join(tmp, "caps.json")
            output = self._run(
                ENV_DOC_FULL,
                {"CLERK_SMS_ENABLED": "true", "CLERK_SOCIAL_ENABLED": "true",
                 "AIVO_SECRET_CLERK_SECRET_KEY": "sk_live_supersecret"},
                out,
            )
            manifest = json.load(open(out))
        self.assertEqual(manifest["schema"], 1)
        self.assertEqual(manifest["frontendApi"], "clerk.staging.aivolearning.com")
        self.assertEqual(manifest["methods"]["phone_code"], "ok")
        self.assertEqual(manifest["methods"]["microsoft"], "failed")
        self.assertTrue(manifest["generatedAt"].endswith("Z"))
        # Names/status only — never key material.
        self.assertNotIn("sk_live_supersecret", output)
        self.assertNotIn("sk_live_supersecret", json.dumps(manifest))

    def test_all_providers_broken_with_social_on_fails(self):
        doc = json.loads(json.dumps(ENV_DOC_FULL))
        doc["user_settings"]["social"] = {}
        with self.assertRaises(SystemExit) as ctx:
            self._run(doc, {"CLERK_SMS_ENABLED": "true", "CLERK_SOCIAL_ENABLED": "true"})
        self.assertEqual(ctx.exception.code, 1)

    def test_required_method_failure_blocks(self):
        doc = json.loads(json.dumps(ENV_DOC_FULL))
        doc["user_settings"]["attributes"]["password"] = {"enabled": False}
        with self.assertRaises(SystemExit) as ctx:
            self._run(doc, {"CLERK_SMS_ENABLED": "false", "CLERK_SOCIAL_ENABLED": "false"})
        self.assertEqual(ctx.exception.code, 1)


class CspCompatibilityTests(unittest.TestCase):
    def test_static_and_dev_hosts_pass(self):
        with redirect_stdout(io.StringIO()):
            cvi.check_csp_compatibility("clerk.aivolearning.com")
            cvi.check_csp_compatibility("clerk.staging.aivolearning.com")
            cvi.check_csp_compatibility("witty-osprey-12.clerk.accounts.dev")

    def test_derivable_novel_host_passes_with_note(self):
        with redirect_stdout(io.StringIO()) as captured:
            cvi.check_csp_compatibility("clerk.eu.aivolearning.com")
        self.assertIn("publishable-key derivation", captured.getvalue())

    def test_underivable_host_fails(self):
        with self.assertRaises(SystemExit) as ctx, redirect_stdout(io.StringIO()):
            cvi.check_csp_compatibility("Bad Host!")
        self.assertEqual(ctx.exception.code, 1)


if __name__ == "__main__":
    unittest.main()
