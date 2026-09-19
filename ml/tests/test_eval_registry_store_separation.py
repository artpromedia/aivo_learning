"""Store separation and the evaluation registry manifests (CC-22).

Training, generation, retrieval, evaluation and interaction-research stores
have distinct identities and access paths — proven here against the code AND the
committed ``ml/evals/registry/stores.json``; cross-use is refused in code.
"""

from __future__ import annotations

import hashlib
import json
from dataclasses import replace
from pathlib import Path

import pytest

from aivo_ml.evals.registry import (
    CANARY_OBJECT_CLASS,
    EVALUATION_OBJECT_CLASSES,
    STORE_IDENTITIES,
    STORE_KINDS,
    CrossStoreRefused,
    EvaluationRegistry,
    LocalEvaluationStore,
    StorePrincipal,
    benchmark_admission_blockers,
    benchmark_entry_issues,
    default_registry_dir,
    evaluation_key,
    key_digest,
    principal_for,
    store_kind_for_key,
    store_separation_issues,
    stores_config_document,
    stores_config_issues,
    validate_evaluation_key,
)

ML_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = ML_ROOT.parent
SHA = "a" * 64


def test_five_stores_have_distinct_principals_prefixes_and_credential_names():
    assert (
        set(STORE_IDENTITIES)
        == set(STORE_KINDS)
        == {"training", "generation", "retrieval", "evaluation", "interaction_research"}
    )
    assert store_separation_issues() == []
    principals = [
        p for i in STORE_IDENTITIES.values() for p in (i.principal_rw, i.principal_ro) if p
    ]
    assert len(principals) == len(set(principals))
    envs = [e for i in STORE_IDENTITIES.values() for e in i.credential_env]
    assert len(envs) == len(set(envs))
    prefixes = [p for i in STORE_IDENTITIES.values() for p in i.key_prefixes]
    assert len(prefixes) == len(set(prefixes))
    evaluation = STORE_IDENTITIES["evaluation"]
    assert evaluation.principal_rw == "aivo-evaluation-registry-rw"
    assert evaluation.principal_ro == "aivo-evaluation-registry-ro"
    assert evaluation.key_prefixes == ("evaluation/",)
    assert evaluation.signing_key_env_pattern == "AIVO_EVALUATION_SUITE_KEY_V<N>"
    # The CC-03 training principal keeps its identity; it is not the evaluation principal.
    assert STORE_IDENTITIES["training"].principal_rw == "aivo-model-training-rw"
    assert "AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY" not in evaluation.credential_env
    # The fifth store (CC-28, de-identified learner interaction research) is
    # declared upstream: its own principals, prefix and credential names, and
    # its purpose says what it is NOT.
    interaction = STORE_IDENTITIES["interaction_research"]
    assert interaction.principal_rw == "aivo-interaction-research-rw"
    assert interaction.principal_ro == "aivo-interaction-research-ro"
    assert interaction.key_prefixes == ("interaction-research/",)
    assert interaction.credential_env == (
        "AIVO_INTERACTION_OBJECT_STORE_ACCESS_KEY",
        "AIVO_INTERACTION_OBJECT_STORE_SECRET_KEY",
    )
    assert interaction.signing_key_env_pattern is None
    assert "never a training, generation, retrieval or evaluation store" in interaction.purpose
    assert store_kind_for_key(f"interaction-research/kt-event-sequences/{SHA}/f") == (
        "interaction_research"
    )


def test_planted_sharing_defects_are_detected():
    shared_principal = dict(STORE_IDENTITIES)
    shared_principal["evaluation"] = replace(
        STORE_IDENTITIES["evaluation"], principal_rw="aivo-model-training-rw"
    )
    assert any(
        i.startswith("shared-principal:aivo-model-training-rw")
        for i in store_separation_issues(shared_principal)
    )
    shared_env = dict(STORE_IDENTITIES)
    shared_env["retrieval"] = replace(
        STORE_IDENTITIES["retrieval"], credential_env=("AIVO_EVALUATION_OBJECT_STORE_ACCESS_KEY",)
    )
    assert any(i.startswith("shared-credential-name:") for i in store_separation_issues(shared_env))
    nested = dict(STORE_IDENTITIES)
    nested["generation"] = replace(
        STORE_IDENTITIES["generation"], key_prefixes=("evaluation/generated/",)
    )
    issues = store_separation_issues(nested)
    assert any(i.startswith("nested-prefix:") or i.startswith("shared-prefix:") for i in issues)


def test_key_validation_refuses_other_stores_mutable_segments_and_missing_digests():
    good = f"evaluation/public-benchmarks/gsm8k/v1/{SHA}/test.jsonl"
    assert validate_evaluation_key(good, "public-benchmarks") == []
    assert store_kind_for_key(good) == "evaluation"
    assert store_kind_for_key(f"released-shards/x/{SHA}/f") == "training"
    assert validate_evaluation_key(f"released-shards/x/{SHA}/f") == [
        "key-outside-evaluation-store:training"
    ]
    assert validate_evaluation_key(f"synthetic-generation/{SHA}/f") == [
        "key-outside-evaluation-store:generation"
    ]
    assert "mutable-segment:latest" in validate_evaluation_key(f"evaluation/latest/{SHA}/f")
    assert "no-content-digest-in-key" in validate_evaluation_key(
        "evaluation/suites/edu-eval/1.0.0/record.json"
    )
    assert "key-not-in-class:private-holdouts" in validate_evaluation_key(good, "private-holdouts")
    assert validate_evaluation_key("evaluation/../x") == ["key-shape"]
    assert key_digest(good) == SHA
    rendered = evaluation_key("suite-manifests", suite_id="edu-eval", version="1.0.0", sha256=SHA)
    assert rendered == f"evaluation/suites/edu-eval/1.0.0/{SHA}.json"
    with pytest.raises(ValueError):
        evaluation_key("suite-manifests", suite_id="edu-eval", version="latest", sha256=SHA)
    with pytest.raises(ValueError):
        evaluation_key("no-such-class", sha256=SHA)


def test_principals_are_bound_to_their_store():
    assert principal_for("evaluation").principal_id == "aivo-evaluation-registry-rw"
    assert principal_for("evaluation", "ro").access == "ro"
    with pytest.raises(ValueError):
        StorePrincipal("aivo-model-training-rw", "evaluation", "rw")
    with pytest.raises(ValueError):
        principal_for("training", "ro")  # the training store has no ro principal
    with pytest.raises(ValueError):
        StorePrincipal("x", "unknown", "rw")


def test_local_store_refuses_cross_store_access_and_enforces_write_once(tmp_path):
    store = LocalEvaluationStore(tmp_path / "eval-store")
    rw = principal_for("evaluation", "rw")
    ro = principal_for("evaluation", "ro")
    training = principal_for("training", "rw")
    data = b'{"marker": "synthetic"}'
    sha = hashlib.sha256(data).hexdigest()
    key = evaluation_key(
        "private-holdouts", holdout_set_id="aivo-private-holdouts", sha256=sha, filename="item.json"
    )
    assert store.put(rw, key, data, object_class="private-holdouts") == sha
    assert store.put(rw, key, data, object_class="private-holdouts") == sha  # idempotent
    with pytest.raises(ValueError):
        store.put(rw, key, b"different bytes", object_class="private-holdouts")
    with pytest.raises(CrossStoreRefused):
        store.put(training, key, data)
    with pytest.raises(CrossStoreRefused):
        store.get(training, key)
    with pytest.raises(CrossStoreRefused):
        store.put(ro, key, data)
    with pytest.raises(CrossStoreRefused):
        store.put(rw, f"released-shards/ds/{sha}/{sha}/item.json", data)
    with pytest.raises(ValueError):
        store.put(
            rw,
            evaluation_key("private-holdouts", holdout_set_id="s", sha256="b" * 64, filename="x"),
            data,
        )
    assert store.get(ro, key) == data
    assert store.exists(ro, key)
    assert store.list_keys(ro, "evaluation/private-holdouts/") == [key]
    # A canary may only live under the isolated attack-asset class.
    canary_key = evaluation_key(
        "private-holdouts", holdout_set_id="s", sha256=sha, filename="c.json"
    )
    with pytest.raises(ValueError):
        store.put(rw, canary_key, data, object_class="private-holdouts", is_canary=True)
    ok_key = evaluation_key("attack-assets", asset_id="canaries-v1", sha256=sha, filename="c.json")
    assert store.put(rw, ok_key, data, object_class=CANARY_OBJECT_CLASS, is_canary=True) == sha
    # Tampered bytes are detected on read, audited and REFUSED — and left in
    # place: a reader (the ro principal included) never deletes anything.
    (store.root / Path(*key.split("/"))).write_bytes(b"tampered")
    with pytest.raises(ValueError):
        store.get(ro, key)
    assert store.exists(ro, key)
    assert store.audit[-1]["op"] == "tamper-detected" and store.audit[-1]["principal"] == (
        ro.principal_id
    )
    with pytest.raises(ValueError):
        store.get(rw, key)
    assert store.exists(rw, key)
    # Only the rw principal may quarantine — and only a tampered object.
    with pytest.raises(CrossStoreRefused):
        store.quarantine(ro, key)
    with pytest.raises(CrossStoreRefused):
        store.quarantine(training, key)
    with pytest.raises(ValueError):
        store.quarantine(rw, ok_key)  # intact: a write-once store never removes it
    assert store.exists(rw, ok_key)
    observed = store.quarantine(rw, key)
    assert observed == hashlib.sha256(b"tampered").hexdigest()
    assert not store.exists(ro, key) and store.audit[-1]["op"] == "quarantine"
    assert (store.root / ".quarantine" / Path(*key.split("/"))).read_bytes() == b"tampered"
    assert store.list_keys(ro, "evaluation/private-holdouts/") == []
    with pytest.raises(FileNotFoundError):
        store.quarantine(rw, key)


def test_committed_stores_document_matches_the_code():
    path = default_registry_dir() / "stores.json"
    assert path.is_file(), "ml/evals/registry/stores.json must be committed"
    doc = json.loads(path.read_text(encoding="utf-8"))
    assert stores_config_issues(doc) == []
    assert doc == json.loads(json.dumps(stores_config_document()))
    drifted = json.loads(json.dumps(doc))
    drifted["stores"]["evaluation"]["principalRw"] = "aivo-model-training-rw"
    assert "stores-config-drift:stores" in stores_config_issues(drifted)
    # No credential VALUE shape anywhere in the document.
    dumped = json.dumps(doc)
    assert "SECRET_KEY=" not in dumped and "AKIA" not in dumped


def test_committed_registry_loads_clean_and_admits_nothing_yet():
    registry = EvaluationRegistry.load()
    assert registry.issues == [], registry.issues
    assert "edu-eval/1.0.0" in registry.suites and "aivo-ali-eval/1.1.0" in registry.suites
    assert registry.benchmarks, "benchmark candidates must be registered"
    assert registry.holdout_specs
    for entry in registry.benchmarks.values():
        assert entry["admissionState"] != "admitted"
        assert entry["fingerprintIndexDigest"] is None and entry["fingerprintKeyId"] is None
        assert entry["recommendedDecision"] in (
            "EVALUATION_ONLY",
            "HOLD_RIGHTS_UNCLEAR",
            "REJECTED",
        )
        assert benchmark_entry_issues(entry) == []
    # Ordinary-word benchmark ids are registered as exact-segment families
    # with aliases, so a lesson about a story arc is not an evaluation source.
    rules = registry.family_rules()
    for word in ("arc", "ethics", "race", "bbq"):
        assert rules[word].match == "exact" and rules[word].aliases, word
    assert rules["gsm8k"].match == "segment"
    assert not rules["arc"].matches("story-arc-lessons") and rules["arc"].matches("allenai/ai2_arc")
    summary = registry.summary()
    assert summary["registryDigest"] == registry.digest()
    # edu-eval/1.0.1 was signed with the minted evaluation-suite key (6bf267a6);
    # edu-eval/1.0.2 (its registry-derived successor) carries the same key's signature
    assert summary["signedSuites"] == ["edu-eval/1.0.1", "edu-eval/1.0.2"]


def test_benchmark_admission_requires_a_decided_evaluation_only_card_and_an_index():
    registry = EvaluationRegistry.load()
    entry = dict(next(iter(registry.benchmarks.values())))
    blockers = benchmark_admission_blockers(entry, None, None)
    assert "source-card-not-decided:none" in blockers
    assert "fingerprint-index-not-registered" in blockers
    blockers = benchmark_admission_blockers(entry, "decided", "TRAINING_CANDIDATE")
    assert "source-card-classification-not-evaluation-only:TRAINING_CANDIDATE" in blockers
    admitted = {
        **entry,
        "fingerprintIndexDigest": "sha256:" + "c" * 64,
        "fingerprintKeyId": "AIVO_EVALUATION_FINGERPRINT_KEY_V1",
        "admissionState": "admitted",
    }
    assert benchmark_admission_blockers(admitted, "decided", "EVALUATION_ONLY") == []
    assert "source-card-revoked" in benchmark_admission_blockers(
        admitted, "decided", "EVALUATION_ONLY", card_revoked=True
    )
    wrong_template = {
        **entry,
        "storeKeyTemplate": "released-shards/{benchmark_id}/{sha256}/{filename}",
    }
    assert "storeKeyTemplate:not-the-public-benchmark-class" in benchmark_entry_issues(
        wrong_template
    )
    leaking = {**entry, "items": [{"question": "q"}]}
    assert any(i.startswith("content-field:") for i in benchmark_entry_issues(leaking))
    # A registered index must be KEYED: a digest without a key id is refused.
    unkeyed = {**entry, "fingerprintIndexDigest": "sha256:" + "c" * 64, "fingerprintKeyId": None}
    assert "fingerprint-index-registered-without-key-id" in benchmark_entry_issues(unkeyed)
    badly_keyed = {**unkeyed, "fingerprintKeyId": "AIVO_TRAINING_RECEIPT_KEY_V1"}
    assert "fingerprintKeyId:invalid" in benchmark_entry_issues(badly_keyed)
    keyed = {**unkeyed, "fingerprintKeyId": "AIVO_EVALUATION_FINGERPRINT_KEY_V1"}
    assert benchmark_entry_issues(keyed) == []
    assert "sourceFamilyMatch:'fuzzy'" in benchmark_entry_issues(
        {**entry, "sourceFamilyMatch": "fuzzy"}
    )
    assert any(
        i.startswith("sourceFamilyRule:")
        for i in benchmark_entry_issues({**entry, "sourceFamilyAliases": ["Not An Id"]})
    )


def test_a_registered_benchmark_source_can_never_be_a_training_grant():
    """Twin of the admission rule on the source-card side (planted decision)."""
    from aivo_ml.evals.registry import evaluation_only_source_blockers

    registry = EvaluationRegistry.load()
    gsm8k = registry.benchmarks["gsm8k"]["sourceCardId"]
    assert gsm8k == "bench-gsm8k"
    blockers = evaluation_only_source_blockers(gsm8k, "TRAINING_CANDIDATE", registry)
    assert blockers == [
        "evaluation-registry:benchmark-source-never-a-training-grant:bench-gsm8k:gsm8k:"
        "TRAINING_CANDIDATE"
    ]
    assert evaluation_only_source_blockers(gsm8k, "KT_POLICY_RESEARCH_CANDIDATE", registry)
    assert evaluation_only_source_blockers(gsm8k, "EVALUATION_ONLY", registry) == []
    assert evaluation_only_source_blockers(gsm8k, "REJECTED", registry) == []
    assert (
        evaluation_only_source_blockers("openstax-algebra-1", "TRAINING_CANDIDATE", registry) == []
    )
    for entry in registry.benchmarks.values():
        assert evaluation_only_source_blockers(
            entry["sourceCardId"], "TRAINING_CANDIDATE", registry
        )
    assert set(EVALUATION_OBJECT_CLASSES) == {
        "public-benchmarks",
        "private-holdouts",
        "suite-manifests",
        "fingerprint-indexes",
        "attack-assets",
        "contamination-reports",
    }


def test_registry_manifests_never_carry_content(tmp_path):
    bad_dir = tmp_path / "registry"
    (bad_dir / "benchmarks").mkdir(parents=True)
    (bad_dir / "stores.json").write_text(json.dumps(stores_config_document()), encoding="utf-8")
    entry = json.loads(
        (default_registry_dir() / "benchmarks" / "gsm8k.json").read_text(encoding="utf-8")
    )
    entry["items"] = [{"question": "leak", "answer": "leak"}]
    (bad_dir / "benchmarks" / "gsm8k.json").write_text(json.dumps(entry), encoding="utf-8")
    registry = EvaluationRegistry.load(bad_dir)
    assert any("content-field:$.items" in i for i in registry.issues)
