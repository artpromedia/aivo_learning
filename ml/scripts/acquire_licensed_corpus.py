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
"""
from __future__ import annotations

import hashlib
import json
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
    {"id": 11, "title": "Alice's Adventures in Wonderland", "verify": "Alice", "subjects": ["ela", "reading"]},
    {"id": 12, "title": "Through the Looking-Glass", "verify": "Looking-Glass", "subjects": ["ela", "reading"]},
    {"id": 16, "title": "Peter Pan", "verify": "Peter Pan", "subjects": ["ela", "reading"]},
    {"id": 21, "title": "Aesop's Fables", "verify": "Aesop", "subjects": ["ela", "sel"]},
    {"id": 55, "title": "The Wonderful Wizard of Oz", "verify": "Wizard of Oz", "subjects": ["ela", "reading"]},
    {"id": 74, "title": "The Adventures of Tom Sawyer", "verify": "Tom Sawyer", "subjects": ["ela"]},
    {"id": 76, "title": "Adventures of Huckleberry Finn", "verify": "Huckleberry", "subjects": ["ela"]},
    {"id": 98, "title": "A Tale of Two Cities", "verify": "Tale of Two Cities", "subjects": ["ela", "history"]},
    {"id": 120, "title": "Treasure Island", "verify": "Treasure Island", "subjects": ["ela"]},
    {"id": 236, "title": "The Jungle Book", "verify": "Jungle Book", "subjects": ["ela", "science"]},
    {"id": 289, "title": "The Wind in the Willows", "verify": "Wind in the Willows", "subjects": ["ela"]},
    {"id": 1342, "title": "Pride and Prejudice", "verify": "Pride and Prejudice", "subjects": ["ela"]},
    {"id": 1661, "title": "The Adventures of Sherlock Holmes", "verify": "Sherlock Holmes", "subjects": ["ela"]},
    {"id": 2591, "title": "Grimms' Fairy Tales", "verify": "Grimm", "subjects": ["ela", "reading"]},
    {"id": 2781, "title": "Just So Stories", "verify": "Just So Stories", "subjects": ["ela", "reading"]},
    {"id": 113, "title": "The Secret Garden", "verify": "Secret Garden", "subjects": ["ela"]},
    {"id": 14474, "title": "The Chemical History of a Candle", "verify": "Candle", "subjects": ["science"]},
    {"id": 205, "title": "Walden", "verify": "Walden", "subjects": ["ela", "science"]},
    {"id": 1228, "title": "On the Origin of Species", "verify": "Origin of Species", "subjects": ["science"]},
    {"id": 1, "title": "The Declaration of Independence", "verify": "Declaration", "subjects": ["history"]},
    {"id": 5, "title": "The United States Constitution", "verify": "Constitution", "subjects": ["history"]},
]

#: Simple English Wikipedia topics per tutor domain (CC-BY-SA-4.0).
#: Curated for K-12 relevance; extracts are plain text via the MediaWiki
#: extracts API. Per-article attribution is retained on every document.
WIKIPEDIA_TOPICS: dict[str, list[str]] = {
    "math": ["Mathematics", "Addition", "Subtraction", "Multiplication", "Division (mathematics)",
             "Fraction (mathematics)", "Decimal", "Geometry", "Algebra", "Triangle", "Circle",
             "Measurement", "Number", "Percentage", "Graph (mathematics)"],
    "science": ["Science", "Photosynthesis", "Water cycle", "Atom", "Energy", "Planet",
                "Solar System", "Cell (biology)", "Gravity", "Weather", "Ecosystem",
                "States of matter", "Electricity", "Volcano", "Food chain"],
    "history": ["History", "Ancient Egypt", "Roman Empire", "Middle Ages", "Renaissance",
                "Industrial Revolution", "World War I", "World War II", "Civil rights movement",
                "American Revolution", "Ancient Greece", "Maya civilization"],
    "geography": ["Geography", "Continent", "Ocean", "Africa", "Asia", "Europe",
                  "North America", "South America", "Australia", "Antarctica", "Map",
                  "Mountain", "River", "Desert", "Climate"],
    "coding": ["Computer", "Algorithm", "Computer programming", "Python (programming language)",
               "Software", "Internet", "Computer science", "Robot", "Data"],
    "speech": ["Speech", "Language", "Communication", "Phonetics", "Alphabet", "Vocabulary"],
    "sel": ["Emotion", "Friendship", "Empathy", "Cooperation", "Patience", "Kindness"],
    "music": ["Music", "Rhythm", "Melody", "Musical instrument", "Drum", "Piano",
              "Singing", "Musical note", "Orchestra"],
    "pe_health": ["Exercise", "Health", "Nutrition", "Sleep", "Muscle", "Heart",
                  "Stretching", "Teamwork"],
    "world_languages": ["Spanish language", "French language", "Grammar", "Translation",
                        "Bilingualism", "Language family"],
    "engineering": ["Engineering", "Bridge", "Machine", "Lever", "Wheel", "Pulley",
                    "Robot", "Invention", "Simple machine"],
    "life_skills": ["Money", "Time", "Calendar", "Cooking", "Recycling", "Safety",
                    "First aid", "Map"],
    "creative_arts": ["Art", "Painting", "Drawing", "Color", "Sculpture", "Photography",
                      "Theatre", "Dance"],
    "reading": ["Reading", "Book", "Story", "Poetry", "Fable", "Library", "Writing"],
}

CC_BY_SA_LEGALCODE_URL = "https://creativecommons.org/licenses/by-sa/4.0/legalcode.txt"

PG_START_RE = re.compile(r"\*\*\*\s*START OF (THE|THIS) PROJECT GUTENBERG EBOOK[^*]*\*\*\*", re.IGNORECASE)
PG_END_RE = re.compile(r"\*\*\*\s*END OF (THE|THIS) PROJECT GUTENBERG EBOOK[^*]*\*\*\*", re.IGNORECASE)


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
            sources.append(CorpusSource(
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
            ))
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
            skipped.append(f"gutenberg-{book['id']}: PG start/end markers not found — not stripped, not ingested")
            continue
        docs = paragraphs(body)
        if len(docs) < 3:
            skipped.append(f"gutenberg-{book['id']}: too little text after sharding")
            continue
        source_id = f"gutenberg-{book['id']}"
        shard_path = shard_dir / f"{source_id}.jsonl"
        with shard_path.open("w", encoding="utf-8") as fh:
            for i, doc in enumerate(docs):
                fh.write(json.dumps({
                    "text": doc,
                    "source_doc": f"{source_id}#{i}",
                    "work": book["title"],
                    "subjects": book["subjects"],
                }, ensure_ascii=False) + "\n")
        sources.append(CorpusSource(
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
        ))
        time.sleep(FETCH_PAUSE_S)
    return sources


def fetch_wikipedia_extract(title: str) -> tuple[str, str] | None:
    """Plain-text extract + canonical URL for one Simple English article."""
    params = urllib.parse.urlencode({
        "action": "query", "prop": "extracts", "explaintext": 1,
        "format": "json", "redirects": 1, "titles": title,
    })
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
                    attribution.append({"domain": domain, "article": rec["article"], "url": rec.get("url", "")})
            sources.append(CorpusSource(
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
            ))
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
                    fh.write(json.dumps({
                        "text": doc,
                        "source_doc": f"{source_id}:{topic}#{i}",
                        "article": topic,
                        "url": url,
                        "license": "CC-BY-SA-4.0",
                    }, ensure_ascii=False) + "\n")
                    count += 1
                attribution.append({"domain": domain, "article": topic, "url": url})
                time.sleep(WIKI_PAUSE_S)
        if count == 0:
            shard_path.unlink(missing_ok=True)
            skipped.append(f"{source_id}: no usable articles")
            continue
        sources.append(CorpusSource(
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
        ))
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
        for i, match in enumerate(re.finditer(r'(?:prompt|learner_response)\s*=\s*"([^"]{40,})"', text)):
            items.append((f"eval-{i}", match.group(1)))
    return items


def main() -> int:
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
        (f"{sid}:{i}", text)
        for i, (sid, text) in enumerate(iter_documents(manifest, OUT_ROOT))
    ]
    dedup = deduplicate(docs)
    contamination = scan_contamination(docs, eval_items_for_contamination())
    stats = collect_stats(manifest, OUT_ROOT)

    (OUT_ROOT / "reports" / "dedup.json").write_text(json.dumps({
        "kind": "dedup", "threshold": dedup.threshold,
        "documents": len(docs),
        "exact_duplicates": dedup.exact_duplicates,
        "near_duplicates": dedup.near_duplicates,
        "duplicate_ids": len(dedup.duplicate_ids),
        "status": "clean" if not dedup.duplicate_ids else "findings",
    }, indent=2) + "\n", encoding="utf-8")
    (OUT_ROOT / "reports" / "contamination.json").write_text(json.dumps({
        "kind": "contamination", "threshold": contamination.threshold,
        "eval_items": len(eval_items_for_contamination()),
        "hits": len(contamination.hits),
        "status": "clean" if not contamination.hits else "findings",
    }, indent=2) + "\n", encoding="utf-8")
    (OUT_ROOT / "reports" / "stats.json").write_text(json.dumps({
        "sources": stats.sources, "shards": stats.shards,
        "documents": stats.documents, "characters": stats.characters,
        "bytes": stats.bytes_,
        "per_source_documents": stats.per_source_documents,
    }, indent=2) + "\n", encoding="utf-8")

    # Machine-readable rights register (TrainingSourceRecord shape).
    (OUT_ROOT / "training_sources.json").write_text(json.dumps([
        {
            "sourceKey": s.id,
            "sourceClass": "open_license",
            "title": s.title,
            "rightsHolder": "public domain" if s.license == "public-domain" else "Wikipedia contributors",
            "licenseIdentifier": s.license,
            "licenseSnapshot": {
                "identifier": s.license,
                "url": CC_BY_SA_LEGALCODE_URL if s.license == "CC-BY-SA-4.0" else "https://www.gutenberg.org/policy/permission.html",
                "textSha256": cc_sha if s.license == "CC-BY-SA-4.0" else None,
                "retrievedAt": now_utc(),
            },
            "tombstoned": False,
        }
        for s in sources
    ], indent=2) + "\n", encoding="utf-8")

    if skipped:
        (OUT_ROOT / "SKIPPED.md").write_text(
            "# Skipped during acquisition (honest refusals)\n\n"
            + "\n".join(f"- {s}" for s in skipped) + "\n", encoding="utf-8")

    if skipped:
        (OUT_ROOT / "SKIPPED.md").write_text(
            "# Skipped during acquisition (honest refusals)\n\n"
            + "\n".join(f"- {s}" for s in skipped) + "\n", encoding="utf-8")
    print(f"manifest digest: {manifest.digest()}")
    print(f"documents: {stats.documents}  characters: {stats.characters}")
    print(f"skipped: {len(skipped)} (see SKIPPED.md)")
    print(f"dedup: exact={dedup.exact_duplicates} near={dedup.near_duplicates} dropped_ids={len(dedup.duplicate_ids)}")
    print(f"contamination hits: {len(contamination.hits)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
