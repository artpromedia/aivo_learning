#!/usr/bin/env python3
"""CC-13 source-card generator (discovery only).

Every retrieval fact on a card comes from a single-page fetch recorded under
fetch/<key>.meta.json (status, final URL, sha256, bytes, ETag/Last-Modified).
automation.issues / suggestedClassification are computed with the CC-11 Python
twin (aivo_ml.corpus.source_cards) so the CLI's evidence-derived suggestion and
the recorded suggestion never disagree. Nothing here decides anything.
"""
from __future__ import annotations

import html
import json
import re
import sys
from datetime import UTC, datetime
from pathlib import Path

REPO = Path("/home/user/AIVO-LEARNING-ENTERPRISE-READY")
SCR = Path(__file__).resolve().parent
FETCH = SCR / "fetch"
OUT = REPO / "docs/aivo-model-program/evidence/cc-13"
CARDS = OUT / "source-cards"
sys.path.insert(0, str(REPO / "ml/src"))
from aivo_ml.corpus.source_cards import (  # noqa: E402
    card_issues,
    load_card_schema,
    suggest_classification,
    validate_card,
)

SCHEMA = load_card_schema()
NOW = datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
EXTRACTOR = "cc13-discovery-extractor/1"
DISCOVERED_BY = "CC-13"
# Evidence-object URI convention (fix pass 2026-09-02, reviewer P2): the rights-evidence object store is NOT
# provisioned (BLOCKED_REAL_ENV). Cards therefore carry a self-describing 'blocked-real-env://' URI whose path is
# the planned content-addressed location (bucket aivo-rights-evidence, prefix cc-13/{retrieval,licence}/<sha256>).
# Same convention as cc-19/cc-20/cc-21. It is never a stored-object claim: once the store exists the operator
# re-fetches, uploads, compares digests and re-issues the cards with the s3:// URI as a new evidence revision.
EVIDENCE_BUCKET = "blocked-real-env://aivo-rights-evidence/cc-13"
PLANNED_STORE = "s3://aivo-rights-evidence/cc-13"  # planned location once provisioned (operator action)
FIX_PASS_DATE = "2026-09-02"
SNAPSHOT_VERSION = "portal-snapshot-2026-09-01"

fetch_log: dict[str, dict] = {}
cards_written: list[dict] = []


# ── fetch evidence helpers ─────────────────────────────────────────────
def meta(key: str) -> dict:
    m = json.loads((FETCH / f"{key}.meta.json").read_text())
    if not m.get("contentSha256") or m.get("contentLength", 0) == 0:
        raise SystemExit(f"fetch {key} has no bytes; cannot be used as retrieval evidence")
    return m


def text_of(key: str) -> str:
    b = (FETCH / f"{key}.body").read_bytes().decode("utf-8", "replace")
    b = re.sub(r"<script.*?</script>", "", b, flags=re.S)
    b = re.sub(r"<style.*?</style>", "", b, flags=re.S)
    t = re.sub(r"<[^>]+>", " ", b)
    t = html.unescape(t)
    return re.sub(r"\s+", " ", t).strip()


def quote(key: str, pattern: str, before: int = 0, after: int = 380) -> str | None:
    """Verbatim (whitespace-normalised) excerpt of the fetched page around `pattern`, <= 400 chars."""
    try:
        t = text_of(key)
    except FileNotFoundError:
        return None
    m = re.search(pattern, t, flags=re.I)
    if not m:
        return None
    start = max(0, m.start() - before)
    out = t[start : start + after]
    out = re.sub(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", "[e-mail address redacted]", out)
    return out[:400].strip()


def evref(kind: str, sha: str) -> dict:
    return {"uri": f"{EVIDENCE_BUCKET}/{kind}/{sha}", "sha256": sha}


def retrieval(key: str) -> dict:
    m = meta(key)
    if not str(m["finalUrl"]).startswith("https://"):
        raise SystemExit(f"{key}: final URL is not https ({m['finalUrl']})")
    ev = {
        "retrievedAtUtc": m["retrievedAtUtc"],
        "httpStatus": int(m["httpStatus"]),
        "finalUrl": m["finalUrl"],
        "contentSha256": m["contentSha256"],
        "contentLength": int(m["contentLength"]),
        "evidenceObjectRef": evref("retrieval", m["contentSha256"]),
    }
    if m.get("etag"):
        ev["etag"] = m["etag"][:512]
    if m.get("lastModified"):
        ev["lastModified"] = m["lastModified"][:128]
    if m.get("mediaType"):
        ev["mediaType"] = m["mediaType"][:128]
    return ev


def log_fetch(key: str, role: str, operative_quote: str | None, note: str | None = None) -> None:
    m = json.loads((FETCH / f"{key}.meta.json").read_text())
    entry = fetch_log.setdefault(
        key,
        {
            "requestedUrl": m["requestedUrl"],
            "finalUrl": m.get("finalUrl"),
            "httpStatus": m.get("httpStatus"),
            "curlExit": m.get("curlExit"),
            "retrievedAtUtc": m["retrievedAtUtc"],
            "etag": m.get("etag"),
            "lastModified": m.get("lastModified"),
            "contentSha256": m.get("contentSha256"),
            "contentLength": m.get("contentLength"),
            "mediaType": m.get("mediaType"),
            "error": m.get("error"),
            "retrievalOutcome": "RETRIEVED"
            if m.get("contentLength", 0) > 0 and (m.get("httpStatus") or 0) in range(200, 300)
            else "UNRETRIEVED",
            "operativeQuote": None,
            "roles": [],
            "evidence_object_ref": None,
            "evidenceStoreStatus": "BLOCKED_REAL_ENV",
            "cardEvidenceObjectRef": (
                f"{EVIDENCE_BUCKET}/retrieval/{m['contentSha256']}" if m.get("contentSha256") else None
            ),
            "plannedEvidenceObjectRef": (
                f"{PLANNED_STORE}/retrieval/{m['contentSha256']}" if m.get("contentSha256") else None
            ),
            "bytesCommitted": False,
            "notes": [],
        },
    )
    if role not in entry["roles"]:
        entry["roles"].append(role)
    if operative_quote and not entry["operativeQuote"]:
        entry["operativeQuote"] = operative_quote[:400]
    if note and note not in entry["notes"]:
        entry["notes"].append(note)


def robots(key: str | None, status: str, note: str) -> dict:
    out: dict = {"status": status, "note": note[:2000]}
    if key:
        m = json.loads((FETCH / f"{key}.meta.json").read_text())
        out["url"] = m["requestedUrl"]
        if m.get("contentSha256") and m.get("contentLength", 0) > 0:
            out["snapshotSha256"] = m["contentSha256"]
        log_fetch(key, "robots", None)
    return out


def robots_auto(key: str | None, path_hint: str = "/") -> dict:
    """Derive robotsOrApiTerms from a fetched robots.txt (never guesses when unretrieved)."""
    if key is None:
        return robots(None, "unclear", "robots.txt not fetched for this host")
    m = json.loads((FETCH / f"{key}.meta.json").read_text())
    if (m.get("httpStatus") or 0) != 200 or m.get("contentLength", 0) == 0:
        return robots(key, "unclear", f"robots.txt request returned HTTP {m.get('httpStatus')} ({m.get('contentLength',0)} bytes); crawl permissions unverified")
    body = (FETCH / f"{key}.body").read_bytes().decode("utf-8", "replace")
    if "<html" in body.lower()[:400]:
        return robots(key, "unclear", "robots.txt URL answered with an HTML page (bot challenge or redirect); crawl permissions unverified")
    sig = re.search(r"Content-Signal:\s*([^\n]+)", body, flags=re.I)
    if sig and re.search(r"ai-train\s*=\s*no", sig.group(1), flags=re.I):
        return robots(key, "applies", f"robots.txt carries an explicit machine-readable content signal '{sig.group(1).strip()}' (Cloudflare Content Signals; ai-train=no) plus per-agent Disallow: / rules for AI crawlers")
    # site-wide disallow for all agents? (a robots group is 'User-agent: *' exactly, not '*bot')
    blocks = re.split(r"(?im)^user-agent:[ \t]*", body)
    star_blocks = [b for b in blocks if re.match(r"\*\s*$", b.splitlines()[0] if b.splitlines() else "")]
    header = " ".join(l.strip("# ").strip() for l in body.splitlines()[:6] if l.strip().startswith("#"))[:160]
    wide = [b for b in star_blocks if re.search(r"(?im)^disallow:\s*/\s*$", b)]
    allow_all = [b for b in star_blocks if re.search(r"(?im)^allow:\s*/\s*$", b)]
    if wide and allow_all:
        return robots(key, "unclear", f"robots.txt declares several 'User-agent: *' groups, one allowing '/' and one disallowing '/' — conflicting; operator intent must be confirmed before any crawl ({header})")
    if wide:
        return robots(key, "applies", f"robots.txt disallows the whole site for 'User-agent: *' ({header or 'no header comment'})")
    ai_agents = re.findall(r"(?im)^user-agent:\s*(GPTBot|ClaudeBot|CCBot|anthropic-ai|Google-Extended|Bytespider|Applebot-Extended|meta-externalagent)\s*$", body)
    if ai_agents:
        return robots(key, "unclear", f"robots.txt names AI crawlers ({', '.join(sorted(set(ai_agents)))}) with their own rules; the operator's intent for model-training retrieval must be reviewed before any crawl")
    return robots(key, "does_not_apply", f"robots.txt fetched; no site-wide Disallow for '*' and no content signal restricting AI use; standard path {path_hint} not disallowed")


# ── licence helpers ────────────────────────────────────────────────────
def licence(
    identifier: str,
    snapshot_key: str,
    url: str,
    name: str,
    *,
    commercial: str,
    training: str,
    redistribution: str,
    attribution: str,
    share_alike: str,
    no_derivatives: str,
    trademark: str,
    robots_terms: dict,
    effective_from: str | None = None,
    attribution_text: str | None = None,
    agreement_reference: str | None = None,
) -> dict:
    m = meta(snapshot_key)
    lic: dict = {
        "identifier": identifier,
        "name": name[:255],
        "url": url,
        "snapshot": {
            "sha256": m["contentSha256"],
            "retrievedAtUtc": m["retrievedAtUtc"],
            "evidenceObjectRef": evref("licence", m["contentSha256"]),
        },
        "commercialUse": commercial,
        "modelTraining": training,
        "redistribution": redistribution,
        "attribution": attribution,
        "shareAlike": share_alike,
        "noDerivatives": no_derivatives,
        "trademarkRestrictions": trademark,
        "robotsOrApiTerms": robots_terms,
    }
    if effective_from:
        lic["termsEffectiveFrom"] = effective_from
    if attribution_text:
        lic["attributionText"] = attribution_text[:2000]
    if agreement_reference:
        lic["agreementReference"] = agreement_reference
    log_fetch(snapshot_key, "licence-snapshot", None)
    return lic


CC_LEGALCODE = {
    "CC-BY-4.0": ("lic-cc-by-4.0", "https://creativecommons.org/licenses/by/4.0/legalcode", "Creative Commons Attribution 4.0 International"),
    "CC-BY-3.0-US": ("lic-cc-by-3.0-us", "https://creativecommons.org/licenses/by/3.0/us/legalcode", "Creative Commons Attribution 3.0 United States"),
    "CC-BY-NC-4.0": ("lic-cc-by-nc-4.0", "https://creativecommons.org/licenses/by-nc/4.0/legalcode", "Creative Commons Attribution-NonCommercial 4.0 International"),
    "CC-BY-NC-SA-4.0": ("lic-cc-by-nc-sa-4.0", "https://creativecommons.org/licenses/by-nc-sa/4.0/legalcode", "Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International"),
    "CC-BY-SA-4.0": ("lic-cc-by-sa-4.0", "https://creativecommons.org/licenses/by-sa/4.0/legalcode", "Creative Commons Attribution-ShareAlike 4.0 International"),
    "CC0-1.0": ("lic-cc0-1.0", "https://creativecommons.org/publicdomain/zero/1.0/legalcode", "CC0 1.0 Universal Public Domain Dedication"),
}


def cc_licence(identifier: str, *, name_suffix: str, trademark: str, robots_terms: dict, effective_from: str | None, training: str, attribution_text: str | None = None) -> dict:
    key, url, base = CC_LEGALCODE[identifier]
    nc = "-NC" in identifier
    sa = "-SA" in identifier
    return licence(
        identifier,
        key,
        url,
        f"{base} — {name_suffix}",
        commercial="prohibited" if nc else "permitted",
        training="prohibited" if nc else training,
        redistribution="permitted",
        attribution="not_required" if identifier == "CC0-1.0" else "required",
        share_alike="applies" if sa else "does_not_apply",
        no_derivatives="does_not_apply",
        trademark=trademark,
        robots_terms=robots_terms,
        effective_from=effective_from,
        attribution_text=attribution_text,
    )


# ── card builder ───────────────────────────────────────────────────────
def build(
    *,
    source_id: str,
    version: str,
    level: str,
    title: str,
    authority_name: str,
    authority_kind: str,
    rights_owner: str,
    jurisdiction: list[str],
    language: str,
    source_url: str,
    retrieval_key: str,
    lic: dict,
    third_party: list[dict],
    asset_url: str | None = None,
    parent: tuple[str, str] | None = None,
    additional_languages: list[str] | None = None,
    child_data: str = "none",
    personal_data: str = "none",
    privacy_note: str | None = None,
    retrieval_role: str = "retrieval",
    retrieval_quote: str | None = None,
    log_note: str | None = None,
) -> dict:
    card: dict = {
        "cardContractVersion": "1.0.0",
        "sourceId": source_id,
        "version": version,
        "level": level,
        "title": title[:500],
        "authority": {"name": authority_name[:255], "kind": authority_kind},
        "rightsOwner": rights_owner[:255],
        "jurisdictionPath": jurisdiction,
        "language": language,
        "sourceUrl": source_url,
        "retrievalEvidence": retrieval(retrieval_key),
        "licence": lic,
        "privacy": {"childData": child_data, "personalData": personal_data},
        "thirdPartyExclusions": third_party,
        "automation": {
            "extractor": EXTRACTOR,
            "extractedAtUtc": NOW,
            "discoveredBy": DISCOVERED_BY,
            "suggestedClassification": "HOLD_RIGHTS_UNCLEAR",
            "issues": [],
        },
        "review": {},
        "decisions": [],
    }
    if additional_languages:
        card["additionalLanguages"] = additional_languages
    if asset_url:
        card["assetUrl"] = asset_url
    if parent:
        card["parentSourceId"], card["parentVersion"] = parent
    if privacy_note:
        card["privacy"]["note"] = privacy_note[:2000]
    card["automation"]["issues"] = card_issues(card, NOW)
    card["automation"]["suggestedClassification"] = suggest_classification(card, NOW)
    problems = validate_card(card, SCHEMA)
    if problems:
        raise SystemExit(f"{source_id}: {problems}")
    log_fetch(retrieval_key, f"{retrieval_role}:{source_id}", retrieval_quote, log_note)
    path = CARDS / f"{source_id}.json"
    path.write_text(json.dumps(card, indent=2, ensure_ascii=False) + "\n")
    cards_written.append({"sourceId": source_id, "version": version, "level": level, "suggestedClassification": card["automation"]["suggestedClassification"], "issues": card["automation"]["issues"], "file": f"source-cards/{source_id}.json"})
    return card


def rne(snapshot_key: str, url: str, notice: str, robots_terms: dict) -> dict:
    """rights-not-established: the page carries no licence, only (at most) a copyright footer."""
    return licence(
        "rights-not-established",
        snapshot_key,
        url,
        notice,
        commercial="unclear",
        training="unclear",
        redistribution="unclear",
        attribution="unclear",
        share_alike="unclear",
        no_derivatives="unclear",
        trademark="unclear",
        robots_terms=robots_terms,
    )


def page_url(key: str) -> str:
    return json.loads((FETCH / f"{key}.meta.json").read_text())["finalUrl"]


def req_url(key: str) -> str:
    return json.loads((FETCH / f"{key}.meta.json").read_text())["requestedUrl"]


def http_of(key: str) -> int:
    return int(json.loads((FETCH / f"{key}.meta.json").read_text())["httpStatus"] or 0)


# ═══════════════════════════════════════════════════════════════════════
# 1. Common Core State Standards
# ═══════════════════════════════════════════════════════════════════════
def ccss_cards() -> None:
    ccss_tp = [
        {"description": "Appendix B text exemplars and sample performance tasks reproduce copyrighted third-party literary and informational excerpts (publisher permissions granted to NGA/CCSSO only)", "scope": "ELA Appendix B; ELA Appendix C student samples", "status": "excluded"},
        {"description": "'Common Core State Standards' and the CCSS logo are marks of the copyright holders; purpose-limited public licence terms (unretrieved) and the commercial-use licence programme require legal review before any reuse of the marks", "scope": "marks/logos", "status": "excluded"},
        {"description": "Public-licence text could not be retrieved (thecorestandards.org/public-license/ HTTP 403 Cloudflare challenge; corestandards.org/public-license/ HTTP 404); any purpose limitation or example-excluding clause is unverified", "scope": "whole collection", "status": "unresolved"},
    ]
    rb = robots_auto("ccss-robots")  # thecorestandards.org: Content-Signal ai-train=no
    # Fix pass 2026-09-02 (reviewer P2): no licence text was ever seen, so the identifier is
    # 'rights-not-established' (as for NGSS) and the snapshot is the retrieved corestandards.org landing
    # page (its footer is the only rights statement retrieved). The Cloudflare challenge-response digest
    # stays in the fetch log (key ccss-public-license-ua) and is no longer presented as a licence snapshot.
    ccss_lic_name = (
        "CCSS Public License TEXT UNRETRIEVED (thecorestandards.org HTTP 403 challenge; corestandards.org/public-license/ 404) "
        "— snapshot = corestandards.org landing page, sole rights statement '© 2026 Common Core State Standards Initiative'"
    )
    assert len(ccss_lic_name) <= 255, len(ccss_lic_name)
    lic = licence(
        "rights-not-established",
        "ccss-corestandards-home",
        "https://corestandards.org/",
        ccss_lic_name,
        commercial="unclear",
        training="unclear",
        redistribution="unclear",
        attribution="unclear",
        share_alike="unclear",
        no_derivatives="unclear",
        trademark="unclear",
        robots_terms=rb,
    )
    build(
        source_id="us-ccss-2010",
        version="2010-06-02",
        level="collection",
        title="Common Core State Standards for ELA/Literacy and Mathematics (2010 edition) — official site corestandards.org / thecorestandards.org; Public License text UNRETRIEVED (rights not established; terms effective date unknown)",
        authority_name="National Governors Association Center for Best Practices and Council of Chief State School Officers (Common Core State Standards Initiative)",
        authority_kind="standards_consortium",
        rights_owner="National Governors Association Center for Best Practices and Council of Chief State School Officers (© 2010, per vendored descriptor us-ccss-csp)",
        jurisdiction=["US"],
        language="en-US",
        source_url="https://corestandards.org/",
        retrieval_key="ccss-corestandards-home",
        lic=lic,
        third_party=ccss_tp,
        retrieval_quote=quote("ccss-corestandards-home", r"English Language Arts Standards"),
        log_note="corestandards.org home page (WordPress, '© 2026 Common Core State Standards Initiative') links four PDF editions uploaded 2023-09-21; thecorestandards.org (named by CT SDE as the 'NEW NATIONAL COMMON CORE STANDARDS WEBSITE') answers HTTP 403 (Cloudflare challenge) to every page and its robots.txt declares Content-Signal ai-train=no",
    )
    log_fetch("ccss-public-license-ua", "licence-page-attempt", quote("ccss-public-license-ua", r"Just a moment"), "HTTP 403 Cloudflare 'Just a moment...' challenge (cf-mitigated: challenge); licence text not retrieved")
    log_fetch("ccss-public-license", "licence-page-attempt", None, "first attempt, HTTP 403")
    log_fetch("ccss-terms-of-use-ua", "terms-page-attempt", None, "HTTP 403 Cloudflare challenge")
    log_fetch("ccss-corestandards-license", "licence-page-attempt", None, "HTTP 404 on corestandards.org")
    log_fetch("ccss-corestandards-terms", "terms-page-attempt", None, "HTTP 404 on corestandards.org")
    log_fetch("ccss-ccsso-hub", "landing-attempt", None, "learning.ccsso.org page HTTP 404")
    # ELA ADA-compliant PDF — one document-level retrieval (2.69 MB, single file, bytes not committed)
    build(
        source_id="us-ccss-2010-ela-ada-pdf",
        version="2010-06-02",
        level="document",
        parent=("us-ccss-2010", "2010-06-02"),
        title="Common Core State Standards for English Language Arts & Literacy — ADA-compliant PDF edition served by corestandards.org (upload dated 2023-09-21; standards text 2010)",
        authority_name="National Governors Association Center for Best Practices and Council of Chief State School Officers (Common Core State Standards Initiative)",
        authority_kind="standards_consortium",
        rights_owner="National Governors Association Center for Best Practices and Council of Chief State School Officers",
        jurisdiction=["US"],
        language="en-US",
        source_url="https://corestandards.org/",
        asset_url="https://corestandards.org/wp-content/uploads/2023/09/ADA-Compliant-ELA-Standards.pdf",
        retrieval_key="ccss-ada-ela-check",
        lic=lic,
        third_party=ccss_tp,
        log_note="single-document retrieval (application/pdf, 2,691,685 bytes, ETag \"291265-605e19bf9e92a\", Last-Modified 2023-09-21); text streams are font-embedded so no verbatim copyright notice could be extracted offline; the Math PDF and the two non-ADA PDFs were HEAD-checked only (see fetch-log)",
    )
    # Common Standards Project wrapper (the repository's vendored sync source)
    build(
        source_id="us-ccss-csp-api-2010",
        version="2010-06-02",
        level="collection",
        title="Common Standards Project API mirror of the CCSS (api.commonstandardsproject.com standard_sets, jurisdiction 'Common Core State Standards') — wrapper claims CC BY 3.0 US with rightsHolder 'D2L Corporation'; the underlying statements are NGA/CCSSO's",
        authority_name="Common Standards Project (D2L Corporation) — API wrapper, not the standards authority",
        authority_kind="commercial_publisher",
        rights_owner="Statement text: NGA Center / CCSSO (© 2010); API packaging/metadata: D2L Corporation per the vendored standard_sets license block",
        jurisdiction=["US"],
        language="en-US",
        source_url="https://commonstandardsproject.com/",
        retrieval_key="ccss-csp-api-terms",
        lic=cc_licence(
            "CC-BY-3.0-US",
            name_suffix="claimed by the API wrapper only (packages/content-pack/data/sources/ccss/*.json data.license: title 'CC BY 3.0 US', rightsHolder 'D2L Corporation'); cannot widen the CCSS Public License on the statements",
            trademark="unclear",
            robots_terms=robots("ccss-csp-api-robots", "unclear", "api.commonstandardsproject.com/robots.txt answered HTTP 404 (13 bytes); the API's terms of service were not located on the JavaScript-rendered landing page"),
            effective_from="2010-06-02",
            training="unclear",
        ),
        third_party=[
            {"description": "Every standard statement is © 2010 NGA Center/CCSSO under the CCSS Public License (card us-ccss-2010); a CC BY 3.0 US claim by the API operator cannot relicense it — item licence prevails", "scope": "all standard statements", "licenceIdentifier": "custom-terms", "status": "unresolved"},
        ],
        log_note="commonstandardsproject.com landing page is a JavaScript shell (77 characters of text); the CC BY 3.0 US claim is recorded from the vendored API payloads in the repository, not from a retrieved terms page",
    )


# ═══════════════════════════════════════════════════════════════════════
# 2. NGSS — every nextgenscience.org request answered an Imperva captcha (HTTP 202)
# ═══════════════════════════════════════════════════════════════════════
def ngss_cards() -> None:
    lic = licence(
        "rights-not-established",
        "ngss-terms-of-use-ua",
        "https://www.nextgenscience.org/terms-use",
        "NGSS terms of use / copyright & trademark pages UNRETRIEVED — every request to nextgenscience.org (www and bare host, HTML pages, robots.txt and a PDF) answered an Imperva 'sgcaptcha' challenge page (HTTP 202, <210 bytes)",
        commercial="unclear",
        training="unclear",
        redistribution="unclear",
        attribution="unclear",
        share_alike="unclear",
        no_derivatives="unclear",
        trademark="unclear",
        robots_terms=robots("ngss-robots-ua", "unclear", "robots.txt request answered the same captcha page (HTTP 202, 179 bytes); crawl permissions unverified"),
    )
    build(
        source_id="us-ngss-2013",
        version="2013-04",
        level="collection",
        title="Next Generation Science Standards (April 2013 release) — nextgenscience.org UNRETRIEVED (bot challenge); copyright/trademark terms unverified",
        authority_name="NGSS Lead States (standards) — site operated for the NGSS consortium; copyright historically held by Achieve, Inc. (UNVERIFIED at fetch)",
        authority_kind="standards_consortium",
        rights_owner="UNVERIFIED — recorded in the pack matrix as 'NGSS Lead States / Achieve'; no page retrieved",
        jurisdiction=["US"],
        language="en-US",
        source_url="https://www.nextgenscience.org/",
        retrieval_key="ngss-home-ua",
        lic=lic,
        third_party=[
            {"description": "State-specific NGSS adaptations, NSTA-hosted copies (ngss.nsta.org, HTTP 403) and any appendices are separately owned; nothing verified", "scope": "whole collection", "status": "unresolved"},
        ],
        retrieval_quote=quote("ngss-home-ua", r"refresh"),
        log_note="HTTP 202 + meta-refresh to /.well-known/sgcaptcha/ (Imperva) on every attempt: /, /terms-use, /trademark-and-copyright, /search-standards, /robots.txt, /sites/default/files/AllDCI.pdf; also with a browser-like User-Agent",
    )
    for k, n in [("ngss-terms-of-use-ua", "terms page attempt"), ("ngss-trademark-copyright-ua", "trademark/copyright page attempt"), ("ngss-alldci-pdf", "PDF attempt"), ("ngss-nowww", "bare-host attempt"), ("ngss-nsta-hub", "NSTA NGSS hub attempt (HTTP 403)")]:
        log_fetch(k, "landing-attempt", None, n)


# ═══════════════════════════════════════════════════════════════════════
# 3. State education agencies (50 states + DC) — one portal card each
# ═══════════════════════════════════════════════════════════════════════
STATES: list[dict] = [
    # code, authority_id, name, page_key, robots_key, footer regex, notes, extras
    dict(code="AL", aid="us-al-alsde", name="Alabama State Department of Education", page="st-al-standards", rob="st-al-robots", notice=r"Copyright ©\s*\. All Rights Reserved", note="alabamaachieves.org/academic-standards/ redirected to the Academic Standards FAQ knowledge-base page (2,185,025 bytes); 'Terms of Use' linked but not fetched"),
    dict(code="AK", aid="us-ak-deed", name="Alaska Department of Education & Early Development", page="st-ak-standards", rob="st-ak-robots", notice=r"Copyright © State of Alaska", note="page lists editions: ELA (2012), Mathematics (2012), Science Standards of Alaska (2019), Social Studies (2024), Computer Science (2019), Digital Literacy (2019), Arts (2015), Cultural Standards (1998), WIDA ELD (2020)"),
    dict(code="AZ", aid="us-az-ade", name="Arizona Department of Education", page="st-az-standards", rob="st-az-robots", notice=None, note="azed.gov answered HTTP 403 (Cloudflare challenge) for the standards page and robots.txt"),
    dict(code="CA", aid="us-ca-cde", name="California Department of Education", page="st-ca-standards", rob="st-ca-robots", notice=None, terms_key="st-ca-conditions", langs=["es"], note="cde.ca.gov/be/st/ss/ lists: CCSS for ELA adopted August 2010 (modified March 2013 publication version); CCSS for Mathematics adopted August 2010 and modified January 2013 (April 2014 electronic version); California NGSS; PE Model Content Standards adopted Jan 2005; Spanish-language PDFs of the ELA standards are published by CDE; the Conditions of Use page (retrieved) covers privacy/disclaimers only and states no reuse licence"),
    dict(code="CO", aid="us-co-cde", name="Colorado Department of Education", page="st-co-standards", rob=None, notice=None, note="redirected to ed.cde.state.co.us (robots.txt fetched for www.cde.state.co.us only); page states the State Board adopted the CCSS in August 2010 and CDE released the Colorado Academic Standards for Mathematics and Reading, Writing and Communicating in December 2010 incorporating the entire CCSS"),
    dict(code="CT", aid="us-ct-csde", name="Connecticut State Department of Education", page="st-ct-standards", rob="st-ct-robots", notice=r"© 2016 CT\.gov", note="page: 'The Connecticut Core Standards, adopted by the State Board of Education in 2010' (CCSS ELA/Math) and points to thecorestandards.org as the new national CCSS website; portal.ct.gov/policies (retrieved) is a privacy notice with no reuse licence"),
    dict(code="DE", aid="us-de-ddoe", name="Delaware Department of Education", page="st-de-standards", rob="st-de-robots", notice=None, note="education.delaware.gov answered HTTP 403 (Cloudflare challenge) for the standards page and the home page"),
    dict(code="DC", aid="us-dc-osse", name="DC Office of the State Superintendent of Education", page="st-dc-standards", rob="st-dc-robots", notice=None, dc=True, note="osse.dc.gov standards pages answered HTTP 404 (two URLs); dc.gov terms (retrieved) state that, except third-party or otherwise-noted content, 'content on this site is licensed under a Creative Commons Attribution 3.0 License' — whether that covers osse.dc.gov standards documents is unverified"),
    dict(code="FL", aid="us-fl-fdoe", name="Florida Department of Education", page="st-fl-standards", rob="st-fl-robots", notice=None, note="fldoe.org answered HTTP 403 (Akamai) for /academics/standards/ and robots.txt; B.E.S.T. standards are published through CPALMS (Florida State University; separate card us-fl-cpalms-portal)"),
    dict(code="GA", aid="us-ga-gadoe", name="Georgia Department of Education", page="st-ga-standards", rob=None, notice=None, note="georgiastandards.org now redirects to gadoe.org/georgiastandards-sunset/ (client-rendered page, 58 characters of text) — GeorgiaStandards.org has been retired; gadoe.org home is also a client-rendered shell"),
    dict(code="HI", aid="us-hi-hidoe", name="Hawaii State Department of Education", page="st-hi-home", rob="st-hi-robots", notice=r"© Hawaiʻi State Department of Education", note="standards page HTTP 404; standardstoolkit.k12.hi.us unreachable through the proxy (CONNECT 502); authority home page retrieved instead"),
    dict(code="ID", aid="us-id-sde", name="Idaho State Department of Education", page="st-id-standards", rob="st-id-robots", notice=None, note="redirected to /about-us/departments/content-and-curriculum/idaho-content-standards/; lists ELA/Literacy, Mathematics, Science, Social Studies, Computer Science (K-8 computational thinking; 9-12 CS), Health, PE, World Languages; cites IDAPA 08.02.03.102; editions not dated on the page"),
    dict(code="IL", aid="us-il-isbe", name="Illinois State Board of Education", page="st-il-standards", rob="st-il-robots", notice=None, note="isbe.net Learning-Standards page (SharePoint); references the Revised IL Learning Standards for Social Science (2022 rollout); no copyright/licence statement found"),
    dict(code="IN", aid="us-in-idoe", name="Indiana Department of Education", page="st-in-standards", rob="st-in-robots", notice=r"Copyright © 2026 State of Indiana - All rights reserved", terms_key="st-in-policies", note="page lists Indiana Academic Standards editions: Mathematics (2023), Science & K-8 Computer Science (2023), Social Studies (2026), Personal Finance (2023), Fine Arts (2023), Health and Wellness (2023), Early Learning (2023); IN.gov policies page (retrieved) states 'Copyright © 2026 State of Indiana - All rights reserved.'"),
    dict(code="IA", aid="us-ia-doe", name="Iowa Department of Education", page="st-ia-standards", rob="st-ia-robots", notice=r"© 2026 State of Iowa", note="Iowa Core standards page; policies linked, not fetched"),
    dict(code="KY", aid="us-ky-kde", name="Kentucky Department of Education", page="st-ky-standards", rob="st-ky-robots", notice=r"© Copyright \| All Rights Reserved \| Kentucky Department of Education", note="kystandards.org (KDE standards site)"),
    dict(code="LA", aid="us-la-ldoe", name="Louisiana Department of Education", page="st-la-standards", rob="st-la-robots", notice=None, note="redirected to doe.louisiana.gov/school-system-leaders/academic-strategy/louisiana-student-standards; robots.txt HTTP 404"),
    dict(code="ME", aid="us-me-doe", name="Maine Department of Education", page="st-me-learning", rob="st-me-robots", notice=r"Copyright © 2026 All rights reserved\. Maine\.gov Site Policies", note="/doe/learning/content HTTP 404; /doe/learning retrieved"),
    dict(code="MD", aid="us-md-msde", name="Maryland State Department of Education", page="st-md-home", rob="st-md-robots", notice=r"© 2026 Maryland State Department of Education", note="DCAA standards pages HTTP 404 (two URLs); MSDE home retrieved; Terms of Use linked, not fetched"),
    dict(code="MA", aid="us-ma-dese", name="Massachusetts Department of Elementary and Secondary Education", page="st-ma-standards", rob="st-ma-robots", notice=None, note="doe.mass.edu/frameworks/current.html retrieved; /legal.html and /legal/ HTTP 404; no copyright/licence statement found on the frameworks page"),
    dict(code="MI", aid="us-mi-mde", name="Michigan Department of Education", page="st-mi-standards", rob="st-mi-robots", notice=None, note="michigan.gov answered HTTP 403 for the standards page, the policies page and robots.txt"),
    dict(code="MN", aid="us-mn-mde", name="Minnesota Department of Education", page="st-mn-standards", rob="st-mn-robots", notice=None, note="education.mn.gov answered HTTP 200 with a Radware bot-challenge loader page (108 characters of text) — standards page effectively UNRETRIEVED"),
    dict(code="MS", aid="us-ms-mde", name="Mississippi Department of Education", page="st-ms-home", rob="st-ms-robots", notice=r"Copyright 2026", note="CCR standards page redirected to http://mdek12.org (HTTP 502); MDE home retrieved; robots.txt HTTP 404"),
    dict(code="MO", aid="us-mo-dese", name="Missouri Department of Elementary and Secondary Education", page="st-mo-standards", rob="st-mo-robots", notice=None, note="page: Show-Me Standards adopted January 1996; Missouri Learning Standards grade-level expectations; Computer Science standards approved by the State Board on May 14, 2019; Personal Finance crosswalk 2016/2017"),
    dict(code="MT", aid="us-mt-opi", name="Montana Office of Public Instruction", page="st-mt-standards", rob="st-mt-robots", notice=None, note="K-12 Content Standards page; financial-literacy graduation requirement (press release January 2023)"),
    dict(code="NE", aid="us-ne-nde", name="Nebraska Department of Education", page="st-ne-standards", rob="st-ne-robots", notice=None, note="page cites Nebraska Revised Statute 79-760.01 (reading, writing, mathematics, science, social studies mandated); CTE standards on a five-year revision cycle"),
    dict(code="NV", aid="us-nv-nde", name="Nevada Department of Education", page="st-nv-standards", rob=None, notice=r"©2023 State of Nevada All Rights Reserved", note="robots.txt request redirected to the standards page itself (HTML), so crawl permissions are unverified"),
    dict(code="NH", aid="us-nh-doe", name="New Hampshire Department of Education", page="st-nh-standards", rob="st-nh-robots", notice=None, note="education.nh.gov answered HTTP 403 for the standards page and robots.txt"),
    dict(code="NJ", aid="us-nj-njdoe", name="New Jersey Department of Education", page="st-nj-standards", rob="st-nj-robots", notice=r"Copyright © State of New Jersey, 1996-", note="nj.gov/education/standards/ retrieved; nj.gov/nj/legal.html is a script-driven redirect stub"),
    dict(code="NM", aid="us-nm-ped", name="New Mexico Public Education Department", page="st-nm-standards-2", rob=None, notice=None, note="webnew.ped.state.nm.us failed TLS verification through the proxy; web.ped.nm.gov answered HTTP 202 with a bot-challenge page (236 bytes) — content standards page effectively UNRETRIEVED"),
    dict(code="NC", aid="us-nc-ncdpi", name="North Carolina Department of Public Instruction", page="st-nc-standards", rob="st-nc-robots", notice=None, note="redirected to the Office of Teaching and Learning page; states the adopted 2026 ELA Standard Course of Study K-12; 'Disclaimer & Terms of Use' linked, not fetched"),
    dict(code="ND", aid="us-nd-dpi", name="North Dakota Department of Public Instruction", page="st-nd-standards-2", rob="st-nd-robots", notice=None, note="both content-standards URLs answered HTTP 404 (nd.gov 404 page still lists subject areas)"),
    dict(code="OH", aid="us-oh-ode", name="Ohio Department of Education and Workforce", page="st-oh-standards", rob="st-oh-robots", notice=None, note="Learning Standards page retrieved; robots.txt HTTP 404"),
    dict(code="OK", aid="us-ok-osde", name="Oklahoma State Department of Education", page="st-ok-standards", rob=None, notice=r"Copyright © State of Oklahoma", note="sde.ok.gov/oklahoma-academic-standards redirected to the generic oklahoma.gov/education.html; the standards service page answered HTTP 404"),
    dict(code="OR", aid="us-or-ode", name="Oregon Department of Education", page="st-or-standards", rob="st-or-robots", notice=None, note="page: State Board adopted the K-12 English Language Arts and Literacy Standards in June 2026, to be implemented in the 2028-29 school year; Oregon is monitoring updates to the National Arts Standards"),
    dict(code="PA", aid="us-pa-pde", name="Pennsylvania Department of Education", page="st-pa-standards", rob="st-pa-robots", notice=r"Copyright © 2026 Commonwealth of Pennsylvania", note="pdesas.org Standards Aligned System standards viewer retrieved; pa.gov curriculum page also retrieved ('Copyright © 2026 Commonwealth of Pennsylvania. All rights reserved.'); pdesas robots.txt HTTP 404 (0 bytes)"),
    dict(code="RI", aid="us-ri-ride", name="Rhode Island Department of Education", page="st-ri-home", rob="st-ri-robots", notice=r"© 2026 RI\.gov", note="standards page HTTP 404; instruction-assessment landing retrieved"),
    dict(code="SC", aid="us-sc-scde", name="South Carolina Department of Education", page="st-sc-standards", rob="st-sc-robots", notice=r"© 2026 South Carolina Department of Education All other trademarks are the property of their respective holders", note="ed.sc.gov/instruction/standards/ retrieved"),
    dict(code="SD", aid="us-sd-doe", name="South Dakota Department of Education", page="st-sd-standards", rob="st-sd-robots", notice=r"© 2026 South Dakota Department of Education", note="page lists adoption years: Computer Science (2025), Educational Technology (2021), ELA (2025; prior 2018), Fine Arts (2022), Health (2026; prior 2018), Mathematics (2026), Oceti Sakowin Essential Understandings (2025; prior 2018), Personal Finance"),
    dict(code="TN", aid="us-tn-tdoe", name="Tennessee Department of Education", page="st-tn-standards-2", rob="st-tn-robots", notice=None, note="best-for-all/academic-standards.html HTTP 404; districts/academic-standards.html retrieved"),
    dict(code="TX", aid="us-tx-tea", name="Texas Education Agency", page="st-tx-teks", rob="st-tx-robots", notice=None, note="tea.texas.gov answered HTTP 404 for every TEKS and site-policy URL tried (5 URLs); TEKS are codified in 19 Texas Administrative Code (Part II) — the codified text's reuse terms were not retrieved"),
    dict(code="UT", aid="us-ut-usbe", name="Utah State Board of Education", page="st-ut-curr", rob="st-ut-robots", notice=r"© 2016-2026 Utah State Board of Education", note="/curr/core HTTP 404 (two hosts); /curr/ retrieved"),
    dict(code="VT", aid="us-vt-aoe", name="Vermont Agency of Education", page="st-vt-standards", rob="st-vt-robots", notice=r"Copyright © 2026 State of Vermont All rights reserved", note="page lists Vermont's adopted frameworks: CCSS Math, CCSS ELA, NGSS, ISTE Standards, C3 Framework, Jump$tart National Standards for Personal Finance Education, ACTFL (world languages)"),
    dict(code="VA", aid="us-va-vdoe", name="Virginia Department of Education", page="st-va-standards", rob="st-va-robots", notice=None, note="doe.virginia.gov answered HTTP 403 for the standards page, the terms-of-use page and robots.txt"),
    dict(code="WA", aid="us-wa-ospi", name="Washington Office of Superintendent of Public Instruction", page="st-wa-standards", rob="st-wa-robots", notice=None, note="ospi.k12.wa.us learning-standards page retrieved (447,233 bytes); no Creative Commons or copyright statement found in the page text"),
    dict(code="WV", aid="us-wv-wvde", name="West Virginia Department of Education", page="st-wv-standards", rob="st-wv-robots", notice=r"© 2026 Copyright West Virginia Department of Education", note="wvde.us/academics retrieved; Terms of Use linked, not fetched"),
    dict(code="WI", aid="us-wi-dpi", name="Wisconsin Department of Public Instruction", page="st-wi-standards", rob="st-wi-robots", notice=None, note="page lists standards editions: Science (Adopted 2017, Reviewed 2025), Social Studies (Adopted 2018, Reviewed 2025), Computer Science (2025), Art & Design (2019), Business & IT (2024), Agriculture/Food/Natural Resources (2024), Family & Consumer Sciences (2024), Health Education (2026)"),
    dict(code="WY", aid="us-wy-wde", name="Wyoming Department of Education", page="st-wy-standards", rob="st-wy-robots", notice=r"© Wyoming Department of Education\. All rights reserved", note="standards URLs redirected to edu.wyoming.gov home (655,099 bytes)"),
]
UNRETRIEVABLE_STATES = {
    "AR": ("us-ar-dese", "Arkansas Department of Education", "dese.ade.arkansas.gov — TLS verification failed through the egress proxy (curl 60: unable to get local issuer certificate) on two attempts; no bytes"),
    "KS": ("us-ks-ksde", "Kansas State Department of Education", "ksde.gov — TLS verification failed through the egress proxy (curl 60) on two attempts; no bytes"),
    "NY": ("us-ny-nysed", "New York State Education Department", "nysed.gov — TLS verification failed through the egress proxy (curl 60) on four attempts (home, two standards URLs, terms); engageny.org certificate expired; no bytes"),
}


def state_cards() -> None:
    for s in STATES:
        page, rob = s["page"], s.get("rob")
        purl = page_url(page)
        status = http_of(page)
        rb = robots_auto(rob)
        if s.get("dc"):
            lic = licence(
                "CC-BY-3.0",
                "st-dc-terms",
                "https://dc.gov/page/terms-and-conditions-use",
                "DC.gov Terms and Conditions of Use — 'Except for third party content that is copyright protected or for content otherwise noted, content on this site is licensed under a Creative Commons Attribution 3.0 License'; applicability to osse.dc.gov standards documents unverified",
                commercial="permitted",
                training="unclear",
                redistribution="permitted",
                attribution="required",
                share_alike="does_not_apply",
                no_derivatives="does_not_apply",
                trademark="unclear",
                robots_terms=rb,
                attribution_text="Content licensed by the Government of the District of Columbia under CC BY 3.0 (dc.gov Terms and Conditions of Use); item-level applicability to OSSE standards documents to be confirmed",
            )
            log_fetch("st-dc-terms", "terms-page", quote("st-dc-terms", r"This does not apply to District or state produced material"))
        elif s.get("notice"):
            q = quote(page, s["notice"], before=0, after=200)
            if q is None and s.get("terms_key"):
                q = quote(s["terms_key"], s["notice"], before=0, after=200)
            notice = (q or "copyright footer present (see fetch-log)")[:200]
            lic = rne(page, purl, f"No reuse licence stated; site notice: '{notice}'", rb)
        else:
            if status in range(200, 300):
                why = "No copyright or licence statement found in the retrieved page text; state-agency works are not federal public domain and no grant exists"
            else:
                why = f"Standards page UNRETRIEVED (HTTP {status}); no terms located"
            lic = rne(page, purl, why, rb)
        if s.get("terms_key"):
            log_fetch(s["terms_key"], "terms-page", quote(s["terms_key"], r"copyright|Conditions of Use", after=300))
        tp = [
            {"description": "State standards documents routinely embed nationally owned frameworks (CCSS, NGSS, CSTA, National Core Arts, SHAPE, C3, WIDA, ACTFL, Jump$tart) whose owners' terms govern those passages; item-level separation required", "scope": "embedded national frameworks", "status": "unresolved"},
            {"description": "Sample items, released test questions, exemplar texts, images and vendor-authored guidance on the portal are excluded until individually carded", "scope": "assessment items / exemplars / images", "status": "excluded"},
        ]
        retrieved = status in range(200, 300) and s["code"] not in ("MN", "NM", "GA")
        title = f"{s['name']} — official K-12 academic standards portal ({'retrieved' if retrieved else 'UNRETRIEVED: HTTP ' + str(status) + (' bot-challenge/shell page' if s['code'] in ('MN','NM','GA') else '')}); editions/versions as stated on the page, otherwise UNVERIFIED"
        build(
            source_id=f"{s['aid']}-standards-portal",
            version=SNAPSHOT_VERSION,
            level="collection",
            title=title,
            authority_name=s["name"],
            authority_kind="state_education_agency",
            rights_owner=f"{s['name']} / State of {STATE_NAMES[s['code']]} (copyright in state-authored standards text; no licence evidenced)",
            jurisdiction=["US", f"US-{s['code']}"],
            language="en-US",
            source_url=req_url(page) if req_url(page).startswith("https://") else purl,
            retrieval_key=page,
            lic=lic,
            third_party=tp,
            additional_languages=s.get("langs"),
            retrieval_quote=quote(page, s["notice"], after=200) if s.get("notice") else None,
            log_note=s["note"],
        )


STATE_NAMES = {"AL": "Alabama", "AK": "Alaska", "AZ": "Arizona", "AR": "Arkansas", "CA": "California", "CO": "Colorado", "CT": "Connecticut", "DE": "Delaware", "DC": "the District of Columbia", "FL": "Florida", "GA": "Georgia", "HI": "Hawaii", "ID": "Idaho", "IL": "Illinois", "IN": "Indiana", "IA": "Iowa", "KS": "Kansas", "KY": "Kentucky", "LA": "Louisiana", "ME": "Maine", "MD": "Maryland", "MA": "Massachusetts", "MI": "Michigan", "MN": "Minnesota", "MS": "Mississippi", "MO": "Missouri", "MT": "Montana", "NE": "Nebraska", "NV": "Nevada", "NH": "New Hampshire", "NJ": "New Jersey", "NM": "New Mexico", "NY": "New York", "NC": "North Carolina", "ND": "North Dakota", "OH": "Ohio", "OK": "Oklahoma", "OR": "Oregon", "PA": "Pennsylvania", "RI": "Rhode Island", "SC": "South Carolina", "SD": "South Dakota", "TN": "Tennessee", "TX": "Texas", "UT": "Utah", "VT": "Vermont", "VA": "Virginia", "WA": "Washington", "WV": "West Virginia", "WI": "Wisconsin", "WY": "Wyoming"}


def cpalms_card() -> None:
    build(
        source_id="us-fl-cpalms-portal",
        version=SNAPSHOT_VERSION,
        level="collection",
        title="CPALMS (Florida State University) — hosting portal for Florida's B.E.S.T. standards and vetted resources; '© 2026 Florida State University. CPALMS is a trademark of Florida State University.'; Terms of Use page not retrievable (HTTP 404)",
        authority_name="Florida State University (CPALMS) — host, not the standards authority",
        authority_kind="research_institution",
        rights_owner="Florida State University (portal, resources, CPALMS mark); Florida Department of Education (standards text)",
        jurisdiction=["US", "US-FL"],
        language="en-US",
        source_url="https://www.cpalms.org/",
        retrieval_key="st-fl-cpalms-home",
        lic=rne("st-fl-cpalms-home", "https://www.cpalms.org/", "No reuse licence retrieved; footer '© 2026 Florida State University. CPALMS is a trademark of Florida State University.'; /Public/Terms answered HTTP 404", robots(None, "unclear", "cpalms.org robots.txt not fetched")),
        third_party=[
            {"description": "Florida B.E.S.T. standards text is owned by the Florida Department of Education (card us-fl-fdoe-standards-portal, UNRETRIEVED); CPALMS hosting terms cannot widen it", "scope": "standards text", "status": "unresolved"},
            {"description": "Teacher-contributed and vendor resources on CPALMS carry their own rights", "scope": "resources", "status": "excluded"},
        ],
        retrieval_quote=quote("st-fl-cpalms-home", r"© 2026 Florida State University", after=160),
    )


# ═══════════════════════════════════════════════════════════════════════
# 4. Illustrative Mathematics — editions kept apart
# ═══════════════════════════════════════════════════════════════════════
def im_cards() -> None:
    im_rb = robots_auto("im-robots")
    kh_rb = robots("im-kh-robots", "unclear", "im.kendallhunt.com/robots.txt is a comment-only file (99 bytes); no rules published — crawl intent unverified")
    im_tm = "The Illustrative Mathematics name and logo are not subject to the Creative Commons license and may not be used without the prior and express written consent of Illustrative Mathematics."
    first_ed_tp = [
        {"description": "Illustrative Mathematics®, IM®, IM Certified® and the IM logo (U.S. Reg. Nos. 90021061, 97412460, 88330436, 97412527) are excluded from the CC BY licence — strip all marks from any payload", "scope": "trademarks/logos", "licenceIdentifier": "custom-terms", "status": "excluded"},
        {"description": "'These materials include public domain images or openly licensed images that are copyrighted by their respective owners. Openly licensed images remain under the terms of their respective licenses.' — image assets carry per-image licences listed in the image attribution section; not yet enumerated", "scope": "embedded images", "status": "unresolved"},
    ]
    coll = build(
        source_id="im-k12-math-first-edition",
        version="2019-2021",
        level="collection",
        title="Illustrative Mathematics IM K–12 Math, FIRST EDITION (© 2019–2021) as published at im.kendallhunt.com — CC BY 4.0 per IM Terms of Use §7.1 (effective May 21, 2026); NOT IM v.360",
        authority_name="Illustrative Mathematics (open educational publisher; distributed by Kendall Hunt Publishing)",
        authority_kind="open_educational_publisher",
        rights_owner="Illustrative Mathematics (© 2019–2021); IM 6–8 Math base © 2017–2019 Open Up Resources",
        jurisdiction=["US"],
        language="en-US",
        source_url="https://illustrativemathematics.org/terms-of-use/",
        retrieval_key="im-terms",
        lic=cc_licence("CC-BY-4.0", name_suffix="IM Terms of Use §7.1: 'The first edition of IM K–12 Math curriculum (© 2019 – 2021) ... is licensed for use under the Creative Commons Attribution 4.0 International License (CC BY 4.0)'", trademark="applies", robots_terms=im_rb, effective_from="2019-01-01", training="permitted", attribution_text="IM K–12 Math first edition © 2019–2021 Illustrative Mathematics, licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/); adapted by AIVO; the Illustrative Mathematics name and logo are not subject to the CC licence"),
        third_party=first_ed_tp,
        retrieval_quote=quote("im-terms", r"7\.1 Curriculum License", after=400),
        log_note="termsEffectiveFrom 2019-01-01 is the first copyright year on the licence notice (estimate; the terms page itself is 'Effective as of May 21, 2026')",
    )
    for sid, ver, title, key, eff, owner, extra_tp in [
        ("im-k5-math-first-edition", "2021", "IM K–5 Math (first edition, © 2021 Illustrative Mathematics) — teacher/lesson materials at im.kendallhunt.com/k5; footer: 'Licensed under the Creative Commons Attribution 4.0 license'", "im-kh-k5-teacher", "2021-01-01", "Illustrative Mathematics (© 2021)", []),
        ("im-68-math-first-edition", "2019", "IM 6–8 Math (first edition; base © 2017–2019 Open Up Resources, adaptations © 2019 Illustrative Mathematics, ELL supports and 'B' assessments © 2019 Open Up Resources, Spanish 'B' assessment translation © 2020 IM — all CC BY 4.0)", "im-kh-68-teacher", "2017-01-01", "Open Up Resources (© 2017–2019 base) and Illustrative Mathematics (© 2019 adaptations)", [{"description": "Open Up Resources' copyright in the 6–8 base text and the 'B' assessment set must be attributed separately from IM's adaptations", "scope": "attribution", "status": "excluded"}]),
        ("im-912-math-first-edition", "2019", "IM 9–12 Math (first edition, © 2019 Illustrative Mathematics) — Algebra 1/Geometry/Algebra 2 teacher materials at im.kendallhunt.com/HS; footer: 'Licensed under the Creative Commons Attribution 4.0 license'", "im-kh-hs-alg1-teacher", "2019-01-01", "Illustrative Mathematics (© 2019)", []),
    ]:
        build(
            source_id=sid,
            version=ver,
            level="document",
            parent=("im-k12-math-first-edition", "2019-2021"),
            title=title,
            authority_name="Illustrative Mathematics (open educational publisher; distributed by Kendall Hunt Publishing)",
            authority_kind="open_educational_publisher",
            rights_owner=owner,
            jurisdiction=["US"],
            language="en-US",
            additional_languages=["es"] if sid == "im-68-math-first-edition" else None,
            source_url="https://im.kendallhunt.com/",
            asset_url=page_url(key),
            retrieval_key=key,
            lic=cc_licence("CC-BY-4.0", name_suffix=f"page footer: 'Licensed under the Creative Commons Attribution 4.0 license.' {im_tm}", trademark="applies", robots_terms=kh_rb, effective_from=eff, training="permitted", attribution_text=f"{owner}; licensed under CC BY 4.0; IM name and logo excluded"),
            third_party=first_ed_tp + extra_tp,
            retrieval_quote=quote(key, r"Licensed under the Creative Commons Attribution 4\.0", before=60, after=400),
            log_note="sample lesson page retrieved as the document-level fingerprint (one page); termsEffectiveFrom = first copyright year on the notice (estimate)",
        )
    # trademark asset card (excluded by id)
    build(
        source_id="im-trademarks-and-logo",
        version="2019-2021",
        level="embedded_asset",
        parent=("im-k12-math-first-edition", "2019-2021"),
        title="Illustrative Mathematics® / IM® / IM Certified® marks and the IM logo embedded in first-edition materials — NOT licensed under CC BY; excluded asset",
        authority_name="Illustrative Mathematics",
        authority_kind="open_educational_publisher",
        rights_owner="Illustrative Mathematics (registered trademarks, U.S. Reg. Nos. 90021061, 97412460, 88330436, 97412527)",
        jurisdiction=["US"],
        language="en-US",
        source_url="https://illustrativemathematics.org/terms-of-use/",
        asset_url="https://im.kendallhunt.com/",
        retrieval_key="im-terms",
        lic=licence("custom-terms", "im-terms", "https://illustrativemathematics.org/terms-of-use/", "IM Terms of Use: trademarks 'ALL RIGHTS RESERVED'; 'The Illustrative Mathematics name and logo are not subject to the Creative Commons license'", commercial="prohibited", training="prohibited", redistribution="prohibited", attribution="not_required", share_alike="does_not_apply", no_derivatives="applies", trademark="applies", robots_terms=im_rb, effective_from="2019-01-01"),
        third_party=[],
    )
    build(
        source_id="im-first-edition-embedded-images",
        version="2019-2021",
        level="embedded_asset",
        parent=("im-k12-math-first-edition", "2019-2021"),
        title="Images embedded in IM first-edition materials — per-image public-domain or open licences listed in each unit's image attribution section; not yet enumerated",
        authority_name="Illustrative Mathematics",
        authority_kind="open_educational_publisher",
        rights_owner="Respective image owners (per the image attribution sections)",
        jurisdiction=["US"],
        language="en-US",
        source_url="https://im.kendallhunt.com/",
        asset_url=page_url("im-kh-k5-teacher"),
        retrieval_key="im-kh-k5-teacher",
        lic=licence("unknown", "im-kh-k5-teacher", page_url("im-kh-k5-teacher"), "Per-image licences ('public domain images or openly licensed images that are copyrighted by their respective owners ... remain under the terms of their respective licenses') — unresolved until each attribution entry is carded", commercial="unclear", training="unclear", redistribution="unclear", attribution="required", share_alike="unclear", no_derivatives="unclear", trademark="does_not_apply", robots_terms=kh_rb),
        third_party=[{"description": "Every embedded image is a separate rights object", "scope": "all images", "status": "unresolved"}],
    )
    # IM v.360 (2024) — CC BY-NC 4.0 → REJECTED for commercial training
    build(
        source_id="im-v360-tk12-math",
        version="2024",
        level="collection",
        title="IM® TK–12 Math v.360 (released 2024; hosted at accessim.org) — CC BY-NC 4.0 per IM Terms of Use §7 and the IM curriculum page ('available for anyone to use under a Creative Commons (CC BY-NC) license'); NONCOMMERCIAL — not usable for AIVO commercial model training without a separate grant",
        authority_name="Illustrative Mathematics",
        authority_kind="open_educational_publisher",
        rights_owner="Illustrative Mathematics (© 2026, all rights reserved except as licensed)",
        jurisdiction=["US"],
        language="en-US",
        source_url="https://illustrativemathematics.org/math-curriculum/",
        retrieval_key="im-curriculum",
        lic=cc_licence("CC-BY-NC-4.0", name_suffix="IM Terms of Use §7: 'IM v.360 ... is licensed under the Creative Commons Attribution-NonCommercial 4.0 International License (CC BY-NC 4.0). The Creative Commons license governs the IM v.360 curriculum only'", trademark="applies", robots_terms=im_rb, effective_from="2024-01-01", training="prohibited"),
        third_party=[{"description": "IM trademarks and IM Certified partner content excluded", "scope": "marks / partner editions", "status": "excluded"}],
        retrieval_quote=quote("im-curriculum", r"IM v\.360 is an open educational resource", after=300),
        log_note="termsEffectiveFrom 2024-01-01 = release year stated on the page ('IM v.360, released in 2024') — estimate of the licence start",
    )
    log_fetch("im-home", "landing", quote("im-home", r"Content on this page is licensed", after=140))
    log_fetch("im-licensing", "licence-page-attempt", None, "HTTP 404")
    log_fetch("im-trademark", "trademark-page-attempt", None, "HTTP 404")
    log_fetch("im-curriculum-site", "landing", None, "im.kendallhunt.com landing")
    # Open Up Resources 6–8 Math v1 (own host)
    build(
        source_id="our-68-math-v1",
        version="2017-2019",
        level="collection",
        title="Open Up Resources 6–8 Math (v1, © 2017–2019 Open Up Resources, authored by Illustrative Mathematics) at access.openupresources.org — page says 'published as an Open Educational Resource'; OUR terms page HTTP 404, licence stated only on IM's site (CC BY 4.0)",
        authority_name="Open Up Resources",
        authority_kind="open_educational_publisher",
        rights_owner="Open Up Resources (© 2017–2019)",
        jurisdiction=["US"],
        language="en-US",
        source_url="https://access.openupresources.org/curricula/our6-8math/en/grade-6/unit-1/lesson-1/index.html",
        retrieval_key="im-openup-68",
        lic=cc_licence("CC-BY-4.0", name_suffix="stated on im.kendallhunt.com ('IM 6–8 Math was originally developed by Open Up Resources ... copyright 2017-2019 by Open Up Resources. It is licensed under CC BY 4.0'); OUR's own terms page unretrieved (HTTP 404) — training right unclear until OUR's notice is captured", trademark="unclear", robots_terms=robots("im-openup-robots", "unclear", "access.openupresources.org/robots.txt is a comment-only file (98 bytes)"), effective_from="2017-01-01", training="unclear"),
        third_party=[{"description": "Images and IM marks as in the IM first-edition cards", "scope": "images/marks", "status": "unresolved"}],
        retrieval_quote=quote("im-openup-68", r"published as an Open Educational Resource", before=60, after=200),
    )
    log_fetch("oer-openupresources-terms", "terms-page-attempt", None, "HTTP 404")


# ═══════════════════════════════════════════════════════════════════════
# 5. Other instructional publishers and national (non-state) frameworks
# ═══════════════════════════════════════════════════════════════════════
def simple_card(*, sid, ver, title, aname, akind, owner, url, key, lic, tp, robq=None, langs=None, jur=None, quote_re=None, note=None):
    build(source_id=sid, version=ver, level="collection", title=title, authority_name=aname, authority_kind=akind, rights_owner=owner, jurisdiction=jur or ["US"], language="en-US", additional_languages=langs, source_url=url, retrieval_key=key, lic=lic, third_party=tp, retrieval_quote=quote(key, quote_re, after=400) if quote_re else None, log_note=note)


def custom_prohibited(key, url, name, rb, *, effective_from=None):
    return licence("custom-terms", key, url, name, commercial="prohibited", training="prohibited", redistribution="unclear", attribution="required", share_alike="unclear", no_derivatives="unclear", trademark="applies", robots_terms=rb, effective_from=effective_from)


def oer_and_national_cards() -> None:
    simple_card(sid="ck12-flexbooks", ver="curriculum-materials-license-snapshot-2026-09-01", title="CK-12 Foundation FlexBooks and curriculum materials — CK-12 Curriculum Materials License (custom): Educational Purposes only; explicitly prohibits use 'in order to build or train artificial intelligence or machine learning algorithms or models' and any commercial purpose", aname="CK-12 Foundation", akind="nonprofit_organization", owner="CK-12 Foundation (plus Shutterstock/Getty licensed stock photos)", url="https://www.ck12info.org/curriculum-materials-license/", key="oer-ck12-license",
        lic=custom_prohibited("oer-ck12-license", "https://www.ck12info.org/curriculum-materials-license/", "CK-12 Curriculum Materials License — prohibited: '(i) for any commercial purposes ... (ii) in order to build or train artificial intelligence or machine learning algorithms or models'", robots("oer-ck12-robots", "applies", "ck12.org/robots.txt answered HTTP 403; the licence itself forbids automated collection ('using automated means') and AI training")),
        tp=[{"description": "Licensed stock photos (Shutterstock, Getty) may not be redistributed", "scope": "images", "status": "excluded"}], quote_re=r"in order to build or train artificial intelligence", note="terms-of-use page also retrieved (info.ck12.org/terms-of-use) with the same §4.2 prohibition")
    log_fetch("oer-ck12-terms", "terms-page", quote("oer-ck12-terms", r"in order to build or train artificial intelligence", before=120, after=280))
    simple_card(sid="core-knowledge-ckla-ckhg", ver="terms-of-use-snapshot-2026-09-01", title="Core Knowledge Foundation — CKLA™, CKHG™, Core Classics® and related series 'licensed under a Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International License'; NONCOMMERCIAL", aname="Core Knowledge Foundation", akind="nonprofit_organization", owner="Core Knowledge Foundation", url="https://www.coreknowledge.org/terms-of-use/", key="oer-coreknowledge-terms",
        lic=cc_licence("CC-BY-NC-SA-4.0", name_suffix="coreknowledge.org Terms of Use: series 'available on our website are licensed under a Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International License'", trademark="applies", robots_terms=robots_auto("oer-coreknowledge-robots"), effective_from=None, training="prohibited"),
        tp=[{"description": "'Such third-party content is not covered by the Creative Commons license above and remains subject to the terms of the applicable rights holders'", "scope": "third-party content", "status": "excluded"}], quote_re=r"licensed under a Creative Commons Attribution-NonCommercial-ShareAlike 4\.0", note="no effective date stated")
    simple_card(sid="fishtank-learning-curriculum", ver="terms-snapshot-2026-09-01", title="Fishtank Learning free curriculum — 'made available to you pursuant to the Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International license' (Fishtank Plus content excluded); NONCOMMERCIAL", aname="Fishtank Learning", akind="nonprofit_organization", owner="Fishtank Learning", url="https://www.fishtanklearning.org/terms/", key="oer-fishtank-terms-2",
        lic=cc_licence("CC-BY-NC-SA-4.0", name_suffix="fishtanklearning.org Terms §4.1", trademark="applies", robots_terms=robots_auto("oer-fishtank-robots"), effective_from=None, training="prohibited"),
        tp=[{"description": "Fishtank Plus subscription content and Fishtank trademarks excluded", "scope": "Plus content / marks", "status": "excluded"}], quote_re=r"pursuant to the Creative Commons Attribution-NonCommercial-ShareAlike")
    simple_card(sid="mit-ocw", ver="terms-updated-2026-08-11", title="MIT OpenCourseWare — CC BY-NC-SA 4.0; the terms permit AI training only under 'Mandatory Compliance Requirements' (attribution; outputs/models distributed under CC BY-NC-SA 4.0); NONCOMMERCIAL, higher-education content", aname="Massachusetts Institute of Technology (OpenCourseWare)", akind="research_institution", owner="Massachusetts Institute of Technology", url="https://ocw.mit.edu/pages/privacy-and-terms-of-use/", key="oer-mit-ocw-terms",
        lic=cc_licence("CC-BY-NC-SA-4.0", name_suffix="OCW Terms (Last Updated 08/11/2026) — AI-training clause requires attribution and share-alike distribution of models/outputs", trademark="applies", robots_terms=robots(None, "unclear", "ocw.mit.edu robots.txt not fetched"), effective_from="2026-08-11", training="prohibited"),
        tp=[{"description": "MIT names, seals and logos excluded; third-party materials as noted per course", "scope": "marks / third-party", "status": "excluded"}], quote_re=r"Any use of OCW content for AI training purposes")
    simple_card(sid="khan-academy", ver="tos-snapshot-2026-09-01", title="Khan Academy — Terms of Service page is a client-rendered application shell (3,038 bytes; no terms text retrievable); licence (historically CC BY-NC-SA) UNVERIFIED at fetch", aname="Khan Academy, Inc.", akind="nonprofit_organization", owner="Khan Academy, Inc.", url="https://www.khanacademy.org/about/tos", key="oer-khan-tos",
        lic=rne("oer-khan-tos", "https://www.khanacademy.org/about/tos", "Terms of Service UNRETRIEVED as text (JavaScript shell); no licence statement captured", robots("oer-khan-robots", "unclear", "robots.txt request returned the same application shell (HTML)")),
        tp=[{"description": "Videos, exercises and third-party content are separately owned", "scope": "all", "status": "unresolved"}], note="already listed as deliberately excluded (CC-BY-NC-SA) in ml/datasets/licensed-corpus/RIGHTS_REGISTER.md")
    simple_card(sid="openstax-k12-textbooks", ver="site-snapshot-2026-09-01", title="OpenStax (Rice University) high-school and introductory textbooks — every page (tos, licensing, subjects, book details) is a client-rendered application shell (12,343 bytes, no text); licence (historically CC BY 4.0 with brand restrictions) UNVERIFIED at fetch", aname="OpenStax, Rice University", akind="research_institution", owner="Rice University (OpenStax) and per-book contributors", url="https://openstax.org/tos", key="oer-openstax-tos",
        lic=rne("oer-openstax-tos", "https://openstax.org/tos", "Terms of Use UNRETRIEVED as text (JavaScript shell); the CMS API endpoint answered HTTP 400", robots_auto("oer-openstax-robots")),
        tp=[{"description": "OpenStax/Rice marks and third-party figures excluded pending per-book review", "scope": "marks / figures", "status": "unresolved"}], note="high-value candidate for a follow-up fetch with a rendering client or the OpenStax CMS API; do not assume CC BY")
    for k in ("oer-openstax-licensing", "oer-openstax-subjects", "oer-openstax-details-bio", "oer-openstax-cms-tos"):
        log_fetch(k, "landing-attempt", None, "client-rendered shell / API 400")
    simple_card(sid="phet-interactive-simulations", ver="licensing-page-snapshot-2026-09-01", title="PhET Interactive Simulations (University of Colorado Boulder) — licensing page is a client-rendered shell ('© 2026 University of Colorado. All Rights Reserved.' only); simulation licences UNVERIFIED at fetch", aname="University of Colorado Boulder (PhET)", akind="research_institution", owner="University of Colorado", url="https://phet.colorado.edu/en/licensing", key="oer-phet-licensing",
        lic=rne("oer-phet-licensing", "https://phet.colorado.edu/en/licensing", "Licensing page text not retrievable (JavaScript shell); footer '© 2026 University of Colorado. All Rights Reserved.'", robots_auto("oer-phet-robots")),
        tp=[{"description": "PhET marks, third-party libraries and translations", "scope": "all", "status": "unresolved"}])
    simple_card(sid="openscied-6-12-science", ver="site-snapshot-2026-09-01", title="OpenSciEd middle/high-school science units — home page retrieved; licence page and terms page HTTP 404; no licence statement found (historically CC BY 4.0) — UNVERIFIED", aname="OpenSciEd", akind="nonprofit_organization", owner="OpenSciEd", url="https://openscied.org/", key="oer-openscied-home",
        lic=rne("oer-openscied-home", "https://openscied.org/", "No licence statement on the retrieved home page; /license/ and /terms-of-use/ answered HTTP 404", robots_auto("oer-openscied-robots")),
        tp=[{"description": "Partner-developed units and images", "scope": "all", "status": "unresolved"}])
    for k in ("oer-openscied-license", "oer-openscied-terms"):
        log_fetch(k, "licence-page-attempt", None, "HTTP 404")
    # national frameworks
    simple_card(sid="csta-k12-cs-standards", ver="2017-revision-page-snapshot-2026-09-01", title="CSTA K–12 Computer Science Standards — page: free to 'download, print, share, and adapt ... as long as they provide proper attribution, use for non-commercial purposes, and share contributions or derivations under the same license' (BY-NC-SA terms; CC version not stated); NONCOMMERCIAL", aname="Computer Science Teachers Association", akind="nonprofit_organization", owner="Computer Science Teachers Association (© 2026, All Rights Reserved)", url="https://csteachers.org/k12standards/", key="nat-csta-standards",
        lic=licence("custom-terms", "nat-csta-standards", "https://csteachers.org/k12standards/", "CSTA standards page: attribution + non-commercial + share-alike conditions ('Contact [the CSTA standards e-mail named on the page] for other licensing inquiries')", commercial="prohibited", training="prohibited", redistribution="permitted", attribution="required", share_alike="applies", no_derivatives="does_not_apply", trademark="applies", robots_terms=robots_auto("nat-csta-robots")),
        tp=[], quote_re=r"free to download, print, share, and adapt")
    simple_card(sid="ncas-national-core-arts-standards", ver="2014-site-snapshot-2026-09-01", title="National Core Arts Standards (NCCAS, 2014) — nationalartsstandards.org pages retrieved carry no licence or copyright-permissions statement; permissions page HTTP 404 — rights not established", aname="National Coalition for Core Arts Standards", akind="nonprofit_organization", owner="National Coalition for Core Arts Standards / State Education Agency Directors of Arts Education (UNVERIFIED)", url="https://www.nationalartsstandards.org/", key="nat-ncas-standards-2",
        lic=rne("nat-ncas-standards-2", "https://www.nationalartsstandards.org/content/national-core-arts-standards", "No licence or copyright statement in retrieved page text; /content/copyright-permissions HTTP 404", robots_auto("nat-ncas-robots")), tp=[])
    log_fetch("nat-ncas-home", "landing", None); log_fetch("nat-ncas-copyright", "licence-page-attempt", None, "HTTP 404")
    simple_card(sid="shape-america-pe-standards", ver="2024-site-snapshot-2026-09-01", title="SHAPE America National Physical Education Standards (2024 revision) — 'Copyright © 2026 SHAPE America. All Rights Reserved.'; no reuse licence", aname="SHAPE America — Society of Health and Physical Educators", akind="nonprofit_organization", owner="SHAPE America", url="https://www.shapeamerica.org/standards/pe/", key="nat-shape-standards",
        lic=rne("nat-shape-standards", "https://shapeamerica.org/standards/pe/", "Copyright © 2026 SHAPE America. All Rights Reserved. — no licence", robots_auto("nat-shape-robots")), tp=[], quote_re=r"Copyright © 2026 SHAPE America")
    simple_card(sid="ncss-c3-framework", ver="2013-page-attempt-2026-09-01", title="NCSS College, Career, and Civic Life (C3) Framework for Social Studies State Standards (2013) — socialstudies.org answered HTTP 403; terms UNRETRIEVED", aname="National Council for the Social Studies", akind="nonprofit_organization", owner="National Council for the Social Studies (UNVERIFIED)", url="https://www.socialstudies.org/standards/c3", key="nat-c3-framework",
        lic=rne("nat-c3-framework", "https://www.socialstudies.org/standards/c3", "Page UNRETRIEVED (HTTP 403 Cloudflare challenge)", robots_auto("nat-ncss-robots")), tp=[])
    simple_card(sid="casel-sel-framework", ver="terms-snapshot-2026-09-01", title="CASEL Framework for SEL (five competencies) — casel.org Terms of Use: Service Contents 'only for your own personal, non-commercial use'; reproduction without written permission prohibited", aname="Collaborative for Academic, Social, and Emotional Learning (CASEL)", akind="nonprofit_organization", owner="CASEL (© 2026, all rights reserved)", url="https://casel.org/terms-of-use/", key="nat-casel-terms",
        lic=custom_prohibited("nat-casel-terms", "https://casel.org/terms-of-use/", "casel.org Terms of Use — personal, non-commercial use only; no copying/reproduction without prior written permission", robots_auto("nat-casel-robots")), tp=[], quote_re=r"only for your own personal, non-commercial use")
    log_fetch("nat-casel-framework", "landing", None)
    simple_card(sid="jumpstart-national-standards-personal-finance", ver="2021-page-attempt-2026-09-01", title="Jump$tart Coalition National Standards for Personal Financial Education (2021) — both standards URLs answered HTTP 404; terms UNRETRIEVED", aname="Jump$tart Coalition for Personal Financial Literacy", akind="nonprofit_organization", owner="Jump$tart Coalition (UNVERIFIED)", url="https://www.jumpstart.org/what-we-do/support-financial-education/standards/", key="nat-jumpstart-standards",
        lic=rne("nat-jumpstart-standards", "https://www.jumpstart.org/what-we-do/support-financial-education/standards/", "Standards page UNRETRIEVED (HTTP 404, two URLs)", robots("nat-jumpstart-robots", "unclear", "robots.txt answered HTTP 200 with 0 bytes")), tp=[])
    log_fetch("nat-jumpstart-standards-2", "landing-attempt", None, "HTTP 404")
    simple_card(sid="cee-national-standards-financial-literacy", ver="page-attempt-2026-09-01", title="Council for Economic Education National Standards for Financial Literacy / Economics — resource URLs redirected to policy-advocacy or answered HTTP 404; '©2026 by Council for Economic Education. All rights reserved.'", aname="Council for Economic Education", akind="nonprofit_organization", owner="Council for Economic Education", url="https://www.councilforeconed.org/", key="nat-cee-standards",
        lic=rne("nat-cee-standards", page_url("nat-cee-standards"), "©2026 by Council for Economic Education. All rights reserved. — standards page not located", robots_auto("nat-cee-robots")), tp=[])
    for k in ("nat-cee-standards-2", "nat-cee-resources"):
        log_fetch(k, "landing-attempt", None, "HTTP 404")
    simple_card(sid="advance-cte-career-clusters-cctc", ver="site-snapshot-2026-09-01", title="Advance CTE — National Career Clusters Framework and Common Career Technical Core; careertech.org home retrieved ('© 2023 Advance CTE ... All rights reserved.'); no reuse licence", aname="Advance CTE: State Leaders Connecting Learning to Work", akind="nonprofit_organization", owner="Advance CTE", url="https://careertech.org/", key="nat-advancecte-cctc",
        lic=rne("nat-advancecte-cctc", "https://careertech.org/", "© 2023 Advance CTE: State Leaders Connecting Learning to Work. All rights reserved.", robots_auto("nat-advancecte-robots")), tp=[])
    simple_card(sid="nhes-national-health-education-standards-3e", ver="2022-site-snapshot-2026-09-01", title="National Health Education Standards, 3rd edition (2022) — schoolhealtheducation.org: '© National Consensus for School Health Education'; 'Copyright—Citation—Permissions' page not fetched", aname="National Consensus for School Health Education", akind="nonprofit_organization", owner="National Consensus for School Health Education", url="https://www.schoolhealtheducation.org/", key="nat-nhes-standards",
        lic=rne("nat-nhes-standards", "https://www.schoolhealtheducation.org/", "© National Consensus for School Health Education — permissions page not retrieved", robots(None, "unclear", "robots.txt not fetched")), tp=[])
    simple_card(sid="wida-eld-standards-framework-2020", ver="2020-edition-site-snapshot-2026-09-01", title="WIDA English Language Development Standards Framework, 2020 Edition — '© 2026 Board of Regents of the University of Wisconsin System'; terms-of-use pages HTTP 404", aname="WIDA (Wisconsin Center for Education Research, University of Wisconsin–Madison)", akind="research_institution", owner="Board of Regents of the University of Wisconsin System", url="https://wida.wisc.edu/teach/standards/eld", key="nat-wida-eld",
        lic=rne("nat-wida-eld", "https://wida.wisc.edu/teach/standards/eld", "© 2026 Board of Regents of the University of Wisconsin System — no licence; terms pages HTTP 404", robots_auto("nat-wida-robots")), tp=[], langs=["es"])
    for k in ("nat-wida-terms", "nat-wida-terms-2"):
        log_fetch(k, "terms-page-attempt", None, "HTTP 404")
    simple_card(sid="actfl-world-readiness-standards", ver="site-snapshot-2026-09-01", title="ACTFL World-Readiness Standards for Learning Languages — 'Copyright © 2026 ACTFL'; no reuse licence", aname="American Council on the Teaching of Foreign Languages", akind="nonprofit_organization", owner="ACTFL", url="https://www.actfl.org/educator-resources/world-readiness-standards-for-learning-languages", key="nat-actfl-standards",
        lic=rne("nat-actfl-standards", page_url("nat-actfl-standards"), "Copyright © 2026 ACTFL — no licence", robots_auto("nat-actfl-robots")), tp=[])
    simple_card(sid="iste-standards", ver="site-snapshot-2026-09-01", title="ISTE Standards (students/educators) — '© 2026 International Society for Technology in Education (ISTE). All rights reserved.'; no reuse licence", aname="International Society for Technology in Education", akind="nonprofit_organization", owner="ISTE", url="https://iste.org/standards", key="nat-iste-standards",
        lic=rne("nat-iste-standards", "https://iste.org/standards", "© 2026 ISTE. All rights reserved. — no licence", robots_auto("nat-iste-robots")), tp=[])


# ═══════════════════════════════════════════════════════════════════════
# 6. U.S. federal works (17 U.S.C. §105) — collection cards, item review pending
# ═══════════════════════════════════════════════════════════════════════
def federal_cards() -> None:
    usc_url = "https://uscode.house.gov/view.xhtml?req=granuleid:USC-prelim-title17-section105&num=0&edition=prelim"
    log_fetch("fed-uscode-17-105", "legal-basis", quote("fed-uscode-17-105", r"Copyright protection under this title is not available for any work of the United States Government", after=300))
    log_fetch("fed-usagov-copyright", "legal-basis", quote("fed-usagov-copyright", r"Text, images, and logos you see on federal websites may be subject to copyright", after=300))

    def pd_lic(snapshot_key, url, name, rb, *, training="permitted", attribution="not_required", trademark="does_not_apply", effective_from=None):
        return licence("public-domain", snapshot_key, url, name, commercial="permitted", training=training, redistribution="permitted", attribution=attribution, share_alike="does_not_apply", no_derivatives="does_not_apply", trademark=trademark, robots_terms=rb, effective_from=effective_from)

    unresolved = lambda what: [{"description": f"{what} — contractor/grantee-authored works, licensed third-party text/images, agency seals/insignia (trademark-protected) and any assessment items require item-level determination before any item enters a manifest", "scope": "item level", "status": "unresolved"}]

    simple_card(sid="us-ed-gov-website-content", ver="copyright-status-notice-snapshot-2026-09-01", title="U.S. Department of Education website content (www.ed.gov) — Copyright Status Notice: 'Unless specifically stated otherwise, all information on ... www.ed.gov is in the public domain'; some banner photographs and third-party items excepted", aname="U.S. Department of Education", akind="national_ministry", owner="U.S. Government work (17 U.S.C. §105) except noted third-party material", url="https://www.ed.gov/about/ed-overview/required-notices/website-policies/copyright-status-notice", key="fed-ed-copyright-www2",
        lic=pd_lic("fed-ed-copyright-www2", "https://www.ed.gov/about/ed-overview/required-notices/website-policies/copyright-status-notice", "ED Copyright Status Notice — public domain unless specifically stated otherwise", robots("fed-ed-robots", "unclear", "www.ed.gov/robots.txt redirected to /sites/ed/files/robots.txt which answered HTTP 404")),
        tp=unresolved("ed.gov pages and PDFs (policy/guidance, not K-12 instructional text)"), quote_re=r"Unless specifically stated otherwise, all information on the U\.S\. Department of Education")
    log_fetch("fed-ed-copyright-notice", "licence-page-attempt", None, "HTTP 404 (old URL)"); log_fetch("fed-ed-notices", "licence-page-attempt", None, "HTTP 404"); log_fetch("fed-ed-notices-2", "licence-page-attempt", None, "HTTP 404")
    simple_card(sid="us-nces-statistics", ver="site-snapshot-2026-09-01", title="National Center for Education Statistics (nces.ed.gov) — home page retrieved; no copyright/licence statement in page text; ED's notice covers www.ed.gov only ('does not pertain to information at web sites other than www.ed.gov')", aname="National Center for Education Statistics (U.S. Department of Education)", akind="research_institution", owner="U.S. Government work (17 U.S.C. §105) presumed; not stated on nces.ed.gov", url="https://nces.ed.gov/", key="fed-nces-home",
        lic=pd_lic("fed-uscode-17-105", usc_url, "17 U.S.C. §105 (statutory basis only; no NCES-specific notice retrieved)", robots("fed-ed-robots", "unclear", "nces.ed.gov robots.txt not fetched"), training="unclear"),
        tp=unresolved("NCES reports, CCD data and contractor-prepared publications"))
    simple_card(sid="nasa-learning-resources", ver="media-usage-guidelines-snapshot-2026-09-01", title="NASA learning resources and media — Media Usage Guidelines: NASA content 'generally are not subject to copyright in the United States'; third-party copyrighted items marked; NASA insignia/logos restricted; 'NASA should be acknowledged as the source'", aname="National Aeronautics and Space Administration", akind="research_institution", owner="U.S. Government work (17 U.S.C. §105) except marked third-party material; NASA insignia protected", url="https://www.nasa.gov/nasa-brand-center/images-and-media/", key="fed-nasa-media-guidelines",
        lic=pd_lic("fed-nasa-media-guidelines", "https://www.nasa.gov/nasa-brand-center/images-and-media/", "NASA Media Usage Guidelines — not copyrighted; acknowledgement requested; insignia/logos and third-party items restricted", robots_auto("fed-nasa-robots"), attribution="required", trademark="applies"),
        tp=unresolved("NASA pages, STEM lessons, images, video"), quote_re=r"generally are not subject to copyright in the United States")
    log_fetch("fed-nasa-learning", "landing", None)
    simple_card(sid="loc-teacher-resources", ver="legal-page-snapshot-2026-09-01", title="Library of Congress teacher resources and digital collections — Legal page: 'we generally do not own the rights to materials in our collections. You should determine for yourself whether or not an item is protected by copyright'; /programs/teachers/ HTTP 403", aname="Library of Congress", akind="research_institution", owner="Mixed: public-domain and third-party rights per item; LOC-authored text is a U.S. Government work", url="https://www.loc.gov/legal/", key="fed-loc-legal",
        lic=licence("unknown", "fed-loc-legal", "https://www.loc.gov/legal/", "LOC Legal — rights determined per item by the user; no blanket licence", commercial="unclear", training="unclear", redistribution="unclear", attribution="required", share_alike="does_not_apply", no_derivatives="unclear", trademark="unclear", robots_terms=robots_auto("fed-loc-robots")),
        tp=unresolved("collection items and teacher guides"), quote_re=r"we generally do not own the rights to materials in our collections")
    log_fetch("fed-loc-teachers", "landing-attempt", None, "HTTP 403"); log_fetch("fed-loc-teachers-ua", "landing-attempt", None, "HTTP 403")
    simple_card(sid="nps-education-materials", ver="disclaimer-snapshot-2026-09-01", title="National Park Service educational materials — Disclaimer: NPS-created material 'is generally considered in the public domain'; Arrowhead symbol is a registered trademark; some content protected by third-party rights", aname="National Park Service (U.S. Department of the Interior)", akind="research_institution", owner="U.S. Government work (17 U.S.C. §105) except third-party content; NPS Arrowhead trademark", url="https://www.nps.gov/aboutus/disclaimer.htm", key="fed-nps-disclaimer",
        lic=pd_lic("fed-nps-disclaimer", "https://www.nps.gov/aboutus/disclaimer.htm", "NPS Disclaimer — public domain; commercial republication must reference the original U.S. Government work (17 U.S.C. §403); trademarks excluded", robots_auto("fed-nps-robots"), attribution="required", trademark="applies"),
        tp=unresolved("NPS teacher lesson plans, photos, maps"), quote_re=r"material created by the National Park Service and presented on this website")
    log_fetch("fed-nps-teachers", "landing", None)
    simple_card(sid="nara-website-and-catalog", ver="notice-snapshot-2026-09-01", title="National Archives (archives.gov) — 'Works of the U.S. Government that have been produced by the National Archives and Records Administration are in the public domain ... available for worldwide use and reuse under the terms of the Creative Commons CC0 1.0 Universal license'; donated holdings may be restricted", aname="National Archives and Records Administration", akind="research_institution", owner="U.S. Government work / CC0 for NARA-produced works; donated or third-party holdings restricted per item", url="https://www.archives.gov/global-pages/privacy.html", key="fed-nara-privacy",
        lic=cc_licence("CC0-1.0", name_suffix="NARA Copyright, Restrictions, and Permissions Notice (CC0 for NARA-produced works; credit requested)", trademark="does_not_apply", robots_terms=robots_auto("fed-nara-robots"), effective_from=None, training="permitted"),
        tp=unresolved("catalog holdings and images obtained from other organizations"), quote_re=r"Works of the U\.S\. Government that have been produced by the National Archives")
    simple_card(sid="nara-docsteach-activities", ver="site-snapshot-2026-09-01", title="DocsTeach (NARA education) — 'Teaching activities on this site have received the CC0 Public Domain Dedication'; primary sources 'generally ... in the public domain, except as noted'; the site as a whole is CC BY-NC-SA 4.0 'except where otherwise noted'", aname="National Archives and Records Administration (Education)", akind="research_institution", owner="NARA / activity authors (CC0 dedication); site wrapper CC BY-NC-SA 4.0", url="https://docsteach.org/", key="fed-nara-docsteach",
        lic=cc_licence("CC0-1.0", name_suffix="teaching activities only (CC0 Public Domain Dedication stated on docsteach.org); the site wrapper is CC BY-NC-SA 4.0 and must not be ingested", trademark="does_not_apply", robots_terms=robots(None, "unclear", "docsteach.org robots.txt not fetched"), effective_from=None, training="permitted"),
        tp=[{"description": "Site wrapper, navigation text and any 'otherwise noted' assets are CC BY-NC-SA 4.0 — excluded", "scope": "site wrapper", "licenceIdentifier": "CC-BY-NC-SA-4.0", "status": "excluded"}, {"description": "Primary-source documents: public domain 'except as noted' — item-level check required", "scope": "documents", "status": "unresolved"}], quote_re=r"Teaching activities on this site have received the CC0 Public Domain Dedication")
    simple_card(sid="cdc-health-education-materials", ver="agency-materials-snapshot-2026-09-01", title="CDC/ATSDR website materials — 'Most of the information on the CDC and ATSDR websites is not subject to copyright, is in the public domain'; exceptions for contractor/grantee works and licensed third-party items; attribution to CDC required", aname="Centers for Disease Control and Prevention (HHS)", akind="research_institution", owner="U.S. Government work (17 U.S.C. §105) except contractor/grantee/third-party items", url="https://www.cdc.gov/other/agencymaterials.html", key="fed-cdc-materials",
        lic=pd_lic("fed-cdc-materials", "https://www.cdc.gov/other/agencymaterials.html", "CDC Use of Agency Materials — public domain with stated exceptions; attribution required", robots_auto("fed-cdc-robots"), attribution="required"),
        tp=unresolved("CDC health-education pages (e.g., BAM!, Healthy Schools)"), quote_re=r"Most of the information on the CDC and ATSDR websites is not subject to copyright")
    simple_card(sid="doe-energy-gov-education", ver="web-policies-snapshot-2026-09-01", title="U.S. Department of Energy web content — 'Government information at DOE websites is in the public domain'; acknowledgement requested; some images obtained from other organizations", aname="U.S. Department of Energy", akind="research_institution", owner="U.S. Government work (17 U.S.C. §105) except third-party images", url="https://www.energy.gov/web-policies", key="fed-energy-policies",
        lic=pd_lic("fed-energy-policies", "https://www.energy.gov/web-policies", "DOE Copyright, Restrictions and Permissions Notice — public domain; credit 'U.S. Department of Energy' requested", robots_auto("fed-energy-robots"), attribution="required"),
        tp=unresolved("energy.gov STEM pages and national-laboratory materials (laboratories are contractor-operated)"), quote_re=r"Government information at DOE websites is in the public domain")
    simple_card(sid="govinfo-us-government-publications", ver="policies-snapshot-2026-09-01", title="GovInfo (U.S. Government Publishing Office) — Public Domain & Copyright Notice quoting 17 U.S.C. §105; 'public documents can generally be reproduced'; some images are not in the public domain", aname="U.S. Government Publishing Office", akind="research_institution", owner="U.S. Government works (17 U.S.C. §105); third-party images excepted", url="https://www.govinfo.gov/about/policies", key="fed-govinfo-policies",
        lic=pd_lic("fed-govinfo-policies", "https://www.govinfo.gov/about/policies", "GovInfo Public Domain & Copyright Notice", robots_auto("fed-govinfo-robots")),
        tp=unresolved("U.S. Code, Federal Register, congressional documents (civics reference; images excepted)"), quote_re=r"The intent of the section is to place in the public domain all work of the United States Government")
    simple_card(sid="nist-educational-resources", ver="copyrights-disclaimers-snapshot-2026-09-01", title="NIST educational resources — Copyrights & Disclaimers page retrieved; general public-domain language not captured in the text extract (page refers to per-product disclaimers)", aname="National Institute of Standards and Technology", akind="research_institution", owner="U.S. Government work (17 U.S.C. §105) presumed; per-product disclaimers apply", url="https://www.nist.gov/copyrights-disclaimers", key="fed-nist-copyright",
        lic=pd_lic("fed-uscode-17-105", usc_url, "17 U.S.C. §105 (statutory basis); NIST page states 'Some material, software, etc., may have their own disclaimers'", robots_auto("fed-nist-robots"), training="unclear"),
        tp=unresolved("NIST SI/measurement education pages"))
    simple_card(sid="epa-students-resources", ver="web-policies-snapshot-2026-09-01", title="EPA students/educators resources — web policies page retrieved; no copyright statement captured in the page text", aname="U.S. Environmental Protection Agency", akind="research_institution", owner="U.S. Government work (17 U.S.C. §105) presumed; not stated on the retrieved page", url="https://www.epa.gov/students", key="fed-epa-students",
        lic=pd_lic("fed-uscode-17-105", usc_url, "17 U.S.C. §105 (statutory basis); EPA web-policies page carries no copyright notice in its text", robots_auto("fed-epa-robots"), training="unclear"),
        tp=unresolved("EPA lesson plans and images"))
    log_fetch("fed-epa-policies", "terms-page", None, "no copyright section in extracted text")
    simple_card(sid="noaa-education-resources", ver="disclaimer-snapshot-2026-09-01", title="NOAA education resources — /education and /information-technology/privacy-and-legal answered HTTP 403/404; /disclaimer retrieved with no copyright statement in its text", aname="National Oceanic and Atmospheric Administration", akind="research_institution", owner="U.S. Government work (17 U.S.C. §105) presumed; not stated on retrieved pages", url="https://www.noaa.gov/disclaimer", key="fed-noaa-disclaimer",
        lic=pd_lic("fed-uscode-17-105", usc_url, "17 U.S.C. §105 (statutory basis); NOAA-specific notice UNRETRIEVED", robots_auto("fed-noaa-robots-ua"), training="unclear"),
        tp=unresolved("NOAA lesson plans, images, videos (many produced with partners)"))
    for k in ("fed-noaa-education", "fed-noaa-legal", "fed-noaa-legal-ua", "fed-noaa-legal-2"):
        log_fetch(k, "landing-attempt", None, "HTTP 403/404")
    simple_card(sid="smithsonian-learning-lab", ver="page-attempt-2026-09-01", title="Smithsonian Institution (termsofuse, openaccess) — HTTP 403 on every attempt; NOTE: the Smithsonian is a trust instrumentality, its works are NOT automatically 17 U.S.C. §105 public domain; Open Access (CC0) applies only to designated items", aname="Smithsonian Institution", akind="research_institution", owner="Smithsonian Institution (copyright retained except CC0 Open Access items)", url="https://www.si.edu/termsofuse", key="fed-si-terms",
        lic=rne("fed-si-terms", "https://www.si.edu/termsofuse", "Terms of Use UNRETRIEVED (HTTP 403); not a §105 government work", robots_auto("fed-si-robots")), tp=unresolved("Learning Lab collections"))
    for k in ("fed-si-openaccess", "fed-si-terms-ua", "fed-si-openaccess-ua"):
        log_fetch(k, "landing-attempt", None, "HTTP 403")
    simple_card(sid="federal-reserve-education", ver="site-snapshot-2026-09-01", title="Federal Reserve Education (federalreserveeducation.org) — home retrieved; no copyright/licence statement in page text; NOTE: regional Federal Reserve Banks are not federal agencies, their materials are not §105 works", aname="Federal Reserve System (Board and Reserve Banks) — education portal", akind="nonprofit_organization", owner="Federal Reserve Banks / Board of Governors (mixed; not established)", url="https://www.federalreserveeducation.org/", key="fed-frb-education",
        lic=rne("fed-frb-education", "https://www.federalreserveeducation.org/", "No licence statement retrieved; federalreserve.gov terms-of-use page HTTP 404", robots(None, "unclear", "robots.txt not fetched")), tp=unresolved("financial-literacy lessons"))
    log_fetch("fed-frb-terms", "terms-page-attempt", None, "HTTP 404")
    simple_card(sid="neh-edsitement", ver="site-snapshot-2026-09-01", title="NEH EDSITEment humanities lesson plans — neh.gov project page retrieved; no licence statement; image credits cite third-party Creative Commons photographs", aname="National Endowment for the Humanities", akind="research_institution", owner="U.S. Government work (17 U.S.C. §105) presumed for NEH-authored text; lesson plans often authored by grantees/contractors", url="https://edsitement.neh.gov/", key="fed-nea-edsitement",
        lic=pd_lic("fed-uscode-17-105", usc_url, "17 U.S.C. §105 (statutory basis); EDSITEment-specific notice UNRETRIEVED", robots(None, "unclear", "robots.txt not fetched"), training="unclear"),
        tp=unresolved("lesson plans (grantee/contractor authorship likely), images"))
    simple_card(sid="census-statistics-in-schools", ver="site-snapshot-2026-09-01", title="U.S. Census Bureau Statistics in Schools — program page and census.gov policies page retrieved; no copyright statement captured in text", aname="U.S. Census Bureau", akind="research_institution", owner="U.S. Government work (17 U.S.C. §105) presumed", url="https://www.census.gov/programs-surveys/sis.html", key="fed-census-sis",
        lic=pd_lic("fed-uscode-17-105", usc_url, "17 U.S.C. §105 (statutory basis); Census-specific notice not captured", robots(None, "unclear", "census.gov robots.txt not fetched"), training="unclear"),
        tp=unresolved("SIS activities, data visualizations"))
    log_fetch("fed-census-policies", "terms-page", None)
    for k in ("fed-nih-policies", "fed-nih-robots", "fed-usda-policies", "fed-fema-ready-kids", "fed-nsf-policies", "fed-nsf-robots", "fed-copyright-gov-circ1", "fed-govinfo-robots"):
        log_fetch(k, "landing-attempt", None, "fetched for context; no card (403 or no K-12 instructional corpus identified)")


# ═══════════════════════════════════════════════════════════════════════
# 7. Project Gutenberg — collection, boilerplate asset, and per-item cards
# ═══════════════════════════════════════════════════════════════════════
PG_IDS = [1, 5, 11, 12, 16, 21, 45, 55, 74, 76, 84, 98, 113, 120, 205, 215, 236, 289, 514, 1228, 1257, 1342, 1400, 1661, 1952, 2591, 2701, 2781, 14474, 19942]
PG_COLLECTION_VERSION = FIX_PASS_DATE
BIBREC_FIELDS = {"Author": "author", "Title": "title", "Language": "language", "Category": "category", "Release Date": "releaseDate", "Last Update": "lastUpdate", "Copyright": "copyrightStatus", "Reading Level": "readingLevel", "Original Publication": "originalPublication", "eBook-No.": "ebookNo"}


def parse_bibrec(key: str) -> dict:
    """Parse the PG bibliographic-record table (<th>label</th><td>value</td> rows) of a fetched bibrec page."""
    b = (FETCH / f"{key}.body").read_bytes().decode("utf-8", "replace")
    rec: dict = {"subjects": [], "loccClasses": []}
    for m in re.finditer(r"<tr[^>]*>(.*?)</tr>", b, flags=re.S):
        cells = re.findall(r"<t[hd][^>]*>(.*?)</t[hd]>", m.group(1), flags=re.S)
        if len(cells) < 2:
            continue
        label = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", cells[0]))).strip()
        value = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", cells[1]))).strip()
        if label == "Subject":
            rec["subjects"].append(value)
        elif label == "LoC Class":
            rec["loccClasses"].append(value)
        elif label in BIBREC_FIELDS and BIBREC_FIELDS[label] not in rec:
            rec[BIBREC_FIELDS[label]] = value
    rec["loccClass"] = rec["loccClasses"][0] if rec["loccClasses"] else None
    return rec


def pg_iso(d: str | None) -> str | None:
    if not d:
        return None
    try:
        return datetime.strptime(d, "%b %d, %Y").strftime("%Y-%m-%d")
    except ValueError:
        return None


# ═══════════════════════════════════════════════════════════════════════
# 7. Project Gutenberg — collection, boilerplate asset, and per-item cards
#    Fix pass 2026-09-02 (reviewer P1): each item card now (a) pins its version to the bibrec 'Last Update'
#    date, (b) fingerprints the canonical UTF-8 text file (assetUrl = the exact URL the acquisition script
#    fetches: https://www.gutenberg.org/cache/epub/<id>/pg<id>.txt) and (c) uses the bibrec page as sourceUrl.
#    The 2026-09-01 bibrec fetches are kept in the fetch log as superseded rights-record evidence.
# ═══════════════════════════════════════════════════════════════════════
def gutenberg_cards() -> dict:
    rb = robots("pg-robots", "does_not_apply", "robots.txt disallows only /ebooks/search; policy/robot_access.html and terms_of_use.html: the main site is for human users — automated collection MUST use a mirror or the documented harvester (wget -w 2 -m -H https://www.gutenberg.org/robot/harvest?filetypes[]=txt) with a 2-second wait; catalog data (pg_catalog.csv) is granted to the public domain. Discovery fingerprints (2026-09-02) were 30 single-file fetches at ≤ 1 request / 3 s, one pass, identified User-Agent")
    log_fetch("pg-robot-access-2", "api-terms", quote("pg-robot-access-2", r"The Project Gutenberg website is intended for human users only", after=400))
    log_fetch("pg-terms", "terms-page", quote("pg-terms", r"This website is intended for human users only", after=400))
    pd_quote = quote("pg-permission", r"The vast majority of Project Gutenberg eBooks are in the public domain in the US", after=400)
    log_fetch("pg-permission", "licence-page", pd_quote)
    strip_quote = quote("pg-license", r"If you strip the Project Gutenberg license and all references to Project Gutenberg from the text", before=120, after=400)
    log_fetch("pg-license", "licence-page", strip_quote)
    boiler_tp = [
        {"description": "Project Gutenberg licence/trademark header and footer boilerplate (the '*** START OF THE PROJECT GUTENBERG EBOOK ... ***' / '*** END OF ... ***' blocks and every reference to Project Gutenberg) is NOT public domain — it is removed from the training payload at fetch time (ml/scripts/acquire_licensed_corpus.py strip_pg_boilerplate) and retained only as attribution evidence; see card pg-licence-trademark-boilerplate. The card's contentSha256 fingerprints the RAW file (boilerplate included); the acquisition ledger must record the raw digest (manifest provenance.contentSha256) and the stripped-payload digest separately", "scope": "header/footer per ebook", "licenceIdentifier": "custom-terms", "status": "excluded"},
        {"description": "Items whose bibrec 'Copyright' status is anything other than 'Public domain in the USA.' (copyrighted works distributed with permission) are excluded by rule and must never be fetched", "scope": "copyrighted PG items", "status": "excluded"},
        {"description": "Public-domain status is asserted for the USA only; other jurisdictions are not determined", "scope": "non-US jurisdictions", "status": "excluded"},
    ]
    build(
        source_id="pg-public-domain-k12-literature",
        version=PG_COLLECTION_VERSION,
        level="collection",
        title="Project Gutenberg — bounded K-12 sample of 30 eBooks whose bibliographic record states 'Public domain in the USA.' (each carded individually with its text-file sha256 fingerprint and bibrec 'Last Update' version pin, 2026-09-02); PG boilerplate stripped from payload, attribution retained",
        authority_name="Project Gutenberg Literary Archive Foundation",
        authority_kind="nonprofit_organization",
        rights_owner="Public domain in the USA (per item); Project Gutenberg trademark and licence boilerplate © Project Gutenberg Literary Archive Foundation (excluded)",
        jurisdiction=["US"],
        language="en",
        source_url="https://www.gutenberg.org/policy/permission.html",
        retrieval_key="pg-permission",
        lic=licence("public-domain", "pg-license", "https://www.gutenberg.org/policy/license.html", "Project Gutenberg Permission How-To + License: 'The vast majority of Project Gutenberg eBooks are in the public domain in the US ... includes any commercial use, republishing in any format, making derivative works'; 'If you strip the Project Gutenberg license and all references to Project Gutenberg from the text, you are left with a text unrestricted by U.S. intellectual property law'", commercial="permitted", training="permitted", redistribution="permitted", attribution="not_required", share_alike="does_not_apply", no_derivatives="does_not_apply", trademark="does_not_apply", robots_terms=rb, effective_from="1971-12-01", attribution_text="Text from Project Gutenberg eBook #<id> (public domain in the USA); Project Gutenberg name and licence removed from the payload as required by the PG License; attribution evidence retained in the acquisition ledger"),
        third_party=boiler_tp,
        retrieval_quote=pd_quote,
        log_note="termsEffectiveFrom = release date of PG #1 (Dec 1, 1971), the earliest item in the sample — a bound, not a licence date; collection version 2026-09-02 = the date the 30 item fingerprints were pinned",
    )
    build(
        source_id="pg-licence-trademark-boilerplate",
        version=PG_COLLECTION_VERSION,
        level="embedded_asset",
        parent=("pg-public-domain-k12-literature", PG_COLLECTION_VERSION),
        title="Project Gutenberg License text and 'Project Gutenberg' trademark boilerplate embedded in every eBook header/footer — trademark-restricted; must be stripped from the payload (excluded asset)",
        authority_name="Project Gutenberg Literary Archive Foundation",
        authority_kind="nonprofit_organization",
        rights_owner="Project Gutenberg Literary Archive Foundation (trademark 'Project Gutenberg'; licence text)",
        jurisdiction=["US"],
        language="en",
        source_url="https://www.gutenberg.org/policy/license.html",
        asset_url="https://www.gutenberg.org/policy/license.html",
        retrieval_key="pg-license",
        lic=licence("custom-terms", "pg-license", "https://www.gutenberg.org/policy/license.html", "Project Gutenberg License — governs use of the PG trademark and the licence text; commercial use of the trademark requires a royalty/permission", commercial="prohibited", training="prohibited", redistribution="unclear", attribution="required", share_alike="does_not_apply", no_derivatives="applies", trademark="applies", robots_terms=rb, effective_from="1971-12-01"),
        third_party=[],
        retrieval_quote=strip_quote,
    )
    previous = json.loads((SCR / "pg_items.r1.json").read_text())  # 2026-09-01 bibrec records (superseded)
    metadata: dict = {}
    total_text_bytes = 0
    for pid in PG_IDS:
        bkey, tkey, old_key = f"pg-bibrec-{pid}-r2", f"pg-text-{pid}", f"pg-ebook-{pid}"
        it = parse_bibrec(bkey)
        if it.get("ebookNo") != str(pid):
            raise SystemExit(f"{bkey}: bibrec eBook-No. {it.get('ebookNo')!r} != {pid}")
        bm, tm = meta(bkey), meta(tkey)
        if tm["finalUrl"] != f"https://www.gutenberg.org/cache/epub/{pid}/pg{pid}.txt" or int(tm["httpStatus"]) != 200:
            raise SystemExit(f"{tkey}: unexpected retrieval {tm['httpStatus']} {tm['finalUrl']}")
        raw = (FETCH / f"{tkey}.body").read_bytes()
        text = raw.decode("utf-8", "replace")
        markers = ("*** START OF THE PROJECT GUTENBERG EBOOK" in text) and ("*** END OF THE PROJECT GUTENBERG EBOOK" in text)
        head = text[:4096]
        title_marker = bool(it.get("title")) and re.sub(r"\W+", " ", it["title"][:24]).strip().lower() in re.sub(r"\W+", " ", head).lower()
        hdr_rel = re.search(r"Release date:\s*([^\n\[]+)", head)
        hdr_upd = re.search(r"Most recently updated:\s*([^\n\]]+)", head)
        total_text_bytes += int(tm["contentLength"])
        status = it.get("copyrightStatus") or "UNSTATED"
        is_pd = status.strip().lower().startswith("public domain in the usa")
        rel, upd = pg_iso(it.get("releaseDate")), pg_iso(it.get("lastUpdate"))
        lang = "en" if (it.get("language") or "").lower().startswith("english") else "und"
        loc = it.get("loccClass") or "not stated"
        ease = re.search(r"Reading ease score:\s*([0-9.]+)\s*\(([^)]*)\)", it.get("readingLevel") or "")
        ease_s = f"reading ease {ease.group(1)} ({ease.group(2)})" if ease else "reading level not stated"
        prev = previous.get(old_key, {})
        lic_name = (
            f"Bibrec {bm['retrievedAtUtc'][:10]} (sha256 {bm['contentSha256'][:12]}…): 'Copyright: {status}'; release {rel}; last update {upd}; "
            f"contentSha256 = raw canonical UTF-8 text file (PG boilerplate included, stripped at acquisition); PD basis re-checked against pg_catalog.csv at acquisition"
        )
        title = (
            f"Project Gutenberg #{pid}: {it.get('title')} — {it.get('author')} (bibrec 'Copyright': {status}; last update {it.get('lastUpdate')}; LoC: {loc}; {ease_s}) — "
            f"fingerprint: sha256 of pg{pid}.txt as retrieved {tm['retrievedAtUtc'][:10]}, {int(tm['contentLength']):,} B raw incl. PG boilerplate; a differing digest or a later bibrec 'Last Update' at acquisition = new card revision"
        )
        if len(title) > 500:
            raise SystemExit(f"{old_key}: title {len(title)} > 500")
        card = build(
            source_id=old_key,
            version=f"pg-{pid}-text-{upd or 'unknown'}",
            level="page_or_item",
            parent=("pg-public-domain-k12-literature", PG_COLLECTION_VERSION),
            title=title,
            authority_name="Project Gutenberg Literary Archive Foundation",
            authority_kind="nonprofit_organization",
            rights_owner="Public domain in the USA (no rights holder) per the PG bibliographic record" if is_pd else f"NOT public domain per bibrec ('{status}')",
            jurisdiction=["US"],
            language=lang,
            source_url=f"https://www.gutenberg.org/ebooks/{pid}",
            asset_url=f"https://www.gutenberg.org/cache/epub/{pid}/pg{pid}.txt",
            retrieval_key=tkey,
            retrieval_role="content-fingerprint",
            lic=licence("public-domain" if is_pd else "custom-terms", "pg-permission", "https://www.gutenberg.org/policy/permission.html", lic_name, commercial="permitted" if is_pd else "unclear", training="permitted" if is_pd else "unclear", redistribution="permitted" if is_pd else "unclear", attribution="not_required", share_alike="does_not_apply", no_derivatives="does_not_apply", trademark="does_not_apply", robots_terms=rb, effective_from=rel, attribution_text=f"{it.get('author')}. {it.get('title')}. Project Gutenberg eBook #{pid} (public domain in the USA). PG boilerplate removed from the payload."),
            third_party=boiler_tp[:1],
            retrieval_quote=quote(tkey, r"The Project Gutenberg eBook of", after=260),
            log_note=(
                f"canonical UTF-8 text file (single-file discovery fingerprint, 2026-09-02 pass, ≤ 1 request / 3 s): PG START/END markers {'found' if markers else 'NOT found'}; "
                f"bibrec title marker {'found' if title_marker else 'NOT found'} in the header; header 'Release date' = {hdr_rel.group(1).strip() if hdr_rel else 'n/a'}; header 'Most recently updated' = {hdr_upd.group(1).strip() if hdr_upd else 'n/a'}; "
                f"{'EXCEEDS the ~1 MB per-source sample guidance (recorded honestly; bytes not committed)' if int(tm['contentLength']) > 1_000_000 else 'within the ~1 MB per-source sample guidance'}"
            ),
        )
        log_fetch(
            bkey,
            f"item-rights-record:{old_key}",
            quote(bkey, r"Copyright Public domain in the USA", before=0, after=120),
            f"bibrec metadata (2026-09-02 re-fetch): language={it.get('language')}, LoC={loc}, subjects={it.get('subjects')}, readingLevel={it.get('readingLevel')}, release={it.get('releaseDate')}, lastUpdate={it.get('lastUpdate')} (2026-09-01 record said lastUpdate={prev.get('lastUpdate')}); original publication date NOT stated on the bibrec page (PD determination rests on PG's status field; verify against pg_catalog.csv 'Rights' column and the work's US first-publication year before acquisition); the bibrec page changes daily (download counters) and is NOT a content fingerprint — the card's version pins the 'Last Update' date and contentSha256 fingerprints the text file",
        )
        log_fetch(old_key, f"superseded-bibrec:{old_key}", None, f"2026-09-01 bibrec fetch, superseded on 2026-09-02 by {bkey}: the bibliographic page is volatile (download counters) and was wrongly used as the item's assetUrl/contentSha256; the item card now fingerprints {tkey}")
        metadata[old_key] = {
            "id": pid, **{k: it.get(k) for k in ("author", "title", "language", "loccClass", "copyrightStatus", "releaseDate", "lastUpdate", "originalPublication", "category", "readingLevel")}, "subjects": it["subjects"],
            "bibrecFetchKey": bkey, "bibrecSha256": bm["contentSha256"], "bibrecRetrievedAtUtc": bm["retrievedAtUtc"],
            "textFile": {"url": tm["finalUrl"], "fetchKey": tkey, "sha256": tm["contentSha256"], "bytes": int(tm["contentLength"]), "lastModified": tm.get("lastModified"), "etag": tm.get("etag"), "retrievedAtUtc": tm["retrievedAtUtc"], "pgMarkersFound": markers, "titleMarkerFound": title_marker, "headerReleaseDate": hdr_rel.group(1).strip() if hdr_rel else None, "headerMostRecentlyUpdated": hdr_upd.group(1).strip() if hdr_upd else None},
            "cardVersion": card["version"],
            "previousRecord2026_09_01": {"fetchKey": old_key, "lastUpdate": prev.get("lastUpdate"), "releaseDate": prev.get("releaseDate"), "copyrightStatus": prev.get("copyrightStatus")},
        }
    (OUT / "cli").mkdir(exist_ok=True)
    (OUT / "cli" / "gutenberg-bibrec-metadata.json").write_text(json.dumps({
        "note": "Parsed from the 2026-09-02 re-fetched bibliographic records (pg-bibrec-<id>-r2) plus the text-file fingerprint (pg-text-<id>); the 2026-09-01 records are kept under previousRecord2026_09_01. Bytes were not committed.",
        "textFilesTotalBytes": total_text_bytes,
        "items": metadata,
    }, indent=1, ensure_ascii=False) + "\n")
    return {"count": len(metadata), "totalBytes": total_text_bytes, "over1MB": sorted(k for k, v in metadata.items() if v["textFile"]["bytes"] > 1_000_000), "largest": max(metadata.values(), key=lambda v: v["textFile"]["bytes"])["textFile"]}


# ═══════════════════════════════════════════════════════════════════════
# 8. Officially supplied translated editions — scope-gap evidence only (no cards; fix pass 2026-09-02)
# ═══════════════════════════════════════════════════════════════════════
def translation_evidence() -> None:
    log_fetch("tr-ccss-espanol-sdcoe", "translation-evidence", quote("tr-ccss-espanol-sdcoe", r"The CCSSO and the CDE are involved only in granting permission to translate", before=200, after=400), "San Diego County Office of Education 'Common Core en Español' (redirected from commoncore-espanol.sdcoe.net): a CCSSO/CDE-permitted Spanish translation and linguistic augmentation of the CCSS ELA/Math standards, managed by SDCOE (not by the standards authority); page links a 'Public License' that was not fetched — no card issued; scope gap recorded in authority-graph-gaps.json")
    log_fetch("tr-tx-tea-elar", "translation-evidence", quote("tr-tx-tea-elar", r"Vertical alignment: K-12 Spanish language arts and reading TEKS", before=120, after=280), "TEA ELAR subject page: 'Spanish language arts and reading TEKS, Adopted 2017' is a distinct Spanish-language standard (SLAR), not a translation of the English TEKS; footer '© Copyright 2026 Texas Education Agency. All Rights Reserved.' — no card issued")
    log_fetch("st-la-standards", "translation-evidence", quote("st-la-standards", r"K-12 Louisiana Student Standards for ELA \(Spanish Translation\)", before=60, after=300), "doe.louisiana.gov academic-standards page lists official 'K-12 Louisiana Student Standards for ELA (Spanish Translation)' and '... Math (Spanish Translation)' PDFs (HEAD-checked only, see headOnlyAssets) — official translated editions exist; not carded in this wave")
    log_fetch("st-ca-standards", "translation-evidence", quote("st-ca-standards", r"Del kindergarten al segundo grado, artes del lenguaje", before=40, after=300), "cde.ca.gov standards page lists Spanish-language PDFs whose file names are parent_overview_*_es.pdf (parent overviews of the ELA/Math/Science standards, hosted on a CloudFront bucket) and 'Desarrollo de inglés (Spanish)' (eldspan.pdf, HEAD 404 on 2026-09-02) — NOT full Spanish editions of the standards themselves")


def head_only_assets() -> dict:
    """HEAD-only checks (no bytes) recorded from head/<key>.headers."""
    out: dict = {}
    hd = SCR / "head"
    for hf in sorted(hd.glob("*.headers")):
        key = hf.name[: -len(".headers")]
        lines = hf.read_text(errors="replace").splitlines()
        statuses = [l for l in lines if l.startswith("HTTP/") and "Connection Established" not in l]
        rec = {"key": key, "httpStatus": int(statuses[-1].split()[1]) if statuses else None, "checkedAtUtc": (hd / f"{key}.ts").read_text().strip() if (hd / f"{key}.ts").exists() else None, "note": "HEAD only; bytes not retrieved"}
        for l in lines:
            low = l.lower()
            for h, f in (("content-length:", "contentLength"), ("last-modified:", "lastModified"), ("etag:", "etag"), ("content-type:", "mediaType")):
                if low.startswith(h):
                    rec[f] = l.split(":", 1)[1].strip()
        if "contentLength" in rec:
            rec["contentLength"] = int(rec["contentLength"])
        out[key] = rec
    return out


def main() -> None:
    CARDS.mkdir(parents=True, exist_ok=True)
    for old in CARDS.glob("*.json"):
        old.unlink()
    ccss_cards()
    ngss_cards()
    state_cards()
    cpalms_card()
    im_cards()
    oer_and_national_cards()
    federal_cards()
    pg_summary = gutenberg_cards()
    translation_evidence()
    # unretrievable authorities (no bytes → no card)
    for code, (aid, name, why) in UNRETRIEVABLE_STATES.items():
        for k in [k for k in fetch_log if False]:
            pass
    # record every remaining attempt (any meta file not yet logged), including the fix-pass mishaps
    for mf in sorted(FETCH.glob("*.meta.json")):
        key = mf.name[: -len(".meta.json")]
        if key in fetch_log:
            continue
        if key.endswith(".timeout1"):
            log_fetch(key, "attempt-timed-out", None, "2026-09-02 pass: connection timed out at the egress proxy after 30 s (curl 28); retried once, sequentially, after the pass — the retry is recorded under the key without the .timeout1 suffix")
        elif key.startswith("pg-bibrec-wrongid-"):
            log_fetch(key, "attempt-mistaken-request", None, "2026-09-02 retry-script defect: the ebook id was derived by stripping non-digits from the key ('-r2' contributed a trailing 2), so this request went to an unrelated ebook; the bytes were not used anywhere; the intended bibrec page was fetched afterwards under pg-bibrec-<id>-r2. Recorded because every request made is recorded")
        else:
            log_fetch(key, "attempt-not-used-on-a-card", None)
    def shard_of(k: str) -> str:
        for pfx, name in (("st-", "states"), ("pg-", "gutenberg"), ("fed-", "federal"), ("nat-", "national-frameworks"), ("oer-", "open-publishers"), ("im-", "illustrative-mathematics"), ("our-", "illustrative-mathematics"), ("ccss-", "ccss-ngss"), ("ngss-", "ccss-ngss"), ("lic-", "licence-texts"), ("tr-", "translations")):
            if k.startswith(pfx):
                return name
        return "other"
    shards: dict[str, dict] = {}
    for k, v in sorted(fetch_log.items()):
        shards.setdefault(shard_of(k), {})[k] = {kk: vv for kk, vv in v.items() if vv not in (None, [], False)}
    (OUT / "fetch-log").mkdir(exist_ok=True)
    for old in (OUT / "fetch-log").glob("*.json"):
        old.unlink()
    for name, entries in shards.items():
        (OUT / "fetch-log" / f"{name}.json").write_text(json.dumps({"shard": name, "count": len(entries), "fetches": entries}, indent=1, ensure_ascii=False) + "\n")
    (OUT / "fetch-log.json").write_text(json.dumps({
        "generatedAtUtc": NOW,
        "method": "curl -sSL --max-time 30 --max-filesize 5000000 -D <headers> -o <body> <url> (single-page fetches through the egress proxy; ≤ 3 parallel; Project Gutenberg bibrec pages sequential with a 3 s wait); sha256sum over the received bytes. Fix pass 2026-09-02: the 30 PG bibliographic records were re-fetched and each item's canonical UTF-8 text file was fetched ONCE (sequential, 3 s wait between every request, single worker) to establish content fingerprints; two translation-evidence pages fetched; three PDFs HEAD-checked",
        "userAgents": ["aivo-cc13-rights-discovery/1 (single-page terms fetch; contact: platform operator)", "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36 aivo-cc13-rights-discovery/1 (retries of challenge-blocked hosts only)"],
        "evidenceStoreStatus": "BLOCKED_REAL_ENV — the rights-evidence object store (planned s3://aivo-rights-evidence/cc-13/{retrieval,licence}/<sha256>) is not provisioned; fetched bytes were NOT committed and exist only in the discovery session's scratchpad. Every card's evidenceObjectRef.uri uses the self-describing scheme blocked-real-env://aivo-rights-evidence/cc-13/{retrieval,licence}/<sha256> (same path as the planned store; same convention as cc-19/cc-20/cc-21) so a certifier can see from the card alone that no object was stored; evidenceObjectRef.sha256 is the measured digest of the retrieved bytes. Per-fetch records carry cardEvidenceObjectRef (what the card says) and plannedEvidenceObjectRef (the s3 location once provisioned)",
        "evidenceUriConvention": {"cards": f"{EVIDENCE_BUCKET}/{{retrieval|licence}}/<sha256>", "plannedStore": f"{PLANNED_STORE}/{{retrieval|licence}}/<sha256>", "rule": "a blocked-real-env:// URI is never a stored-object claim; provisioning + upload + digest comparison re-issues the cards with s3:// URIs as a new evidence revision"},
        "fixPass2026-09-02": {
            "reason": "independent review: PG item cards fingerprinted the volatile bibliographic page and pinned the release date, so no acquired text could bind to them",
            "gutenbergTextFiles": {**pg_summary, "profile": "30 single-file GETs of https://www.gutenberg.org/cache/epub/<id>/pg<id>.txt (the exact URL ml/scripts/acquire_licensed_corpus.py fetches), sequential, 3 s wait, identified User-Agent, one pass; bytes NOT committed", "guidanceNote": "items over 1,000,000 B exceed the ~1 MB per-source validation-sample guidance; recorded honestly, not repeated"},
            "bibrecRefetch": "30 bibliographic records re-fetched (keys pg-bibrec-<id>-r2); the 2026-09-01 records (keys pg-ebook-<id>) are kept as superseded rights-record evidence",
            "translationEvidence": "keys tr-* (2 pages) + HEAD-only PDFs in headOnlyAssets; no translation card issued — scope gap recorded",
        },
        "bytesCommitted": False,
        "unretrievableAuthoritiesWithoutCards": {code: {"authorityId": aid, "name": name, "reason": why} for code, (aid, name, why) in UNRETRIEVABLE_STATES.items()},
        "headOnlyAssets": {
            "https://corestandards.org/wp-content/uploads/2023/09/ELA_Standards1.pdf": {"httpStatus": 200, "contentLength": 1663111, "lastModified": "Thu, 21 Sep 2023 17:13:24 GMT", "etag": "\"196087-605e19c16db58\"", "note": "HEAD only; bytes not retrieved"},
            "https://corestandards.org/wp-content/uploads/2023/09/Math_Standards1.pdf": {"httpStatus": 200, "contentLength": 1242082, "lastModified": "Thu, 21 Sep 2023 17:13:25 GMT", "etag": "\"12f3e2-605e19c264c7b\"", "note": "HEAD only; bytes not retrieved"},
            "https://corestandards.org/wp-content/uploads/2023/09/ADA-Compliant-Math-Standards.pdf": {"httpStatus": 200, "contentLength": 666113, "lastModified": "Thu, 21 Sep 2023 17:13:23 GMT", "etag": "\"a2a01-605e19c09bbf5\"", "note": "HEAD only; bytes not retrieved"},
            "https://doe.louisiana.gov/docs/default-source/teacher-toolbox-resources/k-12-louisiana-student-standards-for-ela-(spanish-translation).pdf": {**head_only_assets().get("tr-la-ela-spanish-pdf", {}), "role": "translation-evidence (official Spanish translation of the Louisiana ELA standards, linked from the fetched LDOE page)"},
            "https://doe.louisiana.gov/docs/default-source/teacher-toolbox-resources/k-12-louisiana-student-standards-for-math-(spanish-translation).pdf": {**head_only_assets().get("tr-la-math-spanish-pdf", {}), "role": "translation-evidence (official Spanish translation of the Louisiana Math standards)"},
            "https://www.cde.ca.gov/sp/el/er/documents/eldspan.pdf": {**head_only_assets().get("tr-ca-eld-spanish-pdf", {}), "role": "translation-evidence attempt (CDE 'Desarrollo de inglés (Spanish)' link from the fetched standards page — HEAD 404)"},
        },
        "fieldNote": "per-fetch records omit fields that are null/empty/false (evidence_object_ref is null and bytesCommitted is false for every record — see evidenceStoreStatus)",
        "shards": {name: {"file": f"fetch-log/{name}.json", "count": len(entries)} for name, entries in sorted(shards.items())},
        "totals": {"attempts": len(fetch_log), "retrieved2xx": sum(1 for v in fetch_log.values() if v["retrievalOutcome"] == "RETRIEVED"), "unretrieved": sum(1 for v in fetch_log.values() if v["retrievalOutcome"] != "RETRIEVED")},
    }, indent=1, ensure_ascii=False) + "\n")
    (SCR / "cards_index.json").write_text(json.dumps(cards_written, indent=1))
    from collections import Counter
    print(len(cards_written), "cards;", Counter(c["suggestedClassification"] for c in cards_written))
    print(len(fetch_log), "fetch attempts logged")


if __name__ == "__main__":
    main()
