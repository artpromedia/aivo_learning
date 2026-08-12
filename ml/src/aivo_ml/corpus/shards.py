"""Content-addressed token shard store + streaming dataset (MTO-3).

Two problems this solves, both named in ml/README.md as honest remainders:

  * **Immutable shard storage.** Token shards are raw little-endian uint32
    files named by the sha256 of their bytes. Content addressing makes the
    name a proof of content; :func:`write_token_shard` verifies an existing
    file rather than trusting it, so a corrupted or tampered shard is
    caught at write time instead of mid-run.
  * **The whole-stream-in-memory TokenDataset.**
    :class:`MemmapTokenDataset` presents the SAME flat-stream semantics as
    ``training.pretrain.TokenDataset`` — identical sequence count and
    identical sequences for the same token stream — over memory-mapped
    shard files, so replacing the backing store changes nothing about what
    the model sees (equivalence is pinned by test).

Stdlib only (mmap + struct): the corpus stages must keep running without
torch installed — the gates that decide what may be trained cannot depend
on the training stack being present.
"""
from __future__ import annotations

import bisect
import hashlib
import json
import mmap
import struct
from collections.abc import Iterator, Sequence
from dataclasses import dataclass
from pathlib import Path

#: Raw little-endian uint32 tokens. Fixed forever for existing shards; a new
#: format would be a NEW kind of shard, not a reinterpretation of old bytes.
TOKEN_STRUCT = struct.Struct("<I")
MAX_TOKEN_VALUE = 2**32 - 1


class ShardImmutabilityError(RuntimeError):
    """A shard file exists but its bytes do not match its name."""


@dataclass(frozen=True)
class TokenShardRef:
    """One immutable shard: the row the governance domain stores."""

    sha256: str
    token_count: int
    byte_size: int
    #: Storage key relative to the store root (content-addressed file name).
    storage_key: str

    def to_dict(self) -> dict:
        return {
            "sha256": self.sha256,
            "tokenCount": self.token_count,
            "byteSize": self.byte_size,
            "storageKey": self.storage_key,
        }


def _encode(tokens: Sequence[int]) -> bytes:
    out = bytearray(len(tokens) * TOKEN_STRUCT.size)
    for i, token in enumerate(tokens):
        if not 0 <= token <= MAX_TOKEN_VALUE:
            raise ValueError(f"token {token} at index {i} does not fit uint32")
        TOKEN_STRUCT.pack_into(out, i * TOKEN_STRUCT.size, token)
    return bytes(out)


def write_token_shard(store_dir: str | Path, tokens: Sequence[int]) -> TokenShardRef:
    """Write one content-addressed shard; verify rather than trust an
    existing file of the same name."""
    if not tokens:
        raise ValueError("refusing to write an empty shard")
    data = _encode(tokens)
    digest = hashlib.sha256(data).hexdigest()
    storage_key = f"{digest}.tokens"
    store = Path(store_dir)
    store.mkdir(parents=True, exist_ok=True)
    target = store / storage_key
    if target.exists():
        existing = target.read_bytes()
        if hashlib.sha256(existing).hexdigest() != digest:
            raise ShardImmutabilityError(
                f"shard {storage_key} exists with different bytes — refusing to overwrite"
            )
    else:
        tmp = target.with_suffix(".tokens.tmp")
        tmp.write_bytes(data)
        tmp.replace(target)
    return TokenShardRef(
        sha256=digest,
        token_count=len(tokens),
        byte_size=len(data),
        storage_key=storage_key,
    )


def build_token_shards(
    tokens: Sequence[int], store_dir: str | Path, shard_token_target: int = 1 << 22
) -> list[TokenShardRef]:
    """Split a token stream into content-addressed shards, in order."""
    if shard_token_target <= 0:
        raise ValueError("shard_token_target must be positive")
    refs: list[TokenShardRef] = []
    for start in range(0, len(tokens), shard_token_target):
        refs.append(write_token_shard(store_dir, tokens[start : start + shard_token_target]))
    return refs


def verify_token_shard(store_dir: str | Path, ref: TokenShardRef) -> list[str]:
    """Issue list: does the stored shard still match its reference?"""
    issues: list[str] = []
    target = Path(store_dir) / ref.storage_key
    if not target.exists():
        return [f"{ref.storage_key}:missing-on-disk"]
    data = target.read_bytes()
    if len(data) != ref.byte_size:
        issues.append(f"{ref.storage_key}:size-mismatch")
    if hashlib.sha256(data).hexdigest() != ref.sha256:
        issues.append(f"{ref.storage_key}:digest-mismatch")
    if len(data) % TOKEN_STRUCT.size:
        issues.append(f"{ref.storage_key}:not-a-whole-number-of-tokens")
    return issues


def save_shard_listing(refs: Sequence[TokenShardRef], path: str | Path) -> None:
    Path(path).write_text(
        json.dumps([r.to_dict() for r in refs], indent=2, sort_keys=True) + "\n",
        encoding="utf-8",
    )


def load_shard_listing(path: str | Path) -> list[TokenShardRef]:
    raw = json.loads(Path(path).read_text(encoding="utf-8"))
    return [
        TokenShardRef(
            sha256=r["sha256"],
            token_count=int(r["tokenCount"]),
            byte_size=int(r["byteSize"]),
            storage_key=r["storageKey"],
        )
        for r in raw
    ]


class MemmapTokenDataset:
    """Flat-stream training sequences over memory-mapped shards.

    Semantically identical to ``TokenDataset(tokens, seq_len)`` on the
    concatenation of the shards' tokens: same ``len()``, same sequence at
    every index (sequences DO span shard file boundaries) — pinned by test.

    ``shard(rank, world_size)`` keeps the same strided sequence assignment
    as ``TokenDataset.shard`` with one deliberate improvement it can make
    BECAUSE it never materializes: each kept sequence's final label token
    is the corpus's true next token, where the materialized implementation
    splices in the first token of the next KEPT sequence (a discontinuity
    artifact of concatenation). Rank coverage and disjointness are
    unchanged.
    """

    def __init__(
        self,
        store_dir: str | Path,
        refs: Sequence[TokenShardRef],
        seq_len: int,
        _indices: Sequence[int] | None = None,
    ) -> None:
        if seq_len < 2:
            raise ValueError("seq_len must be at least 2 to form a next-token target")
        if not refs:
            raise ValueError("at least one shard is required")
        self.seq_len = seq_len
        self._refs = tuple(refs)
        self._store = Path(store_dir)
        self._maps: list[mmap.mmap] = []
        self._files = []
        self._starts: list[int] = []  # cumulative token offset of each shard
        total = 0
        for ref in self._refs:
            issues = verify_token_shard(self._store, ref)
            if issues:
                raise ShardImmutabilityError("; ".join(issues))
            handle = (self._store / ref.storage_key).open("rb")
            self._files.append(handle)
            self._maps.append(mmap.mmap(handle.fileno(), 0, access=mmap.ACCESS_READ))
            self._starts.append(total)
            total += ref.token_count
        self._total_tokens = total
        self._indices = list(_indices) if _indices is not None else None

    # ── Flat-stream semantics (mirrors TokenDataset exactly) ─────────

    @property
    def _flat_len(self) -> int:
        return max(0, (self._total_tokens - 1) // self.seq_len)

    def __len__(self) -> int:
        return len(self._indices) if self._indices is not None else self._flat_len

    def _token_at(self, position: int) -> int:
        shard_index = bisect.bisect_right(self._starts, position) - 1
        local = position - self._starts[shard_index]
        offset = local * TOKEN_STRUCT.size
        return TOKEN_STRUCT.unpack_from(self._maps[shard_index], offset)[0]

    def _read_span(self, start: int, count: int) -> list[int]:
        """Read `count` tokens from flat position `start`, crossing shard
        boundaries as needed — bulk unpacks per shard, not per token."""
        out: list[int] = []
        position = start
        remaining = count
        while remaining > 0:
            shard_index = bisect.bisect_right(self._starts, position) - 1
            local = position - self._starts[shard_index]
            available = self._refs[shard_index].token_count - local
            take = min(available, remaining)
            offset = local * TOKEN_STRUCT.size
            chunk = self._maps[shard_index][offset : offset + take * TOKEN_STRUCT.size]
            out.extend(v[0] for v in TOKEN_STRUCT.iter_unpack(chunk))
            position += take
            remaining -= take
        return out

    def __getitem__(self, index: int) -> list[int]:
        if self._indices is not None:
            index = self._indices[index]
        start = index * self.seq_len
        count = min(self.seq_len + 1, self._total_tokens - start)
        return self._read_span(start, count)

    def shard(self, rank: int, world_size: int) -> MemmapTokenDataset:
        """This rank's strided view — same distribution semantics as
        TokenDataset.shard, no materialization."""
        if world_size <= 1:
            return self
        base = self._indices if self._indices is not None else range(self._flat_len)
        kept = [base[i] for i in range(rank, len(base), world_size)]
        return MemmapTokenDataset(self._store, self._refs, self.seq_len, _indices=kept)

    def iter_tokens(self) -> Iterator[int]:
        for position in range(self._total_tokens):
            yield self._token_at(position)

    def close(self) -> None:
        for mapped in self._maps:
            mapped.close()
        for handle in self._files:
            handle.close()

    def __enter__(self) -> MemmapTokenDataset:
        return self

    def __exit__(self, *_exc: object) -> None:
        self.close()
