"""Acquisition providers — the ONLY code that touches bytes at rest.

A provider does exactly two things: list a repo revision's files (name,
declared size, upstream object identity where available) and fetch one
file to a destination path. Everything policy-shaped (allowlists,
revision immutability, format posture, size quotas) lives OUTSIDE the
provider in service.py, so a new provider cannot weaken the gate. https
is enforced on the hub endpoint.

Hardening over the educore-production port:

  * a fetch NEVER deletes or mutates a shared Hugging Face cache entry —
    hub downloads land in an ISOLATED temporary directory owned by this
    acquisition (``local_dir``), and refusal deletes only our own copy;
  * symlinks, hard links, devices and other special files are refused at
    the source (LocalDirProvider listing) and re-checked on the written
    destination after every fetch (``reject_special_file``);
  * upstream LFS/Xet object identities are captured from the hub listing
    when available and ride into the manifest.

Token discipline: the HF token comes from ``$HF_TOKEN`` at call time
only, is passed to the hub client and NOWHERE else — never a constructor
argument, never logged, never in an error message or receipt (receipts
are token-scanned downstream).

Fetches stream sha256 DURING the write and stop BEFORE writing a byte
past ``max_bytes`` (the partial file is deleted on refusal). Retries are
exponential with injectable sleep, and the attempt count is reported so
receipts can record it.
"""
from __future__ import annotations

import hashlib
import os
import shutil
import tempfile
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path
from typing import Any, BinaryIO, Protocol

HF_TOKEN_ENV = "HF_TOKEN"  # noqa: S105 — env var NAME, not a credential
HF_ENDPOINT = "https://huggingface.co"


@dataclass(frozen=True)
class RemoteFile:
    """One listed file: name, DECLARED size, upstream object identity."""

    name: str
    byte_size: int
    #: Upstream LFS/Xet object id (sha256 of the blob) when the provider
    #: exposes one; None for plain-git files and local fixtures.
    lfs_oid: str | None = None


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


class SpecialFileRefused(RuntimeError):
    """A symlink, hard link, device or other non-regular file was refused."""


class Provider(Protocol):
    """The full provider surface. Nothing else is available to service.py."""

    def source_url(self, repo: str, revision: str) -> str:
        """Display URL for receipts — will be redacted to scheme+host."""
        ...

    def list_files(self, repo: str, revision: str) -> list[RemoteFile]: ...

    def fetch(
        self, repo: str, revision: str, filename: str, dest: Path, max_bytes: int
    ) -> FetchResult: ...


def reject_special_file(path: Path) -> None:
    """Refuse a path that is not a plain, single-link regular file.

    Applied to SOURCES before reading and to DESTINATIONS after writing:
    symlinks (lstat), hard links (st_nlink > 1), and non-regular modes
    (devices, FIFOs, sockets) all raise :class:`SpecialFileRefused`.
    """
    st = path.lstat()
    import stat as stat_mod

    if stat_mod.S_ISLNK(st.st_mode):
        raise SpecialFileRefused(f"symlink refused: {path.name}")
    if not stat_mod.S_ISREG(st.st_mode):
        raise SpecialFileRefused(f"non-regular file refused: {path.name}")
    if st.st_nlink > 1:
        raise SpecialFileRefused(f"hard-linked file refused: {path.name}")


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
    reject_special_file(dest)
    return FetchResult(path=str(dest), sha256=digest.hexdigest(), byte_size=written)


class LocalDirProvider:
    """A directory tree as a repo source: <root>/<org>/<name>/<revision>/.

    The test/offline path. Symlinks and special files in the tree are
    REFUSED at listing time — a fixture cannot smuggle one through.
    """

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
        out: list[RemoteFile] = []
        for p in sorted(directory.rglob("*")):
            if p.is_dir() and not p.is_symlink():
                continue
            reject_special_file(p)  # symlink/device/hard link → refusal
            out.append(
                RemoteFile(name=p.relative_to(directory).as_posix(), byte_size=p.stat().st_size)
            )
        return out

    def fetch(
        self, repo: str, revision: str, filename: str, dest: Path, max_bytes: int
    ) -> FetchResult:
        source = self._repo_dir(repo, revision) / filename
        if not source.is_file():
            raise FetchFailed(f"{repo}@{revision} has no file {filename!r}")
        reject_special_file(source)
        with source.open("rb") as handle:
            return copy_stream_guarded(handle, dest, max_bytes)


class HuggingFaceProvider:
    """Hugging Face Hub provider over ``huggingface_hub`` (LAZY import).

    Token discipline: read from ``$HF_TOKEN`` at call time, handed to the
    hub client only. It is never stored on the instance, never included
    in any exception, and receipts are token-scanned downstream.

    Shared-cache safety: downloads use ``local_dir`` pointed at an
    ISOLATED temporary directory owned by this acquisition — the shared
    ``~/.cache/huggingface`` store is never written through, deleted from,
    or mutated by refusal handling. Only our own temp copy is removed.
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
            out: list[RemoteFile] = []
            for e in entries:
                if getattr(e, "size", None) is None:
                    continue  # tree/directory entries
                lfs = getattr(e, "lfs", None)
                lfs_oid = None
                if lfs is not None:
                    lfs_oid = getattr(lfs, "sha256", None) or (
                        lfs.get("sha256") if isinstance(lfs, dict) else None
                    )
                out.append(RemoteFile(name=e.path, byte_size=int(e.size or 0), lfs_oid=lfs_oid))
            return out
        except Exception as exc:
            raise FetchFailed(
                f"hub listing failed for {repo}@{revision}: {type(exc).__name__}"
            ) from None

    def fetch(
        self, repo: str, revision: str, filename: str, dest: Path, max_bytes: int
    ) -> FetchResult:
        from huggingface_hub import hf_hub_download  # lazy

        # Isolated download dir: NEVER the shared HF cache. Refusal below
        # deletes only this directory, which we own entirely.
        with tempfile.TemporaryDirectory(prefix="aivo-acq-") as tmp:
            try:
                got = hf_hub_download(
                    repo_id=repo,
                    filename=filename,
                    revision=revision,
                    token=self._token(),
                    endpoint=self.endpoint,
                    local_dir=tmp,
                )
            except Exception as exc:
                raise FetchFailed(
                    f"hub fetch failed for {repo}@{revision}:{filename}: {type(exc).__name__}"
                ) from None
            source = Path(got)
            # local_dir mode may still materialize a symlink on some hub
            # versions; resolve to real bytes and refuse special files.
            if source.is_symlink():
                real = source.resolve()
                resolved = Path(tmp) / (source.name + ".real")
                shutil.copyfile(real, resolved)
                source = resolved
            reject_special_file(source)
            if source.stat().st_size > max_bytes:
                # Our own temp copy only; the shared cache is untouched.
                raise FileTooLarge(f"{filename}: exceeds max_file_bytes={max_bytes}")
            with source.open("rb") as handle:
                return copy_stream_guarded(handle, dest, max_bytes)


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
    (:class:`FileTooLarge`, :class:`SpecialFileRefused`) will not succeed
    on retry and is re-raised immediately.
    """
    if sleep is None:
        import time

        sleep = time.sleep
    attempts = 0
    while True:
        attempts += 1
        try:
            return provider.fetch(repo, revision, filename, dest, max_bytes), attempts
        except (FileTooLarge, SpecialFileRefused):
            raise
        except FetchFailed:
            if attempts > max_retries:
                raise
            sleep(base_delay_seconds * (2 ** (attempts - 1)))


def verify_safetensors_file(path: Path) -> list[str]:
    """Parse a weight file with the ``safetensors`` library.

    Issue-list convention. IMPORTANT (Prompt 02 hardening): inability to
    run the validation — library missing, no backend — is reported as
    ``safetensors-validation-unavailable`` and the SERVICE treats it as a
    BLOCKER, never a warning. A weight file that cannot be proven to be
    safetensors is not acquired.
    """
    try:
        from safetensors import safe_open  # lazy optional
    except ImportError:
        return [
            f"safetensors-validation-unavailable:{path.name}: safetensors library "
            "not installed — validation is mandatory, acquisition is blocked"
        ]
    last_error: str | None = None
    for framework in ("np", "pt"):
        try:
            with safe_open(str(path), framework=framework) as handle:
                if not list(handle.keys()):
                    return [f"safetensors-empty:{path.name}: no tensors in header"]
            return []
        except ImportError:
            last_error = f"no {framework} backend"
            continue  # framework backend (numpy/torch) absent; try next
        except Exception as exc:
            return [f"safetensors-header-invalid:{path.name}: {type(exc).__name__}: {exc}"]
    return [
        f"safetensors-validation-unavailable:{path.name}: no usable backend "
        f"({last_error}) — validation is mandatory, acquisition is blocked"
    ]
