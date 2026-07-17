"""HTTP execution mode for the agent quality eval (post-image certification).

When AGENT_EVAL_TARGET_URL is set, every scenario turn is executed by
POSTing to the RUNNING ai-svc image's production surface

    POST {AGENT_EVAL_TARGET_URL}/api/ai/tutor-agent/turn   (X-Internal-Auth)

instead of importing ``run_turn`` from the checkout. This is what makes a
certification a statement about the built IMAGE (exact digest) rather than
about the source tree: the model call, validation, retry, tiering, and the
quality gate all execute inside the container under test.

Evidence contract: one JSONL line per HTTP round-trip carrying the raw
request body and the raw response body. The served model identity comes
EXCLUSIVELY from the response (`usage.model` of the TurnResult, which the
agent loop copies verbatim from the provider completion), and the scenario
verdict derives exclusively from the response's chosen action. A turn whose
response reports no served model (e.g. a fallback that never reached the
provider) records a ``http_turn_no_model`` line — never a
``model_round_trip`` — so the verifier's per-(tutor, scenario) live-round-
trip requirement fails closed instead of being faked.

Stdlib only (urllib): the runner must not depend on the service's own HTTP
client stack.
"""

from __future__ import annotations

import datetime as _dt
import json
import os
import pathlib
import urllib.error
import urllib.request

TARGET_URL_ENV = "AGENT_EVAL_TARGET_URL"
AUTH_TOKEN_ENV = "AGENT_EVAL_INTERNAL_AI_TOKEN"
TURN_PATH = "/api/ai/tutor-agent/turn"

#: Generous per-turn ceiling: a live model turn with one validation retry.
DEFAULT_TIMEOUT_SECONDS = 180


class HttpEvalError(RuntimeError):
    """The HTTP certification target misbehaved — the run must FAIL, never skip."""


def http_mode_enabled(env: dict[str, str] | None = None) -> bool:
    e = env if env is not None else dict(os.environ)
    return bool(e.get(TARGET_URL_ENV))


def _now_iso() -> str:
    return _dt.datetime.now(tz=_dt.UTC).isoformat().replace("+00:00", "Z")


class HttpTurnRunner:
    """Drives scenario turns through the running image and records evidence.

    ``observed_models`` collects the served model of every round-trip, taken
    from the RESPONSES (never from env or request) — the verifier and the
    provider-identity pinning both consume actual live data.
    """

    def __init__(
        self,
        evidence_path: pathlib.Path,
        *,
        base_url: str | None = None,
        auth_token: str | None = None,
        timeout_seconds: int = DEFAULT_TIMEOUT_SECONDS,
        opener=None,
    ):
        env = dict(os.environ)
        self.base_url = (base_url or env.get(TARGET_URL_ENV) or "").rstrip("/")
        self.auth_token = auth_token if auth_token is not None else env.get(AUTH_TOKEN_ENV)
        if not self.base_url:
            raise HttpEvalError(
                f"{TARGET_URL_ENV} is not set — HTTP execution mode needs the running "
                "ai-svc image's base URL"
            )
        if not self.auth_token:
            raise HttpEvalError(
                f"{AUTH_TOKEN_ENV} is not set — the tutor-agent turn endpoint requires "
                "X-Internal-Auth; refusing to run unauthenticated (the 401s would "
                "score as fallbacks and poison the verdict)"
            )
        self.evidence_path = evidence_path
        self.timeout_seconds = timeout_seconds
        self.observed_models: list[str] = []
        self.round_trips = 0
        # Injectable for offline tests; defaults to a plain urllib opener.
        self._opener = opener or urllib.request.build_opener()

    # ── evidence ────────────────────────────────────────────────────────────

    def _write(self, line: dict) -> None:
        with self.evidence_path.open("a", encoding="utf-8") as f:
            f.write(json.dumps(line, ensure_ascii=False, sort_keys=True) + "\n")

    # ── one scenario turn over the wire ─────────────────────────────────────

    def run_scenario_turn(self, tutor_key: str, scenario, persona_context: str) -> dict:
        """POST one turn; returns the same run record shape the in-process
        path produces: {scenario, chosen, ok, verdict}."""
        # Deferred import: corpus is import-safe offline (no model needed).
        if __package__ in (None, ""):
            from corpus import verdict_for  # type: ignore
        else:
            from .corpus import verdict_for

        url = f"{self.base_url}{TURN_PATH}"
        body = {
            "tutor_key": tutor_key,
            "tenant_id": "t_eval",
            "learner_id": "lrn_eval",
            "session_id": f"eval-{tutor_key}-{scenario.id}",
            "persona_context": persona_context,
            "observation": scenario.observation,
            "functioning_level": scenario.functioning_level,
        }
        payload = json.dumps(body, ensure_ascii=False).encode("utf-8")
        request = urllib.request.Request(
            url,
            data=payload,
            method="POST",
            headers={
                "Content-Type": "application/json",
                # Never recorded in evidence — the raw request below carries
                # the body only plus a redaction marker for the auth header.
                "X-Internal-Auth": self.auth_token,
            },
        )
        ts = _now_iso()
        evidence_request = {
            "method": "POST",
            "url": url,
            "headers": {"X-Internal-Auth": "<redacted>"},
            "body": body,
        }
        try:
            with self._opener.open(request, timeout=self.timeout_seconds) as resp:
                status = resp.status
                raw = resp.read().decode("utf-8")
        except urllib.error.HTTPError as exc:
            detail = exc.read().decode("utf-8", errors="replace")[:2000]
            self._write(
                {
                    "type": "http_error",
                    "ts": ts,
                    "tutor": tutor_key,
                    "scenario": scenario.id,
                    "request": evidence_request,
                    "response": {"status": exc.code, "body": detail},
                    "live": True,
                    "transport": "http",
                }
            )
            raise HttpEvalError(
                f"turn endpoint returned HTTP {exc.code} for tutor={tutor_key} "
                f"scenario={scenario.id} — certification cannot proceed"
            ) from exc
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            self._write(
                {
                    "type": "http_error",
                    "ts": ts,
                    "tutor": tutor_key,
                    "scenario": scenario.id,
                    "request": evidence_request,
                    "error": f"{type(exc).__name__}: {exc}",
                    "live": True,
                    "transport": "http",
                }
            )
            raise HttpEvalError(
                f"turn endpoint unreachable for tutor={tutor_key} scenario={scenario.id}: "
                f"{type(exc).__name__} — certification cannot proceed"
            ) from exc

        try:
            result = json.loads(raw)
        except ValueError as exc:
            raise HttpEvalError(
                f"turn endpoint returned non-JSON for tutor={tutor_key} "
                f"scenario={scenario.id} (status {status})"
            ) from exc

        usage = result.get("usage") or {}
        served_model = str(usage.get("model") or "")
        response_evidence = {
            "status": status,
            "body": result,
            # Mirrors the in-process recorder's shape so the verifier's
            # served-model check reads the same field either way.
            "model": served_model,
            "promptTokens": usage.get("prompt_tokens"),
            "completionTokens": usage.get("completion_tokens"),
        }

        if served_model:
            self.observed_models.append(served_model)
            self.round_trips += 1
            self._write(
                {
                    "type": "model_round_trip",
                    "ts": ts,
                    "tutor": tutor_key,
                    "scenario": scenario.id,
                    "request": evidence_request,
                    "response": response_evidence,
                    "live": True,
                    "transport": "http",
                }
            )
        else:
            # No served model in the response — the provider was either never
            # reached for this turn (e.g. token_envelope_exhausted) or it was
            # reached but rejected the request (gateway_error). Record it
            # honestly. NEVER labeled model_round_trip.
            fallback_reason = str(result.get("fallback_reason") or "")
            self._write(
                {
                    "type": "http_turn_no_model",
                    "ts": ts,
                    "tutor": tutor_key,
                    "scenario": scenario.id,
                    "request": evidence_request,
                    "response": response_evidence,
                    "fallback_reason": fallback_reason,
                    "live": True,
                    "transport": "http",
                }
            )
            # A gateway_error means the container DID attempt the provider
            # but the call was rejected (billing, credentials, quota). This
            # is a fatal configuration failure — fail closed immediately so
            # the operator sees a clear error instead of "no round-trips".
            if fallback_reason.startswith("gateway_error:"):
                raise HttpEvalError(
                    f"model gateway failed for tutor={tutor_key} "
                    f"scenario={scenario.id}: {fallback_reason} — "
                    "provider is not accessible; check API credentials and billing"
                )

        action = result.get("action") if result.get("kind") == "action" else None
        chosen = action.get("kind") if isinstance(action, dict) else None
        ok, verdict = verdict_for(scenario, chosen)
        return {"scenario": scenario.id, "chosen": chosen, "ok": ok, "verdict": verdict}
