"""Content-addressed token shard store + MemmapTokenDataset (MTO-3).

The load-bearing claim is EQUIVALENCE: the memory-mapped dataset must
present exactly the flat-stream semantics of the in-memory TokenDataset,
or swapping the backing store would silently change what a model sees.
"""

import pytest

from aivo_ml.corpus.shards import (
    MemmapTokenDataset,
    ShardImmutabilityError,
    build_token_shards,
    load_shard_listing,
    save_shard_listing,
    verify_token_shard,
    write_token_shard,
)


def test_shards_are_content_addressed_and_idempotent(tmp_path):
    ref = write_token_shard(tmp_path, [1, 2, 3, 4])
    assert ref.storage_key == f"{ref.sha256}.tokens"
    assert ref.token_count == 4
    assert ref.byte_size == 16
    # Same content → same ref, no duplicate file.
    again = write_token_shard(tmp_path, [1, 2, 3, 4])
    assert again == ref
    assert len(list(tmp_path.iterdir())) == 1
    assert verify_token_shard(tmp_path, ref) == []


def test_a_tampered_shard_is_refused_not_trusted(tmp_path):
    ref = write_token_shard(tmp_path, [1, 2, 3, 4])
    (tmp_path / ref.storage_key).write_bytes(b"\x00" * ref.byte_size)
    with pytest.raises(ShardImmutabilityError):
        write_token_shard(tmp_path, [1, 2, 3, 4])
    issues = verify_token_shard(tmp_path, ref)
    assert any("digest-mismatch" in i for i in issues)


def test_rejects_empty_shards_and_oversized_tokens(tmp_path):
    with pytest.raises(ValueError):
        write_token_shard(tmp_path, [])
    with pytest.raises(ValueError):
        write_token_shard(tmp_path, [2**32])
    with pytest.raises(ValueError):
        write_token_shard(tmp_path, [-1])


def test_shard_listing_round_trips(tmp_path):
    refs = build_token_shards(list(range(100)), tmp_path, shard_token_target=30)
    assert [r.token_count for r in refs] == [30, 30, 30, 10]
    save_shard_listing(refs, tmp_path / "listing.json")
    assert load_shard_listing(tmp_path / "listing.json") == refs


def test_memmap_dataset_is_equivalent_to_in_memory_dataset(tmp_path):
    pytest.importorskip("torch")
    from aivo_ml.training.pretrain import TokenDataset

    tokens = [(i * 7919) % 65521 for i in range(1013)]  # non-trivial stream
    seq_len = 16
    refs = build_token_shards(tokens, tmp_path, shard_token_target=100)  # 11 shards
    in_memory = TokenDataset(tokens=tokens, seq_len=seq_len)
    with MemmapTokenDataset(tmp_path, refs, seq_len) as mapped:
        assert len(mapped) == len(in_memory)
        for index in range(len(in_memory)):
            # Sequences span shard-file boundaries and must be identical.
            assert mapped[index] == in_memory[index], f"sequence {index} diverged"


def test_memmap_shard_view_is_disjoint_and_covering(tmp_path):
    tokens = list(range(2000))
    refs = build_token_shards(tokens, tmp_path, shard_token_target=333)
    with MemmapTokenDataset(tmp_path, refs, seq_len=10) as dataset:
        world = 3
        views = [dataset.shard(rank, world) for rank in range(world)]
        seen: set[int] = set()
        for view in views:
            for i in range(len(view)):
                first_token = view[i][0]
                assert first_token not in seen, "ranks must not overlap"
                seen.add(first_token)
        assert len(seen) == len(dataset)
        # Rank views keep the true next-token label at every boundary.
        rank0 = views[0]
        assert rank0[0] == dataset[0]


def test_memmap_dataset_refuses_a_corrupted_store(tmp_path):
    refs = build_token_shards(list(range(100)), tmp_path, shard_token_target=50)
    (tmp_path / refs[0].storage_key).write_bytes(b"\x01" * refs[0].byte_size)
    with pytest.raises(ShardImmutabilityError):
        MemmapTokenDataset(tmp_path, refs, seq_len=8)


def test_memmap_dataset_validates_inputs(tmp_path):
    refs = build_token_shards([1, 2, 3, 4], tmp_path)
    with pytest.raises(ValueError):
        MemmapTokenDataset(tmp_path, refs, seq_len=1)
    with pytest.raises(ValueError):
        MemmapTokenDataset(tmp_path, [], seq_len=8)
