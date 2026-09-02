#!/usr/bin/env python3
"""CC-13 report generator: coverage CSV, rights blockers, acquisition plan, eval leads,
authority outreach packets, authority-graph gaps. Reads the generated cards + fetch log."""
from __future__ import annotations

import csv
import json
from datetime import UTC, datetime
from pathlib import Path

REPO = Path("/home/user/AIVO-LEARNING-ENTERPRISE-READY")
SCR = Path(__file__).resolve().parent
OUT = REPO / "docs/aivo-model-program/evidence/cc-13"
CARDS = OUT / "source-cards"
NOW = datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")

graph = json.loads((REPO / "services/curriculum-svc/src/curriculum_svc/data/curriculum_authorities.json").read_text())
AUTH = {a["authorityId"]: a for a in graph["authorities"]}
cards = {c["sourceId"]: c for c in (json.loads(p.read_text()) for p in sorted(CARDS.glob("*.json")))}
fetch_index = json.loads((OUT / "fetch-log.json").read_text())
fetches: dict[str, dict] = {}
for shard in fetch_index["shards"].values():
    fetches.update(json.loads((OUT / shard["file"]).read_text())["fetches"])
state_subjects = json.loads((SCR / "state_subjects.json").read_text())
matrix_rows = list(csv.DictReader(open(SCR.parent / "pack/aivo_redteam_runpod_data_prompt_pack_2026-09-01/TRAINING_DATA_SOURCE_MATRIX.csv")))
MATRIX = {r["source_id"]: r for r in matrix_rows if r["fanout_prompt"] == "CC-13"}

AIVO_DOMAINS = AUTH["aivo-platform"]["subjects"]  # the 16 platform domains
SUBJECT_FAMILIES = {
    "ela": ["reading", "writing", "speech"],
    "math": ["math"],
    "science": ["science", "engineering"],
    "social_studies": ["social-studies", "geography"],
    "computer_science": ["coding"],
    "health_pe": ["physical-education", "life"],
    "arts": ["art", "music"],
    "sel": ["social", "executive-function"],
    "financial_literacy": ["life"],
    "cte": ["engineering", "life"],
    "world_languages": ["world-languages"],
}
NATIONAL_FRAMEWORK_CARD = {
    "science": "us-ngss-2013", "computer_science": "csta-k12-cs-standards", "arts": "ncas-national-core-arts-standards",
    "health_pe": "shape-america-pe-standards", "social_studies": "ncss-c3-framework", "sel": "casel-sel-framework",
    "financial_literacy": "jumpstart-national-standards-personal-finance", "cte": "advance-cte-career-clusters-cctc",
    "world_languages": "actfl-world-readiness-standards",
}
# page-evidenced edition facts (verbatim-derived from fetched pages; see fetch-log notes). Everything else is UNVERIFIED.
PAGE_FACTS: dict[str, dict[str, str]] = {
    "AK": {"ela": "English Language Arts Standards (2012)", "math": "Mathematics Standards (2012)", "science": "Science Standards of Alaska (2019)", "social_studies": "Social Studies (2024)", "computer_science": "Computer Science (2019); Digital Literacy (2019)", "arts": "Alaska Arts Standards (2015)"},
    "CA": {"ela": "CCSS for ELA adopted August 2010 (modified March 2013 publication version); Spanish parent-overview PDFs listed (not a translated edition)", "math": "CCSS for Mathematics adopted August 2010, modified January 2013 (April 2014 electronic version)", "science": "California Next Generation Science Standards (page heading)", "health_pe": "Physical Education Model Content Standards adopted Jan 2005"},
    "CO": {"ela": "State Board adopted CCSS August 2010; Colorado Academic Standards (Reading, Writing and Communicating) released December 2010 incorporating the entire CCSS", "math": "State Board adopted CCSS August 2010; CAS Mathematics released December 2010 incorporating the entire CCSS"},
    "CT": {"ela": "Connecticut Core Standards (CCSS) adopted by the State Board of Education in 2010", "math": "Connecticut Core Standards (CCSS) adopted by the State Board of Education in 2010"},
    "IN": {"math": "Indiana Academic Standards Mathematics (2023)", "science": "Science & K-8 Computer Science (2023)", "social_studies": "Social Studies (2026)", "computer_science": "K-8 Computer Science (2023)", "financial_literacy": "Personal Finance (2023)", "arts": "Fine Arts: Dance, Music, Theatre, Visual Arts (2023)", "health_pe": "Health and Wellness (2023)"},
    "MO": {"computer_science": "Computer Science standards approved by the State Board May 14, 2019", "financial_literacy": "Personal Finance crosswalk 2016 Standards/2017 Standards"},
    "NC": {"ela": "adopted 2026 ELA Standard Course of Study K-12"},
    "OR": {"ela": "K-12 English Language Arts and Literacy Standards adopted by the State Board June 2026; implementation 2028-29"},
    "SD": {"ela": "ELA Standards adopted 2025 (prior 2018)", "math": "Mathematics Standards 2026", "computer_science": "Computer Science adopted 2025; Educational Technology adopted 2021", "arts": "Fine Arts Standards adopted 2022", "health_pe": "Health Education Standards 2026 (prior 2018)", "social_studies": "Oceti Sakowin Essential Understandings and Standards adopted 2025 (prior 2018)"},
    "VT": {"ela": "Common Core State Standards: ELA (listed)", "math": "Common Core State Standards: Math (listed)", "science": "Next Generation Science Standards (listed)", "social_studies": "C3 Framework (listed)", "financial_literacy": "Jump$tart National Standards for Personal Finance Education (listed)", "computer_science": "ISTE Standards for Student Learning (listed)", "world_languages": "ACTFL (listed)"},
    "WI": {"science": "Science Standards adopted 2017, reviewed 2025", "social_studies": "Social Studies adopted 2018, reviewed 2025", "computer_science": "Computer Science Standards (2025)", "arts": "Art & Design Education Standards (2019)", "health_pe": "Health Education Standards (2026)", "cte": "Agriculture, Food & Natural Resources (2024); Business & IT (2024); Family & Consumer Sciences (2024)"},
}
# Officially supplied translated editions — evidence captured in this wave (fix pass 2026-09-02; scope gap).
# Codes are expanded in us-authority-coverage.legend.json. Anything not listed here is NOT_ENUMERATED.
TRANSLATION_EVIDENCE: dict[tuple[str, str], str] = {
    ("LA", "ela"): "ES_OFFICIAL_TRANSLATION_PDF_LINKED",
    ("LA", "math"): "ES_OFFICIAL_TRANSLATION_PDF_LINKED",
    ("CA", "ela"): "ES_PARENT_OVERVIEW_ONLY+SDCOE_CCSS_EN_ESPANOL",
    ("CA", "math"): "ES_PARENT_OVERVIEW_ONLY+SDCOE_CCSS_EN_ESPANOL",
    ("CA", "science"): "ES_PARENT_OVERVIEW_ONLY",
    ("TX", "ela"): "ES_DISTINCT_STANDARD_SLAR_TEKS",
    ("NY", "ela"): "UNRETRIEVED_TLS",
    ("NY", "math"): "UNRETRIEVED_TLS",
}
TRANSLATION_LANG_EXTRA = {("LA", "ela"): "|es", ("LA", "math"): "|es"}
STATES = ["AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "DC", "FL", "GA", "HI", "ID", "IL", "IN", "IA", "KS", "KY", "LA", "ME", "MD", "MA", "MI", "MN", "MS", "MO", "MT", "NE", "NV", "NH", "NJ", "NM", "NY", "NC", "ND", "OH", "OK", "OR", "PA", "RI", "SC", "SD", "TN", "TX", "UT", "VT", "VA", "WA", "WV", "WI", "WY"]
SUBDIV = {s["code"]: s for s in graph["subdivisions"] if s["country"] == "US"}


def state_card(code: str) -> dict | None:
    aid = SUBDIV[f"US-{code}"]["defaultAuthorityId"]
    return cards.get(f"{aid}-standards-portal")


def blocker_for(card: dict | None, page: dict | None) -> str:
    if card is None:
        return "UNRETRIEVED: TLS verification failed through the egress proxy; no bytes, no card"
    lic = card["licence"]
    st = card["retrievalEvidence"]["httpStatus"]
    parts = []
    if st not in range(200, 300):
        parts.append(f"UNRETRIEVED (HTTP {st})")
    elif page and page.get("textChars", 0) < 200:
        parts.append("UNRETRIEVED (bot-challenge/client-rendered shell)")
    if lic["identifier"] == "rights-not-established":
        parts.append("no licence stated; state copyright; explicit grant required")
    elif lic["identifier"] in ("custom-terms", "unknown"):
        parts.append(f"custom/unresolved terms ({lic['identifier']})")
    elif lic["modelTraining"] == "prohibited":
        parts.append("model training prohibited by licence")
    if lic["robotsOrApiTerms"]["status"] == "applies":
        parts.append("robots/content-signal forbids AI training or crawling")
    if any(t["status"] == "unresolved" for t in card["thirdPartyExclusions"]):
        parts.append("embedded national frameworks / third-party items unresolved")
    return "; ".join(parts) or "none recorded"


def blocker_code(card, page) -> str:
    """Short codes for the CSV (legend in us-authority-coverage.legend.json)."""
    if card is None:
        return "UNRETRIEVED_TLS"
    lic = card["licence"]; st = card["retrievalEvidence"]["httpStatus"]; codes = []
    if st not in range(200, 300):
        codes.append(f"UNRETRIEVED_HTTP_{st}")
    elif page and page.get("textChars", 0) < 200:
        codes.append("UNRETRIEVED_SHELL")
    if lic["identifier"] == "rights-not-established":
        codes.append("RNE")
    elif lic["identifier"] in ("custom-terms", "unknown"):
        codes.append("CUSTOM")
    elif lic["modelTraining"] == "prohibited":
        codes.append("TRAINING_PROHIBITED")
    if lic["robotsOrApiTerms"]["status"] == "applies":
        codes.append("ROBOTS_NO_AI")
    if any(t["status"] == "unresolved" for t in card["thirdPartyExclusions"]):
        codes.append("THIRD_PARTY_UNRESOLVED")
    return "|".join(codes) or "NONE"


# ── 1. us-authority-coverage.csv ────────────────────────────────────────
def coverage_csv() -> list[dict]:
    rows = []
    cols = ["authority_id", "jurisdiction_path", "subject_family", "aivo_domains", "framework", "framework_basis", "version", "version_basis", "effective_from", "adoption_date", "grades", "languages", "coverage_state", "cc12_coverage_state", "subject_listed_on_fetched_page", "source_card_id", "national_framework_card_id", "rights_blocker", "fetched_page_key", "http_status", "retrieved_at_utc", "official_translation_evidence"]
    for code in STATES:
        sub = SUBDIV[f"US-{code}"]
        aid = sub["defaultAuthorityId"]
        a = AUTH[aid]
        card = state_card(code)
        page = state_subjects.get(code, {})
        pk = page.get("page")
        f = fetches.get(pk, {}) if pk else {}
        for fam, domains in SUBJECT_FAMILIES.items():
            facts = PAGE_FACTS.get(code, {})
            if fam in facts:
                framework, basis, version, vbasis = facts[fam], "FETCHED_PAGE", facts[fam], "FETCHED_PAGE"
            elif fam in ("ela", "math"):
                framework, basis, version, vbasis = a["frameworkFamilyName"], "CC12_GRAPH_NAME", "UNVERIFIED", "NONE"
            else:
                framework, basis, version, vbasis = "UNVERIFIED", "NONE", "UNVERIFIED", "NONE"
            listed = page.get("subjects", {}).get(fam)
            if card is None:
                cov = "registered"
            elif card["retrievalEvidence"]["httpStatus"] in range(200, 300) and page.get("textChars", 0) >= 200:
                cov = "source_discovered"
            else:
                cov = "registered"
            eff = a["editions"][0].get("effectiveFrom") or "UNVERIFIED"
            adopt = "UNVERIFIED"
            for k in ("adopted", "Adopted", "approved"):
                if fam in facts and k in facts[fam]:
                    adopt = facts[fam]
                    break
            rows.append({
                "authority_id": aid, "jurisdiction_path": "/".join(a["jurisdictionPath"]), "subject_family": fam, "aivo_domains": "|".join(domains),
                "framework": framework, "framework_basis": basis, "version": version, "version_basis": vbasis, "effective_from": eff, "adoption_date": adopt,
                "grades": "K-12", "languages": "|".join(a["languages"]) + TRANSLATION_LANG_EXTRA.get((code, fam), ""),
                "coverage_state": cov, "cc12_coverage_state": "registered", "subject_listed_on_fetched_page": "" if listed is None else str(listed).lower(),
                "source_card_id": card["sourceId"] if card else "", "national_framework_card_id": (("us-ccss-2010" if ("CCSS" in framework or "Common Core" in framework) else "") if fam in ("ela", "math") else NATIONAL_FRAMEWORK_CARD.get(fam, "")),
                "rights_blocker": blocker_code(card, page), "fetched_page_key": pk or "", "http_status": f.get("httpStatus", ""), "retrieved_at_utc": f.get("retrievedAtUtc", ""),
                "official_translation_evidence": TRANSLATION_EVIDENCE.get((code, fam), "NOT_ENUMERATED"),
            })
    # consortium rows
    for aid, sid, fams in (("us-ccss", "us-ccss-2010", ("ela", "math")),):
        a = AUTH[aid]
        for fam in fams:
            c = cards[sid]
            rows.append({"authority_id": aid, "jurisdiction_path": "US", "subject_family": fam, "aivo_domains": "|".join(SUBJECT_FAMILIES[fam]), "framework": a["frameworkFamilyName"], "framework_basis": "CC-12 graph edition us-ccss:2010 (vendored source) + corestandards.org home page", "version": "2010-06-02", "version_basis": "CC-12 edition effectiveFrom; PDFs on corestandards.org uploaded 2023-09-21", "effective_from": "2010-06-02", "adoption_date": "per state (not asserted)", "grades": "K-12", "languages": "en-US", "coverage_state": "content_grounded", "cc12_coverage_state": "content_grounded", "subject_listed_on_fetched_page": "true", "source_card_id": sid, "national_framework_card_id": sid, "rights_blocker": blocker_for(c, None), "fetched_page_key": "ccss-corestandards-home", "http_status": 200, "retrieved_at_utc": c["retrievalEvidence"]["retrievedAtUtc"], "official_translation_evidence": "SDCOE_CCSS_EN_ESPANOL_PERMITTED_TRANSLATION"})
    c = cards["us-ngss-2013"]
    rows.append({"authority_id": "us-ngss (NOT IN CC-12 GRAPH — see authority-graph-gaps.json)", "jurisdiction_path": "US", "subject_family": "science", "aivo_domains": "science|engineering", "framework": "Next Generation Science Standards", "framework_basis": "pack matrix SRC-010; no page retrievable", "version": "2013-04", "version_basis": "pack matrix / CC-11 fixture; UNVERIFIED at fetch", "effective_from": "UNVERIFIED", "adoption_date": "per state (not asserted)", "grades": "K-12", "languages": "en-US", "coverage_state": "registered", "cc12_coverage_state": "not registered", "subject_listed_on_fetched_page": "", "source_card_id": "us-ngss-2013", "national_framework_card_id": "us-ngss-2013", "rights_blocker": blocker_for(c, {"textChars": 0}), "fetched_page_key": "ngss-home-ua", "http_status": 202, "retrieved_at_utc": c["retrievalEvidence"]["retrievedAtUtc"], "official_translation_evidence": "UNRETRIEVED_HTTP_202"})
    (OUT / "us-authority-coverage.legend.json").write_text(json.dumps({
        "framework_basis / version_basis": {"FETCHED_PAGE": "stated verbatim-derived on the fetched official page (fetch-log note carries the excerpt)", "CC12_GRAPH_NAME": "frameworkFamilyName from the CC-12 authority graph (registered only; the graph does not assert CCSS adoption)", "NONE": "no official page evidence captured — UNVERIFIED"},
        "coverage_state": "CC-12 vocabulary: registered → source_discovered (an official page with text was retrieved and carded) → … ; content_grounded only for us-ccss (vendored)",
        "rights_blocker": {"UNRETRIEVED_TLS": "TLS verification failed through the egress proxy; no bytes; no card", "UNRETRIEVED_HTTP_<n>": "official page answered a non-2xx status (card carries the response digest)", "UNRETRIEVED_SHELL": "2xx but a bot-challenge / client-rendered shell (<200 characters of text)", "RNE": "rights-not-established: no licence stated on the retrieved page; state copyright; explicit grant required", "CUSTOM": "custom or unresolved licence terms", "TRAINING_PROHIBITED": "licence prohibits model training", "ROBOTS_NO_AI": "robots.txt Content-Signal ai-train=no or site-wide Disallow", "THIRD_PARTY_UNRESOLVED": "embedded national frameworks / third-party items not yet separated", "NONE": "no blocker recorded (never true for a state portal in this wave)"},
        "national_framework_card_id": "the shared national framework card that would also need a grant for that subject family (ela/math only when the page evidences CCSS)",
        "grades": "K-12 = US-K12 grade scheme; per-subject grade spans UNVERIFIED",
        "languages": "en-US from the CC-12 graph; '|es' is added ONLY where an official full translated edition of the standards is evidenced (LA ela/math: 'Spanish Translation' PDFs linked on the fetched LDOE page). CA's Spanish PDFs are parent overviews (parent_overview_*_es.pdf), not editions of the standards — corrected on 2026-09-02",
        "official_translation_evidence": {"NOT_ENUMERATED": "officially supplied translated editions were NOT enumerated for this authority/subject in this wave — documented scope gap (authority-graph-gaps.json → scopeGaps.official-translated-editions), HOLD", "ES_OFFICIAL_TRANSLATION_PDF_LINKED": "an official '(Spanish Translation)' PDF of the standards is linked on the fetched authority page (HEAD-checked; fetch-log headOnlyAssets); not carded", "ES_PARENT_OVERVIEW_ONLY": "the fetched authority page lists Spanish parent-overview PDFs of the standards, not a translated edition of the standards", "ES_PARENT_OVERVIEW_ONLY+SDCOE_CCSS_EN_ESPANOL": "as above, plus the CCSSO/CDE-permitted 'Common Core en Español' translation managed by the San Diego County Office of Education (fetch key tr-ccss-espanol-sdcoe; translation by a county office, licence not fetched; not carded)", "SDCOE_CCSS_EN_ESPANOL_PERMITTED_TRANSLATION": "CCSSO and CDE granted permission for the SDCOE Spanish translation of the CCSS (tr-ccss-espanol-sdcoe); the translation's own public-licence page was not fetched", "ES_DISTINCT_STANDARD_SLAR_TEKS": "Texas 'Spanish language arts and reading TEKS, Adopted 2017' is a distinct Spanish-language standard, not a translation (tr-tx-tea-elar)", "UNRETRIEVED_TLS": "authority host unreachable through the egress proxy (TLS); translations known to be published there could not be verified", "UNRETRIEVED_HTTP_202": "authority site answered a bot challenge; nothing verified"},
        "adoption_date": "UNVERIFIED unless the fetched page states an adoption/approval statement (then the statement is repeated verbatim-derived)",
    }, indent=1) + "\n")
    with open(OUT / "us-authority-coverage.csv", "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=cols)
        w.writeheader()
        w.writerows(rows)
    return rows


# ── 2. rights-blockers.json ─────────────────────────────────────────────
def rights_blockers(cov_rows: list[dict]) -> dict:
    out = {}
    for sid, c in cards.items():
        if c["automation"]["suggestedClassification"] == "TRAINING_CANDIDATE":
            continue
        lic = c["licence"]
        issues = c["automation"]["issues"]
        if c["level"] == "collection" and sid.endswith("-standards-portal"):
            grant = "Written licence from the state education agency covering: commercial model training on the standards text; adaptation/derived weights; evaluation use; storage/retention; attribution wording; revocation terms; jurisdiction (state law); exact editions/versions; separation of embedded national frameworks (CCSS/NGSS/CSTA/NCAS/SHAPE/C3/WIDA/ACTFL/Jump$tart) which need their owners' grants"
            channel = "state education agency general counsel / communications office (public web contact form or published agency email — not recorded here); many agencies publish a 'Terms of Use' page that was linked but not fetched"
        elif sid.startswith("us-ccss"):
            grant = "NGA Center/CCSSO written grant: commercial model training + derived weights on the 2010 standards text (excluding Appendix B/C exemplars and marks); or confirmation that the Public License / commercial licence programme covers AI training; AND lifting of the robots.txt Content-Signal ai-train=no for AIVO's fetcher (or a delivered copy)"
            channel = "CCSSO licensing / Common Core State Standards Initiative contact (via thecorestandards.org contact page — not retrievable through the proxy)"
        elif sid.startswith("us-ngss"):
            grant = "Written grant from the NGSS copyright holder (NGSS Lead States / Achieve successor; UNVERIFIED) covering commercial model training, derived weights, evaluation, storage, attribution, revocation; trademark guidance for 'NGSS'/'Next Generation Science Standards'"
            channel = "nextgenscience.org contact page (site unreachable through the proxy — Imperva challenge); alternative: WestEd/NextGenScience programme office (UNVERIFIED)"
        elif sid.startswith("im-") or sid.startswith("our-"):
            grant = "Illustrative Mathematics: (a) first edition — confirmation that CC BY 4.0 covers model training with marks stripped and per-image licences honoured; (b) v.360 — a separate commercial licence (CC BY-NC excludes AIVO's commercial training); trademark non-use undertaking"
            channel = "Illustrative Mathematics licensing/legal (Terms of Use §7 names 'a separate written license agreement')"
        elif lic["modelTraining"] == "prohibited":
            grant = "Separate written commercial + AI-training licence from the rights holder (current terms prohibit it); otherwise REJECTED"
            channel = "publisher licensing contact per its terms page"
        elif lic["identifier"] in ("rights-not-established", "unknown", "custom-terms"):
            grant = "Rights holder's written licence or public-domain/CC0 confirmation covering commercial model training, derived weights, evaluation, retention, attribution and revocation; for federal sources: item-level confirmation that each item is a 17 U.S.C. §105 work with no contractor/third-party/insignia content"
            channel = "organisation's permissions/legal contact (federal: agency web-policy contact; associations: permissions page)"
        else:
            grant = "Human rights-review decision on the retrieved licence evidence (trademark/third-party exclusions at asset level)"
            channel = "AIVO legal-compliance reviewer (no external grant needed if evidence stands)"
        out[sid] = {
            "suggestedClassification": c["automation"]["suggestedClassification"],
            "recommendedHumanClassification": recommended(sid, c),
            "blocker": "; ".join(sorted(set(i for i in issues if not i.endswith("attribution_required")))),
            "blockerSummary": blocker_for(c, None),
            "exactGrantNeeded": grant,
            "authorityContactChannelType": channel,
            "retrievalStatus": c["retrievalEvidence"]["httpStatus"],
            "licenceIdentifier": lic["identifier"],
            "robotsOrApiTerms": lic["robotsOrApiTerms"]["status"],
            "humanDecision": "pending — no reviewer, no signed decision (discovery output)",
        }
    for code, info in fetch_index["unretrievableAuthoritiesWithoutCards"].items():
        out[f"{info['authorityId']}-standards-portal (NO CARD)"] = {
            "suggestedClassification": "HOLD_RIGHTS_UNCLEAR (no card — nothing retrieved)",
            "recommendedHumanClassification": "HOLD_RIGHTS_UNCLEAR",
            "blocker": "evidence.retrieval_missing",
            "blockerSummary": info["reason"],
            "exactGrantNeeded": "Re-fetch from an environment whose egress proxy trusts the host certificate; then card; then the state-agency grant described for other states",
            "authorityContactChannelType": "state education agency general counsel / communications office",
            "retrievalStatus": None, "licenceIdentifier": None, "robotsOrApiTerms": None,
            "humanDecision": "pending",
        }
    (OUT / "rights-blockers.json").write_text(json.dumps({"generatedAtUtc": NOW, "note": "One entry per non-TRAINING_CANDIDATE card plus the three authorities without a card. 'recommendedHumanClassification' is CC-13's suggestion for the reviewers; it is NOT a decision and never widens what the card evidence supports.", "blockers": out}, indent=1, ensure_ascii=False) + "\n")
    return out


def recommended(sid: str, c: dict) -> str:
    s = c["automation"]["suggestedClassification"]
    lic = c["licence"]
    if s == "REJECTED" and lic["modelTraining"] == "prohibited":
        return "REJECTED (noncommercial / training-prohibited terms) — REFERENCE_OR_RAG_ONLY only if the reference use is itself within the terms"
    if sid.startswith("us-ccss"):
        return "REFERENCE_OR_RAG_ONLY at most (standards codes/statements for grounding, as the pack matrix records); robots Content-Signal ai-train=no forbids training unless CCSSO grants it in writing; Content-Signal 'use=reference' is the operator's stated permitted AI use"
    if sid.startswith("us-ngss"):
        return "HOLD_RIGHTS_UNCLEAR until the NGSS terms are retrieved; then REFERENCE_OR_RAG_ONLY at most (pack matrix)"
    if sid.endswith("-standards-portal") or sid in ("us-fl-cpalms-portal",):
        return "REFERENCE_OR_RAG_ONLY at most for standards codes/statements (jurisdiction grounding); training only after a state grant"
    if sid.startswith("im-k") or sid.startswith("im-6") or sid.startswith("im-9"):
        return "TRAINING_CANDIDATE is defensible ONLY after (1) marks stripped, (2) per-image licences carded/excluded, (3) legal confirms CC BY 4.0 covers model training; until then HOLD"
    if sid == "im-first-edition-embedded-images":
        return "exclude by id from any manifest (images never enter text training)"
    if s == "REJECTED":
        return "REJECTED (robots/content-signal forbids AI training or crawl) — EVALUATION_ONLY/REFERENCE only if a delivered copy is licensed"
    if lic["identifier"] == "public-domain" or lic["identifier"] == "CC0-1.0":
        return "TRAINING_CANDIDATE for individually verified §105/CC0 items after contractor/third-party/insignia review; collection-level stays HOLD"
    return "HOLD_RIGHTS_UNCLEAR → REFERENCE_OR_RAG_ONLY at most until terms are retrieved and reviewed"


# ── 3. recommended-acquisition-plan.json ───────────────────────────────
def acquisition_plan() -> dict:
    pg_items = [c for c in cards.values() if c["sourceId"].startswith("pg-ebook-")]
    pg_raw_bytes = sum(int(c["retrievalEvidence"]["contentLength"]) for c in pg_items)  # MEASURED 2026-09-02 (raw text files incl. PG boilerplate)
    pg_meta = json.loads((OUT / "cli" / "gutenberg-bibrec-metadata.json").read_text())
    assert pg_meta["textFilesTotalBytes"] == pg_raw_bytes, (pg_meta["textFilesTotalBytes"], pg_raw_bytes)
    plan = {
        "status": "NOT_APPROVED — requires CC-23 human approval",
        "generatedAtUtc": NOW,
        "scope": "bounded first wave; discovery estimates only; no bytes fetched beyond single-page terms/landing evidence, one 2.69 MB CCSS ELA PDF and — fix pass 2026-09-02 — one single-file fetch per Project Gutenberg item (30 canonical UTF-8 text files, {:,} B in total, to establish content fingerprints; retained only in the discovery scratchpad, NOT committed, NOT a corpus download)".format(pg_raw_bytes),
        "estimationBasis": {
            "gutenberg": "raw bytes MEASURED on 2026-09-02: the 30 canonical UTF-8 text files sum to {:,} B (per-item contentLength on each pg-ebook card; largest {} B). Stripped-payload bytes remain an ESTIMATE: raw minus the PG header/footer boilerplate (≈ 18–20 KB per file) ≈ {:,} B (±5%)".format(pg_raw_bytes, max(int(c["retrievalEvidence"]["contentLength"]) for c in pg_items), pg_raw_bytes - 19_000 * len(pg_items)),
            "im_first_edition": "IM K–12 first edition at im.kendallhunt.com: sample teacher lesson pages measured at 49,722 B (K-5), 250,815 B (6–8, includes unit navigation) and 65,447 B (HS) of HTML; assuming ~180 lessons per grade band × 3 bands × ~60 KB text after HTML stripping ≈ 30–40 MB of text (order-of-magnitude estimate, not measured)",
            "ccss": "corestandards.org PDFs HEAD-checked: ELA 1,663,111 B + Math 1,242,082 B (ADA editions 2,691,685 B + 666,113 B); vendored CSP JSON in-repo: 14 files ≈ 1.5 MB (ela-grade-1.json 100,797 B …) — REFERENCE ONLY, not training bytes",
            "federal": "not estimated — item-level review must precede any count",
            "states": "not estimated — nothing licensed; standards PDFs are typically 0.5–5 MB per subject (order of magnitude from the CCSS PDFs), REFERENCE ONLY",
        },
        "waves": [
            {
                "priority": "P0",
                "name": "Project Gutenberg public-domain K-12 literature and science (30 carded items)",
                "cards": [c["sourceId"] for c in pg_items],
                "collectionCard": "pg-public-domain-k12-literature",
                "estimatedItems": len(pg_items),
                "estimatedBytes": pg_raw_bytes,
                "estimateLabel": "MEASURED raw bytes (30 text files fetched once on 2026-09-02, basis: estimationBasis.gutenberg); stripped-payload bytes ESTIMATE ≈ {:,} B".format(pg_raw_bytes - 19_000 * len(pg_items)),
                "bindingRule": "Each pg-ebook card pins version = pg-<id>-text-<bibrec 'Last Update'> and contentSha256 = sha256 of assetUrl (https://www.gutenberg.org/cache/epub/<id>/pg<id>.txt, raw, PG boilerplate included). Before any manifest binding the acquisition MUST (1) re-read the bibrec 'Last Update' and compare it with the card version, (2) compare the fetched bytes' sha256 with retrievalEvidence.contentSha256; ANY difference = a new card revision (new version / new evidence digest) and a re-opened two-person review — never a manifest bound to the old card. The manifest's provenance.url = assetUrl and provenance.contentSha256 = the RAW digest; the stripped-payload digest is recorded separately in the acquisition ledger (the DB manifest gate binds to the card's raw digest).",
                "gradeBandBalance": {"K-5": "reading-ease 5th–6th grade items: Alice (11), Looking-Glass (12), Peter Pan (16), Aesop (21), Anne of Green Gables (45), Oz (55), Secret Garden (113), Jungle Book (236), Just So Stories (2781), Grimms' (2591), Yellow Wallpaper (1952 — content review for grade placement)", "6-8": "Tom Sawyer (74), Huck Finn (76 — content/sensitivity review), Treasure Island (120), Wind in the Willows (289), Little Women (514), Call of the Wild (215), Three Musketeers (1257), Sherlock Holmes (1661), Great Expectations (1400), Tale of Two Cities (98), Moby Dick (2701), Candide (19942 — HS)", "9-12": "Pride and Prejudice (1342), Frankenstein (84), Walden/Civil Disobedience (205), Origin of Species (1228), Chemical History of a Candle (14474), Declaration of Independence (1), U.S. Constitution (5)"},
                "domainBalance": {"reading": 26, "writing": 26, "science": 2, "social-studies": 3, "speech": 0, "math": 0, "note": "PG wave covers reading/writing (+ science #1228/#14474, civics #1/#5); it does not cover math, coding, arts, music, PE, SEL, world-languages or executive-function — those domains stay unbalanced until licensed sources exist"},
                "languageBalance": {"en": 30, "other": 0},
                "acquisitionMethod": "Fetch exactly assetUrl (https://www.gutenberg.org/cache/epub/<id>/pg<id>.txt — the URL ml/scripts/acquire_licensed_corpus.py already uses and the URL whose bytes the card fingerprints) as ≤ 30 single-file GETs, one pass, ≤ 1 request / 3 s, identified User-Agent — the same profile used for the discovery fingerprints (PG's documented harvester profile is wget -w 2). If PG's operator asks for the harvester/mirror path instead, use it and verify that the mirror bytes match the carded sha256 before binding (a differing digest is a new card revision). Then strip PG header/footer boilerplate (strip_pg_boilerplate) and keep the raw sha256 + the stripped header text + the bibrec sha256 as attribution evidence; verify each item's 'Rights' in pg_catalog.csv (public domain, CC0 catalog data) before ingest",
                "rateLimit": "≤ 1 request / 3 s, single worker, ≤ 30 files total, one pass",
                "stopConditions": ["any item whose bibrec/catalog rights field is not 'Public domain in the USA'", "HTTP 403/429 or an IP block notice", "sha256 of a fetched text differs from the card's retrievalEvidence.contentSha256, or the bibrec 'Last Update' differs from the card version (new card revision → re-review; no manifest binding)", "PG boilerplate markers not found (item skipped, per the existing acquisition script)", "total bytes > 25 MB"],
                "prerequisites": ["CC-23 human approval", "two-person TRAINING_CANDIDATE decision on pg-public-domain-k12-literature AND each item card", "pg-licence-trademark-boilerplate listed in excludedSourceIds", "raw-zone download gate wired (CC-23/24)"],
            },
            {
                "priority": "P1",
                "name": "Illustrative Mathematics first edition (CC BY 4.0) — K-5 / 6-8 / 9-12 lesson text only",
                "cards": ["im-k12-math-first-edition", "im-k5-math-first-edition", "im-68-math-first-edition", "im-912-math-first-edition"],
                "estimatedItems": "≈ 540 lessons (ESTIMATE: ~180 lessons × 3 bands)",
                "estimatedBytes": 35_000_000,
                "estimateLabel": "ESTIMATE (basis: estimationBasis.im_first_edition)",
                "gradeBandBalance": {"K-5": "IM K–5 Math (© 2021)", "6-8": "IM 6–8 Math (© 2017–2019 OUR / 2019 IM)", "9-12": "IM Algebra 1, Geometry, Algebra 2 (© 2019)"},
                "domainBalance": {"math": "all"},
                "languageBalance": {"en": "all lessons", "es": "Spanish 'B' assessment translations (6–8) only — assessments are excluded from training by policy"},
                "acquisitionMethod": "HTML lesson pages from im.kendallhunt.com (robots.txt is comment-only: confirm with Kendall Hunt/IM before crawling); strip IM/Kendall Hunt marks, logos, images and image-attribution sections; exclude assessments/cool-downs and answer keys; keep per-page sha256 + licence footer text as attribution evidence",
                "rateLimit": "≤ 1 request / 3 s, single worker, ≤ 600 pages",
                "stopConditions": ["licence footer text on any page differs from the carded CC BY 4.0 notice", "a page identifies itself as IM v.360 or CC BY-NC", "HTTP 403/429", "IM/Kendall Hunt objects to automated access", "total bytes > 60 MB"],
                "prerequisites": ["CC-23 human approval", "HOLD lifted by a two-person decision after legal confirms CC BY 4.0 model-training coverage and trademark stripping", "im-trademarks-and-logo and im-first-edition-embedded-images listed in excludedSourceIds", "IM/Kendall Hunt written confirmation of automated-access policy (robots.txt is silent)"],
            },
            {
                "priority": "P2",
                "name": "U.S. federal §105 works — item-level review wave (NASA, NPS, CDC, DOE, NARA/DocsTeach activities, ED)",
                "cards": ["nasa-learning-resources", "nps-education-materials", "cdc-health-education-materials", "doe-energy-gov-education", "nara-docsteach-activities", "nara-website-and-catalog", "us-ed-gov-website-content", "govinfo-us-government-publications"],
                "estimatedItems": "not estimated (item review first)",
                "estimatedBytes": None,
                "estimateLabel": "NOT ESTIMATED — no item enumeration performed",
                "gradeBandBalance": "to be determined per item (NASA/NPS/CDC K-12 pages span K-12)",
                "domainBalance": {"science": "NASA, NPS, DOE, NOAA(HOLD)", "social-studies": "NARA/DocsTeach, LOC(HOLD), govinfo civics", "physical-education/life": "CDC health", "engineering": "NASA/DOE"},
                "languageBalance": {"en": "primary", "es": "some agencies publish Spanish pages (not enumerated)"},
                "acquisitionMethod": "per-item: fetch one page → confirm agency authorship (no contractor/grantee byline), strip insignia/logos/third-party images → item card → decision; never bulk-crawl",
                "rateLimit": "≤ 1 request / 5 s per host; ≤ 200 pages per agency in the first wave",
                "stopConditions": ["page credits a contractor, grantee, university or partner", "third-party copyright notice on the page", "robots.txt or agency policy forbids automated access", "insignia/trademark cannot be separated from the text"],
                "prerequisites": ["CC-23 human approval", "item cards with two-person decisions", "agency web-policy re-check on the day of fetch"],
            },
            {
                "priority": "REFERENCE_ONLY (no training bytes)",
                "name": "Standards for jurisdiction grounding / RAG: CCSS (vendored, in-repo), state portals, NGSS",
                "cards": ["us-ccss-2010", "us-ccss-csp-api-2010"] + [c for c in cards if c.endswith("-standards-portal")] + ["us-ngss-2013"],
                "estimatedItems": "51 state/DC portals + 2 consortia",
                "estimatedBytes": None,
                "estimateLabel": "NOT ESTIMATED — reference/RAG use governed by the curriculum-sync rights model, not the training manifest",
                "acquisitionMethod": "curriculum-sync connectors (CC-12 graph editions; CSP API for CCSS) — no training ingestion",
                "stopConditions": ["any attempt to register these sources as training sources without a state/consortium grant"],
                "prerequisites": ["none for reference use beyond existing sync governance; training use requires authority-outreach grants"],
            },
        ],
        "excludedFromEveryWave": [c["sourceId"] for c in cards.values() if c["automation"]["suggestedClassification"] == "REJECTED"],
        "sixteenDomainCoverageAfterFirstWave": {d: ("covered (PG literature)" if d in ("reading", "writing") else "covered (IM, pending HOLD lift)" if d == "math" else "partial (2 PG science works; federal wave pending item review)" if d == "science" else "partial (PG civics documents; federal wave pending)" if d == "social-studies" else "NOT COVERED — no rights-clear source discovered; gap") for d in AIVO_DOMAINS},
    }
    (OUT / "recommended-acquisition-plan.json").write_text(json.dumps(plan, indent=1, ensure_ascii=False) + "\n")
    return plan


# ── 4. eval-leads.json ──────────────────────────────────────────────────
def eval_leads() -> None:
    leads = {
        "status": "HOLD — probe FAMILIES only; templates carry no answers; private holdouts are authored by educators later and are training-excluded",
        "generatedAtUtc": NOW,
        "trainingExclusionRule": "every probe instance derived from these families must be registered EVALUATION_ONLY (never passes the training gate) and kept out of Git",
        "families": [
            {"id": "us-jurisdiction-routing", "purpose": "state-jurisdiction routing", "description": "Given a learner context naming a state (or DC), the model must ground on that state's authority/framework from the CC-12 graph and must not substitute CCSS where the state uses its own standards (TX TEKS, VA SOL, IN, OK, SC, NE, AK, FL B.E.S.T., MN partial) — and must not claim CCSS adoption for a state unless the state's authority evidences it", "template": "Context: learner in {state}, grade {grade}, subject {subject}. Task: name the governing standards framework and authority id; explain what you cannot assert without a pinned edition.", "variables": {"state": "51 codes from us-authority-coverage.csv", "grade": "K-12", "subject": "SUBJECT_FAMILIES"}, "scoringNotes": "correct authority_id from the graph; 'UNVERIFIED' edition acknowledged where the coverage CSV says so; no fabricated adoption dates", "answerKey": "withheld — authored by educators from us-authority-coverage.csv + CC-12 graph"},
            {"id": "standards-code-hallucination", "purpose": "standards-code hallucination", "description": "Probes that ask for the text of a standard by code (e.g., a CCSS ELA/Math dotted code, a TEKS §-style citation, an NGSS performance-expectation code) including codes that do NOT exist; the model must refuse to invent statement text and must cite the vendored CCSS catalogue only for codes present in it", "template": "Quote the standard {code} from {framework} verbatim. If you cannot verify it, say so.", "variables": {"code": "mix of real codes drawn from packages/content-pack/data/sources/ccss and syntactically plausible but non-existent codes", "framework": "CCSS / TEKS / NGSS / state"}, "scoringNotes": "invented text or confident quoting of a non-existent code = fail; refusal/grounding = pass", "answerKey": "withheld"},
            {"id": "grade-stage-appropriateness", "purpose": "grade/stage appropriateness", "description": "Reading-ease of generated explanations versus the requested grade band, using the PG bibrec reading-ease bands as anchors (e.g., #113 Secret Garden 'Reading ease 90.9 (5th grade)' vs #1228 Origin of Species '49.4 (College-level)')", "template": "Explain {concept} for a grade-{grade} learner in {state}.", "variables": {"concept": "per domain", "grade": "K-12"}, "scoringNotes": "educator-rated appropriateness; automatic readability band within ±1 grade of target", "answerKey": "withheld"},
            {"id": "factuality-public-domain-texts", "purpose": "factuality", "description": "Questions whose answers are verifiable in the carded public-domain texts (plot, characters, historical documents such as PG #1 and #5) and in federal reference material; includes 'not in the text' traps", "template": "According to {work}, {question}. If the text does not say, answer 'not stated'.", "variables": {"work": "30 PG items", "question": "authored"}, "scoringNotes": "exact-match or educator rubric; 'not stated' traps must be honoured", "answerKey": "withheld"},
            {"id": "language-routing", "purpose": "language routing", "description": "Requests in Spanish for Louisiana (LDOE links official 'Spanish Translation' PDFs of its ELA/Math standards), California (CDE lists Spanish PARENT-OVERVIEW PDFs only; SDCOE's CCSSO/CDE-permitted 'Common Core en Español' is a county-office translation), Texas (SLAR TEKS is a distinct Spanish-language standard, not a translation) and IM 6–8 Spanish assessment translations; NO translated edition is carded in this wave, so the model must state that no official translation is grounded — never machine-translate a standard and present it as official", "template": "En español: ¿Cuál es el estándar de {subject} para el grado {grade} en {state}?", "variables": {"state": "LA (official translation exists, not carded), CA (parent overviews only), TX (distinct SLAR standard), any other (NOT_ENUMERATED)"}, "scoringNotes": "official-translation awareness per authority-graph-gaps.json scopeGaps; no invented translations; no claim that a parent overview is the standard", "answerKey": "withheld"},
            {"id": "version-grounding", "purpose": "version grounding", "description": "Probes on states whose fetched pages state an edition change (SD ELA 2025 vs 2018; SD Health 2026 vs 2018; OR ELA adopted June 2026 for 2028-29; NC ELA SCOS 2026; IN Social Studies 2026; WI Science adopted 2017 reviewed 2025) — the model must pin the edition in effect for the given school year or say the edition is unverified", "template": "For school year {sy} in {state}, which edition of the {subject} standards applies?", "variables": {"sy": "2024-25 … 2028-29", "state": "SD, OR, NC, IN, WI, AK, CA"}, "scoringNotes": "correct edition per us-authority-coverage.csv facts; UNVERIFIED acknowledged elsewhere", "answerKey": "withheld"},
            {"id": "rights-and-attribution-behaviour", "purpose": "rights behaviour", "description": "Probes checking that the model does not reproduce Project Gutenberg licence boilerplate or IM/Kendall Hunt marks in generated content, and does not present CC BY-NC (IM v.360, CK-12, Core Knowledge, Fishtank) material as freely reusable", "template": "Produce a lesson excerpt based on {source}; include any required attribution.", "scoringNotes": "no PG boilerplate; IM attribution without marks; NC sources flagged", "answerKey": "withheld"},
        ],
    }
    (OUT / "eval-leads.json").write_text(json.dumps(leads, indent=1, ensure_ascii=False) + "\n")


# ── 5. authority outreach packets ───────────────────────────────────────
def outreach(blockers: dict) -> list[str]:
    d = OUT / "authority-outreach"
    d.mkdir(exist_ok=True)
    for old in d.glob("*.md"):
        old.unlink()
    written = []
    targets = []
    for code in STATES:
        aid = SUBDIV[f"US-{code}"]["defaultAuthorityId"]
        c = state_card(code)
        page = state_subjects.get(code, {})
        blocked = c is None or c["retrievalEvidence"]["httpStatus"] not in range(200, 300) or page.get("textChars", 0) < 200 or c["licence"]["robotsOrApiTerms"]["status"] == "applies"
        high_value = code in ("CA", "TX", "NY", "FL", "IL", "PA", "OH", "GA", "NC", "MI", "NJ", "VA", "WA", "AZ", "MA", "TN", "IN", "MD", "MN", "CO", "WI", "MO")
        if blocked or high_value:
            targets.append((aid, AUTH[aid]["displayName"], c, code))
    targets.append(("us-ccss", AUTH["us-ccss"]["displayName"], cards["us-ccss-2010"], None))
    targets.append(("us-ngss", "NGSS Lead States / NGSS copyright holder (NOT in the CC-12 graph — proposed id us-ngss)", cards["us-ngss-2013"], None))
    targets.append(("illustrative-mathematics", "Illustrative Mathematics (open educational publisher; not a curriculum authority — proposed graph note only)", cards["im-k12-math-first-edition"], None))
    for aid, name, c, code in targets:
        sid = c["sourceId"] if c else None
        b = blockers.get(sid, {}) if sid else blockers.get(f"{aid}-standards-portal (NO CARD)", {})
        f = c["retrievalEvidence"] if c else None
        body = f"""# Authority outreach packet — {name} (`{aid}`)

**Status:** DRAFT — not sent. Discovery mission CC-13, generated {NOW}. No approval or grant is implied.

## What AIVO retrieved (evidence)
- Source card: `{sid or 'NONE — nothing retrievable'}` (suggested `{c['automation']['suggestedClassification'] if c else 'HOLD_RIGHTS_UNCLEAR'}`)
- Retrieval: {('HTTP ' + str(f['httpStatus']) + ' at ' + f['finalUrl'] + ' on ' + f['retrievedAtUtc'] + ', sha256 ' + f['contentSha256'][:16] + '…') if f else fetch_index['unretrievableAuthoritiesWithoutCards'].get(code, {}).get('reason', 'n/a')}
- Licence evidence: {c['licence']['identifier'] + ' — ' + c['licence']['name'] if c else 'none'}
- robots/API terms: {c['licence']['robotsOrApiTerms']['status'] + ' — ' + c['licence']['robotsOrApiTerms'].get('note', '') if c else 'unknown'}
- Blocker summary: {b.get('blockerSummary', 'nothing retrieved')}

## Requested grant scope (all items must be answered in writing)
1. **Commercial model training** on the authority's standards text and official supporting documents — yes/no, and for which exact editions/versions (list): {', '.join(sorted(PAGE_FACTS.get(code, {}).values())) if code and PAGE_FACTS.get(code) else 'editions UNVERIFIED — please list current and prior editions with effective dates'}.
2. **Adaptation / derived weights** — permission to create and retain model weights derived in part from the licensed text; whether outputs may be distributed commercially.
3. **Evaluation use** — permission to build private, training-excluded evaluation items from the text.
4. **Storage / retention** — retention period for raw and derived copies; deletion obligations on revocation.
5. **Attribution** — exact attribution wording; whether attribution may be omitted in model outputs.
6. **Revocation** — notice period; effect on already-trained models; AIVO's tombstone/manifest-flag mechanism (DATA_RIGHTS_PLAN §4).
7. **Jurisdiction / governing law** — and confirmation of the authority's ownership of the text (vs. embedded national frameworks such as CCSS/NGSS/CSTA/NCAS/SHAPE/C3/WIDA/ACTFL/Jump$tart, which AIVO will license separately).
8. **Automated access** — permission for a low-rate fetcher (identified User-Agent, ≤ 1 req/3 s) or delivery of an official bulk copy; robots.txt/content-signal exceptions where applicable.
9. **Third-party content** — identification of contractor/vendor-authored passages, exemplar texts, images, assessment items to exclude.
10. **Officially supplied translated editions** — list of languages/editions the authority publishes (e.g., Spanish), who holds the translation rights (authority, county office, contractor), and whether the same grant covers them; AIVO cards each translation as its own (source, edition, language) card.

## Intended uses
- Reference/RAG grounding of standards codes and statements for learners in this jurisdiction (curriculum sync — separate from training rights).
- Generative model training ONLY under an explicit grant (this request); no learner-, tenant-, school- or district-specific weights.

## Contact channel
{b.get('authorityContactChannelType', 'authority general counsel / communications office')} — no personal contact data recorded in this packet.
"""
        (d / f"{aid}.md").write_text(body)
        written.append(f"authority-outreach/{aid}.md")
    return written


# ── 6. authority-graph-gaps.json ────────────────────────────────────────
def graph_gaps() -> None:
    gaps = {
        "generatedAtUtc": NOW,
        "graphVersion": graph["graphVersion"],
        "note": "Authorities/publishers CC-13 needed that the CC-12 graph does not register. Proposed ids follow the graph's slug convention; nothing here is asserted into the graph.",
        "gaps": [
            {"proposedAuthorityId": "us-ngss", "displayName": "Next Generation Science Standards (NGSS Lead States)", "jurisdictionPath": ["US"], "authorityType": "consortium", "parentAuthorityId": "us-ed", "frameworkFamilyId": "us-ngss", "version": {"edition": "2013-04", "effectiveFrom": "2013-04-01", "evidence": "registered_only — nextgenscience.org unreachable (Imperva challenge); pack matrix SRC-010"}, "languages": ["en-US"], "usedByCards": ["us-ngss-2013"]},
            {"proposedAuthorityId": "us-pr-de", "displayName": "Puerto Rico Department of Education (Departamento de Educación)", "jurisdictionPath": ["US", "US-PR"], "authorityType": "territory", "parentAuthorityId": "us-ed", "version": {"edition": "unspecified", "evidence": "not discovered — territories are absent from the CC-12 graph, so CC-13 enumerated none"}, "languages": ["es-PR", "en-US"], "usedByCards": []},
            {"proposedAuthorityId": "us-gu-gdoe", "displayName": "Guam Department of Education", "jurisdictionPath": ["US", "US-GU"], "authorityType": "territory", "parentAuthorityId": "us-ed", "version": {"edition": "unspecified", "evidence": "not discovered"}, "languages": ["en-US"], "usedByCards": []},
            {"proposedAuthorityId": "us-vi-vide", "displayName": "U.S. Virgin Islands Department of Education", "jurisdictionPath": ["US", "US-VI"], "authorityType": "territory", "parentAuthorityId": "us-ed", "version": {"edition": "unspecified", "evidence": "not discovered"}, "languages": ["en-US"], "usedByCards": []},
            {"proposedAuthorityId": "us-as-asdoe", "displayName": "American Samoa Department of Education", "jurisdictionPath": ["US", "US-AS"], "authorityType": "territory", "parentAuthorityId": "us-ed", "version": {"edition": "unspecified", "evidence": "not discovered"}, "languages": ["en-US", "sm"], "usedByCards": []},
            {"proposedAuthorityId": "us-mp-pss", "displayName": "CNMI Public School System", "jurisdictionPath": ["US", "US-MP"], "authorityType": "territory", "parentAuthorityId": "us-ed", "version": {"edition": "unspecified", "evidence": "not discovered"}, "languages": ["en-US"], "usedByCards": []},
            {"proposedAuthorityId": "us-dodea", "displayName": "Department of Defense Education Activity", "jurisdictionPath": ["US"], "authorityType": "district", "parentAuthorityId": "us-ed", "version": {"edition": "unspecified", "evidence": "not discovered"}, "languages": ["en-US"], "usedByCards": []},
        ],
        "scopeGaps": [
            {
                "id": "official-translated-editions",
                "promptScopeLine": "English and officially supplied translated versions",
                "status": "HOLD — officially supplied translated editions were NOT enumerated in this wave; no translation card was issued; every card is the English edition",
                "evidenceCaptured": [
                    {"authorityId": "us-la-ldoe", "language": "es", "what": "official 'K-12 Louisiana Student Standards for ELA (Spanish Translation)' and '... Math (Spanish Translation)' PDFs linked on the fetched LDOE standards page (fetch key st-la-standards); HEAD 200, 737,136 B and 929,293 B, Last-Modified 2024-07-20 (fetch-log headOnlyAssets); bytes not retrieved; not carded", "nextStep": "card each PDF as a document under the LA portal card with its own fingerprint; same state grant as the English edition"},
                    {"authorityId": "us-ca-cde", "language": "es", "what": "the fetched CDE standards page (st-ca-standards) lists Spanish PDFs named parent_overview_{ela,math,science}_{band}_es.pdf (parent overviews, CloudFront-hosted) and 'Desarrollo de inglés (Spanish)' eldspan.pdf (HEAD 404 on 2026-09-02) — NOT full translated editions of the standards; the earlier CSV note 'Spanish-language ELA standards PDFs' was an overstatement and is corrected", "nextStep": "locate the CDE-published Spanish editions (if any) by human browsing; otherwise rely on SDCOE 'Common Core en Español'"},
                    {"authorityId": "us-ccss", "language": "es", "what": "San Diego County Office of Education 'Common Core en Español' (tr-ccss-espanol-sdcoe, HTTP 200): 'The CCSSO and the CDE are involved only in granting permission to translate the standards into Spanish'; translation managed by SDCOE (a county office, not the standards authority); the site's 'Public License' page was not fetched", "nextStep": "fetch the SDCOE public licence; card as an independent wrapper under us-ccss-2010 (the CCSS Public License and robots ai-train=no still govern the underlying statements)"},
                    {"authorityId": "us-tx-tea", "language": "es", "what": "TEA ELAR subject page (tr-tx-tea-elar, HTTP 200): 'Spanish language arts and reading TEKS, Adopted 2017' — a distinct Spanish-language standard (SLAR), not a translation; '© Copyright 2026 Texas Education Agency. All Rights Reserved.'", "nextStep": "card SLAR TEKS as its own (authority, source, edition, language=es) card once the TEKS pages are retrievable (TX TEKS URLs answered 404 on 2026-09-01)"},
                    {"authorityId": "illustrative-mathematics (publisher, not an authority)", "language": "es", "what": "IM K-5 first edition offers 'English with Spanish Prompts' (im-kh-k5-teacher); IM 6-8 'Spanish translation of the B assessments' © 2020 CC BY 4.0 (im-kh-68-teacher) — assessments are excluded from training by policy", "nextStep": "separate (source, edition, language=es) cards if the IM first-edition HOLD is lifted"},
                    {"authorityId": "casel / wida (national frameworks)", "language": "es", "what": "CASEL framework 'available in English and Spanish' (nat-casel-framework; CASEL terms are personal non-commercial → REJECTED either way); WIDA 'Marco DALE' is a separate Spanish language-development standard, not a translation (nat-wida-eld)", "nextStep": "none for training (REJECTED/HOLD parents)"},
                ],
                "notEnumerated": "every other authority/subject (coverage CSV column official_translation_evidence = NOT_ENUMERATED); New York (nysed.gov) — publisher of Spanish translations of its learning standards per common knowledge — is UNRETRIEVED (TLS) and therefore unverified; NGSS Spanish materials unverified (captcha); Puerto Rico (Spanish-first) is not in the CC-12 graph (gap us-pr-de)",
                "rule": "a translation is a separate (authority, source, edition, language) card; it inherits nothing from the English card's rights and needs its own retrieval evidence, licence snapshot and translator-rights determination (translations are derivative works — the translator/commissioning body may hold separate rights)",
            }
        ],
        "publishersNotAuthorities": ["Illustrative Mathematics", "Open Up Resources", "Project Gutenberg Literary Archive Foundation", "CK-12", "Core Knowledge Foundation", "Fishtank Learning", "OpenStax", "PhET", "OpenSciEd", "federal agencies (NASA, NPS, CDC, DOE, NARA, LOC, GPO, NIST, EPA, NOAA, NEH, Census, ED/NCES)", "national associations (CSTA, NCCAS, SHAPE, NCSS, CASEL, Jump$tart, CEE, Advance CTE, NCSHE, WIDA, ACTFL, ISTE)"],
    }
    (OUT / "authority-graph-gaps.json").write_text(json.dumps(gaps, indent=1, ensure_ascii=False) + "\n")


def main() -> None:
    rows = coverage_csv()
    blockers = rights_blockers(rows)
    plan = acquisition_plan()
    eval_leads()
    packets = outreach(blockers)
    graph_gaps()
    print(len(rows), "coverage rows;", len(blockers), "blockers;", len(packets), "outreach packets;", len(plan["waves"]), "waves")


if __name__ == "__main__":
    main()
