import os
import unittest
from unittest.mock import patch

import httpx
from fastapi import HTTPException

from ai_svc.services.capture_upload_policy import require_capture_upload


class CaptureUploadPolicyTests(unittest.IsolatedAsyncioTestCase):
    async def test_false_consent_missing_context_and_changed_language_do_not_authorize(
        self,
    ):
        base = {
            "tenant_id": "tenant",
            "authorization": "Bearer synthetic",
            "session_id": "session",
            "turn_id": "turn",
            "generation": "capture-A",
            "locale": "ar",
        }
        for allowed, language, status in [(False, "ar", 403), (True, "en", 409)]:
            async with httpx.AsyncClient(
                transport=httpx.MockTransport(
                    lambda _, allowed=allowed, language=language: httpx.Response(
                        200,
                        json={
                            "version": "speech-capture/v1",
                            "allowed": allowed,
                            "tenantId": "tenant",
                            "sessionId": "session",
                            "turnId": "turn",
                            "responseLanguage": language,
                        },
                    )
                )
            ) as client:
                with patch.dict(
                    os.environ, {"FAMILY_SVC_URL": "https://controlled.test"}
                ):
                    with self.assertRaises(HTTPException) as error:
                        await require_capture_upload(**base, client=client)
                    self.assertEqual(error.exception.status_code, status)
        with self.assertRaises(HTTPException):
            await require_capture_upload(**{**base, "generation": None})

    async def test_current_authorized_turn_preserves_its_response_language(self):
        async with httpx.AsyncClient(
            transport=httpx.MockTransport(
                lambda _: httpx.Response(
                    200,
                    json={
                        "version": "speech-capture/v1",
                        "allowed": True,
                        "tenantId": "tenant",
                        "sessionId": "session",
                        "turnId": "turn",
                        "responseLanguage": "ar",
                    },
                )
            )
        ) as client:
            with patch.dict(os.environ, {"FAMILY_SVC_URL": "https://controlled.test"}):
                policy = await require_capture_upload(
                    tenant_id="tenant",
                    authorization="Bearer synthetic",
                    session_id="session",
                    turn_id="turn",
                    generation="A",
                    locale="ar-SA",
                    client=client,
                )
                self.assertEqual(policy["responseLanguage"], "ar")
