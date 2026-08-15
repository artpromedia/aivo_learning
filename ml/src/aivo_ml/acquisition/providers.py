"""Acquisition providers — the ONLY code that touches bytes at rest.

A provider does exactly two things: list a repo revision's files (name +
declared size) and fetch one file to a destination path. Everything
policy-shaped (allowlists, revision immutability, format posture, size
quotas) lives OUTSIDE the provider in service.py, so a new provider
cannot weaken the gate. https is enforced on the hub endpoint.

Two implementations:

* :class:`LocalDirProvider` — a directory tree standing in for a remote
  repo (``<root>/<org>/<name>/<revision>/``). This is what tests use;
  it exercises the identical streaming/size-guard/hash path with zero
  network.
* :class:`HuggingFaceProvider` — over ``huggingface_hub``, imported
  LAZILY inside methods so this module stays importable stdlib-only.
  The token comes from the
  environment (HF_TOKEN) ONLY, is passed to the hub client and NOWHERE
  else — it is never a constructor argument, never logged, never placed
  in an error message or receipt (service-side validation additionally
  scans every output for token-shaped strings).

Fetches stream sha256 DURING the write and stop BEFORE writing a byte
past ``max_bytes`` (the partial file is deleted on refusal). Retries are
exponential with injectable sleep, and the attempt count is reported so
receipts can record it.

CPU-proof status (honest): LocalDirProvider and the retry/size-guard
machinery are fully exercised by tests on CPU with no network.
HuggingFaceProvider's hub calls are NOT exercised in tests (no network,
no model downloads) — its logic mirrors the tested local path.
"""
from __future__ import annotations

import hashlib
import os
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path
from typing import Any, BinaryIO, Protocol

HF_TOKEN_ENV = "HF_TOKEN"  # noqa: S105 — env var NAME, not a credential
HF_ENDPOINT = "https://huggingface.co"


@dataclass(frozen=True)
class RemoteFile:
    """One listed file: name and DECLARED size (pre-download guard)."""

    name: str
    byte_size: int


@dataclass(frozen=True)
class FetchResult:
    """What one fetch actually wrote: streamed sha256 + true byte size."""

    path: str
    sha256: str
    byte_size: int


class FileTooLarge(RuntimeError):
    """Raised BEFORE bytes beyond the limit are written."""


class FetchFailed(RuntimeError):
    """Terminal fetch failure after retries. Never carries a token."""


class Provider(Protocol):
    """The full provider surface. Nothing else is available to service.py."""

    def source_url(self, repo: str, revision: str) -> str:
        """Display URL for receipts — will be redacted to scheme+host."""
        ...

    def list_files(self, repo: str, revision: str) -> list[RemoteFile]: ...

    def fetch(
        self, repo: str, revision: str, filename: str, dest: Path, max_bytes: int
    ) -> FetchResult: ...


def copy_stream_guarded(
    src: BinaryIO, dest: Path, max_bytes: int, chunk_bytes: int = 1 << 20
) -> FetchResult:
    """Stream src→dest, hashing as it writes, refusing at the limit.

    The guard runs BEFORE each chunk is written: the destination never
    holds more than ``max_bytes`` and is deleted on refusal.
    """
    dest.parent.mkdir(parents=True, exist_ok=True)
    digest = hashlib.sha256()
    written = 0
    try:
        with dest.open("wb") as out:
            while chunk := src.read(chunk_bytes):
                if written + len(chunk) > max_bytes:
                    raise FileTooLarge(
                        f"{dest.name}: would exceed max_file_bytes={max_bytes}"
                    )
                out.write(chunk)
                digest.update(chunk)
                written += len(chunk)
    except FileTooLarge:
        dest.unlink(missing_ok=True)
        raise
    return FetchResult(path=str(dest), sha256=digest.hexdigest(), byte_size=written)


class LocalDirProvider:
    """A directory tree as a repo source: <root>/<org>/<name>/<revision>/."""

    def __init__(self, root: Path):
        self.root = Path(root)

    def _repo_dir(self, repo: str, revision: str) -> Path:
        org, _, name = repo.partition("/")
        if not org or not name or ".." in (org, name, revision):
            raise FetchFailed(f"malformed repo/revision: {repo!r}@{revision!r}")
        directory = self.root / org / name / revision
        if not directory.is_dir():
            raise FetchFailed(f"no local snapshot for {repo}@{revision}")
        return directory

    def source_url(self, repo: str, revision: str) -> str:
        # file: not https — the policy's https_only applies to REMOTE
        # sources; a local dir is the test/offline path and says so.
        return f"file://{self._repo_dir(repo, revision)}"

    def list_files(self, repo: str, revision: str) -> list[RemoteFile]:
        directory = self._repo_dir(repo, revision)
        return [
            RemoteFile(name=p.relative_to(directory).as_posix(), byte_size=p.stat().st_size)
            for p in sorted(directory.rglob("*"))
            if p.is_file()
        ]

    def fetch(
        self, repo: str, revision: str, filename: str, dest: Path, max_bytes: int
    ) -> FetchResult:
        source = self._repo_dir(repo, revision) / filename
        if not source.is_file():
            raise FetchFailed(f"{repo}@{revision} has no file {filename!r}")
        with source.open("rb") as handle:
            return copy_stream_guarded(handle, dest, max_bytes)


class HuggingFaceProvider:
    """Hugging Face Hub provider over ``huggingface_hub`` (LAZY import).

    Token discipline: read from ``$HF_TOKEN`` at call time, handed to the
    hub client only. It is never stored on the instance, never included
    in any exception, and receipts are token-scanned downstream.

    NOT network-exercised by tests (hard rule: no network, no model
    downloads); list/fetch logic mirrors the tested LocalDirProvider path.
    """

    def __init__(self, endpoint: str = HF_ENDPOINT):
        if not endpoint.startswith("https://"):
            raise ValueError(f"non-https hub endpoint refused: {endpoint!r}")
        self.endpoint = endpoint.rstrip("/")

    @staticmethod
    def _token() -> str | None:
        return os.environ.get(HF_TOKEN_ENV) or None

    def _api(self) -> Any:
        from huggingface_hub import HfApi  # lazy: stdlib gate stays importable

        return HfApi(endpoint=self.endpoint, token=self._token())

    def source_url(self, repo: str, revision: str) -> str:
        return f"{self.endpoint}/{repo}/tree/{revision}"

    def list_files(self, repo: str, revision: str) -> list[RemoteFile]:
        try:
            entries = self._api().list_repo_tree(
                repo_id=repo, revision=revision, recursive=True
            )
            return [
                RemoteFile(name=e.path, byte_size=int(e.size or 0))
                for e in entries
                if getattr(e, "size", None) is not None
            ]
        except Exception as exc:
            raise FetchFailed(
                f"hub listing failed for {repo}@{revision}: {type(exc).__name__}"
            ) from None

    def fetch(
        self, repo: str, revision: str, filename: str, dest: Path, max_bytes: int
    ) -> FetchResult:
        from huggingface_hub import hf_hub_download  # lazy

        try:
            got = hf_hub_download(
                repo_id=repo,
                filename=filename,
                revision=revision,
                token=self._token(),
                endpoint=self.endpoint,
            )
        except Exception as exc:
            raise FetchFailed(
                f"hub fetch failed for {repo}@{revision}:{filename}: {type(exc).__name__}"
            ) from None
        source = Path(got)
        if source.stat().st_size > max_bytes:
            source.unlink(missing_ok=True)
            raise FileTooLarge(f"{filename}: exceeds max_file_bytes={max_bytes}")
        with source.open("rb") as handle:
            result = copy_stream_guarded(handle, dest, max_bytes)
        return result


def fetch_with_retries(
    provider: Provider,
    repo: str,
    revision: str,
    filename: str,
    dest: Path,
    max_bytes: int,
    max_retries: int = 3,
    base_delay_seconds: float = 1.0,
    sleep: Callable[[float], None] | None = None,
) -> tuple[FetchResult, int]:
    """Fetch with exponential backoff; returns (result, attempts).

    Retries ONLY transient :class:`FetchFailed`; a policy refusal
    (:class:`FileTooLarge`) will not succeed on retry and is re-raised
    immediately.
    """
    if sleep is None:
        import time

        sleep = time.sleep
    attempts = 0
    while True:
        attempts += 1
        try:
            return provider.fetch(repo, revision, filename, dest, max_bytes), attempts
        except FileTooLarge:
            raise
        except FetchFailed:
            if attempts > max_retries:
                raise
            sleep(base_delay_seconds * (2 ** (attempts - 1)))


def verify_safetensors_header(path: Path) -> list[str]:
    """Parse a weight file's safetensors header via ``safetensors``.

    Lazy optional dependency: when ``safetensors`` is not installed the
    check is honestly reported as not run (issue-list convention — the
    caller decides whether that blocks).
    """
    try:
        from safetensors import safe_open  # lazy optional
    except ImportError:
        return [f"safetensors-check-not-run:{path.name}: safetensors not installed"]
    for framework in ("np", "pt"):
        try:
            with safe_open(str(path), framework=framework) as handle:
                if not list(handle.keys()):
                    return [f"safetensors-empty:{path.name}: no tensors in header"]
            return []
        except ImportError:
            continue  # framework backend (numpy/torch) absent; try next
        except Exception as exc:
            return [f"safetensors-header-invalid:{path.name}: {type(exc).__name__}: {exc}"]
    return [f"safetensors-check-not-run:{path.name}: no numpy/torch backend"]
