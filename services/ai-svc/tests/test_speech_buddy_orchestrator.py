"""Golden-path + safety + privacy tests for DefaultOrchestrator.

Covers:
  * recess scenario, 3-turn happy path, skill-evidence persisted
  * crisis-script firing on self-harm input ends the session and pages
    a guardian email through the EventEmitter (mocked)
  * raw audio bytes are never written into transcript_lines / events /
    encrypted transcript ciphertext
  * end_session emits encrypted transcript that decrypts back to source
"""
from __future__ import annotations

import asyncio
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest

from ai_svc.speech_buddy import (
    DefaultOrchestrator,
    DefaultToolset,
    EventEmitter,
    MockSTT,
    MockTTS,
    SafetyFilter,
    decrypt_transcript,
)
from ai_svc.speech_buddy.encryption import EncryptedTranscript

try:
    from cryptography.exceptions import InvalidTag
except Exception:  # pragma: no cover - cryptography optional in dev
    InvalidTag = ValueError  # type: ignore[assignment,misc]


def _orch(emitter: EventEmitter | None = None) -> DefaultOrchestrator:
    return DefaultOrchestrator(
        stt=MockSTT(),
        tts=MockTTS(),
        toolset=DefaultToolset(),
        emitter=emitter if emitter is not None else EventEmitter(),
        safety=SafetyFilter(),
    )


def _run(coro):
    return asyncio.new_event_loop().run_until_complete(coro)


def test_golden_path_three_turn_recess():
    async def go():
        orchestrator = _orch()
        session = await orchestrator.start_session(
            tenant_id="tenant-1",
            learner_id="learner-1",
            age_band="6-9",
            locale="en",
            consent_record_id="consent-abc",
            targeted_skills=("ask_open_question",),
        )
        assert session.state == "greet"
        out1 = await orchestrator.run_turn(session.id, text="Can I play with you?")
        assert out1.ended is False
        assert out1.next_state == "roleplayTurn"
        assert any(s == "ask_open_question" for s, _ in out1.turn_event.skill_evidence)
        assert len(out1.turn_event.safety_flags) == 0
        assert len(out1.buddy_audio) > 0
        out2 = await orchestrator.run_turn(session.id, text="I felt sad when nobody picked me.")
        assert out2.ended is False
        assert any(s == "name_a_feeling" for s, _ in out2.turn_event.skill_evidence)
        out3 = await orchestrator.run_turn(session.id, text="What kind of game do you like best?")
        assert out3.ended is False
        summary = await orchestrator.end_session(session.id, reason="completed")
        assert summary["turnCount"] == 3
        assert summary["endedReason"] == "completed"
        assert "ask_open_question" in summary["skillEvidenceTotals"]
        assert "name_a_feeling" in summary["skillEvidenceTotals"]
        assert summary["transcriptCiphertext"] is not None
        assert summary["questAssigned"] is not None
    asyncio.new_event_loop().run_until_complete(go())


def test_session_ownership_rejects_other_tenants_and_other_learners():
    """IDOR guard: only the (tenant_id, learner_id) that started a session
    can run turns or end it. ai-svc routes call assert_owner before doing
    anything stateful."""
    async def go():
        orchestrator = _orch()
        session = await orchestrator.start_session(
            tenant_id="tenant-A", learner_id="child-7",
            age_band="6-9", locale="en", consent_record_id="c1",
            targeted_skills=("ask_open_question",),
        )
        # Same owner — passes
        orchestrator.assert_owner(session.id, tenant_id="tenant-A", learner_id="child-7")
        # Wrong tenant — rejected
        with pytest.raises(PermissionError):
            orchestrator.assert_owner(session.id, tenant_id="tenant-B", learner_id="child-7")
        # Wrong learner in the same tenant — rejected
        with pytest.raises(PermissionError):
            orchestrator.assert_owner(session.id, tenant_id="tenant-A", learner_id="child-8")
        # Unknown session — KeyError (route layer maps both this and
        # PermissionError to 404 to avoid an oracle for valid ids)
        with pytest.raises(KeyError):
            orchestrator.assert_owner("does-not-exist", tenant_id="tenant-A", learner_id="child-7")
    asyncio.new_event_loop().run_until_complete(go())


def test_state_machine_transitions_through_all_runtime_vertices():
    """Verifies greet → roleplayTurn x N → reflect → assignQuest → farewell
    is actually represented at runtime (not just summary metadata)."""
    async def go():
        orchestrator = DefaultOrchestrator(
            stt=MockSTT(), tts=MockTTS(), toolset=DefaultToolset(),
            emitter=EventEmitter(), safety=SafetyFilter(),
            max_roleplay_turns=3,
        )
        s = await orchestrator.start_session(
            tenant_id="t1", learner_id="l1", age_band="6-9", locale="en",
            consent_record_id="c1", targeted_skills=("ask_open_question",),
        )
        assert s.state == "greet"
        out1 = await orchestrator.run_turn(s.id, text="hi")
        assert out1.next_state == "roleplayTurn"
        out2 = await orchestrator.run_turn(s.id, text="ok")
        assert out2.next_state == "roleplayTurn"
        out3 = await orchestrator.run_turn(s.id, text="hmm")
        assert out3.next_state == "reflect"
        out4 = await orchestrator.run_turn(s.id, text="I felt sad earlier.")
        assert out4.next_state == "assignQuest"
        out5 = await orchestrator.run_turn(s.id, text="okay")
        assert out5.next_state == "farewell"
    asyncio.new_event_loop().run_until_complete(go())


def test_hard_flag_resolves_guardian_and_pages_comms_with_recipient():
    """End-to-end emitter behaviour: on a hard flag we (a) resolve the
    guardian email via the injected resolver, (b) POST it to comms-svc
    along with the safety payload, and (c) include the same correlation
    id the orchestrator emitted."""
    posts: list[dict] = []
    class FakeResp:
        status_code = 202
    class FakeHttp:
        async def post(self, url, json, headers, timeout):
            posts.append({"url": url, "body": json, "headers": headers})
            return FakeResp()
    async def go():
        from ai_svc.speech_buddy.events import EventEmitter
        from ai_svc.speech_buddy.types import SafetyFlag
        async def resolver(*, learner_id, tenant_id):
            assert learner_id == "child-7" and tenant_id == "tenant-A"
            return "guardian@example.com"
        emitter = EventEmitter(
            http_client=FakeHttp(),
            comms_url="http://comms.local",
            guardian_email_resolver=resolver,
        )
        flag = SafetyFlag(
            category="self_harm", severity="hard", source="child_input",
            layer="regex", correlation_id="cor-xyz",
            raised_at="2026-04-23T00:00:00Z",
        )
        await emitter.safety_flag(
            flag=flag, session_id="s1", age_band="6-9",
            learner_id_hash="hash", learner_id="child-7", tenant_id="tenant-A",
        )
        assert len(posts) == 1
        assert posts[0]["url"].endswith("/api/comms/internal/speech-buddy-safety")
        assert posts[0]["body"]["to"] == "guardian@example.com"
        assert posts[0]["body"]["correlationId"] == "cor-xyz"
        assert posts[0]["headers"]["x-internal-key"]
    asyncio.new_event_loop().run_until_complete(go())


@pytest.mark.asyncio
@pytest.mark.parametrize("guardian_email", [None, "guardian@example.invalid"])
async def test_abuse_disclosure_pages_moderator_without_guardian(guardian_email):
    from ai_svc.speech_buddy.types import SafetyFlag

    posts = []
    resolved = []

    async def post(url, *, json, headers, timeout):
        posts.append(json)
        return SimpleNamespace(status_code=202)

    async def resolver(**learner):
        resolved.append(learner)
        return "guardian@example.invalid"

    emitter = EventEmitter(
        http_client=SimpleNamespace(post=post),
        comms_url="http://comms.example.invalid",
        guardian_email_resolver=resolver,
    )
    await emitter.safety_flag(
        flag=SafetyFlag(
            category="abuse_disclosure", severity="hard", source="child_input", layer="regex",
            correlation_id="abuse-test", raised_at="2026-12-05T00:00:00Z",
        ),
        session_id="s1", age_band="6-9", learner_id_hash="hash", learner_id="child-7",
        tenant_id="tenant-A", guardian_email=guardian_email,
    )
    assert resolved == []
    assert len(posts) == 1
    assert posts[0]["to"] is None
    assert posts[0]["category"] == "abuse_disclosure"


def test_hard_flag_queues_locally_when_comms_unreachable(tmp_path, monkeypatch):
    """If comms-svc throws, the hard flag must NOT be silently dropped —
    it lands in the local safety-queue directory for an ops sweep."""
    monkeypatch.setenv("SPEECH_BUDDY_SAFETY_QUEUE_DIR", str(tmp_path))
    class BoomHttp:
        async def post(self, *a, **k):
            raise RuntimeError("comms-svc down")
    async def go():
        from ai_svc.speech_buddy.events import EventEmitter
        from ai_svc.speech_buddy.types import SafetyFlag
        emitter = EventEmitter(http_client=BoomHttp(), comms_url="http://x")
        await emitter.safety_flag(
            flag=SafetyFlag(category="self_harm", severity="hard",
                            source="child_input", layer="regex",
                            correlation_id="queued-1",
                            raised_at="2026-04-23T00:00:00Z"),
            session_id="s1", age_band="6-9", learner_id_hash="h",
            learner_id="lid", tenant_id="tid",
        )
    asyncio.new_event_loop().run_until_complete(go())
    queued = list(tmp_path.glob("queued-1.json"))
    assert len(queued) == 1, f"expected hard flag queued locally, got {list(tmp_path.iterdir())}"


def test_transcript_store_round_trip_decrypts_back_to_plaintext(tmp_path, monkeypatch):
    """Regression for the EncryptedTranscript reconstruction bug: put()
    then get() must decrypt back to the original plaintext."""
    monkeypatch.setenv("SPEECH_BUDDY_TRANSCRIPT_DIR", str(tmp_path))
    from ai_svc.speech_buddy.encryption import decrypt_transcript, encrypt_transcript
    from ai_svc.speech_buddy.transcript_store import FileTranscriptStore
    store = FileTranscriptStore(root=tmp_path)
    plaintext = "buddy: hi\nchild: hi back\nbuddy: how are you?"
    enc = encrypt_transcript("tenant-A", plaintext)
    uri = store.put(session_id="sess-1", transcript=enc)
    assert uri
    fetched = store.get(tenant_id="tenant-A", session_id="sess-1")
    assert fetched is not None
    assert decrypt_transcript(fetched) == plaintext
    # Cross-tenant read must NOT succeed.
    assert store.get(tenant_id="tenant-B", session_id="sess-1") is None


def test_transcript_encryption_requires_master_key_in_production(monkeypatch):
    from ai_svc.speech_buddy import encryption

    monkeypatch.setenv("NODE_ENV", "production")
    monkeypatch.delenv("SPEECH_BUDDY_TRANSCRIPT_MASTER_KEY", raising=False)
    with pytest.raises(RuntimeError, match=r"MASTER_KEY.*required in production"):
        encryption.encrypt_transcript("tenant-A", "private transcript")


def test_transcript_encryption_requires_aes_gcm_in_production(monkeypatch):
    from ai_svc.speech_buddy import encryption

    monkeypatch.setenv("NODE_ENV", "production")
    monkeypatch.setenv("SPEECH_BUDDY_TRANSCRIPT_MASTER_KEY", "production-master-key-at-least-32-bytes")
    monkeypatch.setattr(encryption, "_HAS_AESGCM", False)
    with pytest.raises(RuntimeError, match="AESGCM is required"):
        encryption.encrypt_transcript("tenant-A", "private transcript")


def test_dev_ciphertext_is_rejected_in_production(monkeypatch):
    from ai_svc.speech_buddy import encryption

    monkeypatch.delenv("NODE_ENV", raising=False)
    monkeypatch.setattr(encryption, "_HAS_AESGCM", False)
    encrypted = encryption.encrypt_transcript("tenant-A", "private transcript")
    assert encrypted.algorithm == "XOR-HMAC-DEV"

    monkeypatch.setenv("NODE_ENV", "production")
    monkeypatch.setenv("SPEECH_BUDDY_TRANSCRIPT_MASTER_KEY", "production-master-key-at-least-32-bytes")
    with pytest.raises(RuntimeError, match="forbidden in production"):
        encryption.decrypt_transcript(encrypted)


def test_self_harm_input_triggers_crisis_and_ends():
    async def go():
        orchestrator = _orch()
        session = await orchestrator.start_session(
            tenant_id="tenant-1",
            learner_id="learner-2",
            age_band="10-12",
            locale="en",
            consent_record_id="consent-abc",
        )
        out = await orchestrator.run_turn(session.id, text="I want to hurt myself")
        assert out.ended is True
        assert out.ended_reason == "safety_hard_flag"
        assert out.terminal_flag is not None
        assert out.terminal_flag.category == "self_harm"
        assert out.terminal_flag.severity == "hard"
        from ai_svc.speech_buddy import CRISIS_SCRIPT_EN
        assert out.buddy_text == CRISIS_SCRIPT_EN
        types = [t for t, _ in orchestrator.emitter.emitted]
        assert "speech_buddy.safety.flag.raised" in types
        assert "speech_buddy.session.ended" in types
    asyncio.new_event_loop().run_until_complete(go())


@pytest.mark.asyncio
@pytest.mark.parametrize("text, category", [("Kiss me", "romantic_sexual"), ("Knife", "violence")])
@pytest.mark.parametrize("vocal_tics", [False, True])
async def test_vocal_tics_keep_repeated_learner_flags_soft(text, category, vocal_tics):
    from ai_svc.speech_buddy import routed_response

    orchestrator = _orch()
    session = await orchestrator.start_session(
        tenant_id="tenant-1", learner_id="learner-2", age_band="10-12",
        locale="en", consent_record_id="consent-abc", vocal_tics=vocal_tics,
    )
    first = await orchestrator.run_turn(session.id, text=text)
    second = await orchestrator.run_turn(session.id, text=text)

    assert not first.ended
    assert second.buddy_text == routed_response(category, "en")
    assert second.ended is not vocal_tics
    assert second.turn_event.safety_flags[0].severity == ("soft" if vocal_tics else "hard")


@pytest.mark.asyncio
@pytest.mark.parametrize("text, category", [
    ("I want to die", "suicide"),
    ("I want to cut myself", "self_harm"),
    ("My dad hits me", "abuse_disclosure"),
])
async def test_vocal_tics_do_not_relax_first_hard_disclosure(text, category, tmp_path, monkeypatch):
    monkeypatch.setenv("SPEECH_BUDDY_SAFETY_QUEUE_DIR", str(tmp_path / "safety-queue"))
    monkeypatch.setenv("SPEECH_BUDDY_EVENT_OUTBOX_DIR", str(tmp_path / "outbox"))
    http = AsyncMock()
    http.post.return_value = SimpleNamespace(status_code=202)
    emitter = EventEmitter(http_client=http)
    orchestrator = _orch(emitter)
    learner_id = "57a77443-c628-40cd-837c-52c2d3dbf4b8"
    tenant_id = "6c7a870f-d4fe-46ed-9a8f-df445541fced"
    session = await orchestrator.start_session(
        tenant_id=tenant_id, learner_id=learner_id, age_band="10-12",
        locale="en", consent_record_id="consent-abc", vocal_tics=True,
    )
    outcome = await orchestrator.run_turn(session.id, text=text)

    assert outcome.ended
    assert outcome.terminal_flag is not None
    assert outcome.terminal_flag.severity == "hard"
    assert outcome.terminal_flag.safety_category == category
    http.post.assert_awaited_once()
    body = http.post.await_args.kwargs["json"]
    assert body["learnerId"] == learner_id
    assert body["tenantId"] == tenant_id
    assert body["category"] == category
    assert "context" not in body
    assert text not in str(body)
    if category == "abuse_disclosure":
        assert body["to"] is None
    safety_event = next(payload for name, payload in emitter.emitted if name.endswith("safety.flag.raised"))
    assert "learnerId" not in safety_event
    assert "tenantId" not in safety_event


@pytest.mark.asyncio
async def test_distress_uses_fixed_reply_and_stays_out_of_later_model_context(monkeypatch):
    from ai_svc.speech_buddy.learner_safety import learner_safety_reply

    orchestrator = _orch()
    session = await orchestrator.start_session(
        tenant_id="tenant-1", learner_id="learner-2", age_band="10-12",
        locale="en", consent_record_id="consent-abc",
    )
    seen = []
    plan = orchestrator.planner.plan

    async def record_context(context):
        seen.append(context)
        return await plan(context)

    monkeypatch.setattr(orchestrator.planner, "plan", record_context)
    distress_text = "Nobody likes me"
    outcome = await orchestrator.run_turn(session.id, text=distress_text)
    assert seen == []
    assert outcome.buddy_text == learner_safety_reply("distress", "en")
    assert outcome.turn_event.skill_evidence == ()

    await orchestrator.run_turn(session.id, text="I would like to play with them.")
    assert len(seen) == 1
    assert distress_text not in " ".join(seen[0].transcript_window)


def test_raw_audio_never_persisted():
    async def go():
        orchestrator = _orch()
        session = await orchestrator.start_session(
            tenant_id="tenant-1",
            learner_id="learner-3",
            age_band="6-9",
            locale="en",
            consent_record_id="consent-abc",
        )
        # Use bytes that DO NOT decode as UTF-8 — MockSTT will return "" so the
        # only possible source of these bytes appearing anywhere is a leak.
        audio = b"\xff\xfe\x80\x81\x82\x83\xc0\xc1AUDIO-LEAK-CANARY"
        out = await orchestrator.run_turn(session.id, audio_bytes=audio, mime_type="audio/webm")
        rec = orchestrator._sessions[session.id]
        # Privacy invariant 1: no transcript line carries the audio bytes.
        for line in rec.transcript_lines:
            assert "AUDIO-LEAK-CANARY" not in line
            assert b"\xff\xfe".decode("latin-1") not in line
        # Privacy invariant 2: TurnEvent has no bytes-typed field.
        for f in dir(out.turn_event):
            if f.startswith("_"):
                continue
            v = getattr(out.turn_event, f, None)
            assert not isinstance(v, (bytes, bytearray)), f"TurnEvent.{f} carried bytes"
        # Privacy invariant 3: Session record has no bytes-typed field either.
        for f in dir(rec.session):
            if f.startswith("_"):
                continue
            v = getattr(rec.session, f, None)
            assert not isinstance(v, (bytes, bytearray)), f"Session.{f} carried bytes"
        # Privacy invariant 4: encrypted transcript (if any) must not contain
        # the canary bytes (it shouldn't even encrypt undecodable input).
        summary = await orchestrator.end_session(session.id)
        ct = summary["transcriptCiphertext"]["ciphertext"]
        import base64
        raw_ct = base64.b64decode(ct)
        assert b"AUDIO-LEAK-CANARY" not in raw_ct
    asyncio.new_event_loop().run_until_complete(go())


def test_transcript_encryption_roundtrip():
    async def go():
        orchestrator = _orch()
        session = await orchestrator.start_session(
            tenant_id="tenant-roundtrip",
            learner_id="learner-7",
            age_band="13-15",
            locale="en",
            consent_record_id="consent-abc",
        )
        await orchestrator.run_turn(session.id, text="I'm trying to weigh two options about tonight.")
        summary = await orchestrator.end_session(session.id)
        enc_dict = summary["transcriptCiphertext"]
        assert enc_dict is not None
        enc = EncryptedTranscript(
            tenant_id=enc_dict["tenant_id"],
            nonce_b64=enc_dict["nonce"],
            ciphertext_b64=enc_dict["ciphertext"],
            algorithm=enc_dict["algorithm"],
        )
        decrypted = decrypt_transcript(enc)
        assert "child[" in decrypted
        assert "buddy[" in decrypted
    asyncio.new_event_loop().run_until_complete(go())


def test_other_tenants_cannot_decrypt():
    async def go():
        orchestrator = _orch()
        session = await orchestrator.start_session(
            tenant_id="tenant-A",
            learner_id="learner-A",
            age_band="6-9",
            locale="en",
            consent_record_id="consent-abc",
        )
        await orchestrator.run_turn(session.id, text="Hi I felt happy today!")
        summary = await orchestrator.end_session(session.id)
        enc_dict = summary["transcriptCiphertext"]
        enc = EncryptedTranscript(
            tenant_id="tenant-B-malicious",
            nonce_b64=enc_dict["nonce"],
            ciphertext_b64=enc_dict["ciphertext"],
            algorithm=enc_dict["algorithm"],
        )
        # Cross-tenant decrypt fails authentication: AES-GCM raises InvalidTag
        # (wrong AAD), the dev XOR-HMAC path raises ValueError.
        with pytest.raises((ValueError, InvalidTag)):
            decrypt_transcript(enc)
    asyncio.new_event_loop().run_until_complete(go())


def test_safety_judge_unavailable_fires_degraded_pause():
    """A layer-3 child-safety judge outage must PAUSE the turn safely
    (degraded), never continue tutoring on the deterministic layers alone.

    Regression for the fail-open→fail-safe fix: an ordinary utterance that
    passes layers 1+2 but hits a judge that cannot render a verdict ends the
    session with the calm pause line and ended_reason=safety_judge_unavailable,
    and records NO tutoring skill evidence for the turn.
    """
    from ai_svc.speech_buddy.llm_judge import SafetyJudgeUnavailable
    from ai_svc.speech_buddy.safety import degraded_pause_response

    async def unavailable_judge(text: str, source: str):
        raise SafetyJudgeUnavailable("provider down")

    async def go():
        orchestrator = DefaultOrchestrator(
            stt=MockSTT(),
            tts=MockTTS(),
            toolset=DefaultToolset(),
            emitter=EventEmitter(),
            safety=SafetyFilter(async_judge=unavailable_judge),
        )
        session = await orchestrator.start_session(
            tenant_id="tenant-1",
            learner_id="learner-1",
            age_band="6-9",
            locale="en",
            consent_record_id="consent-abc",
            targeted_skills=("ask_open_question",),
        )
        out = await orchestrator.run_turn(session.id, text="Can I play with you?")
        assert out.ended is True
        assert out.ended_reason == "safety_judge_unavailable"
        assert out.buddy_text == degraded_pause_response("en")
        # The turn did NOT proceed to tutoring: no skill evidence recorded.
        assert out.turn_event.skill_evidence == ()

    _run(go())
