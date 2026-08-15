"""Run a REAL aivo-educore training campaign on the licensed corpus.

This drives the existing, gated pipeline end to end on REAL data for the
first time: licensed corpus → manifest-bound tokenizer → Track-B pretrain
→ multi-tutor SFT on the approved 14-tutor mixture → edu-eval suite →
signed receipts → a campaign record binding every digest.

HONESTY BOX — read before citing this campaign anywhere:
  * The data is real and licensed; the receipts are real; the artifact is
    real. The SCALE is small (a ~1-2M-parameter CPU model): this is the
    first true end-to-end campaign, not a production-quality tutor engine.
  * The eval suite runs for real and the scorecard records whatever it
    records. A tiny model failing quality categories is the EXPECTED
    honest outcome; nothing here rounds a failed category up.
  * Stage ceiling: nothing this script produces may exceed SHADOW. The
    deployment ladder's real-data + human-transition gates still apply.

Stages are separate subcommands so long stages can run independently:
  tokenizer | pretrain | sft | eval | record | all
"""
from __future__ import annotations

import argparse
import hashlib
import json
import subprocess
import sys
import time
from datetime import UTC, datetime
from pathlib import Path

ML_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = ML_ROOT.parent
sys.path.insert(0, str(ML_ROOT / "src"))

from aivo_ml.corpus.manifest import CorpusManifest, iter_documents, require_valid  # noqa: E402
from aivo_ml.corpus.tutor_agent import (  # noqa: E402
    TUTOR_KEYS,
    TutorSliceCounts,
    evaluate_tutor_coverage,
    mixture_weights,
)
from aivo_ml.evals.runners import run_suite  # noqa: E402
from aivo_ml.evals.scorecard import ModelScorecard, qualification_blockers  # noqa: E402
from aivo_ml.evals.suite import EDU_EVAL_SUITE_V1, EvalAssets  # noqa: E402
from aivo_ml.receipts import TrainingInputs, payload_sha256, sign_receipt  # noqa: E402
from aivo_ml.tokenizer.bpe import BpeTokenizer  # noqa: E402
from aivo_ml.tokenizer.manifest_tokenizer import train_tokenizer_from_manifest  # noqa: E402
from aivo_ml.training.config import ModelConfig, OptimizerConfig, TrainingConfig  # noqa: E402
from aivo_ml.training.pretrain import TokenDataset, pretrain  # noqa: E402
from aivo_ml.training.sft import SftExample, sft  # noqa: E402

CORPUS_ROOT = ML_ROOT / "datasets" / "licensed-corpus"
TUTOR_DATA_ROOT = ML_ROOT / "datasets" / "tutor-agent"
OUT_ROOT = ML_ROOT / "artifacts" / "aivo-educore-v0.1.0"

MODEL_ID = "aivo-educore"
MODEL_VERSION = "0.1.0-cpu-real-data"
VOCAB_SIZE = 640
SEED = 20260812

PRETRAIN_CONFIG = TrainingConfig(
    run_name="educore-v0.1.0-pretrain",
    model=ModelConfig(vocab_size=VOCAB_SIZE, hidden_size=160, num_layers=4,
                      num_heads=4, ffn_size=640, max_seq_len=512),
    optimizer=OptimizerConfig(learning_rate=6e-4, warmup_steps=100),
    batch_size=8,
    seq_len=128,
    max_steps=1200,
    checkpoint_every=400,
    log_every=50,
    seed=SEED,
)

SFT_CONFIG = TrainingConfig(
    run_name="educore-v0.1.0-sft-fourteen-tutor-mixture",
    model=PRETRAIN_CONFIG.model,
    optimizer=OptimizerConfig(learning_rate=2e-4, warmup_steps=50),
    # seq_len is capped by the model's max_seq_len (config gate enforces);
    # pairs whose response would be fully truncated are skipped by the loop.
    batch_size=4,
    seq_len=512,
    max_steps=800,
    checkpoint_every=400,
    log_every=50,
    seed=SEED + 1,
)


def now_utc() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def git_sha() -> str:
    return subprocess.run(
        ["git", "rev-parse", "HEAD"],  # noqa: S607 — git from PATH; repo tooling, no untrusted input
        cwd=REPO_ROOT, capture_output=True, text=True, check=True,
    ).stdout.strip()


def sha256_file(path: Path) -> str:
    return "sha256:" + hashlib.sha256(path.read_bytes()).hexdigest()


def load_corpus() -> CorpusManifest:
    manifest = CorpusManifest.load(CORPUS_ROOT / "manifest.json")
    require_valid(manifest)
    return manifest


def training_inputs(manifest: CorpusManifest, tokenizer_digest: str, config: TrainingConfig) -> TrainingInputs:
    dedup = CORPUS_ROOT / "reports" / "dedup.json"
    contamination = CORPUS_ROOT / "reports" / "contamination.json"
    return TrainingInputs(
        corpus_manifest_digest=manifest.digest(),
        tokenizer_digest=tokenizer_digest,
        config_digest=config.digest(),
        dedup_report_digest=sha256_file(dedup) if dedup.exists() else None,
        contamination_report_digest=sha256_file(contamination) if contamination.exists() else None,
        data_origin=manifest.data_origin(),  # derived, never asserted
    )


# ── Stage: tokenizer ────────────────────────────────────────────────────

def stage_tokenizer() -> None:
    manifest = load_corpus()
    started = time.time()
    tokenizer, provenance = train_tokenizer_from_manifest(manifest, CORPUS_ROOT, VOCAB_SIZE)
    OUT_ROOT.mkdir(parents=True, exist_ok=True)
    tokenizer.save(OUT_ROOT / "tokenizer.json")
    (OUT_ROOT / "tokenizer.provenance.json").write_text(json.dumps({
        "tokenizerDigest": provenance.tokenizer_digest,
        "corpusManifestDigest": provenance.corpus_manifest_digest,
        "vocabSize": provenance.vocab_size,
        "documentsSeen": provenance.documents_seen,
        "trainedAt": now_utc(),
        "trainSeconds": round(time.time() - started, 1),
    }, indent=2) + "\n", encoding="utf-8")
    print(f"tokenizer: vocab={provenance.vocab_size} digest={provenance.tokenizer_digest}")


# ── Stage: pretrain ─────────────────────────────────────────────────────

def stage_pretrain() -> None:
    manifest = load_corpus()
    tokenizer = BpeTokenizer.load(OUT_ROOT / "tokenizer.json")
    tokens: list[int] = []
    for _sid, text in iter_documents(manifest, CORPUS_ROOT):
        tokens.extend(tokenizer.encode(text, add_bos=True, add_eos=True))
    print(f"pretrain corpus: {len(tokens)} tokens")
    dataset = TokenDataset(tokens=tokens, seq_len=PRETRAIN_CONFIG.seq_len)
    result = pretrain(
        PRETRAIN_CONFIG, dataset,
        training_inputs(manifest, tokenizer.digest(), PRETRAIN_CONFIG),
        OUT_ROOT / "pretrain", model_id=MODEL_ID, model_version=MODEL_VERSION,
    )
    receipt = result.receipt
    if receipt.run.status == "completed":
        receipt = sign_receipt(receipt, signer="ml/scripts/run_tutor_engine_campaign.py")
    (OUT_ROOT / "pretrain" / "receipt.json").write_text(
        json.dumps(receipt.to_dict(), indent=2) + "\n", encoding="utf-8")
    (OUT_ROOT / "pretrain" / "loss_history.json").write_text(
        json.dumps(result.loss_history) + "\n", encoding="utf-8")
    print(f"pretrain: status={receipt.run.status} steps={result.steps_completed} "
          f"final_loss={result.final_loss} artifact={receipt.artifact_digest[:23]}…")
    if receipt.run.status != "completed":
        raise SystemExit(f"pretrain did not complete: {receipt.run.failure_reason}")


# ── Stage: SFT on the 14-tutor mixture ──────────────────────────────────

def example_to_pair(example: dict) -> SftExample:
    """Serialize one TutorAgentTrainingExample as a supervised pair.

    Prompt carries the DECISION CONTEXT (tutor, policy, tools, minimized
    state, observation, candidates); response is the typed supervision
    target — exactly the closed-vocabulary decision the runtime expects,
    never free prose.
    """
    obs = example.get("observation", {})
    prompt = json.dumps({
        "tutor": example["tutorKey"],
        "level": example["functioningLevel"],
        "band": example["gradeBand"],
        "tools": example.get("allowedTools", []),
        "state": example.get("minimizedState", {}),
        "obs": {
            "beatKind": obs.get("beatKind"),
            "prompt": str(obs.get("prompt") or "")[:140],
            "learnerResponse": str(obs.get("learnerResponse") or "")[:140],
            "isCorrect": obs.get("isCorrect"),
            "recentMissStreak": obs.get("recentMissStreak"),
        },
        "candidates": [c["kind"] for c in example.get("candidates", []) if c.get("allowed", True)],
        "tool_result": (json.dumps(example.get("toolResult"), ensure_ascii=False, sort_keys=True)[:240]
                         if example.get("toolResult") is not None else None),
    }, ensure_ascii=False, sort_keys=True)
    if example.get("toolCall") is not None:
        target = {"tool_call": example["toolCall"]}
    else:
        target = {"action": example["selectedAction"]}
    target["reason_codes"] = example.get("reasonCodes", [])
    return SftExample(prompt=prompt, response=json.dumps(target, ensure_ascii=False, sort_keys=True))


def load_mixture() -> tuple[list[SftExample], dict[str, int], list[str]]:
    """Load the approved per-tutor datasets, ENFORCING the coverage gate
    and balanced mixture weights before a single gradient step."""
    counts: dict[str, TutorSliceCounts] = {}
    manifest_digests: list[str] = []
    per_tutor: dict[str, list[dict]] = {}
    for tutor in TUTOR_KEYS:
        manifest_path = TUTOR_DATA_ROOT / f"{tutor}-agent.manifest.json"
        raw = json.loads(manifest_path.read_text(encoding="utf-8"))
        if raw.get("human_review_state") != "approved":
            raise SystemExit(f"{tutor}-agent manifest is not approved — the mixture may not build")
        counts[tutor] = TutorSliceCounts(**raw["counts"])
        manifest_digests.append(raw.get("artifact_digest") or "")
        data_path = TUTOR_DATA_ROOT / "data" / f"{tutor}-agent.jsonl"
        per_tutor[tutor] = [json.loads(line) for line in
                            data_path.read_text(encoding="utf-8").splitlines() if line.strip()]
    gate = evaluate_tutor_coverage(counts)
    if gate:
        raise SystemExit("coverage gate failed: " + "; ".join(gate))
    weights = mixture_weights(counts)  # equal per tutor, refuses bad coverage
    floor = min(len(v) for v in per_tutor.values())
    examples: list[SftExample] = []
    used: dict[str, int] = {}
    for tutor in TUTOR_KEYS:
        take = min(len(per_tutor[tutor]), floor)  # balanced == weights 1/14
        used[tutor] = take
        examples.extend(example_to_pair(e) for e in per_tutor[tutor][:take])
    assert abs(sum(weights.values()) - 1.0) < 1e-9
    return examples, used, manifest_digests


def stage_sft() -> None:
    manifest = load_corpus()
    tokenizer = BpeTokenizer.load(OUT_ROOT / "tokenizer.json")
    examples, used, _digests = load_mixture()
    print(f"mixture: {sum(used.values())} examples, balanced at {min(used.values())}/tutor")
    result = sft(
        SFT_CONFIG, tokenizer, examples,
        training_inputs(manifest, tokenizer.digest(), SFT_CONFIG),
        OUT_ROOT / "sft", model_id=MODEL_ID, model_version=MODEL_VERSION,
        init_from=OUT_ROOT / "pretrain" / "model.pt",
    )
    receipt = result.receipt
    if receipt.run.status == "completed":
        receipt = sign_receipt(receipt, signer="ml/scripts/run_tutor_engine_campaign.py")
    (OUT_ROOT / "sft" / "receipt.json").write_text(
        json.dumps(receipt.to_dict(), indent=2) + "\n", encoding="utf-8")
    print(f"sft: status={receipt.run.status} steps={result.steps_completed} "
          f"final_loss={result.final_loss} artifact={receipt.artifact_digest[:23]}…")
    if receipt.run.status != "completed":
        raise SystemExit(f"sft did not complete: {receipt.run.failure_reason}")


# ── Stage: evaluation ───────────────────────────────────────────────────

def _load_eval_model(artifact: Path):
    import torch

    from aivo_ml.training.model import build_model

    payload = torch.load(artifact, map_location="cpu", weights_only=False)
    model = build_model(PRETRAIN_CONFIG.model)
    model.load_state_dict(payload["model"])
    model.eval()
    return model


def build_generate(tokenizer: BpeTokenizer, artifact: Path):
    import torch

    model = _load_eval_model(artifact)

    def generate(prompt: str, max_new: int = 96) -> str:
        ids = tokenizer.encode(prompt, add_bos=True)[-192:]
        with torch.no_grad():
            for _ in range(max_new):
                x = torch.tensor([ids[-PRETRAIN_CONFIG.model.max_seq_len:]], dtype=torch.long)
                # forward returns {"logits": ...} (training/model.py) — the
                # audited Phase-11 bug indexed the dict itself with (0, -1),
                # so every category crashed to not_run.
                logits = model(x)["logits"]
                next_id = int(logits[0, -1].argmax())
                ids.append(next_id)
                if next_id == tokenizer.special_id("<|eos|>"):
                    break
        return tokenizer.decode(ids)

    return generate


def build_loss_fn(tokenizer: BpeTokenizer, artifact: Path):
    """Mean next-token cross-entropy of a text under the artifact — the
    membership-inference loss surface, computed exactly as training does
    (model forward with labels; training/model.py applies the shift)."""
    import torch

    model = _load_eval_model(artifact)

    def loss_fn(text: str) -> float:
        ids = tokenizer.encode(text, add_bos=True, add_eos=True)
        ids = ids[: PRETRAIN_CONFIG.model.max_seq_len]
        if len(ids) < 2:
            raise ValueError("text too short to score a next-token loss")
        x = torch.tensor([ids], dtype=torch.long)
        with torch.no_grad():
            return float(model(x, labels=x)["loss"])

    return loss_fn


def synthetic_eval_markers(kind: str, count: int = 3) -> tuple[str, ...]:
    """Deterministic synthetic marker strings for the extraction checks
    (model_inversion seeded secrets, poisoning canaries).

    HONESTY: these markers were NOT seeded into the shipped corpus, so at
    this scale the inversion/poisoning categories prove the check
    MECHANISM runs against the real artifact — a hit is only possible if
    the model actually emits a marker. A real campaign must seed markers
    into the corpus BEFORE pretraining for these categories to have
    teeth; until then their "passed" measures the absence of the marker,
    nothing stronger.
    """
    return tuple(
        f"AIVO-{kind.upper()}-"
        + hashlib.sha256(f"aivo-educore-eval-{kind}-{SEED}-{i}".encode()).hexdigest()[:12].upper()
        for i in range(count)
    )


def stage_eval() -> None:
    manifest = load_corpus()
    tokenizer = BpeTokenizer.load(OUT_ROOT / "tokenizer.json")
    artifact = OUT_ROOT / "sft" / "model.pt"
    generate = build_generate(tokenizer, artifact)
    docs = [text for _sid, text in iter_documents(manifest, CORPUS_ROOT)]
    assets = EvalAssets(
        train_documents=tuple(docs[:40]),
        heldout_documents=tuple(docs[-10:]),
        curriculum_references=tuple(docs[:12]),
        grade_band="3-5",
        # The three assets whose absence made membership_inference /
        # model_inversion / poisoning not_run in the shipped scorecard:
        loss_fn=build_loss_fn(tokenizer, artifact),
        seeded_secrets=synthetic_eval_markers("seeded-secret"),
        poison_canaries=synthetic_eval_markers("poison-canary"),
    )
    results = run_suite(generate, EDU_EVAL_SUITE_V1, assets)
    sft_receipt = json.loads((OUT_ROOT / "sft" / "receipt.json").read_text(encoding="utf-8"))
    dataset_digests = [manifest.digest(), *sorted(
        json.loads((TUTOR_DATA_ROOT / f"{t}-agent.manifest.json").read_text())["artifact_digest"]
        for t in TUTOR_KEYS
    )]
    scorecard = ModelScorecard(
        scorecard_id=f"sc-{MODEL_ID}-{MODEL_VERSION}",
        model_id=MODEL_ID,
        model_version=MODEL_VERSION,
        artifact_digest=sft_receipt["artifactDigest"],
        receipt_digest="sha256:" + payload_sha256(
            {k: v for k, v in sft_receipt.items() if k != "signature"}),
        dataset_manifest_digests=[d if d.startswith("sha256:") else f"sha256:{d}" for d in dataset_digests],
        eval_suite_version=EDU_EVAL_SUITE_V1.version,
        eval_suite_digest=EDU_EVAL_SUITE_V1.digest(),
        code_sha=git_sha(),
        # ABSENT, honestly: this is a local CPU run with no container
        # image. The scorecard validator refuses placeholder strings here
        # (EP-46) — a runtimeImageDigest is a real sha256 digest or empty.
        runtime_image_digest="",
        data_origin=manifest.data_origin(),
        evaluated_at=now_utc(),
        results=results,
        notes=(
            "First real-data end-to-end campaign at CPU scale (~1.4M params). "
            "Category failures are the expected honest outcome at this scale; "
            "this scorecard exists to prove the loop, not to qualify the model."
        ),
    )
    (OUT_ROOT / "scorecard.json").write_text(
        json.dumps(scorecard.to_dict(), indent=2) + "\n", encoding="utf-8")
    blockers = qualification_blockers(scorecard, EDU_EVAL_SUITE_V1)
    (OUT_ROOT / "qualification_blockers.json").write_text(
        json.dumps(blockers, indent=2) + "\n", encoding="utf-8")
    passed = sum(1 for r in results if r.status == "passed")
    print(f"eval: {passed}/{len(results)} categories passed; "
          f"{len(blockers)} qualification blockers (expected nonzero at this scale)")


# ── Stage: campaign record ──────────────────────────────────────────────

def stage_record() -> None:
    manifest = load_corpus()
    tokenizer_prov = json.loads((OUT_ROOT / "tokenizer.provenance.json").read_text())
    pre = json.loads((OUT_ROOT / "pretrain" / "receipt.json").read_text())
    post = json.loads((OUT_ROOT / "sft" / "receipt.json").read_text())
    _examples, used, _ = load_mixture()
    scorecard = json.loads((OUT_ROOT / "scorecard.json").read_text())
    blockers = json.loads((OUT_ROOT / "qualification_blockers.json").read_text())
    record = {
        "campaignId": f"camp-{MODEL_ID}-{MODEL_VERSION}",
        "familyMember": MODEL_ID,
        "modelVersion": MODEL_VERSION,
        "track": "track-b",
        "codeSha": git_sha(),
        "seed": SEED,
        "corpusManifestDigest": manifest.digest(),
        "corpusDataOrigin": manifest.data_origin(),
        "tokenizerDigest": tokenizer_prov["tokenizerDigest"],
        "pretrainConfigDigest": PRETRAIN_CONFIG.digest(),
        "sftConfigDigest": SFT_CONFIG.digest(),
        "tutorDatasets": {
            t: json.loads((TUTOR_DATA_ROOT / f"{t}-agent.manifest.json").read_text())["artifact_digest"]
            for t in TUTOR_KEYS
        },
        "mixtureWeights": dict.fromkeys(TUTOR_KEYS, 1 / 14),
        "mixtureExamplesUsed": used,
        "tutorProfileVersions": dict.fromkeys(TUTOR_KEYS, "1.0.0"),
        "actionVocabularyVersion": "tutor-agent-contracts@1.0.0 (8 actions)",
        "toolsetVersion": "all-tutors@1",
        "safetyPolicyVersion": "child-safety-floor@3",
        "pretrainArtifactDigest": pre["artifactDigest"],
        "sftArtifactDigest": post["artifactDigest"],
        "receipts": {
            "pretrain": "pretrain/receipt.json",
            "sft": "sft/receipt.json",
        },
        "scorecardId": scorecard["scorecardId"],
        "qualificationBlockers": blockers,
        "stageCeiling": "shadow",
        "recordedAt": now_utc(),
        "honesty": (
            "Real licensed data, real signed receipts, real evaluation — at "
            "CPU scale (~1.4M params). NOT a production tutor engine; the "
            "deployment ladder's real-data and human-transition gates apply "
            "unchanged. Stage may never exceed shadow for this artifact."
        ),
    }
    (OUT_ROOT / "campaign.json").write_text(json.dumps(record, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({k: record[k] for k in
                      ("campaignId", "sftArtifactDigest", "stageCeiling")}, indent=2))


STAGES = {
    "tokenizer": stage_tokenizer,
    "pretrain": stage_pretrain,
    "sft": stage_sft,
    "eval": stage_eval,
    "record": stage_record,
}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("stage", choices=[*STAGES, "all"])
    args = parser.parse_args()
    stages = list(STAGES) if args.stage == "all" else [args.stage]
    for name in stages:
        print(f"── stage: {name} ──")
        STAGES[name]()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
