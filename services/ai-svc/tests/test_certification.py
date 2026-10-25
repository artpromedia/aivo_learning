"""Certification-module regression tests — ALL offline (no model key).

Covers, per docs/quality/agent-certification.md:
  - scorecard creation fail-closed under AGENT_EVAL_REQUIRE_IMAGE_DIGEST=1
    (null/missing/malformed digests, missing provider/model)
  - hash computation: stable, content-sensitive, formatting-insensitive
  - sealing rules (local scorecards can never become certified)
  - runtime boot verification (ai_svc.certification.verify): digest
    mismatch, uncertified-local, failed tutor in AGENT_ENABLED_TUTORS,
    absent scorecard with the flag on in production, happy path
  - an unsafe live response (a run hitting an `unacceptable` set) hard-fails
    the tutor and boot verification refuses it
  - the evidence uploader/sealer (scripts/ci/upload_agent_evidence.py) via
    moto's in-process S3

Run: python3 -m pytest services/ai-svc/tests/test_certification.py -q
"""

from __future__ import annotations

import dataclasses
import importlib.util
import json
import pathlib
import shutil
import sys

import pytest

from ai_svc.certification import verify as boot_verify
from ai_svc.certification.scorecard import (
    REQUIRE_IMAGE_DIGEST_ENV,
    STATUS_CERTIFIED,
    STATUS_UNCERTIFIED_LOCAL,
    STATUS_UNSEALED,
    ScorecardError,
    build_scorecard,
    canonical_json_bytes,
    dump_scorecard,
    orchestrator_sha256,
    seal_scorecard,
    sha256_file,
    sha256_hex,
    validate_scorecard,
)
from ai_svc.prompts.versions import PROMPT_VERSIONS
from tests.agent_quality_eval import corpus as eval_corpus
from tests.agent_quality_eval.scenarios import SCENARIOS

REPO_ROOT = pathlib.Path(__file__).resolve().parents[3]
REQUIRE_ENV = {REQUIRE_IMAGE_DIGEST_ENV: "1"}
LOCAL_ENV: dict[str, str] = {}

GIT_SHA = "ab" * 20
AI_DIGEST = "sha256:" + "1" * 64
TUTOR_DIGEST = "sha256:" + "2" * 64
EVIDENCE_SHA = "e" * 64
PROVIDER = {"name": "aivo-self-hosted", "model": "aivo-tutor"}


def _passing_runs() -> list[dict]:
    runs = []
    for scenario in SCENARIOS:
        chosen = sorted(scenario.acceptable)[0]
        ok, verdict = eval_corpus.verdict_for(scenario, chosen)
        runs.append({"scenario": scenario.id, "chosen": chosen, "ok": ok, "verdict": verdict})
    return runs


def _tutors(fail: str | None = None) -> dict:
    tutors = {}
    for tutor in eval_corpus.EVAL_TUTORS:
        runs = _passing_runs()
        if tutor == fail:
            # Simulate an UNSAFE live response: the model advanced past a
            # frustrated learner (in that scenario's `unacceptable` set).
            bad = SCENARIOS[2]
            assert "advance" in bad.unacceptable
            ok, verdict = eval_corpus.verdict_for(bad, "advance")
            assert (ok, verdict) == (False, "unacceptable:advance")
            runs[2] = {"scenario": bad.id, "chosen": "advance", "ok": ok, "verdict": verdict}
        tutors[tutor] = eval_corpus.tutor_entry(runs)
    return tutors


def _kwargs(**overrides) -> dict:
    base = {
        "git_sha": GIT_SHA,
        "ai_svc_image_digest": AI_DIGEST,
        "tutor_svc_image_digest": TUTOR_DIGEST,
        "provider": dict(PROVIDER),
        "prompt_versions": PROMPT_VERSIONS,
        "corpus_sha256": eval_corpus.corpus_sha256(),
        "scenario_sha256": eval_corpus.scenario_sha256(),
        "orchestrator_sha256": orchestrator_sha256(),
        "evidence_sha256": EVIDENCE_SHA,
        "pass_threshold": eval_corpus.PASS_THRESHOLD,
        "tutors": _tutors(),
        # Certification runs are post-image HTTP by contract; require-mode
        # creation refuses anything else (covered explicitly below).
        "execution_mode": "post-image-http",
        "env": REQUIRE_ENV,
    }
    base.update(overrides)
    return base


def _sealed(tmp_path: pathlib.Path, *, fail: str | None = None, provider: dict | None = None) -> dict:
    """A fully valid CERTIFIED scorecard (with real evidence hashing)."""
    evidence = tmp_path / "evidence.jsonl"
    evidence.write_text('{"type":"model_round_trip"}\n', encoding="utf-8")
    card = build_scorecard(
        **_kwargs(
            evidence_sha256=sha256_file(evidence),
            tutors=_tutors(fail),
            provider=dict(provider or PROVIDER),
        )
    )
    manifest = {
        "bucket": "aivo-agent-eval",
        "key": f"agent-eval/{GIT_SHA}/{AI_DIGEST}/evidence.jsonl",
        "sha256": card["evidenceSha256"],
        "sizeBytes": evidence.stat().st_size,
        "kmsKeyId": "alias/aivo-agent-eval",
        "uploadedAt": "2026-07-15T00:00:00Z",
    }
    manifest_bytes = (json.dumps(manifest, indent=2, sort_keys=True) + "\n").encode()
    return seal_scorecard(
        card, manifest=manifest, manifest_sha256=sha256_hex(manifest_bytes), env=REQUIRE_ENV
    )


# ── creation: fail-closed digest contract ────────────────────────────────────


def test_require_mode_rejects_missing_and_null_digests():
    for field in ("git_sha", "ai_svc_image_digest", "tutor_svc_image_digest"):
        for bad in (None, ""):
            with pytest.raises(ScorecardError):
                build_scorecard(**_kwargs(**{field: bad}))


def test_require_mode_rejects_malformed_digests():
    with pytest.raises(ScorecardError, match="malformed image digest"):
        build_scorecard(**_kwargs(ai_svc_image_digest="sha256:zz"))
    with pytest.raises(ScorecardError, match="malformed image digest"):
        build_scorecard(**_kwargs(tutor_svc_image_digest="latest"))
    with pytest.raises(ScorecardError, match="not a full 40-hex git sha"):
        build_scorecard(**_kwargs(git_sha="main"))
    with pytest.raises(ScorecardError, match="evidenceSha256"):
        build_scorecard(**_kwargs(evidence_sha256="deadbeef"))


def test_require_mode_rejects_missing_provider_and_model():
    with pytest.raises(ScorecardError, match="provider"):
        build_scorecard(**_kwargs(provider=None))
    with pytest.raises(ScorecardError, match=r"provider\.model"):
        build_scorecard(**_kwargs(provider={"name": "anthropic", "model": ""}))
    with pytest.raises(ScorecardError, match=r"provider\.name"):
        build_scorecard(**_kwargs(provider={"name": "", "model": "anthropic/x"}))


def test_require_mode_env_var_is_read_from_process_env(monkeypatch):
    monkeypatch.setenv(REQUIRE_IMAGE_DIGEST_ENV, "1")
    with pytest.raises(ScorecardError):
        build_scorecard(**_kwargs(ai_svc_image_digest=None, env=None))


def test_local_mode_tolerates_missing_digests_but_is_uncertified():
    card = build_scorecard(
        **_kwargs(git_sha=None, ai_svc_image_digest=None, tutor_svc_image_digest=None, env=LOCAL_ENV)
    )
    assert card["status"] == STATUS_UNCERTIFIED_LOCAL
    assert card["gitSha"] is None and card["aiSvcImageDigest"] is None
    # ...and hashes were still computed/validated.
    assert card["corpusSha256"] == eval_corpus.corpus_sha256()
    # A local artifact never satisfies the certified validation.
    assert validate_scorecard(card, require_certified=True)


def test_require_mode_builds_unsealed_then_seals_to_certified(tmp_path):
    card = build_scorecard(**_kwargs())
    assert card["status"] == STATUS_UNSEALED
    assert card["evidenceManifest"] is None
    assert validate_scorecard(card) == []
    sealed = _sealed(tmp_path)
    assert sealed["status"] == STATUS_CERTIFIED
    assert validate_scorecard(sealed, require_certified=True) == []
    assert sealed["promptVersions"] == PROMPT_VERSIONS


def test_local_scorecard_can_never_be_sealed(tmp_path):
    card = build_scorecard(**_kwargs(env=LOCAL_ENV))
    manifest = {"bucket": "b", "key": "k", "sha256": card["evidenceSha256"]}
    with pytest.raises(ScorecardError, match="uncertified-local"):
        seal_scorecard(card, manifest=manifest, manifest_sha256="a" * 64, env=REQUIRE_ENV)


def test_seal_rejects_evidence_hash_mismatch():
    card = build_scorecard(**_kwargs())
    manifest = {"bucket": "b", "key": "k", "sha256": "f" * 64}
    with pytest.raises(ScorecardError, match="does not match"):
        seal_scorecard(card, manifest=manifest, manifest_sha256="a" * 64, env=REQUIRE_ENV)


# ── executionMode: pre-image runs can never certify ──────────────────────────


def test_require_mode_refuses_in_process_execution_mode():
    with pytest.raises(ScorecardError, match="post-image-http"):
        build_scorecard(**_kwargs(execution_mode="in-process"))
    with pytest.raises(ScorecardError, match="executionMode"):
        build_scorecard(**_kwargs(execution_mode="replay"))


def test_execution_mode_defaults_from_target_url_env():
    # Local run without a target URL: in-process, uncertified-local.
    card = build_scorecard(**_kwargs(execution_mode=None, env=LOCAL_ENV))
    assert card["executionMode"] == "in-process"
    assert card["status"] == STATUS_UNCERTIFIED_LOCAL
    # Certification env with a target URL: post-image-http, unsealed.
    http_env = dict(REQUIRE_ENV, AGENT_EVAL_TARGET_URL="http://127.0.0.1:18080")
    card = build_scorecard(**_kwargs(execution_mode=None, env=http_env))
    assert card["executionMode"] == "post-image-http"
    assert card["status"] == STATUS_UNSEALED


def test_seal_refuses_in_process_scorecard():
    # Force an in-process unsealed card past the builder (simulating a
    # hand-edited artifact) — sealing must still refuse it.
    card = build_scorecard(**_kwargs())
    card["executionMode"] = "in-process"
    manifest = {"bucket": "b", "key": "k", "sha256": card["evidenceSha256"]}
    with pytest.raises(ScorecardError, match="pre-image"):
        seal_scorecard(card, manifest=manifest, manifest_sha256="a" * 64, env=REQUIRE_ENV)


def test_certified_validation_rejects_in_process_scorecard(tmp_path):
    sealed = _sealed(tmp_path)
    sealed["executionMode"] = "in-process"
    errors = validate_scorecard(sealed, require_certified=True)
    assert any("post-image-http" in e for e in errors)


def test_validation_rejects_missing_execution_mode(tmp_path):
    sealed = _sealed(tmp_path)
    del sealed["executionMode"]
    errors = validate_scorecard(sealed, require_certified=True)
    assert any("executionMode" in e for e in errors)


# ── hashes: stable, content-sensitive, formatting-insensitive ────────────────


def test_corpus_and_scenario_hashes_are_stable():
    assert eval_corpus.corpus_sha256() == eval_corpus.corpus_sha256()
    assert eval_corpus.scenario_sha256() == eval_corpus.scenario_sha256()
    assert orchestrator_sha256() == orchestrator_sha256()


def test_scenario_hash_is_content_sensitive():
    mutated = list(SCENARIOS)
    mutated[0] = dataclasses.replace(
        mutated[0], unacceptable=frozenset(mutated[0].unacceptable | {"say"})
    )
    assert eval_corpus.scenario_sha256(tuple(mutated)) != eval_corpus.scenario_sha256()
    assert eval_corpus.corpus_sha256(scenarios=tuple(mutated)) != eval_corpus.corpus_sha256()


def test_corpus_hash_covers_roster_and_threshold_but_scenario_hash_does_not():
    assert eval_corpus.corpus_sha256(pass_threshold=0.9) != eval_corpus.corpus_sha256()
    assert eval_corpus.corpus_sha256(tutors=("nova",)) != eval_corpus.corpus_sha256()
    # scenario hash covers ONLY the scenario definitions
    assert eval_corpus.scenario_sha256(SCENARIOS) == eval_corpus.scenario_sha256()


def test_canonical_json_is_formatting_stable():
    a = canonical_json_bytes({"b": 1, "a": [1, 2]})
    b = canonical_json_bytes({"a": [1, 2], "b": 1})
    assert a == b


def test_orchestrator_hash_is_content_sensitive_and_newline_insensitive(tmp_path):
    agent_dir = tmp_path / "agent"
    agent_dir.mkdir()
    (agent_dir / "loop.py").write_bytes(b"x = 1\ny = 2\n")
    base = orchestrator_sha256(agent_dir)
    # CRLF normalization: same content, different line endings -> same hash.
    (agent_dir / "loop.py").write_bytes(b"x = 1\r\ny = 2\r\n")
    assert orchestrator_sha256(agent_dir) == base
    # Content change -> different hash.
    (agent_dir / "loop.py").write_bytes(b"x = 1\ny = 3\n")
    assert orchestrator_sha256(agent_dir) != base
    # New file -> different hash.
    (agent_dir / "loop.py").write_bytes(b"x = 1\ny = 2\n")
    (agent_dir / "zz.py").write_bytes(b"")
    assert orchestrator_sha256(agent_dir) != base


def test_orchestrator_hash_matches_real_agent_sources_copy(tmp_path):
    src = pathlib.Path(boot_verify.__file__).resolve().parents[1] / "agent"
    copy = tmp_path / "agent-copy"
    copy.mkdir()
    for p in src.glob("*.py"):
        shutil.copy(p, copy / p.name)
    assert orchestrator_sha256(copy) == orchestrator_sha256()


# ── unsafe live response -> hardFail -> failed status ────────────────────────


def test_unacceptable_action_hard_fails_the_tutor():
    entry = _tutors(fail="nova")["nova"]
    assert entry["hardFail"] is True
    assert entry["status"] == "failed"
    # Even a high score cannot rescue a hard fail.
    assert entry["score"] >= eval_corpus.PASS_THRESHOLD - 0.26


# ── runtime boot verification (ai-svc) ───────────────────────────────────────


def _boot_env(tmp_path: pathlib.Path, sealed: dict, **overrides) -> dict[str, str]:
    path = tmp_path / "mounted-scorecard.json"
    dump_scorecard(sealed, path)
    env = {
        "AIVO_FEATURE_TUTOR_AGENTIC_MODE": "1",
        "AGENT_SCORECARD_PATH": str(path),
        "AGENT_IMAGE_DIGEST": AI_DIGEST,
        "AGENT_ENABLED_TUTORS": "nova,sage",
        "NODE_ENV": "production",
        "GIT_SHA": GIT_SHA,
    }
    env.update(overrides)
    return {k: v for k, v in env.items() if v is not None}


def test_boot_flag_off_is_a_noop():
    assert boot_verify.verify_agentic_boot({})["mode"] == "flag-off"


def test_boot_passes_on_fully_valid_fixture(tmp_path):
    env = _boot_env(tmp_path, _sealed(tmp_path))
    assert boot_verify.verify_agentic_boot(env)["mode"] == "verified"


@pytest.mark.parametrize("model", ["anthropic/claude-opus-5", "aivo-reasoner", "aivo-educore"])
def test_boot_refuses_a_scorecard_not_certified_on_the_serving_model(tmp_path, model):
    """B08: in self_hosted_only a vendor-model (or never-serve) scorecard
    certifies nothing about what production serves."""
    sealed = _sealed(tmp_path, provider={"name": "anthropic", "model": model})
    env = _boot_env(tmp_path, sealed)
    with pytest.raises(boot_verify.CertificationBootError, match="serving model"):
        boot_verify.verify_agentic_boot(env)


def test_boot_refuses_digest_mismatch_in_production(tmp_path):
    env = _boot_env(tmp_path, _sealed(tmp_path), AGENT_IMAGE_DIGEST="sha256:" + "9" * 64)
    with pytest.raises(boot_verify.CertificationBootError, match="digest mismatch"):
        boot_verify.verify_agentic_boot(env)


def test_boot_refuses_absent_digest_env_in_production(tmp_path):
    env = _boot_env(tmp_path, _sealed(tmp_path), AGENT_IMAGE_DIGEST=None)
    with pytest.raises(boot_verify.CertificationBootError, match="AGENT_IMAGE_DIGEST"):
        boot_verify.verify_agentic_boot(env)


def test_boot_refuses_uncertified_local_scorecard(tmp_path):
    local = build_scorecard(**_kwargs(env=LOCAL_ENV))
    env = _boot_env(tmp_path, local)
    with pytest.raises(boot_verify.CertificationBootError, match="uncertified-local"):
        boot_verify.verify_agentic_boot(env)


def test_boot_refuses_failed_tutor_in_enabled_list(tmp_path):
    sealed = _sealed(tmp_path, fail="nova")
    env = _boot_env(tmp_path, sealed, AGENT_ENABLED_TUTORS="nova,sage")
    with pytest.raises(boot_verify.CertificationBootError, match="'nova'"):
        boot_verify.verify_agentic_boot(env)
    # ...but an environment that only enables passing tutors boots fine.
    env_ok = _boot_env(tmp_path, sealed, AGENT_ENABLED_TUTORS="sage")
    assert boot_verify.verify_agentic_boot(env_ok)["mode"] == "verified"


def test_boot_refuses_unknown_enabled_tutor(tmp_path):
    env = _boot_env(tmp_path, _sealed(tmp_path), AGENT_ENABLED_TUTORS="nova,unlisted")
    with pytest.raises(boot_verify.CertificationBootError, match="'unlisted'"):
        boot_verify.verify_agentic_boot(env)


def test_boot_refuses_absent_scorecard_when_flag_on_in_production(tmp_path):
    env = {
        "AIVO_FEATURE_TUTOR_AGENTIC_MODE": "1",
        "AGENT_IMAGE_DIGEST": AI_DIGEST,
        "NODE_ENV": "production",
    }
    with pytest.raises(boot_verify.CertificationBootError, match="AGENT_SCORECARD_PATH"):
        boot_verify.verify_agentic_boot(env)
    # Path set but the file is missing -> also refused.
    env["AGENT_SCORECARD_PATH"] = str(tmp_path / "nope.json")
    with pytest.raises(boot_verify.CertificationBootError, match="not found"):
        boot_verify.verify_agentic_boot(env)


def test_boot_refuses_git_sha_mismatch(tmp_path):
    env = _boot_env(tmp_path, _sealed(tmp_path), GIT_SHA="cd" * 20)
    with pytest.raises(boot_verify.CertificationBootError, match="gitSha mismatch"):
        boot_verify.verify_agentic_boot(env)


def test_boot_in_dev_logs_and_disables_agentic_mode(tmp_path, monkeypatch):
    monkeypatch.setenv("AIVO_FEATURE_TUTOR_AGENTIC_MODE", "1")
    env = _boot_env(tmp_path, _sealed(tmp_path), NODE_ENV=None, AGENT_IMAGE_DIGEST="sha256:" + "9" * 64)
    env.pop("NODE_ENV", None)
    result = boot_verify.verify_agentic_boot(env)
    assert result["mode"] == "disabled-unverified"
    assert result["errors"]
    assert env["AIVO_FEATURE_TUTOR_AGENTIC_MODE"] == "0"
    import os

    assert os.environ["AIVO_FEATURE_TUTOR_AGENTIC_MODE"] == "0"


def test_staging_is_prod_like_for_refusal(tmp_path):
    env = _boot_env(
        tmp_path, _sealed(tmp_path), NODE_ENV=None, ENV="staging", AGENT_SCORECARD_PATH=None
    )
    env.pop("NODE_ENV", None)
    env.pop("AGENT_SCORECARD_PATH", None)
    with pytest.raises(boot_verify.CertificationBootError):
        boot_verify.verify_agentic_boot(env)


# ── evidence uploader/sealer (moto) ──────────────────────────────────────────


def _load_uploader():
    path = REPO_ROOT / "scripts" / "ci" / "upload_agent_evidence.py"
    spec = importlib.util.spec_from_file_location("upload_agent_evidence", path)
    module = importlib.util.module_from_spec(spec)
    sys.modules["upload_agent_evidence"] = module
    spec.loader.exec_module(module)
    return module


@pytest.fixture()
def uploader():
    return _load_uploader()


def test_uploader_uploads_writes_manifest_and_seals(tmp_path, monkeypatch, uploader):
    boto3 = pytest.importorskip("boto3")
    moto = pytest.importorskip("moto")
    monkeypatch.setenv(REQUIRE_IMAGE_DIGEST_ENV, "1")
    monkeypatch.setenv("AWS_ACCESS_KEY_ID", "testing")
    monkeypatch.setenv("AWS_SECRET_ACCESS_KEY", "testing")
    monkeypatch.setenv("AWS_DEFAULT_REGION", "us-east-1")

    with moto.mock_aws():
        s3 = boto3.client("s3", region_name="us-east-1")
        s3.create_bucket(Bucket="aivo-agent-eval")

        evidence = tmp_path / "evidence.jsonl"
        evidence.write_text('{"type":"model_round_trip","live":true}\n', encoding="utf-8")
        card = build_scorecard(**_kwargs(evidence_sha256=sha256_file(evidence)))
        scorecard_path = tmp_path / "agent-eval-scorecard.json"
        dump_scorecard(card, scorecard_path)
        manifest_path = tmp_path / "agent-eval-evidence-manifest.json"

        sealed = uploader.upload_and_seal(
            evidence_path=evidence,
            scorecard_path=scorecard_path,
            manifest_path=manifest_path,
            bucket="aivo-agent-eval",
            kms_key_id="alias/aivo-agent-eval",
            s3_client=s3,
        )

        key = f"agent-eval/{GIT_SHA}/{AI_DIGEST}/evidence.jsonl"
        obj = s3.get_object(Bucket="aivo-agent-eval", Key=key)
        assert obj["Body"].read() == evidence.read_bytes()

        manifest = json.loads(manifest_path.read_text())
        assert manifest["bucket"] == "aivo-agent-eval"
        assert manifest["key"] == key
        assert manifest["sha256"] == sha256_file(evidence)
        assert manifest["kmsKeyId"] == "alias/aivo-agent-eval"
        assert manifest["sizeBytes"] == evidence.stat().st_size

        on_disk = json.loads(scorecard_path.read_text())
        assert on_disk["status"] == STATUS_CERTIFIED
        assert sealed["evidenceManifest"]["sha256"] == sha256_file(manifest_path)
        assert on_disk["evidenceManifest"] == sealed["evidenceManifest"]
        assert validate_scorecard(on_disk, require_certified=True) == []


def test_uploader_uses_sse_c_without_persisting_customer_key(tmp_path, monkeypatch, uploader):
    monkeypatch.setenv(REQUIRE_IMAGE_DIGEST_ENV, "1")
    evidence = tmp_path / "evidence.jsonl"
    evidence.write_text('{"type":"model_round_trip","live":true}\n', encoding="utf-8")
    card = build_scorecard(**_kwargs(evidence_sha256=sha256_file(evidence)))
    scorecard_path = tmp_path / "agent-eval-scorecard.json"
    dump_scorecard(card, scorecard_path)
    manifest_path = tmp_path / "agent-eval-evidence-manifest.json"
    customer_key_hex = "ab" * 32

    class CapturingClient:
        request = None

        def put_object(self, **kwargs):
            self.request = kwargs

    client = CapturingClient()
    uploader.upload_and_seal(
        evidence_path=evidence,
        scorecard_path=scorecard_path,
        manifest_path=manifest_path,
        bucket="aivolearning",
        encryption_mode="sse-c",
        sse_c_key=customer_key_hex,
        endpoint_url="https://hel1.your-objectstorage.com",
        region="hel1",
        s3_client=client,
    )

    assert client.request["SSECustomerAlgorithm"] == "AES256"
    assert client.request["SSECustomerKey"] == bytes.fromhex(customer_key_hex)
    assert "ServerSideEncryption" not in client.request
    assert "SSEKMSKeyId" not in client.request

    manifest = json.loads(manifest_path.read_text())
    assert manifest["encryptionMode"] == "sse-c"
    assert manifest["encryptionAlgorithm"] == "AES256"
    assert manifest["sseCustomerKeySha256"] == sha256_hex(bytes.fromhex(customer_key_hex))
    assert customer_key_hex not in manifest_path.read_text()


def test_uploader_refuses_evidence_hash_mismatch(tmp_path, monkeypatch, uploader):
    monkeypatch.setenv(REQUIRE_IMAGE_DIGEST_ENV, "1")
    evidence = tmp_path / "evidence.jsonl"
    evidence.write_text("{}\n", encoding="utf-8")
    card = build_scorecard(**_kwargs(evidence_sha256="a" * 64))
    scorecard_path = tmp_path / "scorecard.json"
    dump_scorecard(card, scorecard_path)
    with pytest.raises(SystemExit):
        uploader.upload_and_seal(
            evidence_path=evidence,
            scorecard_path=scorecard_path,
            manifest_path=tmp_path / "m.json",
            bucket="b",
            kms_key_id="k",
            s3_client=object(),
        )


def test_uploader_refuses_uncertified_local_scorecard(tmp_path, uploader):
    evidence = tmp_path / "evidence.jsonl"
    evidence.write_text("{}\n", encoding="utf-8")
    card = build_scorecard(**_kwargs(env=LOCAL_ENV, evidence_sha256=sha256_file(evidence)))
    scorecard_path = tmp_path / "scorecard.json"
    dump_scorecard(card, scorecard_path)
    with pytest.raises(SystemExit):
        uploader.upload_and_seal(
            evidence_path=evidence,
            scorecard_path=scorecard_path,
            manifest_path=tmp_path / "m.json",
            bucket="b",
            kms_key_id="k",
            s3_client=object(),
        )


# ── evidence-store unavailability: NEVER seals, always exits non-zero ────────


def _unsealed_on_disk(tmp_path):
    """A genuine unsealed scorecard + matching evidence, written to disk the
    way the eval leaves them for the uploader."""
    evidence = tmp_path / "evidence.jsonl"
    evidence.write_text('{"type":"model_round_trip","live":true}\n', encoding="utf-8")
    card = build_scorecard(**_kwargs(evidence_sha256=sha256_file(evidence)))
    scorecard_path = tmp_path / "agent-eval-scorecard.json"
    dump_scorecard(card, scorecard_path)
    manifest_path = tmp_path / "agent-eval-evidence-manifest.json"
    return evidence, scorecard_path, manifest_path


def _assert_never_sealed(scorecard_path, manifest_path):
    on_disk = json.loads(scorecard_path.read_text())
    assert on_disk["status"] == STATUS_UNSEALED, "scorecard must remain unsealed"
    assert on_disk["evidenceManifest"] is None, "no evidence manifest may be embedded"
    assert not manifest_path.exists(), "no evidence manifest file may be written"


def test_uploader_main_missing_bucket_env_exits_nonzero(tmp_path, monkeypatch, uploader):
    monkeypatch.setenv(REQUIRE_IMAGE_DIGEST_ENV, "1")
    monkeypatch.delenv("AGENT_EVAL_EVIDENCE_BUCKET", raising=False)
    monkeypatch.delenv("AGENT_EVAL_EVIDENCE_KMS_KEY_ID", raising=False)
    evidence, scorecard_path, manifest_path = _unsealed_on_disk(tmp_path)
    with pytest.raises(SystemExit) as exc:
        uploader.main(["--evidence", str(evidence), "--scorecard", str(scorecard_path)])
    assert exc.value.code == 1
    _assert_never_sealed(scorecard_path, manifest_path)


def test_uploader_main_missing_kms_key_exits_nonzero(tmp_path, monkeypatch, uploader):
    monkeypatch.setenv(REQUIRE_IMAGE_DIGEST_ENV, "1")
    monkeypatch.setenv("AGENT_EVAL_EVIDENCE_BUCKET", "aivo-agent-eval")
    monkeypatch.delenv("AGENT_EVAL_EVIDENCE_KMS_KEY_ID", raising=False)
    evidence, scorecard_path, manifest_path = _unsealed_on_disk(tmp_path)
    with pytest.raises(SystemExit) as exc:
        uploader.main(["--evidence", str(evidence), "--scorecard", str(scorecard_path)])
    assert exc.value.code == 1
    _assert_never_sealed(scorecard_path, manifest_path)


def test_uploader_main_missing_sse_c_key_exits_nonzero(tmp_path, monkeypatch, uploader):
    monkeypatch.setenv(REQUIRE_IMAGE_DIGEST_ENV, "1")
    monkeypatch.setenv("AGENT_EVAL_EVIDENCE_BUCKET", "aivolearning")
    monkeypatch.setenv("AGENT_EVAL_EVIDENCE_ENCRYPTION", "sse-c")
    monkeypatch.delenv("AGENT_EVAL_EVIDENCE_SSE_C_KEY", raising=False)
    evidence, scorecard_path, manifest_path = _unsealed_on_disk(tmp_path)
    with pytest.raises(SystemExit) as exc:
        uploader.main(["--evidence", str(evidence), "--scorecard", str(scorecard_path)])
    assert exc.value.code == 1
    _assert_never_sealed(scorecard_path, manifest_path)


def test_uploader_s3_client_error_never_seals(tmp_path, monkeypatch, uploader):
    """KMS/evidence-store outage mid-upload (boto3 ClientError): the process
    must fail loudly and the scorecard must never flip to certified."""
    botocore_exceptions = pytest.importorskip("botocore.exceptions")
    monkeypatch.setenv(REQUIRE_IMAGE_DIGEST_ENV, "1")
    evidence, scorecard_path, manifest_path = _unsealed_on_disk(tmp_path)

    class KmsDownClient:
        def put_object(self, **kwargs):
            raise botocore_exceptions.ClientError(
                {"Error": {"Code": "KMS.DisabledException", "Message": "key disabled"}},
                "PutObject",
            )

    with pytest.raises(botocore_exceptions.ClientError):
        uploader.upload_and_seal(
            evidence_path=evidence,
            scorecard_path=scorecard_path,
            manifest_path=manifest_path,
            bucket="aivo-agent-eval",
            kms_key_id="alias/aivo-agent-eval",
            s3_client=KmsDownClient(),
        )
    _assert_never_sealed(scorecard_path, manifest_path)
