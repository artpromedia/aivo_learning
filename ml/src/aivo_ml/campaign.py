"""Training-campaign runner (Phase 4 — the execution half of the state
machine).

The campaign SERVICE (model-serving-svc /internal/model-program) owns
state and evidence; this runner owns execution. It claims a QUEUED
campaign over the API with the narrow runner token, RE-VALIDATES every pin
fail-closed (config digest, corpus manifest digest, shard hashes, license
gate), executes the canonical Track-B pipeline — dedup → contamination →
tokenizer → content-addressed token shards → memory-mapped dataset →
pretrain — signs the training receipt, and submits it for the service to
verify. Training NEVER runs inside an API service process; this module is
what runs inside the Kubernetes Job (infra/k8s/training-campaign-job.yaml)
or on an operator's training host.

A runner cannot invent completion: without the receipt signing key it
cannot sign, and without exactly the pinned corpus/config it signs a
receipt the service refuses. Every failure is reported (`fail`) with its
reason — a crashed runner leaves a lease that expires into reclaimability.

Stdlib HTTP (urllib) on purpose: the runner's dependency surface is the
training stack it already needs, nothing more.

Job kinds (C07): a campaign row names its ``job_kind``. ``track-b-pretrain``
is the pipeline above, unchanged; ``qlora-adaptation`` is dispatched to
:func:`aivo_ml.adaptation_campaign.run_adaptation_campaign` — the governed
QLoRA envelope (``run_qlora``) with remote checkpoint persistence, candidate
export, remote readback verification and evaluation. ``claim`` filters by
the kinds this runner can execute (``--job-kinds``); the claim response
names the campaign's ``jobKind``; ``heartbeat`` / ``suspend`` carry the
runner's ``progress`` document; ``complete`` carries the exported
``candidate`` beside the receipt for adaptation jobs.

Authentication to the campaign service (CC-05 — workload identity): when
`AIVO_WORKLOAD_TOKEN_FILE` names a projected service-account token
(audience `model-serving:campaign.run`) it is sent as `Authorization:
Bearer` on every call, re-read per call so kubelet rotation needs no
restart; the file is then authoritative — an unreadable file fails the
call closed rather than falling back to a static secret. Without a token
file the legacy narrow `x-runner-token` (`AIVO_TRAINING_RUNNER_TOKEN`) is
used, which the service accepts only in its static/dual modes. Neither
credential is ever logged.

Standalone (RunPod) workers (C02 — worker credentials): a Docker-managed
Pod has no projected token. It holds instead the WORKER CREDENTIAL the
control plane issued at claim time — bound to one campaign attempt,
audience `model-serving:campaign.run`, expiring — named by
`AIVO_WORKER_CREDENTIAL_FILE` (authoritative when set; the RunPod secret
reference is materialised into that file, never the RunPod API key). It is
presented as `Authorization: AivoWorker <token>`; every claim / heartbeat
response that carries a rotated `workerCredential` is written back to the
file ATOMICALLY (temp file + rename, 0600) so a restart resumes with the
newest credential and `claim` re-attaches to the bound campaign.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import logging
import os
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Protocol

from aivo_ml.corpus.contamination import quarantine, scan_contamination
from aivo_ml.corpus.dedup import apply_dedup, deduplicate
from aivo_ml.corpus.manifest import (
    CorpusManifest,
    CorpusRejected,
    iter_documents,
    require_valid,
    verify_shards,
)
from aivo_ml.corpus.shards import MemmapTokenDataset, build_token_shards
from aivo_ml.receipts import SigningUnavailable, TrainingInputs, sign_receipt
from aivo_ml.tokenizer.bpe import train_bpe
from aivo_ml.training.config import (
    ConfigRejected,
    TrainingConfig,
    require_valid as require_valid_config,
)

logger = logging.getLogger("aivo-ml.campaign")

#: The typed job kinds (twin of model_serving_svc.model_program.CAMPAIGN_JOB_KINDS).
CAMPAIGN_JOB_KINDS: tuple[str, ...] = ("track-b-pretrain", "qlora-adaptation")
DEFAULT_JOB_KIND = "track-b-pretrain"


class ArtifactStoreLike(Protocol):
    def put(self, key: str, source: Path) -> dict[str, Any]: ...

    def identity(self) -> str: ...


class CampaignProtocolError(RuntimeError):
    """The service refused a runner call. Carries the HTTP status + body."""

    def __init__(self, status: int, body: str):
        super().__init__(f"campaign service refused ({status}): {body}")
        self.status = status
        self.body = body


class WorkloadTokenUnavailable(CampaignProtocolError):
    """`AIVO_WORKLOAD_TOKEN_FILE` is configured but holds no token. Fails the
    call closed (status 0) — never a silent downgrade to a static secret."""

    def __init__(self, path: str):
        super().__init__(0, f"workload-token-unavailable: {path!r} is unreadable or empty")


class WorkerCredentialUnavailable(CampaignProtocolError):
    """`AIVO_WORKER_CREDENTIAL_FILE` is configured but holds no usable
    credential. Fails closed (status 0) — never a downgrade to another secret."""

    def __init__(self, path: str):
        super().__init__(0, f"worker-credential-unavailable: {path!r} is unreadable or empty")


WORKER_CREDENTIAL_FILE_ENV = "AIVO_WORKER_CREDENTIAL_FILE"
#: Bootstrap only: the initial credential (the claim's `workerCredential`
#: JSON, or its bare token) delivered by a RunPod secret reference. It seeds
#: the credential FILE once, when that file does not exist yet; rotations
#: are file-only from then on and the variable is never read again.
WORKER_CREDENTIAL_SEED_ENV = "AIVO_WORKER_CREDENTIAL"
WORKER_SCHEME = "AivoWorker"


def read_worker_credential(path: str) -> str | None:
    """The token in a worker-credential file: either the claim's JSON
    document (`{"token": ...}`) or a bare token. `None` when unreadable/empty."""
    try:
        raw = Path(path).read_text(encoding="utf-8").strip()
    except OSError:
        return None
    if not raw:
        return None
    if raw.startswith("{"):
        try:
            document = json.loads(raw)
        except ValueError:
            return None
        token = document.get("token") if isinstance(document, dict) else None
        return token.strip() if isinstance(token, str) and token.strip() else None
    return raw


def store_worker_credential(path: str, document: dict[str, Any]) -> None:
    """Persist a (rotated) credential document ATOMICALLY: written to a
    sibling temp file with mode 0600, then renamed over the target, so a
    crash mid-write can never leave a truncated credential behind."""
    target = Path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    tmp = target.with_name(target.name + ".tmp")
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            json.dump(document, handle, sort_keys=True)
            handle.flush()
            os.fsync(handle.fileno())
    except BaseException:
        tmp.unlink(missing_ok=True)
        raise
    os.replace(tmp, target)


def seed_worker_credential_file(env: dict[str, str] | None = None) -> str | None:
    """Bootstrap: when `AIVO_WORKER_CREDENTIAL_FILE` is set and the file does
    not exist yet, materialise `AIVO_WORKER_CREDENTIAL` (secret reference)
    into it. Returns the file path when configured. Never logs the value."""
    source = os.environ if env is None else env
    path = source.get(WORKER_CREDENTIAL_FILE_ENV, "").strip() or None
    if path is None:
        return None
    seed = source.get(WORKER_CREDENTIAL_SEED_ENV, "").strip()
    if seed and not Path(path).exists():
        document: dict[str, Any]
        if seed.startswith("{"):
            try:
                parsed = json.loads(seed)
            except ValueError:
                parsed = None
            document = parsed if isinstance(parsed, dict) else {"token": seed}
        else:
            document = {"token": seed}
        store_worker_credential(path, document)
    return path


@dataclass
class CampaignClient:
    """Narrow runner client for the campaign service (`campaign.run` scope)."""

    base_url: str
    runner_token: str
    runner_id: str
    timeout_seconds: float = 30.0
    #: Projected workload assertion (CC-05). When set it is authoritative.
    workload_token_file: str | None = None
    #: Worker credential file (C02, standalone workers). Takes precedence
    #: over everything else when set; rotations are written back to it.
    worker_credential_file: str | None = None

    def _auth_headers(self) -> dict[str, str]:
        if self.worker_credential_file:
            token = read_worker_credential(self.worker_credential_file)
            if not token:
                raise WorkerCredentialUnavailable(self.worker_credential_file)
            return {"authorization": f"{WORKER_SCHEME} {token}"}
        if self.workload_token_file:
            try:
                token = Path(self.workload_token_file).read_text(encoding="utf-8").strip()
            except OSError:
                token = ""
            if not token:
                raise WorkloadTokenUnavailable(self.workload_token_file)
            return {"authorization": f"Bearer {token}"}
        return {"x-runner-token": self.runner_token}

    def _post(self, path: str, payload: dict[str, Any]) -> dict[str, Any]:
        url = self.base_url.rstrip("/") + path
        body = json.dumps({"runnerId": self.runner_id, **payload}).encode("utf-8")
        request = urllib.request.Request(  # noqa: S310 — operator-configured internal URL
            url,
            data=body,
            method="POST",
            headers={"content-type": "application/json", **self._auth_headers()},
        )
        try:
            with urllib.request.urlopen(  # noqa: S310
                request, timeout=self.timeout_seconds
            ) as response:
                out = json.loads(response.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            raise CampaignProtocolError(exc.code, exc.read().decode("utf-8", "replace")) from None
        self._persist_rotation(out)
        return out

    def _persist_rotation(self, response: Any) -> None:
        """A claim / heartbeat response may carry a rotated `workerCredential`;
        with a credential file configured it becomes the file's content."""
        if not self.worker_credential_file or not isinstance(response, dict):
            return
        document = response.get("workerCredential")
        if isinstance(document, dict) and isinstance(document.get("token"), str):
            store_worker_credential(self.worker_credential_file, document)

    def claim(self, job_kinds: Sequence[str] | None = None) -> dict[str, Any] | None:
        """Claim the next campaign this runner may execute. ``job_kinds``
        narrows the queue (C07); the claimed document carries ``job_kind``
        from the service's ``jobKind`` (defaulting to Track-B for a service
        that predates typed jobs)."""
        payload: dict[str, Any] = {}
        if job_kinds is not None:
            payload["jobKinds"] = sorted(set(job_kinds))
        out = self._post("/internal/model-program/campaigns/claim", payload)
        if not out.get("claimed"):
            return None
        campaign = dict(out.get("campaign") or {})
        campaign["job_kind"] = str(
            out.get("jobKind") or campaign.get("job_kind") or DEFAULT_JOB_KIND
        )
        return campaign

    def heartbeat(self, campaign_id: str, progress: dict[str, Any] | None = None) -> None:
        payload: dict[str, Any] = {}
        if progress is not None:
            payload["progress"] = progress
        self._post(f"/internal/model-program/campaigns/{campaign_id}/heartbeat", payload)

    def suspend(
        self,
        campaign_id: str,
        checkpoint: dict[str, Any],
        progress: dict[str, Any] | None = None,
    ) -> None:
        """Clean preemption: the checkpoint REFERENCE (never bytes) and the
        runner's last progress; the campaign becomes claimable again."""
        payload: dict[str, Any] = {"checkpoint": checkpoint}
        if progress is not None:
            payload["progress"] = progress
        self._post(f"/internal/model-program/campaigns/{campaign_id}/suspend", payload)

    def complete(
        self,
        campaign_id: str,
        artifact_digest: str,
        receipt: dict[str, Any],
        candidate: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        payload: dict[str, Any] = {"artifactDigest": artifact_digest, "receipt": receipt}
        if candidate is not None:
            payload["candidate"] = candidate
        return self._post(f"/internal/model-program/campaigns/{campaign_id}/complete", payload)

    def fail(self, campaign_id: str, reason: str) -> None:
        self._post(
            f"/internal/model-program/campaigns/{campaign_id}/fail",
            {"reason": reason[:2000]},
        )


class _Heartbeat:
    """Background lease keeper while the training loop holds the GIL-free
    torch stages. Daemon thread; stops with the run. ``progress`` (C07)
    supplies the runner's latest progress document for each beat."""

    def __init__(
        self,
        client: CampaignClient,
        campaign_id: str,
        interval_seconds: float,
        progress: Callable[[], dict[str, Any] | None] | None = None,
    ):
        self._client = client
        self._campaign_id = campaign_id
        self._interval = interval_seconds
        self._progress = progress
        self._stop = threading.Event()
        self._thread = threading.Thread(target=self._run, daemon=True)

    def _run(self) -> None:
        while not self._stop.wait(self._interval):
            try:
                progress = self._progress() if self._progress is not None else None
                self._client.heartbeat(self._campaign_id, progress)
            except (CampaignProtocolError, urllib.error.URLError, OSError) as exc:
                # A missed heartbeat is survivable (the lease is longer than
                # the interval); log and keep trying.
                logger.warning("heartbeat failed: %s", exc)

    def __enter__(self) -> _Heartbeat:
        self._thread.start()
        return self

    def __exit__(self, *_exc: object) -> None:
        self._stop.set()
        self._thread.join(timeout=5)


def _resolve_corpus_dir(storage_uri: str, corpus_root: str | Path) -> Path:
    """Resolve a manifest's file:// storage URI, CONTAINED under the
    operator-declared corpus root — a campaign row must not be able to
    point the runner at an arbitrary filesystem path."""
    parsed = urllib.parse.urlparse(storage_uri or "")
    if parsed.scheme != "file":
        raise ValueError(f"unsupported storage uri scheme: {parsed.scheme!r} (file:// only)")
    root = Path(corpus_root).resolve()
    # url2pathname, not Path(parsed.path): the URI path keeps a leading slash
    # ("/C:/corpora") which Path resolves drive-relative on Windows, and it is
    # percent-encoded, so a corpus directory containing a space would not match.
    candidate = Path(urllib.request.url2pathname(parsed.path)).resolve()
    if not candidate.is_relative_to(root):
        raise ValueError(f"storage uri {candidate} escapes corpus root {root}")
    return candidate


def _load_pinned_corpus(corpus_dir: Path, pinned_digest: str) -> CorpusManifest:
    manifest = CorpusManifest.load(corpus_dir / "corpus.json")
    require_valid(manifest)
    if manifest.digest() != pinned_digest:
        raise ValueError(
            f"corpus manifest digest {manifest.digest()} does not match the "
            f"campaign's pinned {pinned_digest}"
        )
    shard_issues = verify_shards(manifest, corpus_dir)
    if shard_issues:
        raise ValueError("corpus shards failed verification: " + "; ".join(shard_issues))
    return manifest


def run_campaign(
    campaign: dict[str, Any],
    client: CampaignClient,
    corpus_root: str | Path,
    work_dir: str | Path,
    heartbeat_seconds: float = 60.0,
    artifact_store: ArtifactStoreLike | None = None,
    *,
    inputs_root: str | Path | None = None,
) -> str:
    """Execute one claimed campaign. Returns the terminal outcome
    ("completed" / "failed" / "suspended"). Dispatches on the campaign's
    ``job_kind`` (C07): the Track-B pipeline below, or the governed QLoRA
    adaptation job. Every pin is re-validated before a single training
    step; every failure reports its reason to the service."""
    campaign_id = str(campaign["id"])
    job_kind = str(campaign.get("job_kind") or DEFAULT_JOB_KIND)
    if job_kind == "qlora-adaptation":
        from aivo_ml.adaptation_campaign import run_adaptation_campaign

        return run_adaptation_campaign(
            campaign,
            client,
            work_dir=work_dir,
            artifact_store=artifact_store,
            inputs_root=inputs_root if inputs_root is not None else corpus_root,
            heartbeat_seconds=heartbeat_seconds,
        )
    if job_kind != DEFAULT_JOB_KIND:
        reason = f"unsupported-job-kind:{job_kind}: this runner executes {CAMPAIGN_JOB_KINDS}"
        logger.error("campaign %s failed: %s", campaign_id, reason)
        client.fail(campaign_id, reason)
        return "failed"
    return _run_track_b_campaign(
        campaign, client, corpus_root, work_dir, heartbeat_seconds, artifact_store
    )


def _run_track_b_campaign(
    campaign: dict[str, Any],
    client: CampaignClient,
    corpus_root: str | Path,
    work_dir: str | Path,
    heartbeat_seconds: float,
    artifact_store: ArtifactStoreLike | None,
) -> str:
    """The canonical Track-B pipeline (unchanged by C07)."""
    campaign_id = str(campaign["id"])

    def _fail(reason: str) -> str:
        logger.error("campaign %s failed: %s", campaign_id, reason)
        client.fail(campaign_id, reason)
        return "failed"

    try:
        config = TrainingConfig.from_dict(campaign["config"])
        require_valid_config(config)
    except (ConfigRejected, TypeError, KeyError) as exc:
        return _fail(f"config rejected: {exc}")
    if config.digest() != campaign["config_digest"]:
        return _fail(
            f"config digest mismatch: computed {config.digest()}, "
            f"campaign pinned {campaign['config_digest']}"
        )
    if config.track != campaign["track"]:
        return _fail(f"track mismatch: config says {config.track}, campaign {campaign['track']}")

    manifests = campaign.get("manifests") or []
    pretrain_manifests = [m for m in manifests if m.get("role") == "pretrain"]
    if len(pretrain_manifests) != 1:
        return _fail(f"expected exactly one pretrain manifest, got {len(pretrain_manifests)}")
    pinned = pretrain_manifests[0]
    eval_manifests = [m for m in manifests if m.get("role") == "evaluation"]

    try:
        corpus_dir = _resolve_corpus_dir(pinned.get("storage_uri") or "", corpus_root)
        corpus = _load_pinned_corpus(corpus_dir, pinned["manifest_digest"])
    except (CorpusRejected, ValueError, OSError, KeyError) as exc:
        return _fail(f"corpus rejected: {exc}")

    eval_documents: list[tuple[str, str]] = []
    for entry in eval_manifests:
        try:
            eval_dir = _resolve_corpus_dir(entry.get("storage_uri") or "", corpus_root)
            eval_corpus = _load_pinned_corpus(eval_dir, entry["manifest_digest"])
        except (CorpusRejected, ValueError, OSError, KeyError) as exc:
            return _fail(f"evaluation corpus rejected: {exc}")
        eval_documents.extend(
            (f"eval-{i}", text)
            for i, (_sid, text) in enumerate(iter_documents(eval_corpus, eval_dir))
        )

    with _Heartbeat(client, campaign_id, heartbeat_seconds):
        # ── The canonical pipeline (same stages the E2E test pins) ────
        documents = [
            (f"doc-{i}", text) for i, (_sid, text) in enumerate(iter_documents(corpus, corpus_dir))
        ]
        if not documents:
            return _fail("corpus produced no documents")

        dedup_report = deduplicate(documents)
        documents = list(apply_dedup(documents, dedup_report))

        contamination_digest: str | None = None
        if eval_documents:
            contamination = scan_contamination(documents, eval_documents)
            documents = list(quarantine(documents, contamination))
            contamination_digest = contamination.digest()
            if not documents:
                return _fail("every document was quarantined by the contamination scan")

        tokenizer = train_bpe([text for _id, text in documents], vocab_size=config.model.vocab_size)
        tokens: list[int] = []
        for _id, text in documents:
            tokens.extend(tokenizer.encode(text, add_bos=True, add_eos=True))

        run_dir = Path(work_dir) / campaign_id
        run_dir.mkdir(parents=True, exist_ok=True)
        shard_refs = build_token_shards(tokens, run_dir / "token-shards")

        inputs = TrainingInputs(
            corpus_manifest_digest=corpus.digest(),
            tokenizer_digest=tokenizer.digest(),
            config_digest=config.digest(),
            dedup_report_digest=dedup_report.digest(),
            contamination_report_digest=contamination_digest,
            data_origin=corpus.data_origin(),
            base_model=config.base_model,
            base_model_license=config.base_model_license,
        )

        from aivo_ml.training.pretrain import pretrain

        with MemmapTokenDataset(run_dir / "token-shards", shard_refs, config.seq_len) as dataset:
            result = pretrain(
                config,
                dataset,
                inputs,
                run_dir,
                model_id=campaign["family_member"],
                model_version=campaign["model_version"],
                resume_from=run_dir / "checkpoint.pt",
            )

        if result.receipt.run.status != "completed":
            return _fail(
                f"training run ended {result.receipt.run.status}: "
                f"{result.receipt.run.failure_reason or 'no reason recorded'}"
            )
        tokenizer.save(run_dir / "tokenizer.json")

        if artifact_store is not None:
            model_digest = result.receipt.artifact_digest.removeprefix("sha256:")
            tokenizer_path = run_dir / "tokenizer.json"
            tokenizer_digest = hashlib.sha256(tokenizer_path.read_bytes()).hexdigest()
            uploads = (
                (
                    f"pretrain-models/{campaign['family_member']}/{campaign['model_version']}/"
                    f"{model_digest}/model.pt",
                    result.artifact_path,
                ),
                (
                    f"pretrain-models/{campaign['family_member']}/{campaign['model_version']}/"
                    f"{tokenizer_digest}/tokenizer.json",
                    tokenizer_path,
                ),
            )
            try:
                for key, source in uploads:
                    if source is None:
                        raise ValueError(f"training artifact is missing for {key}")
                    artifact_store.put(key, source)
            except Exception as exc:
                return _fail(f"artifact upload failed ({artifact_store.identity()}): {exc}")

        try:
            sign_receipt(result.receipt, signer=client.runner_id)
        except SigningUnavailable as exc:
            return _fail(f"receipt signing unavailable: {exc}")

        try:
            client.complete(campaign_id, result.receipt.artifact_digest, result.receipt.to_dict())
        except CampaignProtocolError as exc:
            return _fail(f"service refused completion: {exc.body}")

    logger.info("campaign %s completed: artifact %s", campaign_id, result.receipt.artifact_digest)
    return "completed"


def run_once(
    client: CampaignClient,
    corpus_root: str | Path,
    work_dir: str | Path,
    artifact_store: ArtifactStoreLike | None = None,
    *,
    job_kinds: Sequence[str] | None = None,
    inputs_root: str | Path | None = None,
) -> str:
    """Claim and run at most one campaign. Returns "idle" when the queue
    is empty. ``job_kinds`` narrows the claim to the kinds this runner can
    execute (default: every kind)."""
    campaign = client.claim(job_kinds)
    if campaign is None:
        return "idle"
    return run_campaign(
        campaign,
        client,
        corpus_root,
        work_dir,
        artifact_store=artifact_store,
        inputs_root=inputs_root,
    )


def _artifact_store_from_env() -> ArtifactStoreLike:
    bucket = os.environ.get("AIVO_TRAINING_OBJECT_STORE_BUCKET", "").strip()
    endpoint = os.environ.get("AIVO_TRAINING_OBJECT_STORE_ENDPOINT", "").strip() or None
    if not bucket:
        raise RuntimeError("AIVO_TRAINING_OBJECT_STORE_BUCKET is required for production runs")
    from aivo_runpod.storage import S3ArtifactStore

    return S3ArtifactStore(bucket=bucket, endpoint_url=endpoint)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="aivo-ml-campaign",
        description="AIVO training-campaign runner (claims QUEUED campaigns "
        "from model-serving-svc and executes them outside any API process).",
    )
    parser.add_argument(
        "--service-url",
        default=os.environ.get("AIVO_MODEL_PROGRAM_URL", ""),
        help="model-serving-svc base URL incl. /api/model-serving (env AIVO_MODEL_PROGRAM_URL)",
    )
    parser.add_argument(
        "--runner-id",
        default=os.environ.get("AIVO_TRAINING_RUNNER_ID", ""),
        help="stable runner identity recorded on claims (env AIVO_TRAINING_RUNNER_ID)",
    )
    parser.add_argument("--corpus-root", required=True, help="containment root for corpus dirs")
    parser.add_argument("--work-dir", required=True, help="checkpoints, shards, artifacts")
    parser.add_argument(
        "--inputs-root",
        help="C07: containment root for a qlora-adaptation campaign's governed input "
        "documents and base snapshot (default: --corpus-root)",
    )
    parser.add_argument(
        "--job-kinds",
        default=",".join(CAMPAIGN_JOB_KINDS),
        help="C07: comma-separated job kinds this runner claims "
        f"(default: {','.join(CAMPAIGN_JOB_KINDS)})",
    )
    parser.add_argument("--once", action="store_true", help="run at most one campaign and exit")
    parser.add_argument("--poll-seconds", type=float, default=30.0)
    args = parser.parse_args(argv)
    job_kinds = [k.strip() for k in str(args.job_kinds).split(",") if k.strip()]
    unknown_kinds = sorted(set(job_kinds) - set(CAMPAIGN_JOB_KINDS))
    if not job_kinds or unknown_kinds:
        parser.error(
            f"--job-kinds must name kinds in {CAMPAIGN_JOB_KINDS}; unknown {unknown_kinds}"
        )

    token = os.environ.get("AIVO_TRAINING_RUNNER_TOKEN", "")
    token_file = os.environ.get("AIVO_WORKLOAD_TOKEN_FILE", "").strip() or None
    worker_file = seed_worker_credential_file()
    if not args.service_url or not (token or token_file or worker_file) or not args.runner_id:
        parser.error(
            "AIVO_MODEL_PROGRAM_URL/--service-url, a credential (AIVO_WORKER_CREDENTIAL_FILE, "
            "AIVO_WORKLOAD_TOKEN_FILE or AIVO_TRAINING_RUNNER_TOKEN) and "
            "AIVO_TRAINING_RUNNER_ID/--runner-id are required"
        )

    logging.basicConfig(level=logging.INFO, format="%(message)s")
    client = CampaignClient(
        base_url=args.service_url,
        runner_token=token,
        runner_id=args.runner_id,
        workload_token_file=token_file,
        worker_credential_file=worker_file,
    )
    try:
        artifact_store = _artifact_store_from_env()
    except RuntimeError as exc:
        parser.error(str(exc))
    logger.info(
        json.dumps(
            {
                "event": "runner-auth",
                "mode": (
                    "worker-credential"
                    if worker_file
                    else ("workload-identity" if token_file else "static-runner-token")
                ),
                "jobKinds": job_kinds,
            }
        )
    )
    while True:
        outcome = run_once(
            client,
            args.corpus_root,
            args.work_dir,
            artifact_store,
            job_kinds=job_kinds,
            inputs_root=args.inputs_root,
        )
        logger.info(json.dumps({"event": "runner-cycle", "outcome": outcome}))
        if args.once:
            # "suspended" is a clean preemption (SIGTERM): the campaign is
            # claimable again with its verified remote checkpoint — not a failure.
            return 0 if outcome in ("completed", "idle", "suspended") else 1
        if outcome == "idle":
            time.sleep(args.poll_seconds)


if __name__ == "__main__":
    raise SystemExit(main())
