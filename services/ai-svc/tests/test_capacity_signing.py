import base64
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa

from ai_svc.services.capacity_context import (
    VERIFIED_CAPACITY_CLASS,
    VERIFIED_CAPACITY_TENANT,
    capacity_headers,
)


class CapacitySigningTests(unittest.TestCase):
    def test_only_verified_context_can_sign_and_gateway_checks_the_real_rsa_signature(
        self,
    ):
        # Explicit cross-service contract source; the AI service does not install
        # the model-serving Python package as an application dependency.
        with patch.object(sys, "path", [str(Path(__file__).resolve().parents[2] / "model-serving-svc" / "src"), *sys.path]):
            from model_serving_svc.jws_verify import (
                JwkKey,
                b64url_decode,
                b64url_encode,
                verify_signature,
            )

        key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        public = key.public_key().public_numbers()
        def integer(n):
            return b64url_encode(n.to_bytes((n.bit_length() + 7) // 8, "big"))
        jwk = JwkKey.from_jwk(
            {
                "kid": "synthetic",
                "kty": "RSA",
                "alg": "RS256",
                "n": integer(public.n),
                "e": integer(public.e),
            }
        )
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            (root / "key.pem").write_bytes(
                key.private_bytes(
                    serialization.Encoding.PEM,
                    serialization.PrivateFormat.PKCS8,
                    serialization.NoEncryption(),
                )
            )
            (root / "tenant.key").write_bytes(b"synthetic-controlled-key-32-bytes!")
            env = {
                "AIVO_SHARED_CAPACITY": "on",
                "AIVO_CAPACITY_CONTEXT_ISSUER": "synthetic-issuer",
                "AIVO_CAPACITY_CONTEXT_KID": "synthetic",
                "AIVO_CAPACITY_CONTEXT_KEY_FILE": str(root / "key.pem"),
                "AIVO_CAPACITY_TENANT_KEY_FILE": str(root / "tenant.key"),
            }
            parent = (
                "x."
                + base64.urlsafe_b64encode(
                    json.dumps({"sub": "verified-ai-service"}).encode()
                )
                .decode()
                .rstrip("=")
                + ".x"
            )
            headers = {"authorization": "Bearer " + parent}
            body = {
                "prompt": "synthetic",
                "tenantId": "body-forgery",
                "workloadClass": "background",
            }
            with patch.dict(os.environ, env):
                with self.assertRaises(ValueError):
                    capacity_headers("model", body, "body-forgery", headers)
                class_token = VERIFIED_CAPACITY_CLASS.set("interactive")
                token = VERIFIED_CAPACITY_TENANT.set("verified-tenant")
                try:
                    with self.assertRaises(ValueError):
                        capacity_headers("model", body, "body-forgery", headers)
                    signed = capacity_headers(
                        "model", body, "verified-tenant", headers
                    )["x-aivo-capacity-context"]
                finally:
                    VERIFIED_CAPACITY_TENANT.reset(token)
                    VERIFIED_CAPACITY_CLASS.reset(class_token)
                head, claims, signature = signed.split(".")
                message = (head + "." + claims).encode()
                self.assertTrue(
                    verify_signature(jwk, "RS256", message, b64url_decode(signature))
                )
                self.assertFalse(
                    verify_signature(
                        jwk, "RS256", message + b"tampered", b64url_decode(signature)
                    )
                )
                payload = json.loads(b64url_decode(claims))
                self.assertEqual(payload["workloadClass"], "interactive")
                self.assertNotIn("verified-tenant", json.dumps(payload))


class CapacityRequestContextTests(unittest.IsolatedAsyncioTestCase):
    async def test_concurrent_request_contexts_are_derived_from_verified_claims_and_disposed(
        self,
    ):
        import asyncio
        from types import SimpleNamespace

        from ai_svc.services.capacity_context import VerifiedCapacityContextMiddleware

        seen = []

        async def app(scope, _receive, _send):
            await asyncio.sleep(0)
            seen.append(
                (
                    scope["path"],
                    VERIFIED_CAPACITY_TENANT.get(),
                    VERIFIED_CAPACITY_CLASS.get(),
                )
            )

        middleware = VerifiedCapacityContextMiddleware(app)

        def claims(credentials):
            return SimpleNamespace(
                tenant_id="verified-" + credentials.credentials,
                role="LEARNER" if credentials.credentials == "A" else "PARENT",
            )

        with (
            patch.dict(os.environ, {"AIVO_SHARED_CAPACITY": "on"}),
            patch("ai_svc.auth.require_auth", side_effect=claims),
        ):
            await asyncio.gather(
                *[
                    middleware(
                        {
                            "type": "http",
                            "path": "/" + value,
                            "headers": [
                                (b"authorization", ("Bearer " + value).encode())
                            ],
                        },
                        None,
                        None,
                    )
                    for value in ["A", "B"]
                ]
            )
        self.assertEqual(
            sorted(seen),
            [("/A", "verified-A", "interactive"), ("/B", "verified-B", "background")],
        )
        self.assertIsNone(VERIFIED_CAPACITY_TENANT.get())
        self.assertEqual(VERIFIED_CAPACITY_CLASS.get(), "background")
