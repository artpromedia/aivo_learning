"""Acquire a genuinely licensed training corpus from the public internet.

This is the Track-B acquisition tool the data-rights gate has been waiting
for. It fetches ONLY sources whose license passes the training allowlist
(ml/src/aivo_ml/corpus/manifest.py TRAINING_LICENSE_ALLOWLIST) and refuses
everything else BY CONSTRUCTION — the source registry below carries the
license identity per source, and nothing outside the registry is fetched.
"Publicly visible" is not a license; NC-restricted and custom-license
material (Khan Academy, MIT OCW, CK-12, Common Core text) is deliberately
absent.

What it records, per source:
  * license evidence: the license's own text is fetched, hashed, and stored
    under license-evidence/ (public-domain sources record the PD rationale
    instead — the underlying text predates copyright or is a US-gov work);
  * provenance: the exact URL fetched, retrieval timestamp, and byte sha256;
  * verification: a fetched document must contain its expected title marker
    in the first 4KB — an ID mixup lands in SKIPPED.md, never in the corpus.

Project Gutenberg texts are stripped of the PG header/footer boilerplate
before sharding: the corpus keeps the public-domain WORK, not Project
Gutenberg's trademarked packaging, which is what makes the plain
`public-domain` license claim accurate.

Wikipedia (Simple English) extracts are CC-BY-SA-4.0; attribution rides
with every document ({title, url} on the JSONL record) and in
ATTRIBUTION.md, satisfying BY; the corpus manifest records the share-alike
obligation so downstream release decisions see it.

The output is a content-addressed CorpusManifest plus dedup/contamination/
stats reports, a machine-readable training_sources.json (TrainingSourceRecord
shape), and RIGHTS_REGISTER.md for the human approval trail.

CC-24 — the GOVERNED path. The registry-driven fetch above predates the
training-source card registry (CC-11) and is the documented ungoverned
exemption; it now runs only as the explicit ``legacy`` subcommand and only
when ``AIVO_ACQUISITION_ALLOW_LEGACY_UNGOVERNED=1`` is set. Every other
acquisition goes through the signed acquisition plan:

    python ml/scripts/acquire_licensed_corpus.py plan --plan PLAN.json \\
        --plan-digest sha256:<hex> --registry registry.json --landing s3|local:DIR \\
        --out RUN_DIR [--run-id acqrun-<hex>] [--fixture-mode --fixture-host-address HOST=IP]
    python ml/scripts/acquire_licensed_corpus.py verify-plan --plan PLAN.json --plan-digest sha256:<hex>
    python ml/scripts/acquire_licensed_corpus.py verify-receipt RUN_DIR/receipt.json
    python ml/scripts/acquire_licensed_corpus.py approve-snapshot --landing … --source-card-id ID \\
        --version V --snapshot-id raw-<hex> --kind legal_rights|educational_data --approver <id> --rationale "…"
    python ml/scripts/acquire_licensed_corpus.py tombstone --landing … --source-card-id ID --version V \\
        --reason "…" --actor <id>
    python ml/scripts/acquire_licensed_corpus.py propagate-revocations --landing … --registry registry.json \\
        --actor <id>

``plan`` verifies the plan's schema, pinned digest, HMAC signature
(``AIVO_TRAINING_RECEIPT_KEY_V<N>``), approvals and validity window, then
every entry against the LIVE card registry (CC-11 raw-zone gate + purpose
gate) BEFORE any network request; fetches under the plan's exact allowlists
and budgets; lands write-once content-addressed objects; and writes a signed
receipt + exclusion ledger. Exit codes: 0 = completed; 1 = refused / partial
/ failed / cancelled / verification failed (the receipt says why); 2 = usage,
missing inputs, unavailable authoritative store (BLOCKED_REAL_ENV), or
fixture overrides in a production-like environment.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request
from datetime import UTC, datetime
from pathlib import Path

ML_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ML_ROOT / "src"))

from aivo_ml.corpus.contamination import scan_contamination  # noqa: E402
from aivo_ml.corpus.dedup import deduplicate  # noqa: E402
from aivo_ml.corpus.manifest import (  # noqa: E402
    CorpusManifest,
    CorpusSource,
    collect_stats,
    iter_documents,
    require_valid,
    shard_from_file,
)

OUT_ROOT = ML_ROOT / "datasets" / "licensed-corpus"
USER_AGENT = "AIVO-corpus-acquisition/1.0 (data-rights registered fetch)"
FETCH_PAUSE_S = 0.15
WIKI_PAUSE_S = 1.0

# ── Source registry (the ONLY things this tool will fetch) ─────────────

#: Project Gutenberg e-texts. Every entry is a work whose US copyright has
#: expired (public domain); `verify` must appear in the first 4KB of the
#: fetched file or the source is SKIPPED as a suspected ID mixup.
GUTENBERG_BOOKS: list[dict] = [
    {
        "id": 11,
        "title": "Alice's Adventures in Wonderland",
        "verify": "Alice",
        "subjects": ["ela", "reading"],
    },
    {
        "id": 12,
        "title": "Through the Looking-Glass",
        "verify": "Looking-Glass",
        "subjects": ["ela", "reading"],
    },
    {"id": 16, "title": "Peter Pan", "verify": "Peter Pan", "subjects": ["ela", "reading"]},
    {"id": 21, "title": "Aesop's Fables", "verify": "Aesop", "subjects": ["ela", "sel"]},
    {
        "id": 55,
        "title": "The Wonderful Wizard of Oz",
        "verify": "Wizard of Oz",
        "subjects": ["ela", "reading"],
    },
    {
        "id": 74,
        "title": "The Adventures of Tom Sawyer",
        "verify": "Tom Sawyer",
        "subjects": ["ela"],
    },
    {
        "id": 76,
        "title": "Adventures of Huckleberry Finn",
        "verify": "Huckleberry",
        "subjects": ["ela"],
    },
    {
        "id": 98,
        "title": "A Tale of Two Cities",
        "verify": "Tale of Two Cities",
        "subjects": ["ela", "history"],
    },
    {"id": 120, "title": "Treasure Island", "verify": "Treasure Island", "subjects": ["ela"]},
    {
        "id": 236,
        "title": "The Jungle Book",
        "verify": "Jungle Book",
        "subjects": ["ela", "science"],
    },
    {
        "id": 289,
        "title": "The Wind in the Willows",
        "verify": "Wind in the Willows",
        "subjects": ["ela"],
    },
    {
        "id": 1342,
        "title": "Pride and Prejudice",
        "verify": "Pride and Prejudice",
        "subjects": ["ela"],
    },
    {
        "id": 1661,
        "title": "The Adventures of Sherlock Holmes",
        "verify": "Sherlock Holmes",
        "subjects": ["ela"],
    },
    {"id": 2591, "title": "Grimms' Fairy Tales", "verify": "Grimm", "subjects": ["ela", "reading"]},
    {
        "id": 2781,
        "title": "Just So Stories",
        "verify": "Just So Stories",
        "subjects": ["ela", "reading"],
    },
    {"id": 113, "title": "The Secret Garden", "verify": "Secret Garden", "subjects": ["ela"]},
    {
        "id": 14474,
        "title": "The Chemical History of a Candle",
        "verify": "Candle",
        "subjects": ["science"],
    },
    {"id": 205, "title": "Walden", "verify": "Walden", "subjects": ["ela", "science"]},
    {
        "id": 1228,
        "title": "On the Origin of Species",
        "verify": "Origin of Species",
        "subjects": ["science"],
    },
    {
        "id": 1,
        "title": "The Declaration of Independence",
        "verify": "Declaration",
        "subjects": ["history"],
    },
    {
        "id": 5,
        "title": "The United States Constitution",
        "verify": "Constitution",
        "subjects": ["history"],
    },
]

#: Simple English Wikipedia topics per tutor domain (CC-BY-SA-4.0).
#: Curated for K-12 relevance; extracts are plain text via the MediaWiki
#: extracts API. Per-article attribution is retained on every document.
WIKIPEDIA_TOPICS: dict[str, list[str]] = {
    "math": [
        "Mathematics",
        "Addition",
        "Subtraction",
        "Multiplication",
        "Division (mathematics)",
        "Fraction (mathematics)",
        "Decimal",
        "Geometry",
        "Algebra",
        "Triangle",
        "Circle",
        "Measurement",
        "Number",
        "Percentage",
        "Graph (mathematics)",
    ],
    "science": [
        "Science",
        "Photosynthesis",
        "Water cycle",
        "Atom",
        "Energy",
        "Planet",
        "Solar System",
        "Cell (biology)",
        "Gravity",
        "Weather",
        "Ecosystem",
        "States of matter",
        "Electricity",
        "Volcano",
        "Food chain",
    ],
    "history": [
        "History",
        "Ancient Egypt",
        "Roman Empire",
        "Middle Ages",
        "Renaissance",
        "Industrial Revolution",
        "World War I",
        "World War II",
        "Civil rights movement",
        "American Revolution",
        "Ancient Greece",
        "Maya civilization",
    ],
    "geography": [
        "Geography",
        "Continent",
        "Ocean",
        "Africa",
        "Asia",
        "Europe",
        "North America",
        "South America",
        "Australia",
        "Antarctica",
        "Map",
        "Mountain",
        "River",
        "Desert",
        "Climate",
    ],
    "coding": [
        "Computer",
        "Algorithm",
        "Computer programming",
        "Python (programming language)",
        "Software",
        "Internet",
        "Computer science",
        "Robot",
        "Data",
    ],
    "speech": ["Speech", "Language", "Communication", "Phonetics", "Alphabet", "Vocabulary"],
    "sel": ["Emotion", "Friendship", "Empathy", "Cooperation", "Patience", "Kindness"],
    "music": [
        "Music",
        "Rhythm",
        "Melody",
        "Musical instrument",
        "Drum",
        "Piano",
        "Singing",
        "Musical note",
        "Orchestra",
    ],
    "pe_health": [
        "Exercise",
        "Health",
        "Nutrition",
        "Sleep",
        "Muscle",
        "Heart",
        "Stretching",
        "Teamwork",
    ],
    "world_languages": [
        "Spanish language",
        "French language",
        "Grammar",
        "Translation",
        "Bilingualism",
        "Language family",
    ],
    "engineering": [
        "Engineering",
        "Bridge",
        "Machine",
        "Lever",
        "Wheel",
        "Pulley",
        "Robot",
        "Invention",
        "Simple machine",
    ],
    "life_skills": [
        "Money",
        "Time",
        "Calendar",
        "Cooking",
        "Recycling",
        "Safety",
        "First aid",
        "Map",
    ],
    "creative_arts": [
        "Art",
        "Painting",
        "Drawing",
        "Color",
        "Sculpture",
        "Photography",
        "Theatre",
        "Dance",
    ],
    "reading": ["Reading", "Book", "Story", "Poetry", "Fable", "Library", "Writing"],
}

CC_BY_SA_LEGALCODE_URL = "https://creativecommons.org/licenses/by-sa/4.0/legalcode.txt"

PG_START_RE = re.compile(
    r"\*\*\*\s*START OF (THE|THIS) PROJECT GUTENBERG EBOOK[^*]*\*\*\*", re.IGNORECASE
)
PG_END_RE = re.compile(
    r"\*\*\*\s*END OF (THE|THIS) PROJECT GUTENBERG EBOOK[^*]*\*\*\*", re.IGNORECASE
)


def now_utc() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def fetch(url: str, timeout: int = 30, retries: int = 3) -> bytes:
    """Polite fetch with 429/503 backoff — a rate limit is a request to slow
    down, not a reason to lose the acquisition."""
    if not url.startswith("https://"):
        raise ValueError(f"refusing non-https fetch: {url}")
    delay = 20.0
    for attempt in range(retries + 1):
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})  # noqa: S310 — https-only, registry-driven URLs
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:  # noqa: S310 — scheme asserted above
                return resp.read()
        except urllib.error.HTTPError as err:
            if err.code in (429, 503) and attempt < retries:
                time.sleep(delay)
                delay *= 2
                continue
            raise
    raise RuntimeError("unreachable")


def sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def strip_pg_boilerplate(text: str) -> str | None:
    """Keep the public-domain WORK, drop Project Gutenberg's packaging.

    Returns None when the start/end markers cannot be found — an
    unstrippable file is skipped rather than shipped with boilerplate that
    misstates what was licensed.
    """
    start = PG_START_RE.search(text)
    end = PG_END_RE.search(text)
    if not start or not end or end.start() <= start.end():
        return None
    return text[start.end() : end.start()].strip()


def paragraphs(text: str, min_chars: int = 200, max_chars: int = 2_400) -> list[str]:
    """Split running text into shard documents on paragraph boundaries."""
    docs: list[str] = []
    buf: list[str] = []
    size = 0
    for raw_para in re.split(r"\n\s*\n", text):
        para = re.sub(r"\s+", " ", raw_para).strip()
        if not para:
            continue
        buf.append(para)
        size += len(para)
        if size >= max_chars:
            docs.append("\n\n".join(buf))
            buf, size = [], 0
    if buf and size >= min_chars:
        docs.append("\n\n".join(buf))
    return docs


def acquire_gutenberg(shard_dir: Path, skipped: list[str]) -> list[CorpusSource]:
    sources: list[CorpusSource] = []
    for book in GUTENBERG_BOOKS:
        url = f"https://www.gutenberg.org/cache/epub/{book['id']}/pg{book['id']}.txt"
        source_id_pre = f"gutenberg-{book['id']}"
        existing = shard_dir / f"{source_id_pre}.jsonl"
        if existing.exists():
            docs_count = sum(1 for _ in existing.open(encoding="utf-8"))
            sources.append(
                CorpusSource(
                    id=source_id_pre,
                    title=f"{book['title']} (Project Gutenberg #{book['id']}, PG boilerplate stripped)",
                    license="public-domain",
                    provenance=url,
                    data_origin="real",
                    shards=(shard_from_file(OUT_ROOT, existing, documents=docs_count),),
                    notes=(
                        "US public domain (copyright expired). Fetched by a prior run "
                        f"of this tool (shard mtime {datetime.fromtimestamp(existing.stat().st_mtime, UTC).strftime('%Y-%m-%dT%H:%M:%SZ')}); "
                        "PG boilerplate removed at fetch time."
                    ),
                )
            )
            continue
        try:
            raw = fetch(url)
        except Exception as exc:
            skipped.append(f"gutenberg-{book['id']}: fetch failed ({exc})")
            continue
        text = raw.decode("utf-8-sig", errors="replace")
        if book["verify"].lower() not in text[:4096].lower():
            skipped.append(
                f"gutenberg-{book['id']}: expected title marker {book['verify']!r} "
                "not found — suspected ID mixup, refusing to ingest unverified text"
            )
            continue
        body = strip_pg_boilerplate(text)
        if body is None:
            skipped.append(
                f"gutenberg-{book['id']}: PG start/end markers not found — not stripped, not ingested"
            )
            continue
        docs = paragraphs(body)
        if len(docs) < 3:
            skipped.append(f"gutenberg-{book['id']}: too little text after sharding")
            continue
        source_id = f"gutenberg-{book['id']}"
        shard_path = shard_dir / f"{source_id}.jsonl"
        with shard_path.open("w", encoding="utf-8") as fh:
            for i, doc in enumerate(docs):
                fh.write(
                    json.dumps(
                        {
                            "text": doc,
                            "source_doc": f"{source_id}#{i}",
                            "work": book["title"],
                            "subjects": book["subjects"],
                        },
                        ensure_ascii=False,
                    )
                    + "\n"
                )
        sources.append(
            CorpusSource(
                id=source_id,
                title=f"{book['title']} (Project Gutenberg #{book['id']}, PG boilerplate stripped)",
                license="public-domain",
                provenance=url,
                data_origin="real",
                shards=(shard_from_file(OUT_ROOT, shard_path, documents=len(docs)),),
                notes=(
                    f"US public domain (copyright expired). Fetched {now_utc()}, "
                    f"raw sha256={sha256_hex(raw)}. Header/footer boilerplate removed; "
                    "the ingested text is the public-domain work itself."
                ),
            )
        )
        time.sleep(FETCH_PAUSE_S)
    return sources


def fetch_wikipedia_extract(title: str) -> tuple[str, str] | None:
    """Plain-text extract + canonical URL for one Simple English article."""
    params = urllib.parse.urlencode(
        {
            "action": "query",
            "prop": "extracts",
            "explaintext": 1,
            "format": "json",
            "redirects": 1,
            "titles": title,
        }
    )
    data = json.loads(fetch(f"https://simple.wikipedia.org/w/api.php?{params}").decode("utf-8"))
    pages = data.get("query", {}).get("pages", {})
    for page_id, page in pages.items():
        if page_id == "-1":
            return None
        extract = (page.get("extract") or "").strip()
        if len(extract) < 200:
            return None  # stubs prove nothing; skip honestly
        resolved = page.get("title") or title
        url = "https://simple.wikipedia.org/wiki/" + urllib.parse.quote(resolved.replace(" ", "_"))
        return extract, url
    return None


def acquire_wikipedia(shard_dir: Path, skipped: list[str]) -> list[CorpusSource]:
    sources: list[CorpusSource] = []
    attribution: list[dict] = []
    for domain, topics in WIKIPEDIA_TOPICS.items():
        source_id = f"simple-wikipedia-{domain.replace('_', '-')}"
        shard_path = shard_dir / f"{source_id}.jsonl"
        if shard_path.exists():
            docs_count = sum(1 for _ in shard_path.open(encoding="utf-8"))
            for line in shard_path.open(encoding="utf-8"):
                rec = json.loads(line)
                if rec.get("article") and rec["source_doc"].endswith("#0"):
                    attribution.append(
                        {"domain": domain, "article": rec["article"], "url": rec.get("url", "")}
                    )
            sources.append(
                CorpusSource(
                    id=source_id,
                    title=f"Simple English Wikipedia — {domain} topic extracts",
                    license="CC-BY-SA-4.0",
                    provenance=f"https://simple.wikipedia.org/ (per-article URLs on each document; prior run, shard mtime {datetime.fromtimestamp(shard_path.stat().st_mtime, UTC).strftime('%Y-%m-%dT%H:%M:%SZ')})",
                    data_origin="real",
                    shards=(shard_from_file(OUT_ROOT, shard_path, documents=docs_count),),
                    notes=(
                        "CC-BY-SA-4.0 (Wikipedia's license since June 2023). Attribution "
                        "retained per document and in ATTRIBUTION.md. SHARE-ALIKE "
                        "OBLIGATION: derivative *text distributions* must remain BY-SA; "
                        "recorded here so release decisions see it."
                    ),
                )
            )
            continue
        count = 0
        with shard_path.open("w", encoding="utf-8") as fh:
            for topic in topics:
                try:
                    got = fetch_wikipedia_extract(topic)
                except Exception as exc:
                    skipped.append(f"{source_id}:{topic}: fetch failed ({exc})")
                    continue
                if got is None:
                    skipped.append(f"{source_id}:{topic}: missing or stub article")
                    continue
                extract, url = got
                for i, doc in enumerate(paragraphs(extract, min_chars=150)):
                    fh.write(
                        json.dumps(
                            {
                                "text": doc,
                                "source_doc": f"{source_id}:{topic}#{i}",
                                "article": topic,
                                "url": url,
                                "license": "CC-BY-SA-4.0",
                            },
                            ensure_ascii=False,
                        )
                        + "\n"
                    )
                    count += 1
                attribution.append({"domain": domain, "article": topic, "url": url})
                time.sleep(WIKI_PAUSE_S)
        if count == 0:
            shard_path.unlink(missing_ok=True)
            skipped.append(f"{source_id}: no usable articles")
            continue
        sources.append(
            CorpusSource(
                id=source_id,
                title=f"Simple English Wikipedia — {domain} topic extracts",
                license="CC-BY-SA-4.0",
                provenance=f"https://simple.wikipedia.org/ (per-article URLs on each document; fetched {now_utc()})",
                data_origin="real",
                shards=(shard_from_file(OUT_ROOT, shard_path, documents=count),),
                notes=(
                    "CC-BY-SA-4.0 (Wikipedia's license since June 2023). Attribution "
                    "retained per document and in ATTRIBUTION.md. SHARE-ALIKE "
                    "OBLIGATION: derivative *text distributions* must remain BY-SA; "
                    "recorded here so release decisions see it."
                ),
            )
        )
    (OUT_ROOT / "ATTRIBUTION.md").write_text(
        "# Attribution — CC-BY-SA-4.0 sources\n\n"
        "The following Simple English Wikipedia articles are ingested under "
        "CC-BY-SA-4.0. Each corpus document carries its article title and URL.\n\n"
        + "\n".join(f"- [{a['article']}]({a['url']}) ({a['domain']})" for a in attribution)
        + "\n",
        encoding="utf-8",
    )
    return sources


def eval_items_for_contamination() -> list[tuple[str, str]]:
    """Held-out items: the agent-quality eval scenario prompts. A corpus
    that contains our own eval text would let a model look good by
    memorizing the test."""
    scenarios = ML_ROOT.parent / "services/ai-svc/tests/agent_quality_eval/scenarios.py"
    items: list[tuple[str, str]] = []
    if scenarios.exists():
        text = scenarios.read_text(encoding="utf-8")
        for i, match in enumerate(
            re.finditer(r'(?:prompt|learner_response)\s*=\s*"([^"]{40,})"', text)
        ):
            items.append((f"eval-{i}", match.group(1)))
    return items


def legacy_main() -> int:
    """The pre-registry fetch (Gutenberg + Simple English Wikipedia). Reachable
    ONLY through ``legacy`` with the explicit opt-in — see the module docstring."""
    shard_dir = OUT_ROOT / "shards"
    shard_dir.mkdir(parents=True, exist_ok=True)
    (OUT_ROOT / "license-evidence").mkdir(exist_ok=True)
    (OUT_ROOT / "reports").mkdir(exist_ok=True)
    skipped: list[str] = []

    # License evidence snapshot (CC-BY-SA legalcode; hashed, kept).
    legalcode = fetch(CC_BY_SA_LEGALCODE_URL)
    (OUT_ROOT / "license-evidence" / "CC-BY-SA-4.0.txt").write_bytes(legalcode)
    cc_sha = sha256_hex(legalcode)

    print("acquiring Project Gutenberg (public domain)…")
    sources = acquire_gutenberg(shard_dir, skipped)
    print(f"  {len(sources)} books ingested")
    print("acquiring Simple English Wikipedia (CC-BY-SA-4.0)…")
    wiki = acquire_wikipedia(shard_dir, skipped)
    sources += wiki
    print(f"  {len(wiki)} domain groups ingested")

    manifest = CorpusManifest(
        name="aivo-licensed-corpus",
        version="1.0.0",
        description=(
            "Licensed Track-B text corpus: US-public-domain works (Project "
            "Gutenberg, boilerplate stripped) and Simple English Wikipedia "
            f"extracts (CC-BY-SA-4.0, legalcode sha256={cc_sha}). Acquired "
            f"{now_utc()} by ml/scripts/acquire_licensed_corpus.py."
        ),
        sources=tuple(sources),
    )
    require_valid(manifest)  # fail-closed: an invalid manifest never lands
    manifest.save(OUT_ROOT / "manifest.json")

    docs = [
        (f"{sid}:{i}", text) for i, (sid, text) in enumerate(iter_documents(manifest, OUT_ROOT))
    ]
    dedup = deduplicate(docs)
    contamination = scan_contamination(docs, eval_items_for_contamination())
    stats = collect_stats(manifest, OUT_ROOT)

    (OUT_ROOT / "reports" / "dedup.json").write_text(
        json.dumps(
            {
                "kind": "dedup",
                "threshold": dedup.threshold,
                "documents": len(docs),
                "exact_duplicates": dedup.exact_duplicates,
                "near_duplicates": dedup.near_duplicates,
                "duplicate_ids": len(dedup.duplicate_ids),
                "status": "clean" if not dedup.duplicate_ids else "findings",
            },
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )
    (OUT_ROOT / "reports" / "contamination.json").write_text(
        json.dumps(
            {
                "kind": "contamination",
                "threshold": contamination.threshold,
                "eval_items": len(eval_items_for_contamination()),
                "hits": len(contamination.hits),
                "status": "clean" if not contamination.hits else "findings",
            },
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )
    (OUT_ROOT / "reports" / "stats.json").write_text(
        json.dumps(
            {
                "sources": stats.sources,
                "shards": stats.shards,
                "documents": stats.documents,
                "characters": stats.characters,
                "bytes": stats.bytes_,
                "per_source_documents": stats.per_source_documents,
            },
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )

    # Machine-readable rights register (TrainingSourceRecord shape).
    (OUT_ROOT / "training_sources.json").write_text(
        json.dumps(
            [
                {
                    "sourceKey": s.id,
                    "sourceClass": "open_license",
                    "title": s.title,
                    "rightsHolder": "public domain"
                    if s.license == "public-domain"
                    else "Wikipedia contributors",
                    "licenseIdentifier": s.license,
                    "licenseSnapshot": {
                        "identifier": s.license,
                        "url": CC_BY_SA_LEGALCODE_URL
                        if s.license == "CC-BY-SA-4.0"
                        else "https://www.gutenberg.org/policy/permission.html",
                        "textSha256": cc_sha if s.license == "CC-BY-SA-4.0" else None,
                        "retrievedAt": now_utc(),
                    },
                    "tombstoned": False,
                }
                for s in sources
            ],
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )

    if skipped:
        (OUT_ROOT / "SKIPPED.md").write_text(
            "# Skipped during acquisition (honest refusals)\n\n"
            + "\n".join(f"- {s}" for s in skipped)
            + "\n",
            encoding="utf-8",
        )

    if skipped:
        (OUT_ROOT / "SKIPPED.md").write_text(
            "# Skipped during acquisition (honest refusals)\n\n"
            + "\n".join(f"- {s}" for s in skipped)
            + "\n",
            encoding="utf-8",
        )
    print(f"manifest digest: {manifest.digest()}")
    print(f"documents: {stats.documents}  characters: {stats.characters}")
    print(f"skipped: {len(skipped)} (see SKIPPED.md)")
    print(
        f"dedup: exact={dedup.exact_duplicates} near={dedup.near_duplicates} dropped_ids={len(dedup.duplicate_ids)}"
    )
    print(f"contamination hits: {len(contamination.hits)}")
    return 0


# ── CC-24: governed acquisition CLI ────────────────────────────────────

LEGACY_OPT_IN_ENV = "AIVO_ACQUISITION_ALLOW_LEGACY_UNGOVERNED"


class CliRefused(RuntimeError):
    """A usage / environment refusal (exit 2): nothing ran, nothing was fetched."""


def _emit(payload: dict, as_json: bool, lines: list[str]) -> None:
    if as_json:
        print(json.dumps(payload, indent=2, sort_keys=True))
        return
    for line in lines:
        print(line)


def _fixture_overrides(args: argparse.Namespace):
    """``--fixture-host-address HOST=IP`` pairs → the test seam; refused in
    production-like environments BEFORE anything else runs."""
    from aivo_ml.acquisition.url_policy import FixtureOverrides, is_production_like

    pairs = list(args.fixture_host_address or [])
    if not pairs:
        return None
    if is_production_like():
        raise CliRefused(
            "REFUSED: fixture overrides are forbidden in a production-like environment"
        )
    mapping: dict[str, list[str]] = {}
    for pair in pairs:
        host, sep, address = pair.partition("=")
        if not sep or not host or not address:
            raise CliRefused(f"REFUSED: --fixture-host-address expects HOST=IP, got {pair!r}")
        mapping.setdefault(host.lower(), []).append(address)
    addresses = tuple(sorted({a for v in mapping.values() for a in v}))
    return FixtureOverrides(
        allow_insecure_http=True,
        allowed_addresses=addresses,
        resolver=lambda host: list(mapping.get(host, [])),
    )


def _open_zone(spec: str):
    from aivo_ml.acquisition.landing_zone import (
        LandingZone,
        RealObjectStoreUnavailable,
        open_raw_store,
    )

    try:
        return LandingZone(open_raw_store(spec))
    except RealObjectStoreUnavailable as exc:
        raise CliRefused(f"BLOCKED_REAL_ENV: {exc}") from None


def _load_ledger(args: argparse.Namespace):
    from aivo_ml.corpus.source_cards import SourceCardLedger, load_card_schema

    registry = Path(args.registry)
    if not registry.exists():
        raise CliRefused(f"REFUSED: registry {registry} does not exist")
    return SourceCardLedger.load(registry, load_card_schema(args.schema))


def cmd_plan(args: argparse.Namespace) -> int:
    from aivo_ml.acquisition.corpus_downloader import (
        CorpusAcquisitionRefused,
        RunOptions,
        acquire_corpus,
    )
    from aivo_ml.acquisition.url_policy import is_production_like
    from aivo_ml.receipts import keyring_from_env

    if args.fixture_mode and is_production_like():
        # Same posture as the fixture network seam: a test relaxation never
        # runs where NODE_ENV / ENV / AIVO_ENV says production or staging.
        raise CliRefused("REFUSED: fixture mode is forbidden in a production-like environment")
    plan_doc = json.loads(Path(args.plan).read_text(encoding="utf-8"))
    ledger = _load_ledger(args)
    zone = _open_zone(args.landing)
    options = RunOptions(fixture_mode=args.fixture_mode, fixture_overrides=_fixture_overrides(args))
    try:
        run = acquire_corpus(
            plan_doc,
            args.plan_digest,
            ledger,
            zone,
            args.out,
            run_id=args.run_id,
            keyring=keyring_from_env(),
            options=options,
        )
    except CorpusAcquisitionRefused as exc:
        payload = {
            "command": "plan",
            "outcome": "refused",
            "issues": exc.issues,
            "receipt": str(Path(args.out) / "receipt.json"),
        }
        _emit(payload, args.json, ["REFUSED: " + "; ".join(exc.issues)])
        return 1
    receipt = run.receipt
    payload = {
        "command": "plan",
        "runId": receipt.run_id,
        "planDigest": receipt.plan_digest,
        "outcome": receipt.outcome,
        "entries": [
            {
                "entryId": e["entryId"],
                "sourceCardId": e["sourceCardId"],
                "sourceCardVersion": e["sourceCardVersion"],
                "outcome": e["outcome"],
                "snapshotId": e.get("snapshotId"),
                "reviewState": e.get("reviewState"),
                "landed": (e.get("counts") or {}).get("landed", 0),
                "excluded": (e.get("counts") or {}).get("excluded", 0),
            }
            for e in receipt.entries
        ],
        "budgetsConsumed": receipt.budgets_consumed,
        "exclusionCount": receipt.exclusion_count,
        "receipt": str(run.receipt_path),
        "receiptDigest": receipt.digest(),
        "ledger": str(run.ledger_path),
        "signed": receipt.signature is not None,
    }
    lines = [f"{receipt.run_id}: {receipt.outcome} (receipt {run.receipt_path})"]
    for e in payload["entries"]:
        lines.append(
            f"  {e['entryId']}: {e['outcome']} landed={e['landed']} excluded={e['excluded']}"
        )
    _emit(payload, args.json, lines)
    return 0 if receipt.outcome == "completed" else 1


def cmd_verify_plan(args: argparse.Namespace) -> int:
    from aivo_ml.acquisition.plan_verification import plan_digest, verify_plan
    from aivo_ml.receipts import keyring_from_env

    doc = json.loads(Path(args.plan).read_text(encoding="utf-8"))
    issues = verify_plan(doc, args.plan_digest, args.now or now_utc(), keyring_from_env())
    payload = {
        "command": "verify-plan",
        "planDigest": plan_digest(doc) if isinstance(doc, dict) else None,
        "outcome": "valid" if not issues else "invalid",
        "issues": issues,
    }
    _emit(payload, args.json, [payload["outcome"], *[f"  - {i}" for i in issues]])
    return 0 if not issues else 1


def cmd_verify_receipt(args: argparse.Namespace) -> int:
    from aivo_ml.acquisition.receipts_corpus import load_corpus_receipt
    from aivo_ml.receipts import keyring_from_env

    receipt = load_corpus_receipt(args.receipt)
    issues = receipt.verify(keyring_from_env())
    payload = {
        "command": "verify-receipt",
        "runId": receipt.run_id,
        "outcome": receipt.outcome,
        "receiptDigest": receipt.digest(),
        "verification": "valid" if not issues else "invalid",
        "issues": issues,
    }
    _emit(payload, args.json, [payload["verification"], *[f"  - {i}" for i in issues]])
    return 0 if not issues else 1


def cmd_approve_snapshot(args: argparse.Namespace) -> int:
    from aivo_ml.receipts import keyring_from_env

    zone = _open_zone(args.landing)
    key = zone.record_approval(
        args.source_card_id,
        args.version,
        args.snapshot_id,
        args.kind,
        args.approver,
        args.rationale,
        args.now or now_utc(),
        keyring_from_env(),
    )
    approved = zone.approved_snapshot_ids(args.source_card_id, args.version, keyring_from_env())
    payload = {
        "command": "approve-snapshot",
        "key": key,
        "approvedSnapshotIds": approved,
        "snapshotApproved": args.snapshot_id in approved,
    }
    _emit(payload, args.json, [f"recorded {key}; approved={args.snapshot_id in approved}"])
    return 0


def cmd_tombstone(args: argparse.Namespace) -> int:
    from aivo_ml.receipts import keyring_from_env

    zone = _open_zone(args.landing)
    key = zone.tombstone(
        args.source_card_id,
        args.version,
        args.reason,
        args.actor,
        args.now or now_utc(),
        keyring_from_env(),
    )
    _emit({"command": "tombstone", "key": key}, args.json, [f"tombstoned: {key}"])
    return 0


def cmd_propagate_revocations(args: argparse.Namespace) -> int:
    from aivo_ml.receipts import keyring_from_env

    zone = _open_zone(args.landing)
    written = zone.propagate_revocations(
        _load_ledger(args), args.actor, args.now or now_utc(), keyring_from_env()
    )
    _emit(
        {"command": "propagate-revocations", "tombstones": written},
        args.json,
        [f"{len(written)} tombstone(s) written", *[f"  {k}" for k in written]],
    )
    return 0


def cmd_register_run(args: argparse.Namespace) -> int:
    """Render RUN_DIR's receipt, ledger, snapshots (and the zone's verified
    approvals) as ONE idempotent, transactional SQL script for the 0255
    acquisition ledger. Nothing is connected to: the operator applies it with
    ``psql -v ON_ERROR_STOP=1 -f`` (the script is one transaction), and the
    server's own guards decide."""
    from aivo_ml.acquisition.registry_export import (
        RegistryExportRefused,
        load_run_bundle,
        render_register_run_sql,
    )
    from aivo_ml.receipts import keyring_from_env

    plan_path = Path(args.plan)
    if not plan_path.is_file():
        raise CliRefused(f"REFUSED: plan {plan_path} does not exist")
    run_dir = Path(args.run_dir)
    if not run_dir.is_dir():
        raise CliRefused(f"REFUSED: run directory {run_dir} does not exist")
    plan_doc = json.loads(plan_path.read_text(encoding="utf-8"))
    keyring = keyring_from_env()
    zone = _open_zone(args.landing) if args.landing else None
    try:
        bundle = load_run_bundle(run_dir, plan_doc, keyring, zone)
        sql = render_register_run_sql(bundle, args.registered_by, args.now or now_utc())
    except RegistryExportRefused as exc:
        payload = {"command": "register-run", "outcome": "refused", "issues": exc.issues}
        _emit(payload, args.json, ["REFUSED: " + "; ".join(exc.issues)])
        return 1
    out = Path(args.out) if args.out else run_dir / "register-run.sql"
    out.write_text(sql, encoding="utf-8")
    payload = {
        "command": "register-run",
        "outcome": "rendered",
        "runId": bundle.receipt.run_id,
        "receiptDigest": bundle.receipt_digest,
        "planDigest": bundle.receipt.plan_digest,
        "receiptOutcome": bundle.receipt.outcome,
        "exclusionRows": len(bundle.ledger_rows),
        "snapshots": [
            {
                "snapshotId": s["snapshotId"],
                "sourceCardId": s["sourceCardId"],
                "sourceCardVersion": s["sourceCardVersion"],
                "objects": len(s["objects"]),
                "approvals": len(bundle.approvals.get(str(s["snapshotId"]), [])),
                "approvedInZone": s["snapshotId"] in bundle.approved,
                "manifestSource": bundle.manifest_source.get(str(s["snapshotId"]), "run-dir"),
            }
            for s in bundle.snapshots
        ],
        "sql": str(out),
        "sqlSha256": hashlib.sha256(sql.encode("utf-8")).hexdigest(),
        "apply": f'psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f {out}',
    }
    _emit(
        payload,
        args.json,
        [
            f"rendered {out} for {bundle.receipt.run_id} ({bundle.receipt.outcome}); "
            f"{len(bundle.snapshots)} snapshot(s), {len(bundle.ledger_rows)} exclusion row(s)",
            "apply: " + str(payload["apply"]),
        ],
    )
    return 0


def cmd_legacy(args: argparse.Namespace) -> int:
    if os.environ.get(LEGACY_OPT_IN_ENV) != "1":
        print(
            "REFUSED: the registry-driven fetch is the documented UNGOVERNED exemption "
            "(no source cards, no signed plan). Use `plan` with a signed acquisition plan, "
            f"or set {LEGACY_OPT_IN_ENV}=1 to run the legacy path deliberately.",
            file=sys.stderr,
        )
        return 2
    print(f"WARNING: running the ungoverned legacy fetch ({LEGACY_OPT_IN_ENV}=1)", file=sys.stderr)
    return legacy_main()


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    ap.add_argument("--json", action="store_true", help="machine-readable output")
    ap.add_argument("--now", help="RFC3339 instant for date-sensitive checks (default: now)")
    ap.add_argument(
        "--schema", help="override the source-card schema path (env AIVO_SOURCE_CARD_SCHEMA)"
    )
    sub = ap.add_subparsers(dest="command", required=True)

    p = sub.add_parser("plan", help="run (or resume) an acquisition under a signed plan")
    p.add_argument("--plan", required=True)
    p.add_argument("--plan-digest", required=True, help="the digest CC-23 published (sha256:<hex>)")
    p.add_argument(
        "--registry", required=True, help="offline source-card registry (source_cards.py import)"
    )
    p.add_argument(
        "--landing",
        required=True,
        help="'s3' (authoritative; named env credentials) or 'local:<dir>' (test double)",
    )
    p.add_argument(
        "--out", required=True, help="run directory (receipt, ledger, checkpoint, snapshots)"
    )
    p.add_argument("--run-id", help="resume this run id from its checkpoint")
    p.add_argument(
        "--fixture-mode",
        action="store_true",
        help="allow the non-authoritative local store (recorded on the receipt)",
    )
    p.add_argument(
        "--fixture-host-address",
        action="append",
        metavar="HOST=IP",
        help="test seam: resolve HOST to a loopback fixture address (refused in production-like environments)",
    )
    p.set_defaults(func=cmd_plan)

    v = sub.add_parser(
        "verify-plan", help="verify a plan's schema, pinned digest, signature, approvals and window"
    )
    v.add_argument("--plan", required=True)
    v.add_argument("--plan-digest", required=True)
    v.set_defaults(func=cmd_verify_plan)

    r = sub.add_parser(
        "verify-receipt", help="validate + verify the signature of an acquisition receipt"
    )
    r.add_argument("receipt")
    r.set_defaults(func=cmd_verify_receipt)

    a = sub.add_parser("approve-snapshot", help="record a SIGNED human review of a landed snapshot")
    a.add_argument("--landing", required=True)
    a.add_argument("--source-card-id", required=True)
    a.add_argument("--version", required=True)
    a.add_argument("--snapshot-id", required=True)
    a.add_argument("--kind", required=True, choices=("legal_rights", "educational_data"))
    a.add_argument("--approver", required=True, help="opaque reviewer id (never an email)")
    a.add_argument("--rationale", required=True)
    a.set_defaults(func=cmd_approve_snapshot)

    t = sub.add_parser(
        "tombstone", help="record a SIGNED tombstone for a source edition in the landing zone"
    )
    t.add_argument("--landing", required=True)
    t.add_argument("--source-card-id", required=True)
    t.add_argument("--version", required=True)
    t.add_argument("--reason", required=True)
    t.add_argument("--actor", required=True)
    t.set_defaults(func=cmd_tombstone)

    pr = sub.add_parser(
        "propagate-revocations", help="tombstone every landed edition whose card is revoked"
    )
    pr.add_argument("--landing", required=True)
    pr.add_argument("--registry", required=True)
    pr.add_argument("--actor", required=True)
    pr.set_defaults(func=cmd_propagate_revocations)

    rr = sub.add_parser(
        "register-run",
        help="render RUN_DIR as an idempotent SQL script for the 0255 acquisition ledger",
    )
    rr.add_argument("--run-dir", required=True, help="the `plan` run directory")
    rr.add_argument("--plan", required=True, help="the signed plan the run obeyed")
    rr.add_argument(
        "--registered-by", required=True, help="opaque operator / tool id recorded on every row"
    )
    rr.add_argument(
        "--landing", help="landing zone spec: include the zone's VERIFIED snapshot approvals"
    )
    rr.add_argument("--out", help="SQL output path (default RUN_DIR/register-run.sql)")
    rr.set_defaults(func=cmd_register_run)

    lg = sub.add_parser("legacy", help=f"the pre-registry fetch (needs {LEGACY_OPT_IN_ENV}=1)")
    lg.set_defaults(func=cmd_legacy)

    args = ap.parse_args(argv)
    try:
        return int(args.func(args))
    except CliRefused as exc:
        print(
            str(exc) if str(exc).startswith(("REFUSED", "BLOCKED")) else f"REFUSED: {exc}",
            file=sys.stderr,
        )
        return 2
    except FileNotFoundError as exc:
        print(f"REFUSED: {exc}", file=sys.stderr)
        return 2
    except ValueError as exc:
        print(f"REFUSED: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
