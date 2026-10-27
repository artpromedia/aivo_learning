"""CC-26 — the crosswalk HTTP surface.

* candidate output is shaped `kind: crosswalk_candidates` and every record
  is `status: candidate` / `relation: needs_review` / `candidate_*`;
* review is role-gated to a HUMAN `curriculum_expert` JWT — service tokens
  and admin roles are refused — and the reviewer may not be the generator;
* the learner-facing read returns only reviewed, undisputed, learner-facing
  relations whose editions are current;
* version impact is readable and applicable; a stale record refuses review;
* in snapshot mode reads are empty and writes are 503;
* the store refuses in-place mutation and deletion of crosswalk records.
"""

from __future__ import annotations

import copy

import pytest
from fastapi.testclient import TestClient

from curriculum_svc import store as store_module
from curriculum_svc.crosswalks import NO_DIFFERENCE
from curriculum_svc.main import app

DEV = {"X-Service-Token": "aivo-internal-dev-token"}
BASE = "/api/curriculum/crosswalks"
SOURCE = "gb-eng-dfe:nc-2014"
TARGET = "us-ccss:2010"
DIFFS = {
    "sequence": NO_DIFFERENCE,
    "depth": NO_DIFFERENCE,
    "terminology": NO_DIFFERENCE,
    "jurisdictionSpecific": NO_DIFFERENCE,
}


@pytest.fixture
def memory_store(monkeypatch):
    monkeypatch.setenv("CURRICULUM_PERSISTENCE", "memory")
    store_module.reset_store_for_tests()
    yield store_module.get_store()
    store_module.reset_store_for_tests()


@pytest.fixture
def bearer(jwt_public_key_env, sign_token):
    def _bearer(sub: str, role: str) -> dict[str, str]:
        return {"Authorization": f"Bearer {sign_token({'sub': sub, 'role': role})}"}

    return _bearer


def _generate(client: TestClient, headers=DEV, **overrides):
    body = {
        "sourceAuthorityVersionId": SOURCE,
        "targetAuthorityVersionId": TARGET,
        "subject": "math",
    }
    body.update(overrides)
    return client.post(f"{BASE}/candidates", json=body, headers=headers)


def test_snapshot_mode_reads_are_honestly_empty_and_writes_are_refused(bearer):
    with TestClient(app) as client:
        listed = client.get(BASE, headers=DEV)
        assert listed.status_code == 200, listed.text
        body = listed.json()
        assert body["persistence"] == "snapshot" and body["total"] == 0
        assert body["vocabulary"]["reviewerRoles"] == ["curriculum_expert"]
        assert "never" in body["candidateNote"]
        assert client.get(f"{BASE}/learner-facing", headers=DEV).json()["total"] == 0
        assert _generate(client).status_code == 503
        r = client.post(
            f"{BASE}/cw-{'0' * 32}/review",
            json={"verdict": "abstain", "rationale": "x"},
            headers=bearer("expert-1", "curriculum_expert"),
        )
        assert r.status_code == 503
        hook = client.get(f"{BASE}/embedding-hook", headers=DEV).json()
        assert hook["enabled"] is False and hook["approvedModels"] == []


def test_candidate_generation_is_visibly_candidate_output(memory_store):
    with TestClient(app) as client:
        r = _generate(client)
        assert r.status_code == 201, r.text
        body = r.json()
        assert body["kind"] == "crosswalk_candidates"
        assert body["embeddingHook"]["enabled"] is False
        assert body["created"] >= 1 and body["duplicates"] == 0
        assert body["sourceStandards"] == 3 and body["targetStandards"] > 100
        for c in body["candidates"]:
            assert c["status"] == "candidate"
            assert c["relation"] == "needs_review"
            assert c["confidenceBand"].startswith("candidate_")
            assert c["learnerFacingEligible"] is False and c["review"] is None
            assert c["source"]["authorityVersionId"] == SOURCE
            assert c["target"]["authorityVersionId"] == TARGET
            assert c["generatedBy"] == "internal-service"
            assert c["rights"]["independence"] == "crosswalk_permission_is_not_a_training_right"
        # Idempotent at the lineage level: the same run again (whatever the
        # clock says) creates nothing new.
        again = _generate(client).json()
        assert again["created"] == 0 and again["duplicates"] == body["created"]
        assert (
            client.get(BASE, params={"includeSuperseded": "true"}, headers=DEV).json()["total"]
            == body["created"]
        )
        queue = client.get(f"{BASE}/review-queue", headers=DEV).json()
        assert queue["total"] == body["created"] and queue["persistence"] == "memory"
        assert client.get(f"{BASE}/learner-facing", headers=DEV).json()["total"] == 0
        one = body["candidates"][0]["crosswalkId"]
        detail = client.get(f"{BASE}/{one}", headers=DEV).json()
        assert detail["chain"] == [one] and detail["crosswalk"]["status"] == "candidate"
        assert client.get(f"{BASE}/cw-{'f' * 32}", headers=DEV).status_code == 404
        # Filters and validation.
        assert (
            client.get(BASE, params={"status": "candidate"}, headers=DEV).json()["total"]
            == body["created"]
        )
        assert client.get(BASE, params={"status": "approved"}, headers=DEV).status_code == 422
        assert (
            client.get(
                BASE, params={"authorityVersionId": "sa-moe:unspecified"}, headers=DEV
            ).json()["total"]
            == 0
        )
        # Unknown / identical editions.
        assert _generate(client, targetAuthorityVersionId="us-ccss:2099").status_code == 404
        assert _generate(client, targetAuthorityVersionId=SOURCE).status_code == 422
        # A non-admin user may not generate candidates either.
        assert _generate(client, headers={}).status_code == 401


def test_review_is_gated_to_a_human_curriculum_expert(memory_store, bearer):
    with TestClient(app) as client:
        candidate = _generate(client).json()["candidates"][0]
        cid = candidate["crosswalkId"]
        approve = {
            "verdict": "approve",
            "relation": "narrower",
            "rationale": "narrower in England",
            "differences": {**DIFFS, "depth": "England stops at 100"},
        }
        assert client.post(f"{BASE}/{cid}/review", json=approve, headers=DEV).status_code == 403
        for role in ("admin", "superadmin", "district_admin", "parent", "teacher", "engineering"):
            r = client.post(f"{BASE}/{cid}/review", json=approve, headers=bearer("person-1", role))
            assert r.status_code == 403, (role, r.text)
            assert "curriculum_expert" in r.json()["error"]["message"]
        assert client.get(f"{BASE}/{cid}", headers=DEV).json()["crosswalk"]["status"] == "candidate"
        expert = bearer("expert-1", "curriculum_expert")
        # approve without a relation, or with a non-mapping relation, is refused.
        r = client.post(
            f"{BASE}/{cid}/review", json={"verdict": "approve", "rationale": "x"}, headers=expert
        )
        assert r.status_code == 422 and "relation" in r.text
        r = client.post(
            f"{BASE}/{cid}/review", json={**approve, "relation": "needs_review"}, headers=expert
        )
        assert r.status_code == 422
        # A learner-facing relation without every difference stated is refused.
        r = client.post(
            f"{BASE}/{cid}/review", json={**approve, "differences": {"depth": "x"}}, headers=expert
        )
        assert r.status_code == 422 and "explicit statement" in r.text
        r = client.post(f"{BASE}/{cid}/review", json=approve, headers=expert)
        assert r.status_code == 201, r.text
        reviewed = r.json()
        assert reviewed["status"] == "reviewed_approved"
        rec = reviewed["crosswalk"]
        assert rec["relation"] == "narrower" and rec["confidenceBand"] == "reviewed_qualified"
        assert rec["review"] == {
            "reviewer": "expert-1",
            "reviewerRole": "curriculum_expert",
            "reviewedAtUtc": rec["reviewEvents"][0]["reviewedAtUtc"],
        }
        assert rec["supersedesCrosswalkId"] == cid and rec["learnerFacingEligible"] is True
        assert rec["differences"]["depth"] == "England stops at 100"
        facing = client.get(
            f"{BASE}/learner-facing", params={"authorityVersionId": SOURCE}, headers=DEV
        ).json()
        assert facing["kind"] == "learner_facing_crosswalks" and facing["total"] == 1
        assert facing["mappings"][0]["crosswalkId"] == rec["crosswalkId"]
        # The superseded record is no longer reviewable (409); the new one is.
        r = client.post(
            f"{BASE}/{cid}/review", json={"verdict": "abstain", "rationale": "x"}, headers=expert
        )
        assert r.status_code == 409
        detail = client.get(f"{BASE}/{rec['crosswalkId']}", headers=DEV).json()
        assert detail["chain"] == [cid, rec["crosswalkId"]]
        assert (
            client.get(BASE, headers=DEV).json()["total"]
            == client.get(BASE, params={"includeSuperseded": "false"}, headers=DEV).json()["total"]
        )
        assert (
            client.get(BASE, params={"includeSuperseded": "true"}, headers=DEV).json()["total"]
            == len(client.get(BASE, headers=DEV).json()["crosswalks"]) + 1
        )
        assert (
            client.post(f"{BASE}/cw-{'f' * 32}/review", json=approve, headers=expert).status_code
            == 404
        )


def test_the_reviewer_must_not_be_the_candidate_generator(memory_store, bearer):
    with TestClient(app) as client:
        proposal = client.post(
            f"{BASE}/proposals",
            json={
                "sourceAuthorityVersionId": SOURCE,
                "sourceStandardId": "uk-nc.math.y1.number-to-100",
                "targetAuthorityVersionId": TARGET,
                "targetStandardId": "ccss.math.k.cc.a.1",
                "rationale": "both count to 100",
            },
            headers=bearer("person-x", "PLATFORM_ADMIN"),
        )
        assert proposal.status_code == 201, proposal.text
        rec = proposal.json()["crosswalk"]
        assert rec["status"] == "candidate" and rec["generatedBy"] == "person-x"
        assert (
            rec["confidenceBand"] == "candidate_weak"
            and rec["algorithmVersion"] == "manual-proposal/1.0.0"
        )
        body = {
            "verdict": "approve",
            "relation": "equivalent",
            "rationale": "yes",
            "differences": DIFFS,
        }
        same_person = client.post(
            f"{BASE}/{rec['crosswalkId']}/review",
            json=body,
            headers=bearer("person-x", "curriculum_expert"),
        )
        assert same_person.status_code == 422 and "distinct human identity" in same_person.text
        other = client.post(
            f"{BASE}/{rec['crosswalkId']}/review",
            json=body,
            headers=bearer("person-y", "curriculum_expert"),
        )
        assert other.status_code == 201, other.text
        # A proposal that names a standard outside its edition is 404; a bad subject pair 422.
        bad = client.post(
            f"{BASE}/proposals",
            json={
                "sourceAuthorityVersionId": SOURCE,
                "sourceStandardId": "ccss.math.k.cc.a.1",
                "targetAuthorityVersionId": TARGET,
                "targetStandardId": "ccss.math.k.cc.a.1",
                "rationale": "x",
            },
            headers=DEV,
        )
        assert bad.status_code == 404


def test_version_impact_is_readable_and_applicable_and_stale_records_refuse_review(
    memory_store, bearer
):
    with TestClient(app) as client:
        cid = _generate(client).json()["candidates"][0]["crosswalkId"]
        expert = bearer("expert-1", "curriculum_expert")
        approved = client.post(
            f"{BASE}/{cid}/review",
            json={
                "verdict": "approve",
                "relation": "equivalent",
                "rationale": "same",
                "differences": DIFFS,
            },
            headers=expert,
        ).json()["crosswalk"]
        assert client.get(f"{BASE}/learner-facing", headers=DEV).json()["total"] == 1
        # Both editions are current in the bundled graph: nothing is affected yet.
        impact = client.get(
            f"{BASE}/impact", params={"authorityVersionId": SOURCE}, headers=DEV
        ).json()
        assert impact["affectedCrosswalks"] == 0 and impact["graphVersion"].startswith("cag-")
        assert (
            client.get(f"{BASE}/impact", params={"asOf": "yesterday"}, headers=DEV).status_code
            == 400
        )
        # Applying with no change writes nothing (idempotent).
        none = client.post(
            f"{BASE}/impact/apply", json={"authorityVersionId": SOURCE}, headers=DEV
        ).json()
        assert none["staleWritten"] == []
        # A manual withdrawal of the edition stales every current mapping touching it.
        applied = client.post(
            f"{BASE}/impact/apply",
            json={
                "authorityVersionId": SOURCE,
                "manualReason": "edition withdrawn by the authority",
            },
            headers=DEV,
        )
        assert applied.status_code == 200, applied.text
        stale = applied.json()["staleWritten"]
        assert stale and all(s["status"] == "stale_needs_review" for s in stale)
        mine = next(s for s in stale if s["supersedesCrosswalkId"] == approved["crosswalkId"])
        assert mine["staleReason"]["kind"] == "manual" and mine["learnerFacingEligible"] is False
        assert mine["relation"] == "equivalent" and mine["reviewEvents"] == approved["reviewEvents"]
        assert client.get(f"{BASE}/learner-facing", headers=DEV).json()["total"] == 0
        assert client.get(BASE, params={"status": "stale_needs_review"}, headers=DEV).json()[
            "total"
        ] == len(stale)
        # The impact read now reports the stale chains and the downstream pins.
        after = client.get(
            f"{BASE}/impact", params={"authorityVersionId": SOURCE}, headers=DEV
        ).json()
        assert after["alreadyStale"] == len(stale)
        assert any(
            p["kind"] == "crosswalk" and p["crosswalkId"] == mine["crosswalkId"]
            for p in after["invalidatedPins"]
        )
        # A stale record is never reviewed in place; the review-queue is empty.
        r = client.post(
            f"{BASE}/{mine['crosswalkId']}/review",
            json={
                "verdict": "approve",
                "relation": "equivalent",
                "rationale": "x",
                "differences": DIFFS,
            },
            headers=expert,
        )
        assert r.status_code == 422 and "regenerate" in r.text
        assert client.get(f"{BASE}/review-queue", headers=DEV).json()["total"] == 0
        # Applying impact requires an admin / service credential.
        assert (
            client.post(f"{BASE}/impact/apply", json={}, headers=bearer("p", "parent")).status_code
            == 403
        )


def test_the_store_refuses_in_place_mutation_and_deletion(memory_store):
    with TestClient(app) as client:
        created = _generate(client).json()["candidates"]
    rows = memory_store.crosswalk_records()
    assert len(rows) == len(created)
    original = rows[0]
    # Same content again is a no-op.
    memory_store.upsert("crosswalks", copy.deepcopy(original))
    assert len(memory_store.crosswalk_records()) == len(rows)
    # Altered content under the same id is refused (content address mismatch).
    tampered = copy.deepcopy(original)
    tampered["relation"] = "equivalent"
    tampered["status"] = "reviewed_approved"
    with pytest.raises(ValueError, match="altered under its id"):
        memory_store.upsert("crosswalks", tampered)
    # A smuggled training flag is refused rather than dropped.
    smuggled = copy.deepcopy(original)
    smuggled["trainingEligible"] = True
    with pytest.raises(ValueError, match="unknown crosswalk record keys"):
        memory_store.upsert("crosswalks", smuggled)
    with pytest.raises(ValueError, match="append-only"):
        memory_store.delete("crosswalks", original["crosswalkId"])
    assert len(memory_store.crosswalk_records()) == len(rows)
    # The store hands out copies: mutating a read never touches the ledger.
    rows[0]["status"] = "reviewed_approved"
    assert memory_store.crosswalk_records()[0]["status"] == "candidate"


# ── Reviewer fixes: batch persistence, ledger integrity, store constraints ──


def _superseded_graph():
    """The bundled graph with `gb-eng-dfe:nc-2014` closed and superseded by a
    hypothetical `gb-eng-dfe:nc-2027` — the shape CC-12 uses for a real
    edition change (test-only; never written to the bundled artifact)."""
    from curriculum_svc.authority_graph import bundled_graph_raw, parse_graph

    raw = copy.deepcopy(bundled_graph_raw())
    authority = next(a for a in raw["authorities"] if a["authorityId"] == "gb-eng-dfe")
    old = next(e for e in authority["editions"] if e["versionId"] == SOURCE)
    old["effectiveTo"] = "2027-08-31"
    authority["editions"].append(
        {
            **copy.deepcopy(old),
            "versionId": "gb-eng-dfe:nc-2027",
            "edition": "2027",
            "effectiveFrom": "2027-09-01",
            "effectiveTo": None,
            "supersedesVersionId": SOURCE,
        }
    )
    raw["graphVersion"] = "cag-test-gb-eng-2027"
    return parse_graph(raw)


def test_a_candidate_run_is_persisted_as_one_batch_write(memory_store, monkeypatch):
    """However many records a request produces, the store sees ONE batch
    append (one lock / one transaction on Postgres) and ONE read-model
    invalidation — never one upsert + one full-catalogue reload per row."""
    calls = {"invalidate": 0, "upsert": 0, "append": 0, "rows": 0}
    orig_invalidate = memory_store._invalidate
    orig_append = memory_store.append_crosswalks

    def counting_invalidate():
        calls["invalidate"] += 1
        orig_invalidate()

    def counting_upsert(kind, record):
        calls["upsert"] += 1
        raise AssertionError("per-record upsert must not be used by the crosswalk routes")

    def counting_append(records):
        calls["append"] += 1
        calls["rows"] += len(records)
        orig_append(records)

    monkeypatch.setattr(memory_store, "_invalidate", counting_invalidate)
    monkeypatch.setattr(memory_store, "upsert", counting_upsert)
    monkeypatch.setattr(memory_store, "append_crosswalks", counting_append)
    with TestClient(app) as client:
        # The wide direction: >100 source standards against the 3 UK ones.
        r = _generate(
            client,
            sourceAuthorityVersionId=TARGET,
            targetAuthorityVersionId=SOURCE,
            maxPerStandard=3,
        )
        assert r.status_code == 201, r.text
        created = r.json()["created"]
        assert created >= 2 and r.json()["sourceStandards"] > 100
        assert calls == {"invalidate": 1, "upsert": 0, "append": 1, "rows": created}
        assert len(memory_store.crosswalk_records()) == created
        # A run that creates nothing touches the store not at all.
        again = _generate(
            client,
            sourceAuthorityVersionId=TARGET,
            targetAuthorityVersionId=SOURCE,
            maxPerStandard=3,
        ).json()
        assert again["created"] == 0 and again["duplicates"] == created
        assert calls["append"] == 1 and calls["invalidate"] == 1
        # The apply route batches its stale rows the same way.
        applied = client.post(
            f"{BASE}/impact/apply",
            json={"authorityVersionId": SOURCE, "manualReason": "withdrawn"},
            headers=DEV,
        ).json()
        assert len(applied["staleWritten"]) == created
        assert calls["append"] == 2 and calls["invalidate"] == 2 and calls["rows"] == 2 * created


def test_a_corrupt_stored_row_is_an_explicit_503_not_a_500(memory_store):
    """A stored row altered under its id (outside the store API — the store
    itself refuses it) makes every crosswalk endpoint answer 503 with the
    ledger-integrity message rather than an unhandled exception, and the
    ledger recovers as soon as the row is restored."""
    with TestClient(app) as client:
        _generate(client)
        assert client.get(BASE, headers=DEV).status_code == 200
        row = memory_store._raw["crosswalks"][0]
        original_relation = row["relation"]
        row["relation"] = "equivalent"  # bypasses the store's validation on purpose
        for path in (BASE, f"{BASE}/review-queue", f"{BASE}/learner-facing", f"{BASE}/impact"):
            r = client.get(path, headers=DEV)
            assert r.status_code == 503, (path, r.text)
            assert "ledger integrity" in r.text and "dependency-unavailable" in r.text
        assert _generate(client).status_code == 503
        row["relation"] = original_relation
        assert client.get(BASE, headers=DEV).status_code == 200


def test_the_store_refuses_invalid_rows_and_second_successors(memory_store):
    """The store enforces the ledger's invariants on every backend: a row
    that fails `validate_record` is refused before it is stored, a
    predecessor has at most one successor (the in-memory twin of
    `curriculum_crosswalks_supersedes_uq`), an unknown predecessor is a
    conflict, and a batch is all-or-nothing."""
    from dataclasses import replace

    from curriculum_svc.authority_graph import get_graph
    from curriculum_svc.crosswalks import CrosswalkConflictError, ledger_from_records

    with TestClient(app) as client:
        _generate(client)
    rows = memory_store.crosswalk_records()
    before = len(rows)
    # 1. A candidate dressed as an equivalence — with its id/digest recomputed
    #    honestly — is still refused: the invariants are checked, not only the
    #    content address.
    dressed = {k: v for k, v in rows[0].items() if k not in ("crosswalkId", "recordDigest")}
    dressed["relation"] = "equivalent"
    with pytest.raises(ValueError, match="invalid crosswalk record"):
        memory_store.upsert("crosswalks", dressed)
    # 2. Two rival successors of the same predecessor (two workers reviewing
    #    the same candidate): the first is stored, the second is a conflict.
    cid = rows[0]["crosswalkId"]

    def successor(at: str):
        return ledger_from_records(rows).review(
            cid,
            reviewer="expert-1",
            reviewer_role="curriculum_expert",
            verdict="approve",
            relation="equivalent",
            rationale="same",
            reviewed_at_utc=at,
            graph=get_graph(),
            sequence=NO_DIFFERENCE,
            depth=NO_DIFFERENCE,
            terminology=NO_DIFFERENCE,
            jurisdiction_specific=NO_DIFFERENCE,
        )

    first, second = successor("2026-09-01T20:05:00Z"), successor("2026-09-01T20:06:00Z")
    assert first.crosswalk_id != second.crosswalk_id
    memory_store.append_crosswalks([first.to_dict()])
    with pytest.raises(CrosswalkConflictError, match="already superseded"):
        memory_store.append_crosswalks([second.to_dict()])
    # 3. A successor of a record the store does not hold.
    orphan = replace(first, supersedes_crosswalk_id="cw-" + "0" * 32)
    with pytest.raises(CrosswalkConflictError, match="supersedes unknown record"):
        memory_store.append_crosswalks([orphan.to_dict()])
    # 3b. A successor continues ITS OWN chain (reviewer's P2): a row naming a
    #     predecessor of a DIFFERENT lineage — something an import script or
    #     admin tool could write through the store API — is refused before it
    #     can poison the ledger rebuild; so is a successor that skips a
    #     version. The ledger still rebuilds afterwards (no 503).
    other_id = rows[1]["crosswalkId"]
    assert rows[1]["lineageId"] != rows[0]["lineageId"]
    cross = replace(first, supersedes_crosswalk_id=other_id)
    with pytest.raises(CrosswalkConflictError, match=r"does not share .* lineage"):
        memory_store.append_crosswalks([cross.to_dict()])
    other_review = ledger_from_records(rows).review(
        other_id,
        reviewer="expert-1",
        reviewer_role="curriculum_expert",
        verdict="abstain",
        rationale="not my phase",
        reviewed_at_utc="2026-09-01T20:07:00Z",
        graph=get_graph(),
    )
    with pytest.raises(CrosswalkConflictError, match="does not continue"):
        memory_store.append_crosswalks([replace(other_review, record_version=3).to_dict()])
    assert len(ledger_from_records(memory_store.crosswalk_records())) == before + 1
    # 4. All-or-nothing: a valid new candidate batched with a refused row is
    #    not written either.
    fresh = {k: v for k, v in rows[1].items() if k not in ("crosswalkId", "recordDigest")}
    fresh["generatedAtUtc"] = "2026-09-01T21:00:00Z"
    with pytest.raises(CrosswalkConflictError):
        memory_store.append_crosswalks([fresh, second.to_dict()])
    ids = {r["crosswalkId"] for r in memory_store.crosswalk_records()}
    assert len(ids) == before + 1 and first.crosswalk_id in ids
    assert second.crosswalk_id not in ids and orphan.crosswalk_id not in ids
    # 5. The same batch twice is a no-op (idempotent), and the routes read
    #    a consistent ledger afterwards.
    memory_store.append_crosswalks([first.to_dict()])
    assert len(memory_store.crosswalk_records()) == before + 1
    with TestClient(app) as client:
        assert client.get(f"{BASE}/learner-facing", headers=DEV).json()["total"] == 1


def test_review_is_refused_when_an_edition_is_no_longer_current(memory_store, bearer, monkeypatch):
    """Candidates generated under the current graph, then the graph moves
    on (an edition change the impact has not been applied for yet): the
    review route refuses every verdict with the reason and the remedy, the
    learner-facing read is already empty, and after the impact is applied
    the stale rows refuse review too."""
    from curriculum_svc.routes import crosswalks as routes_module

    with TestClient(app) as client:
        created = _generate(client).json()["candidates"]
        cid = created[0]["crosswalkId"]
        expert = bearer("expert-1", "curriculum_expert")
        monkeypatch.setattr(routes_module, "get_graph", _superseded_graph)
        for body in (
            {
                "verdict": "approve",
                "relation": "equivalent",
                "rationale": "x",
                "differences": DIFFS,
            },
            {"verdict": "reject", "rationale": "x"},
            {"verdict": "abstain", "rationale": "x"},
        ):
            r = client.post(f"{BASE}/{cid}/review", json=body, headers=expert)
            assert r.status_code == 422, r.text
            message = r.json()["error"]["message"]
            assert "superseded by gb-eng-dfe:nc-2027" in message
            assert "apply the version impact" in message
        assert client.get(f"{BASE}/{cid}", headers=DEV).json()["chain"] == [cid]
        assert client.get(f"{BASE}/learner-facing", headers=DEV).json()["total"] == 0
        impact = client.get(
            f"{BASE}/impact", params={"authorityVersionId": SOURCE}, headers=DEV
        ).json()
        assert impact["affectedCrosswalks"] == len(created)
        assert impact["graphVersion"] == "cag-test-gb-eng-2027"
        applied = client.post(
            f"{BASE}/impact/apply", json={"authorityVersionId": SOURCE}, headers=DEV
        ).json()
        assert len(applied["staleWritten"]) == len(created)
        assert all(
            s["staleReason"]["supersededByVersionId"] == "gb-eng-dfe:nc-2027"
            for s in applied["staleWritten"]
        )
        stale_id = applied["staleWritten"][0]["crosswalkId"]
        r = client.post(
            f"{BASE}/{stale_id}/review",
            json={"verdict": "abstain", "rationale": "x"},
            headers=expert,
        )
        assert r.status_code == 422 and "regenerate" in r.text
        # Regeneration under the superseded edition is refused up front (409).
        assert _generate(client).status_code == 409


def test_an_abstention_cannot_carry_an_assessment_over_http(memory_store, bearer):
    with TestClient(app) as client:
        cid = _generate(client).json()["candidates"][0]["crosswalkId"]
        expert = bearer("expert-1", "curriculum_expert")
        for extra in (
            {"differences": {"depth": "x"}},
            {"relation": "broader"},
            {"translationVerified": False},
        ):
            r = client.post(
                f"{BASE}/{cid}/review",
                json={"verdict": "abstain", "rationale": "not my phase", **extra},
                headers=expert,
            )
            assert r.status_code == 422, r.text
            assert "abstention records no assessment" in r.json()["error"]["message"]
        r = client.post(
            f"{BASE}/{cid}/review",
            json={"verdict": "abstain", "rationale": "not my phase"},
            headers=expert,
        )
        assert r.status_code == 201, r.text
        rec = r.json()["crosswalk"]
        assert rec["status"] == "candidate" and rec["relation"] == "needs_review"
        assert rec["abstentions"] == 1 and rec["review"] is None
        assert client.get(f"{BASE}/review-queue", headers=DEV).json()["total"] >= 1


def test_the_same_expert_cannot_resolve_a_dispute_over_http(memory_store, bearer):
    """Reviewer's P1 over the wire: after expert-2 disputes expert-1's
    approval, neither of them can resolve the dispute by repeating
    themselves — 422, nothing written, learner-facing stays empty — while a
    third, distinct expert concurring with expert-2 resolves it."""
    with TestClient(app) as client:
        cid = _generate(client).json()["candidates"][0]["crosswalkId"]
        one, two, three = (bearer(f"expert-{i}", "curriculum_expert") for i in (1, 2, 3))
        r = client.post(
            f"{BASE}/{cid}/review",
            json={
                "verdict": "approve",
                "relation": "equivalent",
                "rationale": "same",
                "differences": DIFFS,
            },
            headers=one,
        )
        assert r.status_code == 201, r.text
        assert r.json()["crosswalk"]["confidenceBand"] == "reviewed_confirmed"
        first = r.json()["crosswalk"]["crosswalkId"]
        assert client.get(f"{BASE}/learner-facing", headers=DEV).json()["total"] == 1
        r = client.post(
            f"{BASE}/{first}/review",
            json={"verdict": "approve", "relation": "broader", "rationale": "US counts further"},
            headers=two,
        )
        assert r.status_code == 201, r.text
        disputed = r.json()["crosswalk"]
        assert disputed["confidenceBand"] == "reviewed_disputed"
        assert disputed["reviewerDisagreement"] is True
        assert disputed["learnerFacingEligible"] is False
        assert client.get(f"{BASE}/learner-facing", headers=DEV).json()["total"] == 0
        did = disputed["crosswalkId"]
        rows_before = len(memory_store.crosswalk_records())
        for headers, body in (
            (two, {"verdict": "approve", "relation": "broader", "rationale": "still broader"}),
            (
                one,
                {
                    "verdict": "approve",
                    "relation": "equivalent",
                    "rationale": "still equivalent",
                    "differences": DIFFS,
                },
            ),
        ):
            r = client.post(f"{BASE}/{did}/review", json=body, headers=headers)
            assert r.status_code == 422, r.text
            assert "cannot concur with their own verdict" in r.json()["error"]["message"]
        assert len(memory_store.crosswalk_records()) == rows_before
        current = client.get(f"{BASE}/{did}", headers=DEV).json()
        assert current["crosswalk"]["supersededByCrosswalkId"] is None
        assert current["crosswalk"]["confidenceBand"] == "reviewed_disputed"
        assert client.get(f"{BASE}/learner-facing", headers=DEV).json()["total"] == 0
        r = client.post(
            f"{BASE}/{did}/review",
            json={"verdict": "approve", "relation": "broader", "rationale": "concur with expert-2"},
            headers=three,
        )
        assert r.status_code == 201, r.text
        resolved = r.json()["crosswalk"]
        assert resolved["confidenceBand"] == "reviewed_confirmed"
        assert resolved["learnerFacingEligible"] is True
        assert resolved["reviewerDisagreement"] is True  # history is kept
        assert [e["reviewer"] for e in resolved["reviewEvents"]] == [
            "expert-1",
            "expert-2",
            "expert-3",
        ]
        learner_facing = client.get(f"{BASE}/learner-facing", headers=DEV).json()
        assert learner_facing["total"] == 1
        assert learner_facing["mappings"][0]["relation"] == "broader"
        assert learner_facing["mappings"][0]["crosswalkId"] == resolved["crosswalkId"]
