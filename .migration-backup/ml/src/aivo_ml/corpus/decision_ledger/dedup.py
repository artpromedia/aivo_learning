"""Canonical identities for source cards (CC-23).

Three questions, each answered structurally:

  * **Is this the same source twice?** The dedup key is
    ``(authority, edition/version, canonical source URL, evidence digest)``
    — the evidence digest (CC-11 :func:`evidence_digest`) already binds the
    retrieved bytes and the terms. Two cards with one key are a duplicate
    group: every member stays VISIBLE in the ledger, one deterministic
    member is canonical, and a decision is made once per group.
  * **Do several cards describe one download?** Cards that pin the same
    canonical asset URL (fourteen register strata of one Wikimedia dump)
    form a shared-asset group so the downloader fetches the bytes once.
  * **Is a HOLD / REJECTED source being retried under another URL?** The
    :class:`RetryIndex` remembers every held or rejected source by HARD
    fingerprints — its evidence digest, ``content digest | canonical host``
    and its canonical asset URL — and by SOFT fingerprints — ``authority |
    edition/version``, ``authority | title`` and ``source host | title``. A
    re-fetch of a held source always yields new bytes, so the hard
    fingerprints alone would let a held source come back as a "fresh"
    candidate under a mirror URL; the soft fingerprints link it to its held
    twin (``possible-retry-of-held-source``) so the link is VISIBLE and the
    proposal can never be wider than the twin's classification. Hierarchy
    relatives (a card's ancestors, descendants and the other children of its
    parent) are never each other's retries — the wrapper-vs-item rule
    governs those pairs.

  **Stated residual.** Every fingerprint is structural and exact after
  normalisation (case, whitespace, punctuation). A held work re-carded under
  a DIFFERENT authority spelling (``ACTFL`` for ``American Council on the
  Teaching of Foreign Languages``) AND a paraphrased title AND a new version
  label, with re-fetched bytes at another host, matches nothing here; so does
  a paraphrased title with a new version label on the same authority. Those
  are caught only by the human reviewer working the ledger (``retryOf`` and
  the outreach packets name every held work) and by the content-level
  contamination / duplication screen over acquired bytes, which is
  ``BLOCKED_REAL_ENV`` until bytes and a keyed fingerprint index exist. The
  limitation is asserted by tests, not hidden.

Stdlib-only; pure functions over card dicts.
"""

from __future__ import annotations

import hashlib
import re
from collections.abc import Iterable, Mapping
from dataclasses import dataclass, field
from typing import Any
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from aivo_ml.corpus.source_cards import evidence_digest

_WS_RE = re.compile(r"\s+")
_PUNCT_RE = re.compile(r"[^\w\s]|_", re.UNICODE)
_DEFAULT_PORTS = {"https": "443", "http": "80"}

#: Classifications whose sources may not be retried under another URL.
HELD_CLASSIFICATIONS: tuple[str, ...] = ("HOLD_RIGHTS_UNCLEAR", "REJECTED")
#: Fingerprint kinds that identify the SAME BYTES / the same asset location.
HARD_FINGERPRINT_KINDS: tuple[str, ...] = ("evidence", "content", "asset")
#: Fingerprint kinds that identify the same WORK by authority + edition / title
#: or by the source host + title (re-fetched bytes differ; the work does not).
SOFT_FINGERPRINT_KINDS: tuple[str, ...] = ("authority-version", "authority-title", "host-title")
#: Soft kinds strong enough to CAP a proposal at the held twin's classification
#: (same work by authority + title, or by host + title); ``authority-version``
#: alone is too weak (distinct works of one authority share a snapshot date).
CAPPING_SOFT_FINGERPRINT_KINDS: tuple[str, ...] = ("authority-title", "host-title")
RETRY_ISSUE_HARD = "retry-of-held-source"
RETRY_ISSUE_SOFT = "possible-retry-of-held-source"
RETRY_ISSUE_URL_CHANGED = "held-source-url-changed"


def canonical_host(url: str) -> str:
    """Lower-case host without a leading ``www.`` and without a default port."""
    parts = urlsplit(str(url or ""))
    host = (parts.hostname or "").lower()
    if host.startswith("www."):
        host = host[4:]
    port = parts.port
    if port is not None and str(port) != _DEFAULT_PORTS.get(parts.scheme.lower(), ""):
        return f"{host}:{port}"
    return host


def canonical_url(url: str) -> str:
    """Scheme + canonical host + normalised path + sorted query. No fragment,
    no userinfo, no trailing slash (except the root)."""
    parts = urlsplit(str(url or ""))
    scheme = parts.scheme.lower()
    host = canonical_host(url)
    if not scheme or not host:
        return ""
    path = parts.path or "/"
    if len(path) > 1 and path.endswith("/"):
        path = path.rstrip("/") or "/"
    query = urlencode(sorted(parse_qsl(parts.query, keep_blank_values=True)))
    return urlunsplit((scheme, host, path, query, ""))


def normalize_authority(name: str) -> str:
    """Case-, whitespace- and punctuation-insensitive authority name."""
    folded = _PUNCT_RE.sub(" ", str(name or "").casefold())
    return _WS_RE.sub(" ", folded).strip()


def dedup_key(card: Mapping[str, Any]) -> tuple[str, str, str, str]:
    """``(authority, edition/version, canonical source URL, evidence digest)``."""
    authority = normalize_authority(str((card.get("authority") or {}).get("name", "")))
    return (
        authority,
        str(card.get("version", "")),
        canonical_url(str(card.get("sourceUrl", ""))),
        evidence_digest(dict(card)),
    )


def dedup_group_id(key: tuple[str, str, str, str]) -> str:
    return "dup-" + hashlib.sha256("\n".join(key).encode("utf-8")).hexdigest()[:16]


def retry_identity(card: Mapping[str, Any]) -> tuple[str, ...]:
    """Every fingerprint under which THIS source would be recognised again.

    Hard (same bytes / same location):
    ``evidence:`` — bytes + terms identity (CC-11 evidence digest);
    ``content:`` — retrieved content digest ``|`` canonical host (the same
    bytes served from another path or a ``www.`` alias);
    ``asset:`` — the canonical asset URL (the bytes' own location).

    Soft (same work, re-fetched bytes):
    ``authority-version:`` — normalised authority name ``|`` edition/version;
    ``authority-title:`` — normalised authority name ``|`` normalised title;
    ``host-title:`` — canonical host of the source URL ``|`` normalised title
    (the same work re-carded under another authority spelling at the
    authority's own host).

    The source (landing-page) URL is deliberately NOT a fingerprint: distinct
    sources legitimately share one landing page (the phases of a curriculum,
    the strata of a dump); it is tracked separately for the url-changed rule.
    """
    out: list[str] = [f"evidence:{evidence_digest(dict(card))}"]
    content = str((card.get("retrievalEvidence") or {}).get("contentSha256") or "").lower()
    host = canonical_host(str(card.get("sourceUrl", "")))
    if content and host:
        out.append(f"content:{content}|{host}")
    asset = canonical_url(str(card.get("assetUrl") or ""))
    if asset:
        out.append(f"asset:{asset}")
        asset_host = canonical_host(str(card.get("assetUrl")))
        if content and asset_host and asset_host != host:
            out.append(f"content:{content}|{asset_host}")
    authority = normalize_authority(str((card.get("authority") or {}).get("name", "")))
    version = str(card.get("version") or "").strip()
    title = normalize_authority(str(card.get("title") or ""))
    if authority and version:
        out.append(f"authority-version:{authority}|{version}")
    if authority and title:
        out.append(f"authority-title:{authority}|{title}")
    if host and title:
        out.append(f"host-title:{host}|{title}")
    return tuple(dict.fromkeys(out))


def fingerprint_kind(fingerprint: str) -> str:
    return fingerprint.split(":", 1)[0]


def hierarchy_relatives(source_id: str, parent_of: Mapping[str, str | None]) -> set[str]:
    """Source ids that are hierarchy RELATIVES of ``source_id`` under the
    ``sourceId → parentSourceId`` map: its ancestor chain, its descendants
    and the other children of its parent (plus itself). Relatives are never
    each other's retries — the chain's effective rights govern them."""
    out: set[str] = {source_id}
    node: str | None = source_id
    seen: set[str] = set()
    while node is not None and node not in seen:
        seen.add(node)
        node = parent_of.get(node)
        if node:
            out.add(node)
    parent = parent_of.get(source_id)
    if parent:
        out.update(sid for sid, p in parent_of.items() if p == parent)
    frontier = [source_id]
    while frontier:
        current = frontier.pop()
        for sid, p in parent_of.items():
            if p == current and sid not in out:
                out.add(sid)
                frontier.append(sid)
    return out


def parent_map(cards: Iterable[Mapping[str, Any]]) -> dict[str, str | None]:
    """``sourceId → parentSourceId`` over cards or ledger rows."""
    out: dict[str, str | None] = {}
    for card in cards:
        sid = str(card.get("sourceId") or "")
        if not sid:
            continue
        parent = card.get("parentSourceId")
        out[sid] = str(parent) if parent else out.get(sid)
    return out


@dataclass(frozen=True)
class DuplicateGroup:
    group_id: str
    key: tuple[str, str, str, str]
    canonical: str
    members: tuple[str, ...]

    def to_dict(self) -> dict[str, Any]:
        return {
            "groupId": self.group_id,
            "authority": self.key[0],
            "version": self.key[1],
            "canonicalSourceUrl": self.key[2],
            "evidenceDigest": self.key[3],
            "canonical": self.canonical,
            "members": list(self.members),
        }


def _member_id(card: Mapping[str, Any]) -> str:
    return f"{card.get('sourceId')}@{card.get('version')}"


def group_duplicates(cards: Iterable[Mapping[str, Any]]) -> list[DuplicateGroup]:
    """Duplicate groups (size ≥ 2) by :func:`dedup_key`. The canonical member
    is the lexicographically smallest ``sourceId@version`` — deterministic
    across runs, independent of file order."""
    buckets: dict[tuple[str, str, str, str], list[str]] = {}
    for card in cards:
        buckets.setdefault(dedup_key(card), []).append(_member_id(card))
    groups: list[DuplicateGroup] = []
    for key, members in sorted(buckets.items()):
        if len(members) < 2:
            continue
        ordered = tuple(sorted(dict.fromkeys(members)))
        if len(ordered) < 2:
            continue
        groups.append(DuplicateGroup(dedup_group_id(key), key, ordered[0], ordered))
    return groups


@dataclass(frozen=True)
class SharedAssetGroup:
    group_id: str
    canonical_asset_url: str
    members: tuple[str, ...]

    def to_dict(self) -> dict[str, Any]:
        return {
            "groupId": self.group_id,
            "canonicalAssetUrl": self.canonical_asset_url,
            "members": list(self.members),
            "fetchOnce": True,
        }


_LEVEL_RANK: dict[str, int] = {
    "collection": 0,
    "document": 1,
    "page_or_item": 2,
    "embedded_asset": 3,
}


def group_shared_assets(cards: Iterable[Mapping[str, Any]]) -> list[SharedAssetGroup]:
    """Cards whose ``assetUrl`` canonicalises to the same URL (size ≥ 2). The
    first member — the one that fetches the bytes once — is the highest
    hierarchy level (a document before the figure embedded in it), then the
    smallest ``sourceId@version``."""
    buckets: dict[str, list[tuple[int, str]]] = {}
    for card in cards:
        asset = canonical_url(str(card.get("assetUrl") or ""))
        if asset:
            rank = _LEVEL_RANK.get(str(card.get("level")), len(_LEVEL_RANK))
            buckets.setdefault(asset, []).append((rank, _member_id(card)))
    out: list[SharedAssetGroup] = []
    for asset, ranked in sorted(buckets.items()):
        ordered = tuple(dict.fromkeys(member for _rank, member in sorted(ranked)))
        if len(ordered) < 2:
            continue
        gid = "asset-" + hashlib.sha256(asset.encode("utf-8")).hexdigest()[:16]
        out.append(SharedAssetGroup(gid, asset, ordered))
    return out


@dataclass(frozen=True)
class RetryMatch:
    """One held source this card would be a retry of."""

    holder: str
    classification: str
    kind: str
    strength: str  # "hard" | "soft"

    @property
    def issue(self) -> str:
        if self.kind == "source-url-changed":
            return f"{RETRY_ISSUE_URL_CHANGED}:{self.holder}:{self.classification}"
        label = RETRY_ISSUE_SOFT if self.strength == "soft" else RETRY_ISSUE_HARD
        return f"{label}:{self.kind}:{self.holder}:{self.classification}"

    def to_dict(self) -> dict[str, Any]:
        return {
            "holder": self.holder,
            "classification": self.classification,
            "fingerprintKind": self.kind,
            "strength": self.strength,
        }


@dataclass
class RetryIndex:
    """Fingerprints of every held / rejected source, for refusing retries."""

    #: fingerprint → sorted list of ``sourceId@version`` holding it
    entries: dict[str, list[str]] = field(default_factory=dict)
    #: ``sourceId@version`` → canonical source URL the ledger knows
    known_urls: dict[str, str] = field(default_factory=dict)
    #: ``sourceId@version`` → classification that made it held
    classifications: dict[str, str] = field(default_factory=dict)

    def add(self, card: Mapping[str, Any], classification: str) -> None:
        if classification not in HELD_CLASSIFICATIONS:
            return
        member = _member_id(card)
        self.classifications[member] = classification
        self.known_urls[member] = canonical_url(str(card.get("sourceUrl", "")))
        for fp in retry_identity(card):
            holders = self.entries.setdefault(fp, [])
            if member not in holders:
                holders.append(member)
                holders.sort()

    def matches(self, card: Mapping[str, Any], exclude: Iterable[str] = ()) -> list[RetryMatch]:
        """Every held source this card would be a retry of (structured; see
        :meth:`check` for the rules). One match per ``(holder, kind)``."""
        member = _member_id(card)
        excluded = {str(x) for x in exclude}
        out: list[RetryMatch] = []
        seen: set[tuple[str, str]] = set()
        for fp in retry_identity(card):
            kind = fingerprint_kind(fp)
            strength = "soft" if kind in SOFT_FINGERPRINT_KINDS else "hard"
            for holder in self.entries.get(fp, []):
                if holder == member or holder in excluded or holder.rsplit("@", 1)[0] in excluded:
                    continue
                if (holder, kind) in seen:
                    continue
                seen.add((holder, kind))
                out.append(
                    RetryMatch(holder, str(self.classifications.get(holder)), kind, strength)
                )
        known = self.known_urls.get(member)
        if known is not None and known != canonical_url(str(card.get("sourceUrl", ""))):
            out.append(
                RetryMatch(
                    member, str(self.classifications.get(member)), "source-url-changed", "hard"
                )
            )
        return out

    def check(self, card: Mapping[str, Any], exclude: Iterable[str] = ()) -> list[str]:
        """Every reason this card is a RETRY of a held source. Empty = not a retry.

        A HARD fingerprint match under another source id / version is
        ``retry-of-held-source:<kind>:<holder>:<classification>``; a SOFT
        match (same authority + edition or same authority + title, re-fetched
        bytes) is ``possible-retry-of-held-source:…``; the same source id +
        version arriving with another URL is ``held-source-url-changed``. All
        three are refusals: the only way forward is a new evidence revision
        that humans review WITH the link to the held twin on record.

        ``exclude`` — holders (``sourceId@version``) or source ids that are
        hierarchy relatives of the card and therefore never its retries.
        """
        return list(dict.fromkeys(m.issue for m in self.matches(card, exclude)))

    def to_dict(self) -> dict[str, Any]:
        return {
            "heldSources": {
                member: {"classification": cls, "canonicalSourceUrl": self.known_urls[member]}
                for member, cls in sorted(self.classifications.items())
            },
            "fingerprintCount": len(self.entries),
            "hardFingerprintKinds": list(HARD_FINGERPRINT_KINDS),
            "softFingerprintKinds": list(SOFT_FINGERPRINT_KINDS),
        }

    def add_recorded(
        self,
        member: str,
        classification: str,
        fingerprints: Iterable[str],
        canonical_source_url: str,
    ) -> None:
        """Index a held source from its RECORDED fingerprints (a ledger row's
        ``retryIdentity``) — no card needed."""
        if classification not in HELD_CLASSIFICATIONS:
            return
        self.classifications[member] = classification
        self.known_urls[member] = canonical_source_url
        for fp in fingerprints:
            holders = self.entries.setdefault(str(fp), [])
            if member not in holders:
                holders.append(member)
                holders.sort()

    @classmethod
    def from_recorded_rows(cls, rows: Iterable[Mapping[str, Any]]) -> RetryIndex:
        """Rebuild from ledger rows alone (``retryIdentity``,
        ``canonicalSourceUrl`` and the human or proposed classification) —
        what a later consolidation run is seeded with (``--previous-ledger``)
        so a source held THEN cannot come back as a fresh candidate NOW."""
        index = cls()
        for row in rows:
            member = f"{row.get('sourceId')}@{row.get('version')}"
            human = row.get("humanDecision") or {}
            classification = str(
                human.get("cardClassification")
                or (row.get("proposedDecision") or {}).get("cardClassification")
                or ""
            )
            index.add_recorded(
                member,
                classification,
                [str(fp) for fp in row.get("retryIdentity") or []],
                str(row.get("canonicalSourceUrl") or ""),
            )
        return index

    @classmethod
    def from_ledger_rows(
        cls, rows: Iterable[Mapping[str, Any]], cards: Mapping[str, Mapping[str, Any]]
    ) -> RetryIndex:
        """Rebuild from ledger rows (``proposedDecision.cardClassification`` or
        a recorded human decision) and the cards keyed ``sourceId@version``."""
        index = cls()
        for row in rows:
            member = f"{row.get('sourceId')}@{row.get('version')}"
            card = cards.get(member)
            if card is None:
                continue
            human = row.get("humanDecision") or {}
            classification = str(
                human.get("cardClassification")
                or (row.get("proposedDecision") or {}).get("cardClassification")
                or ""
            )
            index.add(card, classification)
        return index
