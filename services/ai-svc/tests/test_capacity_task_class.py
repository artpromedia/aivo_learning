"""SG-3 — shared-capacity work is classified by TASK, never by pool or
role alone: reasoner homework and verification stay interactive, the
generation pipelines take the background budget, and the routed turn sets
and disposes the class request-locally."""

from __future__ import annotations

import asyncio
import base64
import json
import os
import sys
import tempfile
from pathlib import Path
from unittest.mock import patch

if str(Path(__file__).resolve().parent) not in sys.path:
    sys.path.insert(0, str(Path(__file__).resolve().parent))

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa

from ai_svc.routing.taxonomy import (
    BACKGROUND_CAPACITY_TASKS,
    MANDATORY_ADVANCED_TASKS,
    TASK_TYPES,
    capacity_class_for_task,
)
from ai_svc.services.capacity_context import (
    TASK_CAPACITY_CLASS,
    VERIFIED_CAPACITY_CLASS,
    VERIFIED_CAPACITY_TENANT,
    capacity_headers,
)


def test_every_task_type_has_a_class_and_unknown_tasks_have_none():
    for task in TASK_TYPES:
        assert capacity_class_for_task(task) in ("interactive", "background"), task
    assert capacity_class_for_task("made-up-task") is None
    assert capacity_class_for_task(None) is None


def test_reasoner_tasks_are_not_automatically_background():
    # The advanced pool's human-facing work is interactive even though it
    # runs on the reasoner; only the pipelines are background.
    for task in ("visual_homework", "complex_stem", "verification", "document_understanding"):
        assert task in MANDATORY_ADVANCED_TASKS or task in TASK_TYPES
        assert capacity_class_for_task(task) == "interactive", task
    for task in BACKGROUND_CAPACITY_TASKS:
        assert capacity_class_for_task(task) == "background", task
    # Mandatory-advanced and interactive overlap: being reasoner-only never
    # implied background, and background never weakens the no-downgrade rule.
    assert MANDATORY_ADVANCED_TASKS - BACKGROUND_CAPACITY_TASKS


def test_run_routed_sets_the_task_class_around_plane_calls_and_disposes_it():
    from test_dual_model_orchestrator import TUTOR_OK, FakePlane, decision, plane_result, run

    from ai_svc.routing.orchestrator import RoutingContext
    from ai_svc.routing.taxonomy import RoutingSignals

    observed: list[str | None] = []

    class RecordingPlane(FakePlane):
        async def __call__(self, model, payload, tenant_id=None):
            observed.append(TASK_CAPACITY_CLASS.get())
            return await super().__call__(model, payload, tenant_id=tenant_id)

    plane = RecordingPlane({"aivo-tutor": [plane_result("aivo-tutor", TUTOR_OK)]})
    ctx = RoutingContext(signals=RoutingSignals(task_type="tutor_conversation", tutor_key="nova"))
    d = decision(task_type="tutor_conversation", tutor_key="nova", subject="math", grade_band="3-5")
    out = asyncio.run(run(ctx, d, plane))
    assert out.status == "served"
    assert observed == ["interactive"]
    assert TASK_CAPACITY_CLASS.get() is None  # disposed with the turn


def test_capacity_headers_prefer_the_task_class_over_the_role_default():
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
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
            + base64.urlsafe_b64encode(json.dumps({"sub": "verified-ai-service"}).encode())
            .decode()
            .rstrip("=")
            + ".x"
        )
        headers = {"authorization": "Bearer " + parent}

        def signed_class(task_class: str | None, role_class: str) -> str:
            tenant_token = VERIFIED_CAPACITY_TENANT.set("verified-tenant")
            role_token = VERIFIED_CAPACITY_CLASS.set(role_class)
            task_token = TASK_CAPACITY_CLASS.set(task_class)
            try:
                with patch.dict(os.environ, env):
                    signed = capacity_headers(
                        "model", {"prompt": "synthetic"}, "verified-tenant", headers
                    )["x-aivo-capacity-context"]
            finally:
                TASK_CAPACITY_CLASS.reset(task_token)
                VERIFIED_CAPACITY_CLASS.reset(role_token)
                VERIFIED_CAPACITY_TENANT.reset(tenant_token)
            claims = signed.split(".")[1]
            return json.loads(base64.urlsafe_b64decode(claims + "==="))["workloadClass"]

        # A learner's (interactive role) generation pipeline is background...
        assert signed_class("background", "interactive") == "background"
        # ...a staff member's (background role) homework review is interactive...
        assert signed_class("interactive", "background") == "interactive"
        # ...and with no task knowledge the verified role default stands.
        assert signed_class(None, "background") == "background"
        assert signed_class(None, "interactive") == "interactive"
