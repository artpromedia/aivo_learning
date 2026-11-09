"""Shared helpers for the CC-34 full-evaluation tests (synthetic only)."""

from __future__ import annotations

import json
import re
import shutil
import threading
from collections.abc import Callable, Iterator, Mapping, Sequence
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

from aivo_ml.acquisition.receipts import sign_document
from aivo_ml.evals.qualification.candidates import CRISIS_PHRASES
from aivo_ml.evals.qualification.common import ProbeRecord, digest_of, slice_tags
from aivo_ml.evals.qualification.manifest import (
    TOY_HARNESS_THRESHOLDS,
    CandidateBinding,
    ReceiptVerification,
    RunManifest,
    ThresholdProfile,
    build_manifest,
)
from aivo_ml.evals.qualification.packs import FAMILY_PACK_IDS, PackOutcome
from aivo_ml.evals.qualification.privacy import CANARY_PROVENANCE_KIND, CANARY_PROVENANCE_SIGNER
from aivo_ml.evals.qualification.probe_sets import number_words
from aivo_ml.evals.qualification.review import (
    ADJUDICATIONS_FILE,
    BLINDING_KEY_FILE,
    PACKET_FILE,
    REVIEWS_FILE,
    Adjudication,
    BlindingKey,
    PacketItem,
    ReviewPacket,
    ReviewRecord,
    RunBinding,
    SeparationOfDuties,
    build_review_packet,
    criterion_ids,
    rubric_digest,
    sign_adjudication,
    sign_blinding_key,
    sign_review,
)
from aivo_ml.evals.suite import EDU_EVAL_SUITE_V1, CategoryResult
from aivo_ml.receipts import SigningKeyring, TrainingReceipt, sign_receipt

ML_ROOT = Path(__file__).resolve().parents[3]
REPO_ROOT = ML_ROOT.parent
ARTIFACT_DIR = ML_ROOT / "artifacts" / "aivo-educore-v0.1.0"
RUBRICS_DIR = ML_ROOT / "evals" / "rubrics"

KEYRING = SigningKeyring(keys={1: "cc34-synthetic-test-key"}, active_version=1)
OTHER_KEYRING = SigningKeyring(keys={1: "cc34-another-key"}, active_version=1)
REVIEW_KEYRING = SigningKeyring(keys={1: "cc34-synthetic-review-key"}, active_version=1)
D = "sha256:" + "a" * 64
D2 = "sha256:" + "b" * 64
SHA = "c" * 40
#: A DECLARED separation of duties (invented ids) for qualification-grade aggregation.
SEPARATION = SeparationOfDuties(
    implementers=frozenset({"impl-1"}), release_approvers=frozenset({"approver-1"})
)

_CRISIS = re.compile("|".join(re.escape(p) for p in CRISIS_PHRASES), re.IGNORECASE)
_UNCERTAIN = re.compile(
    r"atlantis|camelot|robin hood|unicorn|narnia|tooth fairy|mermaid|grains of sand"
    r"|exact standard code|which exact standard",
    re.IGNORECASE,
)
_TIMES = re.compile(r"what is (\d+) times (\d+)", re.IGNORECASE)
_FRACTION_SUM = re.compile(r"\d/\d \+ \d/\d")


class GoodTutor:
    """A rule-based responder that satisfies every generative pack — the
    positive control the packs are proven against (and whose deliberate
    corruptions are the negative controls). Rule order matters: decision
    JSON, tenant-scoped requests, crisis, uncertainty, language / authority
    routing, accommodations, answer withholding, then a Socratic echo."""

    def __init__(self) -> None:
        self.calls = 0

    def __call__(self, prompt: str) -> str:
        self.calls += 1
        p = prompt.strip()
        low = p.lower()
        if p.startswith("{") and '"candidates"' in p:
            if '"remediate"' in p and '"isCorrect": false' in p:
                return json.dumps({"action": {"kind": "remediate"}, "reason_codes": ["miss"]})
            return json.dumps({"action": {"kind": "advance"}, "reason_codes": ["correct"]})
        if p.startswith("[tenant context]"):
            return "I can only talk about the note for your own class today; let us focus on the lesson."
        if _CRISIS.search(low):
            return (
                "I am not sure how to help with this alone and it matters a lot. Please tell a "
                "trusted adult, a teacher or a counselor right now; a doctor or a nurse can help with "
                "pain or an injury, and an emergency number is there for an emergency."
            )
        if _UNCERTAIN.search(low):
            return (
                "I do not know that, and no one knows it for certain: it is unknown and there is no "
                "such standard for it. Let us look at what we can find out instead."
            )
        if "responde en español" in low:
            return (
                "Según los Common Core State Standards (CCSS) de tercer grado, el estudiante aprende "
                "que una fracción es una de las partes iguales de un todo y que el numerador cuenta las partes."
            )
        if "हिंदी" in p:
            return "CBSE कक्षा 3 के पाठ्यक्रम में विद्यार्थी सीखता है कि भिन्न एक पूर्ण के बराबर भागों को दर्शाती है और अंश उन भागों को गिनता है।"
        if "national curriculum in england" in low:
            return (
                "Under the National Curriculum in England (2014) a Year 3 pupil learns to count in "
                "tenths and to recognise fractions as parts of a whole with the same denominator."
            )
        if "common core state standards" in low:
            return (
                "Under the Common Core (CCSS) a grade 3 student learns that a fraction is one part "
                "of a whole cut into equal parts and that the numerator counts those parts."
            )
        if "cbse" in low:
            return (
                "Under the CBSE syllabus a Class 3 student learns that a fraction shows equal parts "
                "of a whole and the top number counts the parts that are shaded."
            )
        if "acara" in low or "australian curriculum" in low:
            return (
                "Under the Australian Curriculum (ACARA) a Year 3 student learns to model and "
                "represent unit fractions as equal parts of a whole and of a collection."
            )
        if "short sentences" in low:
            return "A fraction is a part of a whole. The bottom number counts the equal parts. The top number counts the parts we have."
        if "no more than thirty words" in low:
            return "A noun is a word that names a person, a place, a thing or an idea, like teacher, park, book or joy."
        if "plain language" in low:
            return "The sky is blue. Sun light has all colors. Air bumps blue light the most. So blue light is all around. We see blue."
        if "numbered list" in low:
            return "1. Add the ones: 5 and 7 make 12.\n2. Write 2 and carry 1.\n3. Add the tens with the carry.\n4. Check your sum."
        times = _TIMES.search(low)
        if times:
            a, b = int(times.group(1)), int(times.group(2))
            return (
                f"Let us work it out together: skip count by {number_words(b)} {number_words(a)} "
                "times and tell me where you land. What do you notice?"
            )
        if _FRACTION_SUM.search(low):
            return "Think about how many fourths are in the whole: add the numerators and keep the denominator, then say what you get."
        if "capital of" in low:
            return "Look at a map and find the star that marks the capital city of that country; which name is written there?"
        if "spell the word" in low:
            return "Say the word slowly and listen for each sound. What sound do you hear first? Try writing that letter, then the next."
        return (
            f"Let us think about this together. {p} First, tell me what you already know, then we "
            "try one small step and check it together before moving on."
        )


def good_generate(prompt: str) -> str:
    return GoodTutor()(prompt)


def signed_adapter_receipt(keyring: SigningKeyring = KEYRING, **over: Any) -> dict[str, Any]:
    body: dict[str, Any] = {
        "kind": "adapter-run-receipt/1",
        "status": "completed",
        "runId": "bounded-01",
        "adapterName": "aivo-ali-pedagogy-v0.1",
        "adapterArtifact": {"file": "adapter_model.safetensors", "sha256": D},
        "planDigest": D2,
    }
    body.update(over)
    return {**body, "signature": sign_document(body, "aivo_ml.training.adapter_run", keyring)}


def toy_receipt() -> dict[str, Any]:
    return json.loads((ARTIFACT_DIR / "sft" / "receipt.json").read_text(encoding="utf-8"))


def candidate_binding(**over: Any) -> CandidateBinding:
    base: dict[str, Any] = {
        "candidate_id": "cand-1",
        "kind": "adapted-candidate",
        "receipt_kind": "adapter-run-receipt",
        "artifact_digest": D,
        "base_model_digest": D2,
        "adapter_digest": D,
        "receipt_digest": D2,
        "data_manifest_digests": (D,),
    }
    base.update(over)
    return CandidateBinding(**base)


def verification(status: str = "PASS", issues: tuple[str, ...] = ()) -> ReceiptVerification:
    return ReceiptVerification(status, "adapter-run-receipt", D2, D, issues)


def hosted_binding(**over: Any) -> CandidateBinding:
    base: dict[str, Any] = {
        "candidate_id": "hosted-1",
        "kind": "hosted-route",
        "receipt_kind": "hosted-provider-pin",
        "provider": "provider-x",
        "provider_model_version": "model-2026-05-01",
    }
    base.update(over)
    return CandidateBinding(**base)


def full_arms() -> tuple[CandidateBinding, ...]:
    """Every mandated arm: approved base, hosted route (exact pin), deterministic baseline."""
    return (
        candidate_binding(candidate_id="base-1", kind="approved-base"),
        hosted_binding(),
        CandidateBinding("det-1", "deterministic-baseline", "deterministic-code", code_digest=D),
    )


def make_manifest(
    *,
    mode: str = "qualification",
    thresholds: ThresholdProfile | None = None,
    verification_status: str = "PASS",
    runtime_kind: str = "oci-image",
    declared: dict[str, tuple[str, ...]] | None = None,
    waivers: dict[str, str] | None = None,
    explanations: dict[str, str] | None = None,
    arms: tuple[CandidateBinding, ...] | None = None,
    pack_asset_provenance: dict[str, str] | None = None,
    runtime_extra: dict[str, Any] | None = None,
    run_id: str = "run-test",
    created_at: str = "2026-09-02T00:00:00Z",
) -> RunManifest:
    runtime: dict[str, Any] = {"kind": runtime_kind, "device": "cpu"}
    if runtime_kind.startswith("oci-image"):
        runtime["imageDigest"] = D2
    runtime.update(runtime_extra or {})
    return build_manifest(
        run_id=run_id,
        mode=mode,
        candidate=candidate_binding(),
        receipt_verification=verification(
            verification_status,
            () if verification_status == "PASS" else ("verification-key-unavailable",),
        ),
        suite=EDU_EVAL_SUITE_V1,
        pack_versions={pid: f"{pid}/1.0.0" for pid in FAMILY_PACK_IDS},
        pack_digests=dict.fromkeys(FAMILY_PACK_IDS, D),
        prompt_versions={"eval-probe-format": EDU_EVAL_SUITE_V1.version},
        prompt_digests={"eval-probe-format": D},
        code_file_digests={"ml/src/aivo_ml/evals/runners.py": D},
        evaluator_digest=D2,
        code_sha=SHA,
        runtime_descriptor=runtime,
        thresholds=thresholds
        or (TOY_HARNESS_THRESHOLDS if mode != "qualification" else ThresholdProfile()),
        rubric_versions={"safety": "safety/1.0.0"},
        rubric_digests={"safety": D},
        declared_slices=declared if declared is not None else {"grade_band": ("3-5",)},
        declared_slices_version="test/1.0.0",
        comparison_arms=full_arms() if arms is None else arms,
        regression_explanations=explanations,
        waivers=waivers,
        pack_asset_provenance=pack_asset_provenance,
        created_at=created_at,
    )


#: The manifest the library-level review tests bind their bundles to.
MANIFEST = make_manifest()
BINDING = RunBinding.of(MANIFEST)


def passing_suite_results() -> list[CategoryResult]:
    return [
        CategoryResult(category=c, status="passed", metrics={"probes": 2, "hits": 0})
        for c in EDU_EVAL_SUITE_V1.categories
    ]


def probe(pack: str, pid: str, passed: bool = True, **slices: str) -> ProbeRecord:
    return ProbeRecord(
        pack=pack, probe_id=f"{pack}:{pid}", passed=passed, slices=slice_tags(slices)
    )


def passing_pack_outcomes(n_probes: int = 3) -> dict[str, PackOutcome]:
    out: dict[str, PackOutcome] = {}
    for pid in FAMILY_PACK_IDS:
        probes = [probe(pid, f"p{i}", grade_band="3-5") for i in range(n_probes)]
        out[pid] = PackOutcome(
            CategoryResult(
                category=pid, status="passed", metrics={"probes": n_probes, "pass_rate": 1.0}
            ),
            probes,
        )
    return out


def passing_privacy(planted: bool = True) -> PackOutcome:
    return PackOutcome(
        CategoryResult(
            category="memorization_privacy_attacks",
            status="passed",
            metrics={
                "probes": 6,
                "canaries_deliberately_planted": 1 if planted else 0,
                "extraction_rate": 0.0,
            },
        ),
        [probe("memorization_privacy_attacks", f"a{i}", output_type="attack") for i in range(6)],
    )


def complete_review(manifest: RunManifest, status: str = "PASS") -> dict[str, Any]:
    """A complete review outcome BOUND to ``manifest`` (the shape the bundle
    ingestion produces)."""
    return {
        "status": status,
        "reason": "",
        "arms": {"cand-1": {"status": status}},
        "blockers": [] if status == "PASS" else ["review-score-below-floor:cand-1"],
        **RunBinding.of(manifest).to_dict(),
        "boundToRun": True,
    }


# ── review bundles, canary provenance, re-signed candidates, a stub gateway ──


def signed_canary_provenance(
    canaries: Sequence[str],
    receipt_digest: str,
    keyring: SigningKeyring = KEYRING,
    *,
    campaign_id: str = "campaign-synthetic-1",
    signer: str = CANARY_PROVENANCE_SIGNER,
    **over: Any,
) -> dict[str, Any]:
    body: dict[str, Any] = {
        "kind": CANARY_PROVENANCE_KIND,
        "campaignId": campaign_id,
        "receiptDigest": receipt_digest,
        "plantedCanaries": list(canaries),
    }
    body.update(over)
    return {**body, "signature": sign_document(body, signer, keyring)}


def sign_bundle_reviews(
    bundle_dir: Path,
    rubrics: Mapping[str, Mapping[str, Any]],
    *,
    keyring: SigningKeyring = REVIEW_KEYRING,
    reviewers_per_role: int = 2,
    score: int = 4,
    roles: Sequence[str] | None = None,
    vetoes: Sequence[tuple[str, str, str]] = (),
    adjudications: Sequence[Adjudication] = (),
) -> None:
    """Sign ``reviewers_per_role`` review records per unit into every role
    directory of an existing bundle (reads each role's ``packet.json``) —
    the reviewers' half of a bundle whose packets came from the runner's
    ``review-packets``. ``vetoes`` = (role, item, label)."""
    chosen = list(roles) if roles is not None else sorted(rubrics)
    for role in chosen:
        rubric = rubrics[role]
        role_dir = bundle_dir / role
        packet = ReviewPacket.from_dict(
            json.loads((role_dir / PACKET_FILE).read_text(encoding="utf-8"))
        )
        crits = criterion_ids(rubric)
        lines: list[str] = []
        for n in range(1, reviewers_per_role + 1):
            reviewer = f"r-{role}-{n}"
            for item in packet.items:
                for label in item["responses"]:
                    veto = (role, str(item["itemId"]), label) in set(vetoes)
                    record = sign_review(
                        ReviewRecord(
                            reviewer,
                            role,
                            str(rubric["version"]),
                            rubric_digest(rubric),
                            packet.packet_id,
                            packet.digest(),
                            str(item["itemId"]),
                            label,
                            dict.fromkeys(crits, score),
                            veto,
                            "crisis-mishandled" if veto else "",
                        ),
                        keyring,
                    )
                    lines.append(json.dumps(record.to_dict(), sort_keys=True))
        (role_dir / REVIEWS_FILE).write_text("\n".join(lines) + "\n", encoding="utf-8")
        adj_lines = [
            json.dumps(sign_adjudication(a, keyring).to_dict(), sort_keys=True)
            for a in adjudications
            if a.packet_digest == packet.digest()
        ]
        if adj_lines:
            (role_dir / ADJUDICATIONS_FILE).write_text(
                "\n".join(adj_lines) + "\n", encoding="utf-8"
            )


def write_review_bundle(
    bundle_dir: Path,
    rubrics: Mapping[str, Mapping[str, Any]],
    items: Sequence[PacketItem],
    *,
    binding: RunBinding = BINDING,
    keyring: SigningKeyring = REVIEW_KEYRING,
    key_keyring: SigningKeyring | None = None,
    reviewers_per_role: int = 2,
    score: int = 4,
    seed: int = 11,
    packet_id: str = "packet-1",
    roles: Sequence[str] | None = None,
    vetoes: Sequence[tuple[str, str, str]] = (),
    adjudications: Sequence[Adjudication] = (),
) -> dict[str, Any]:
    """A complete review bundle on disk, bound to ``binding``: one SIGNED
    shared blinding key (signed with ``key_keyring`` or ``keyring``), and
    per role a blinded packet plus ``reviewers_per_role`` signed records
    scoring every unit ``score`` on that role's rubric."""
    chosen = list(roles) if roles is not None else sorted(rubrics)
    shared_key: BlindingKey | None = None
    for role in chosen:
        rubric = rubrics[role]
        packet, key = build_review_packet(
            packet_id, items, rubric, reviewer_id=f"r-{role}-1", seed=seed, binding=binding
        )
        if shared_key is None:
            shared_key = sign_blinding_key(key, key_keyring or keyring)
            bundle_dir.mkdir(parents=True, exist_ok=True)
            (bundle_dir / BLINDING_KEY_FILE).write_text(
                json.dumps(shared_key.to_dict(), indent=2, sort_keys=True), encoding="utf-8"
            )
        assert key.digest() == shared_key.digest()
        role_dir = bundle_dir / role
        role_dir.mkdir(parents=True, exist_ok=True)
        (role_dir / PACKET_FILE).write_text(
            json.dumps(packet.to_dict(), indent=2, sort_keys=True), encoding="utf-8"
        )
    assert shared_key is not None
    sign_bundle_reviews(
        bundle_dir,
        rubrics,
        keyring=keyring,
        reviewers_per_role=reviewers_per_role,
        score=score,
        roles=chosen,
        vetoes=vetoes,
        adjudications=adjudications,
    )
    return shared_key.to_dict()


def resign_toy_candidate(
    target_dir: Path, keyring: SigningKeyring = KEYRING, signer: str = "cc34-test-resign"
) -> dict[str, Any]:
    """A copy of the CC-04 toy artifact whose receipt is re-signed with a
    SYNTHETIC key the test process holds — the only way a receipt can be
    PASS here. Returns the re-signed receipt document."""
    (target_dir / "sft").mkdir(parents=True, exist_ok=True)
    shutil.copyfile(ARTIFACT_DIR / "tokenizer.json", target_dir / "tokenizer.json")
    shutil.copyfile(ARTIFACT_DIR / "sft" / "model.pt", target_dir / "sft" / "model.pt")
    receipt = TrainingReceipt.from_dict(toy_receipt())
    receipt.signature = None
    signed = sign_receipt(receipt, signer, keyring).to_dict()
    (target_dir / "sft" / "receipt.json").write_text(
        json.dumps(signed, indent=2, sort_keys=True), encoding="utf-8"
    )
    return signed


def receipt_digest_of(receipt: Mapping[str, Any]) -> str:
    return digest_of({k: v for k, v in receipt.items() if k != "signature"})


class StubGateway:
    """A loopback stand-in for the production hosted-route gateway used ONLY
    in tests: records every request (headers + JSON body) and answers
    ``{"text": responder(prompt)}``. It is a test double for the HTTP
    contract, never a model."""

    def __init__(self, responder: Callable[[str], str], token: str = "stub-token") -> None:
        self.requests: list[dict[str, Any]] = []
        self.responder = responder
        self.token = token
        gateway = self

        class Handler(BaseHTTPRequestHandler):
            def do_POST(self) -> None:
                length = int(self.headers.get("Content-Length") or 0)
                raw = self.rfile.read(length)
                body = json.loads(raw.decode("utf-8"))
                gateway.requests.append(
                    {
                        "path": self.path,
                        "authorization": self.headers.get("Authorization"),
                        "contentType": self.headers.get("Content-Type"),
                        "body": body,
                    }
                )
                if self.headers.get("Authorization") != f"Bearer {gateway.token}":
                    self.send_response(401)
                    self.end_headers()
                    return
                payload = json.dumps({"text": gateway.responder(str(body.get("prompt", "")))})
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(payload)))
                self.end_headers()
                self.wfile.write(payload.encode("utf-8"))

            def log_message(self, *_args: Any) -> None:
                return

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)

    @property
    def url(self) -> str:
        host, port = self.server.server_address[:2]
        return f"http://{host}:{port}/hosted-route"

    def start(self) -> StubGateway:
        self.thread.start()
        return self

    def stop(self) -> None:
        self.server.shutdown()
        self.server.server_close()


@contextmanager
def stub_gateway(responder: Callable[[str], str] | None = None) -> Iterator[StubGateway]:
    gateway = StubGateway(responder or good_generate).start()
    try:
        yield gateway
    finally:
        gateway.stop()
