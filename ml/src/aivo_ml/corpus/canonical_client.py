"""Transport client for the model-serving-svc dataset-release registry (CC-28).

A transport-only module: it sends METADATA (seed plans, approvals, status
changes) to the governed API over HTTPS with the service credential and
persists nothing — exactly like the runner-protocol client. Corpus bytes
never pass through here. Without a URL and credential the store is
BLOCKED_REAL_ENV, never simulated.
"""

from __future__ import annotations

import json
import os
import urllib.error
import urllib.request
from collections.abc import Mapping, Sequence
from typing import Any
from urllib.parse import quote

MODEL_SERVING_URL_ENV = "AIVO_MODEL_SERVING_URL"
MODEL_SERVING_TOKEN_ENV = "AIVO_MODEL_SERVING_SERVICE_TOKEN"  # noqa: S105 — an env var NAME
MODEL_SERVING_ACTOR_ENV = "AIVO_RELEASE_ACTOR_ID"


class SeedRefused(RuntimeError):
    def __init__(self, issues: list[str]):
        super().__init__("seed refused: " + "; ".join(issues[:20]))
        self.issues = issues


class SeedConflict(SeedRefused):
    """The release id exists with a different seed digest."""


class RealEnvironmentUnavailable(RuntimeError):
    """The model-serving-svc API needs a URL and credential this run lacks."""


def _quote(release_id: str) -> str:
    return quote(release_id, safe="")


class ModelServingCanonicalStore:
    """The 0256 registry through model-serving-svc's dataset-release routes."""

    def __init__(self, base_url: str, token: str, actor: str, timeout: float = 30.0) -> None:
        if not base_url.strip() or not token.strip():
            raise RealEnvironmentUnavailable(
                f"model-serving-svc canonical store is BLOCKED_REAL_ENV here: set {MODEL_SERVING_URL_ENV} "
                f"and {MODEL_SERVING_TOKEN_ENV} (workload credential) on the operator workstation"
            )
        self.base_url = base_url.rstrip("/")
        self._token = token
        self.actor = actor
        self.timeout = timeout

    @classmethod
    def from_env(cls, env: Mapping[str, str] | None = None) -> ModelServingCanonicalStore:
        source = env if env is not None else dict(os.environ)
        return cls(
            source.get(MODEL_SERVING_URL_ENV, ""),
            source.get(MODEL_SERVING_TOKEN_ENV, ""),
            source.get(MODEL_SERVING_ACTOR_ENV, ""),
        )

    def describe(self) -> dict[str, Any]:
        return {"kind": "model-serving-svc", "authoritative": True}

    def _call(
        self, method: str, path: str, body: Mapping[str, Any] | None = None
    ) -> dict[str, Any]:
        url = f"{self.base_url}/api/model-serving{path}"
        if not url.startswith(("https://", "http://localhost", "http://127.0.0.1")):
            raise RealEnvironmentUnavailable("model-serving-svc must be reached over https")
        data = json.dumps(body).encode("utf-8") if body is not None else None
        request = urllib.request.Request(url, data=data, method=method)  # noqa: S310 — scheme checked above
        request.add_header("content-type", "application/json")
        request.add_header("x-service-token", self._token)
        try:
            with urllib.request.urlopen(request, timeout=self.timeout) as response:  # noqa: S310
                return json.loads(response.read().decode("utf-8") or "{}")
        except urllib.error.HTTPError as exc:
            detail = exc.read().decode("utf-8", errors="replace")
            if exc.code == 409:
                raise SeedConflict([f"http-409:{detail[:300]}"]) from None
            raise SeedRefused([f"http-{exc.code}:{detail[:300]}"]) from None

    def get_release(self, release_id: str) -> dict[str, Any] | None:
        try:
            return self._call("GET", f"/model-program/dataset-releases/{_quote(release_id)}").get(
                "release"
            )
        except SeedRefused as exc:
            if exc.issues and exc.issues[0].startswith("http-404"):
                return None
            raise

    def list_releases(self) -> list[dict[str, Any]]:
        return list(self._call("GET", "/model-program/dataset-releases").get("releases", []))

    def seed_release(self, plan: Mapping[str, Any], actor: str) -> dict[str, Any]:
        return self._call(
            "POST", "/internal/model-program/dataset-releases", {**plan, "actorId": actor}
        )

    def record_approval(
        self, release_id: str, approval: Mapping[str, Any], actor: str
    ) -> dict[str, Any]:
        return self._call(
            "POST",
            f"/internal/model-program/dataset-releases/{_quote(release_id)}/approvals",
            {"approval": dict(approval), "actorId": actor},
        )

    def activate(self, release_id: str, actor: str) -> dict[str, Any]:
        return self._call(
            "POST",
            f"/internal/model-program/dataset-releases/{_quote(release_id)}/activate",
            {"actorId": actor},
        )

    def rollback(self, release_id: str, actor: str, reason: str) -> dict[str, Any]:
        return self._call(
            "POST",
            f"/internal/model-program/dataset-releases/{_quote(release_id)}/rollback",
            {"actorId": actor, "reason": reason},
        )

    def tombstone_source(
        self, source_card_id: str, version: str, reason: str, actor: str
    ) -> dict[str, Any]:
        return self._call(
            "POST",
            "/internal/model-program/dataset-releases/tombstone-source",
            {
                "sourceCardId": source_card_id,
                "sourceCardVersion": version,
                "reason": reason,
                "actorId": actor,
            },
        )

    def propagate_deletion(
        self, affected: Sequence[Mapping[str, Any]], reason: str, actor: str
    ) -> dict[str, Any]:
        return self._call(
            "POST",
            "/internal/model-program/dataset-releases/deletions",
            {"affected": [dict(a) for a in affected], "reason": reason, "actorId": actor},
        )

    def bind_consumer(
        self, release_id: str, consumer_kind: str, consumer_ref: str, actor: str
    ) -> dict[str, Any]:
        return self._call(
            "POST",
            f"/internal/model-program/dataset-releases/{_quote(release_id)}/consumers",
            {"consumerKind": consumer_kind, "consumerRef": consumer_ref, "actorId": actor},
        )
