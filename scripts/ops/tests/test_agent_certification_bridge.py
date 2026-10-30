import base64
import contextlib
import importlib.util
import io
import json
import time
import unittest
from pathlib import Path
from unittest.mock import patch

spec = importlib.util.spec_from_file_location(
    "agent_certification_bridge", Path(__file__).parents[1] / "agent-certification-bridge.py"
)
bridge = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bridge)


def assertion(**overrides):
    claims = {
        "sub": "system:serviceaccount:aivo-staging:agent-certification",
        "aud": ["model-serving:invoke", "model-serving:internal-eval"],
        "exp": int(time.time()) + 3600,
        **overrides,
    }
    return (
        "header."
        + base64.urlsafe_b64encode(json.dumps(claims).encode()).decode().rstrip("=")
        + ".signature"
    )


class BridgeTests(unittest.TestCase):
    def backend(self, token=None, service_token="s" * 64):
        calls = []

        def kubectl(*args):
            calls.append(args)
            if args[:2] == ("get", "service"):
                return json.dumps({"spec": {"clusterIP": "10.43.1.2", "ports": [{"port": 3000}]}})
            if args[:2] == ("create", "token"):
                return token or assertion()
            if args[:2] == ("get", "secret"):
                return json.dumps(
                    {
                        "data": {
                            "INTERNAL_SERVICE_TOKEN": base64.b64encode(
                                service_token.encode()
                            ).decode()
                        }
                    }
                )
            raise AssertionError("unexpected backend command")

        self.addCleanup(patch.stopall)
        patch.object(bridge, "kubectl", side_effect=kubectl).start()
        return calls

    def test_only_staging_invoke_and_synthetic_internal_eval_identity(self):
        calls = self.backend()
        result = bridge.issue_credentials()
        self.assertEqual(result["namespace"], "aivo-staging")
        self.assertEqual(result["modelTarget"], "127.0.0.1:39080")
        self.assertEqual(result["responsibleAiTarget"], "127.0.0.1:39081")
        self.assertIn(
            (
                "create",
                "token",
                "agent-certification",
                "--audience=model-serving:invoke",
                "--audience=model-serving:internal-eval",
                "--duration=3600s",
            ),
            calls,
        )
        self.assertIn(("get", "secret", "aivo-common-env", "-o", "json"), calls)

    def test_wrong_or_unbounded_identity_is_rejected(self):
        for claims in [
            {"sub": "system:serviceaccount:aivo-prod:ai-svc"},
            {"aud": ["model-serving:promote"]},
            {"aud": ["model-serving:invoke"]},
            {"aud": ["model-serving:invoke", "model-serving:internal-eval", "other-service"]},
            {"aud": ["model-serving:invoke", "model-serving:invoke"]},
            {"exp": int(time.time()) - 1},
            {"exp": int(time.time()) + 7200},
        ]:
            with self.subTest(claims=claims):
                self.backend(assertion(**claims))
                with self.assertRaises(bridge.BridgeError):
                    bridge.issue_credentials()

    def test_bad_guardrail_credential_is_rejected(self):
        for token in ("", "short", "s" * 32 + "\nextra"):
            with self.subTest(token_length=len(token)):
                self.backend(service_token=token)
                with self.assertRaises(bridge.BridgeError):
                    bridge.issue_credentials()

    def test_error_does_not_expose_credentials(self):
        stderr, stdout = io.StringIO(), io.StringIO()
        with (
            patch.object(bridge.sys, "argv", ["bridge"]),
            patch.object(bridge, "issue_credentials", side_effect=ValueError("secret-value")),
            contextlib.redirect_stderr(stderr),
            contextlib.redirect_stdout(stdout),
        ):
            self.assertEqual(bridge.main(), 1)
        self.assertEqual(stdout.getvalue(), "")
        self.assertNotIn("secret-value", stderr.getvalue())
        self.assertIn("BRIDGE-ERROR", stderr.getvalue())

    def test_caller_cannot_select_an_environment_or_command(self):
        stderr = io.StringIO()
        with (
            patch.object(bridge.sys, "argv", ["bridge", "production"]),
            contextlib.redirect_stderr(stderr),
        ):
            self.assertEqual(bridge.main(), 1)
        self.assertIn("arguments are not accepted", stderr.getvalue())


if __name__ == "__main__":
    unittest.main()
