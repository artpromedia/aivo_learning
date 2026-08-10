"""Byte-level BPE tokenizer (Workstream A8, GL-A8-7 — Track B).

Track B needs its own tokenizer: a model trained from scratch on AIVO's
licensed corpus should have a vocabulary fitted to that corpus, not
inherited from whatever a borrowed checkpoint happened to use.

Byte-level rather than character-level, for one reason that matters in
this product: it CANNOT fail on input. Every byte 0-255 is in the base
vocabulary, so mathematical notation, an emoji in a learner's answer, a
name with diacritics, or a mojibake paste all encode losslessly. A
tokenizer that throws or substitutes U+FFFD on a learner's real input is
an outage in the shape of a data-cleaning problem.

Training is plain BPE: start from bytes, repeatedly merge the most
frequent adjacent pair, record the merge order. Ties are broken by the
pair itself, so the merge list is a deterministic function of the corpus
and the vocab size — the same corpus always yields the same tokenizer, and
its digest is therefore a stable identity for a training receipt to bind.

Special tokens are reserved ABOVE the byte range and are never producible
by merging, so corpus text can never forge a control token.
"""
from __future__ import annotations

import hashlib
import json
from collections import Counter
from collections.abc import Iterable
from dataclasses import dataclass
from pathlib import Path

#: Reserved control tokens, in fixed order. Ids are assigned after the 256
#: byte tokens, so adding one never renumbers the byte range.
SPECIAL_TOKENS: tuple[str, ...] = ("<|pad|>", "<|bos|>", "<|eos|>", "<|unk|>")

BYTE_VOCAB_SIZE = 256


class TokenizerError(RuntimeError):
    """A tokenizer could not be built or loaded. Never returns a stub."""


@dataclass(frozen=True)
class BpeMerge:
    """One merge rule, in application order."""

    left: bytes
    right: bytes

    @property
    def merged(self) -> bytes:
        return self.left + self.right


def _pair_counts(words: dict[tuple[bytes, ...], int]) -> Counter[tuple[bytes, bytes]]:
    counts: Counter[tuple[bytes, bytes]] = Counter()
    for symbols, freq in words.items():
        for i in range(len(symbols) - 1):
            counts[(symbols[i], symbols[i + 1])] += freq
    return counts


def _apply_merge(
    symbols: tuple[bytes, ...], pair: tuple[bytes, bytes]
) -> tuple[bytes, ...]:
    out: list[bytes] = []
    i = 0
    left, right = pair
    while i < len(symbols):
        if i < len(symbols) - 1 and symbols[i] == left and symbols[i + 1] == right:
            out.append(left + right)
            i += 2
        else:
            out.append(symbols[i])
            i += 1
    return tuple(out)


def _pretokenize(text: str) -> list[bytes]:
    """Split on whitespace, keeping the leading space with the word.

    Keeps merges from spanning word boundaries — without it BPE learns
    common word PAIRS, which wastes vocabulary and makes the tokenizer
    brittle on unfamiliar phrasing.
    """
    out: list[bytes] = []
    current = ""
    for ch in text:
        if ch.isspace():
            if current:
                out.append(current.encode("utf-8"))
                current = ""
            current = ch
        else:
            current += ch
    if current:
        out.append(current.encode("utf-8"))
    return out


@dataclass
class BpeTokenizer:
    """A trained byte-level BPE tokenizer."""

    merges: tuple[BpeMerge, ...]
    special_tokens: tuple[str, ...] = SPECIAL_TOKENS

    def __post_init__(self) -> None:
        # id 0..255 = raw bytes; then specials; then merged symbols.
        vocab: dict[bytes, int] = {bytes([b]): b for b in range(BYTE_VOCAB_SIZE)}
        next_id = BYTE_VOCAB_SIZE
        self._special_ids: dict[str, int] = {}
        for token in self.special_tokens:
            self._special_ids[token] = next_id
            next_id += 1
        for merge in self.merges:
            symbol = merge.merged
            if symbol not in vocab:
                vocab[symbol] = next_id
                next_id += 1
        self._vocab = vocab
        self._inverse: dict[int, bytes] = {i: s for s, i in vocab.items()}
        self._ranks: dict[tuple[bytes, bytes], int] = {
            (m.left, m.right): i for i, m in enumerate(self.merges)
        }

    # ── Properties ────────────────────────────────────────────────────

    @property
    def vocab_size(self) -> int:
        return BYTE_VOCAB_SIZE + len(self.special_tokens) + len(self.merges)

    def special_id(self, token: str) -> int:
        try:
            return self._special_ids[token]
        except KeyError as exc:
            raise TokenizerError(f"unknown special token {token!r}") from exc

    # ── Encode / decode ───────────────────────────────────────────────

    def _encode_chunk(self, chunk: bytes) -> list[int]:
        symbols: tuple[bytes, ...] = tuple(bytes([b]) for b in chunk)
        while len(symbols) > 1:
            # Apply the lowest-rank (earliest-learned) merge present.
            best: tuple[int, tuple[bytes, bytes]] | None = None
            for i in range(len(symbols) - 1):
                pair = (symbols[i], symbols[i + 1])
                rank = self._ranks.get(pair)
                if rank is not None and (best is None or rank < best[0]):
                    best = (rank, pair)
            if best is None:
                break
            symbols = _apply_merge(symbols, best[1])
        return [self._vocab[s] for s in symbols]

    def encode(self, text: str, add_bos: bool = False, add_eos: bool = False) -> list[int]:
        """Encode text to token ids. Never fails on input — see module doc."""
        ids: list[int] = []
        if add_bos:
            ids.append(self.special_id("<|bos|>"))
        for chunk in _pretokenize(text):
            ids.extend(self._encode_chunk(chunk))
        if add_eos:
            ids.append(self.special_id("<|eos|>"))
        return ids

    def decode(self, ids: Iterable[int]) -> str:
        """Decode ids back to text.

        Special tokens are dropped (they are control, not content). Bytes
        that do not form valid UTF-8 are replaced rather than raising —
        decoding a partially-generated sequence is a normal thing to do
        mid-stream, not an error.
        """
        specials = set(self._special_ids.values())
        out = bytearray()
        for token_id in ids:
            if token_id in specials:
                continue
            symbol = self._inverse.get(token_id)
            if symbol is None:
                raise TokenizerError(f"token id {token_id} is not in this vocabulary")
            out.extend(symbol)
        return out.decode("utf-8", errors="replace")

    def round_trips(self, text: str) -> bool:
        """Whether `text` survives encode→decode exactly.

        Byte-level BPE guarantees this for any input; the property is
        exposed so a training run can assert it on real corpus samples
        rather than assume it.
        """
        return self.decode(self.encode(text)) == text

    # ── Persistence ───────────────────────────────────────────────────

    def to_dict(self) -> dict:
        return {
            "type": "byte-bpe",
            "version": 1,
            "specialTokens": list(self.special_tokens),
            "vocabSize": self.vocab_size,
            # Merges as hex so the artifact is exactly reproducible and
            # readable regardless of the bytes involved.
            "merges": [[m.left.hex(), m.right.hex()] for m in self.merges],
        }

    def digest(self) -> str:
        canonical = json.dumps(self.to_dict(), sort_keys=True, separators=(",", ":"))
        return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()

    def save(self, path: str | Path) -> None:
        Path(path).write_text(json.dumps(self.to_dict(), indent=2) + "\n", encoding="utf-8")

    @classmethod
    def from_dict(cls, raw: dict) -> BpeTokenizer:
        if raw.get("type") != "byte-bpe":
            raise TokenizerError(f"unsupported tokenizer type {raw.get('type')!r}")
        merges = tuple(
            BpeMerge(bytes.fromhex(left), bytes.fromhex(right))
            for left, right in raw.get("merges", [])
        )
        tokenizer = cls(
            merges=merges,
            special_tokens=tuple(raw.get("specialTokens", SPECIAL_TOKENS)),
        )
        declared = raw.get("vocabSize")
        if declared is not None and declared != tokenizer.vocab_size:
            # A vocab-size mismatch would silently shift every embedding row.
            raise TokenizerError(
                f"vocabSize {declared} does not match the {tokenizer.vocab_size} "
                "implied by the merge list"
            )
        return tokenizer

    @classmethod
    def load(cls, path: str | Path) -> BpeTokenizer:
        return cls.from_dict(json.loads(Path(path).read_text(encoding="utf-8")))


def train_bpe(
    documents: Iterable[str],
    vocab_size: int,
    special_tokens: tuple[str, ...] = SPECIAL_TOKENS,
    min_frequency: int = 2,
) -> BpeTokenizer:
    """Train a byte-level BPE tokenizer.

    `vocab_size` is the TOTAL target including the 256 byte tokens and the
    specials, so the caller states the number that matters for the model's
    embedding matrix rather than a merge count.

    Stops early — and says so by simply having fewer merges — when no pair
    reaches `min_frequency`. Padding the merge list to hit a requested size
    would fabricate rules the corpus does not support.
    """
    floor = BYTE_VOCAB_SIZE + len(special_tokens)
    if vocab_size <= floor:
        raise TokenizerError(
            f"vocab_size must exceed {floor} (256 bytes + {len(special_tokens)} specials)"
        )

    words: dict[tuple[bytes, ...], int] = {}
    for text in documents:
        for chunk in _pretokenize(text):
            symbols = tuple(bytes([b]) for b in chunk)
            words[symbols] = words.get(symbols, 0) + 1
    if not words:
        raise TokenizerError("cannot train a tokenizer on an empty corpus")

    target_merges = vocab_size - floor
    merges: list[BpeMerge] = []
    while len(merges) < target_merges:
        counts = _pair_counts(words)
        if not counts:
            break
        # max() over (frequency, pair) — the pair term makes ties
        # deterministic, so the same corpus always trains the same merges.
        best_pair, best_count = max(counts.items(), key=lambda kv: (kv[1], kv[0]))
        if best_count < min_frequency:
            break
        merges.append(BpeMerge(best_pair[0], best_pair[1]))
        words = {_apply_merge(symbols, best_pair): freq for symbols, freq in words.items()}

    return BpeTokenizer(merges=tuple(merges), special_tokens=special_tokens)
