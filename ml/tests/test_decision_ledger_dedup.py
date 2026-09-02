"""CC-23 — canonical identities, duplicate / shared-asset groups and the retry
index that stops a HOLD / REJECTED source from coming back under another URL.
Synthetic fixtures only (the CC-11 cards under tests/fixtures/source-cards)."""

from __future__ import annotations

import copy
import json
from pathlib import Path

from aivo_ml.corpus.decision_ledger.dedup import (
    HARD_FINGERPRINT_KINDS,
    SOFT_FINGERPRINT_KINDS,
    RetryIndex,
    canonical_host,
    canonical_url,
    dedup_key,
    fingerprint_kind,
    group_duplicates,
    group_shared_assets,
    hierarchy_relatives,
    normalize_authority,
    parent_map,
    retry_identity,
)
from aivo_ml.corpus.source_cards import evidence_digest

FIXTURES = Path(__file__).resolve().parent / "fixtures" / "source-cards"


def fixture(name: str) -> dict:
    return json.loads((FIXTURES / f"{name}.json").read_text(encoding="utf-8"))


def test_canonical_url_and_host_normalise_aliases_not_content():
    assert canonical_host("https://www.gutenberg.org/ebooks/11") == "gutenberg.org"
    assert canonical_host("https://GUTENBERG.org:443/x") == "gutenberg.org"
    assert canonical_host("https://fixture.test:8443/x") == "fixture.test:8443"
    assert (
        canonical_url("https://www.Example.org:443/a/b/?z=1&a=2#frag")
        == "https://example.org/a/b?a=2&z=1"
    )
    assert canonical_url("https://example.org") == "https://example.org/"
    assert canonical_url("not a url") == ""
    assert normalize_authority("  South Africa DBE — authority_id za-dbe ") == (
        "south africa dbe authority id za dbe"
    )


def test_dedup_key_binds_authority_edition_url_and_evidence():
    card = fixture("gb-nc-2014-collection")
    key = dedup_key(card)
    assert key[1] == card["version"] and key[2] == canonical_url(card["sourceUrl"])
    assert key[3] == evidence_digest(card)
    other = copy.deepcopy(card)
    other["sourceId"] = "gb-dfe-nc-2014-mirror"
    other["sourceUrl"] = "https://www.fixture.example.invalid/collection/"  # www + trailing slash
    assert dedup_key(other) == key
    edition = copy.deepcopy(card)
    edition["version"] = "2015-01-01"
    assert dedup_key(edition) != key


def test_duplicate_groups_keep_every_member_visible_with_one_canonical():
    card = fixture("gb-nc-2014-collection")
    twin = copy.deepcopy(card)
    twin["sourceId"] = "zz-late-import-of-the-same-source"
    other_edition = copy.deepcopy(card)
    other_edition["version"] = "2015-01-01"
    groups = group_duplicates([twin, card, other_edition])
    assert len(groups) == 1
    (group,) = groups
    assert group.canonical == "gb-dfe-nc-2014@2014-09-01"
    assert group.members == (
        "gb-dfe-nc-2014@2014-09-01",
        "zz-late-import-of-the-same-source@2014-09-01",
    )
    assert group.to_dict()["evidenceDigest"] == evidence_digest(card)


def test_shared_asset_groups_are_fetched_once_by_the_highest_level_member():
    doc = fixture("gb-nc-2014-maths-ks1")
    figure = fixture("gb-nc-2014-maths-ks1-figure")
    assert doc["assetUrl"] == figure["assetUrl"]
    (group,) = group_shared_assets([figure, doc, fixture("gb-nc-2014-collection")])
    assert group.members[0] == "gb-dfe-nc-2014-maths-ks1@2014-09-01"
    assert group.to_dict()["fetchOnce"] is True


def test_retry_index_refuses_a_held_source_under_another_url():
    held = fixture("ccss-terms-ambiguous")  # HOLD_RIGHTS_UNCLEAR
    index = RetryIndex()
    index.add(held, "HOLD_RIGHTS_UNCLEAR")
    index.add(fixture("gb-nc-2014-collection"), "TRAINING_CANDIDATE")  # never indexed
    assert len(index.classifications) == 1

    # same bytes, same canonical host, new source id and another path
    retry = copy.deepcopy(held)
    retry["sourceId"] = "ccss-standards-2010-fresh-attempt"
    retry["sourceUrl"] = "https://www.fixture.example.invalid/another/path"
    issues = index.check(retry)
    assert any(i.startswith("retry-of-held-source:content:") for i in issues), issues
    assert any(i.startswith("retry-of-held-source:evidence:") for i in issues), issues

    # same source id + version arriving with another URL
    moved = copy.deepcopy(held)
    moved["sourceUrl"] = "https://fixture.example.invalid/moved"
    assert any(i.startswith("held-source-url-changed:") for i in index.check(moved))

    # the same card again is not a retry of itself
    assert index.check(held) == []

    # a genuinely different work by the same authority (another edition, another
    # title, new bytes + new terms) is not a retry
    fresh = copy.deepcopy(held)
    fresh["sourceId"] = "ccss-appendix-2026"
    fresh["version"] = "2026-01-01"
    fresh["title"] = "Common Core appendix B: text exemplars (2026 revision)"
    fresh["sourceUrl"] = "https://fixture.example.invalid/2026"
    fresh["retrievalEvidence"]["contentSha256"] = "b" * 64
    fresh["licence"]["snapshot"]["sha256"] = "c" * 64
    assert index.check(fresh) == []

    # a TRAINING_CANDIDATE card was never indexed, so its twin is not a retry
    twin = copy.deepcopy(fixture("gb-nc-2014-collection"))
    twin["sourceId"] = "gb-dfe-nc-2014-twin"
    assert index.check(twin) == []


def test_retry_index_links_a_refetched_held_source_by_authority_edition_and_title():
    """A real re-fetch of a held source always yields NEW bytes and a new terms
    snapshot, so the hard fingerprints cannot recognise it. The SOFT fingerprints
    (authority + edition, authority + title) link it to its held twin — a
    ``possible-retry-of-held-source`` refusal — instead of admitting a "fresh"
    candidate under a mirror URL."""
    held = fixture("ccss-terms-ambiguous")
    index = RetryIndex()
    index.add(held, "HOLD_RIGHTS_UNCLEAR")
    kinds = {fingerprint_kind(fp) for fp in retry_identity(held)}
    assert set(SOFT_FINGERPRINT_KINDS) <= kinds and "evidence" in kinds
    assert set(HARD_FINGERPRINT_KINDS) == {"evidence", "content", "asset"}

    third_attempt = copy.deepcopy(held)
    third_attempt["sourceId"] = "ccss-standards-third-attempt"
    third_attempt["sourceUrl"] = "https://mirror.fixture.example.invalid/ccss/"
    third_attempt["retrievalEvidence"]["finalUrl"] = "https://mirror.fixture.example.invalid/ccss/"
    third_attempt["retrievalEvidence"]["contentSha256"] = "d" * 64  # re-fetched bytes
    third_attempt["licence"]["snapshot"]["sha256"] = "e" * 64  # re-fetched terms
    third_attempt["licence"]["snapshot"]["evidenceObjectRef"]["sha256"] = "e" * 64
    issues = index.check(third_attempt)
    assert not any(i.startswith("retry-of-held-source:") for i in issues), issues
    assert (
        "possible-retry-of-held-source:authority-version:ccss-standards-2010@2010-06-02:HOLD_RIGHTS_UNCLEAR"
        in issues
    )
    assert (
        "possible-retry-of-held-source:authority-title:ccss-standards-2010@2010-06-02:HOLD_RIGHTS_UNCLEAR"
        in issues
    )
    matches = index.matches(third_attempt)
    assert {(m.kind, m.strength) for m in matches} == {
        ("authority-version", "soft"),
        ("authority-title", "soft"),
    }
    assert all(m.holder == "ccss-standards-2010@2010-06-02" for m in matches)

    # a retitled retry that keeps the edition label is still linked (authority + version);
    # punctuation / case / whitespace games on the title change nothing
    retitled = copy.deepcopy(third_attempt)
    retitled["title"] = (
        "  COMMON-CORE state standards (public licence terms; training use unclear) "
    )
    assert any("authority-title" in i for i in index.check(retitled))
    retitled["title"] = "CCSS mirror"
    issues = index.check(retitled)
    assert any("authority-version" in i for i in issues) and not any(
        "authority-title" in i for i in issues
    )

    # the same work re-carded under ANOTHER authority spelling at the authority's own
    # host (same title, new edition label, re-fetched bytes) is linked by host + title
    respelled = copy.deepcopy(third_attempt)
    respelled["authority"]["name"] = "CCSSO / NGA Center"
    respelled["version"] = "2026-09-02"
    respelled["sourceUrl"] = held["sourceUrl"].replace("https://", "https://www.") + "?utm=x"
    respelled["retrievalEvidence"]["finalUrl"] = respelled["sourceUrl"]
    issues = index.check(respelled)
    assert issues == [
        "possible-retry-of-held-source:host-title:ccss-standards-2010@2010-06-02:HOLD_RIGHTS_UNCLEAR"
    ], issues
    assert {(m.kind, m.strength) for m in index.matches(respelled)} == {("host-title", "soft")}


def test_stated_residual_a_respelled_authority_with_a_paraphrased_title_is_not_linkable():
    """LIMITATION, asserted so it is never claimed away: the fingerprints are exact
    after normalisation. A held work re-carded with a different authority
    spelling AND a paraphrased title AND a new version label at another host
    (re-fetched bytes), or with only a paraphrased title and a new version label
    on the same authority, matches nothing — ``not-a-retry``. Those retries are
    caught by the human reviewer (``retryOf`` / outreach name every held work)
    and by the content-level screen over acquired bytes (BLOCKED_REAL_ENV)."""
    held = fixture("ccss-terms-ambiguous")
    index = RetryIndex()
    index.add(held, "HOLD_RIGHTS_UNCLEAR")

    def refetched(**changes: object) -> dict:
        card = copy.deepcopy(held)
        card["sourceId"] = "ccss-standards-laundered-attempt"
        card["sourceUrl"] = "https://mirror.fixture.example.invalid/ccss/"
        card["retrievalEvidence"]["finalUrl"] = card["sourceUrl"]
        card["retrievalEvidence"]["contentSha256"] = "d" * 64
        card["licence"]["snapshot"]["sha256"] = "e" * 64
        card["licence"]["snapshot"]["evidenceObjectRef"]["sha256"] = "e" * 64
        for key, value in changes.items():
            if key == "authority_name":
                card["authority"]["name"] = value
            else:
                card[key] = value
        return card

    renamed = refetched(
        authority_name="CCSSI",
        title="Common Core State Standards (mirror)",
        version="mirror-2026-09-02",
    )
    assert index.check(renamed) == []  # the residual: nothing structural is left to match
    paraphrased = refetched(title="Common Core State Standards", version="2026-09-02")
    assert index.check(paraphrased) == []  # same authority, paraphrased title, new label
    # what the structural fingerprints DO still catch around those evasions
    assert index.check(refetched(title="Common Core State Standards")) != []  # edition kept
    assert index.check(refetched(version="2026-09-02")) != []  # title kept, same authority
    kept_host = refetched(
        authority_name="CCSSI", version="mirror-2026-09-02", sourceUrl=held["sourceUrl"]
    )
    kept_host["retrievalEvidence"]["finalUrl"] = held["sourceUrl"]
    assert any(
        i.startswith("possible-retry-of-held-source:host-title:") for i in index.check(kept_host)
    )

    # hierarchy relatives are never each other's retries: a child of the held
    # collection shares its authority + edition by design
    child = copy.deepcopy(held)
    child["sourceId"] = "ccss-standards-2010-math"
    child["level"] = "document"
    child["title"] = "Mathematics standards"
    child["parentSourceId"] = held["sourceId"]
    child["parentVersion"] = held["version"]
    child["assetUrl"] = "https://fixture.example.invalid/ccss/math.pdf"
    child["retrievalEvidence"]["contentSha256"] = "f" * 64
    parents = parent_map([held, child])
    relatives = hierarchy_relatives(child["sourceId"], parents)
    assert relatives == {child["sourceId"], held["sourceId"]}
    assert index.check(child) != []  # without the relatives rule it would be flagged
    assert index.check(child, exclude=relatives) == []


def test_hierarchy_relatives_cover_ancestors_descendants_and_siblings():
    parents = {
        "root": None,
        "a": "root",
        "a1": "a",
        "a2": "a",
        "b": "root",
        "b1": "b",
        "other": None,
    }
    assert hierarchy_relatives("a1", parents) == {"a1", "a", "root", "a2"}
    assert hierarchy_relatives("a", parents) == {"a", "root", "b", "a1", "a2"}
    assert hierarchy_relatives("root", parents) == {"root", "a", "b", "a1", "a2", "b1"}
    assert hierarchy_relatives("other", parents) == {"other"}
    assert hierarchy_relatives("unknown", parents) == {"unknown"}


def test_retry_index_rebuilds_from_recorded_rows_without_cards():
    held = fixture("robots-disallows")
    row = {
        "sourceId": held["sourceId"],
        "version": held["version"],
        "canonicalSourceUrl": canonical_url(held["sourceUrl"]),
        "retryIdentity": list(retry_identity(held)),
        "proposedDecision": {"cardClassification": "REJECTED"},
        "humanDecision": None,
    }
    candidate_row = {
        "sourceId": "some-candidate",
        "version": "1",
        "canonicalSourceUrl": "https://fixture.example.invalid/x",
        "retryIdentity": ["evidence:sha256:" + "9" * 64],
        "proposedDecision": {"cardClassification": "TRAINING_CANDIDATE"},
        "humanDecision": None,
    }
    index = RetryIndex.from_recorded_rows([row, candidate_row])
    assert set(index.classifications) == {f"{held['sourceId']}@{held['version']}"}
    twin = copy.deepcopy(held)
    twin["sourceId"] = "robots-disallows-mirror"
    twin["sourceUrl"] = "https://fixture.example.invalid/mirror"
    assert any(i.startswith("retry-of-held-source:evidence:") for i in index.check(twin))
    # a human decision on the row wins over the proposal
    decided = dict(row, humanDecision={"cardClassification": "TRAINING_CANDIDATE"})
    assert RetryIndex.from_recorded_rows([decided]).classifications == {}


def test_retry_index_round_trips_through_ledger_rows():
    held = fixture("robots-disallows")
    rows = [
        {
            "sourceId": held["sourceId"],
            "version": held["version"],
            "proposedDecision": {"cardClassification": "REJECTED"},
            "humanDecision": None,
        }
    ]
    cards = {f"{held['sourceId']}@{held['version']}": held}
    index = RetryIndex.from_ledger_rows(rows, cards)
    assert index.to_dict()["heldSources"][f"{held['sourceId']}@{held['version']}"] == {
        "classification": "REJECTED",
        "canonicalSourceUrl": canonical_url(held["sourceUrl"]),
    }
    assert set(retry_identity(held)) <= set(index.entries)
