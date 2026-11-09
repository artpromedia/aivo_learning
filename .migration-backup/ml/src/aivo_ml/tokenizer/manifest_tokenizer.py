"""Tokenizer training bound to an approved corpus manifest (Phase 5).

The tokenizer is a training input like any other: which text taught the
vocabulary matters, so the provenance record binds the tokenizer digest to
the exact manifest digest it was trained from. The license gate runs
FIRST — an unlicensed corpus cannot teach a vocabulary any more than it
can teach a model.
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

from aivo_ml.corpus.manifest import CorpusManifest, iter_documents, require_valid
from aivo_ml.tokenizer.bpe import BpeTokenizer, train_bpe


@dataclass(frozen=True)
class TokenizerProvenance:
    """What taught this vocabulary — the record a receipt can carry."""

    tokenizer_digest: str
    corpus_manifest_digest: str
    vocab_size: int
    documents_seen: int

    def to_dict(self) -> dict:
        return {
            "tokenizerDigest": self.tokenizer_digest,
            "corpusManifestDigest": self.corpus_manifest_digest,
            "vocabSize": self.vocab_size,
            "documentsSeen": self.documents_seen,
        }


def train_tokenizer_from_manifest(
    manifest: CorpusManifest,
    root: str | Path,
    vocab_size: int,
) -> tuple[BpeTokenizer, TokenizerProvenance]:
    """Train a byte-level BPE tokenizer from a VALID manifest's live
    sources, returning the tokenizer with its provenance binding."""
    require_valid(manifest)
    documents = [text for _source_id, text in iter_documents(manifest, root)]
    if not documents:
        raise ValueError("manifest produced no documents to train a tokenizer on")
    tokenizer = train_bpe(documents, vocab_size=vocab_size)
    provenance = TokenizerProvenance(
        tokenizer_digest=tokenizer.digest(),
        corpus_manifest_digest=manifest.digest(),
        vocab_size=tokenizer.vocab_size,
        documents_seen=len(documents),
    )
    return tokenizer, provenance
