#!/usr/bin/env python3
"""CC-16 report generator — fetch log, coverage CSV, rights blockers, acquisition plan,
eval leads, authority-graph gaps, outreach packets. Reads the cards written by gen.py and
the fetch metadata; invents nothing (estimates are labelled with their basis)."""
from __future__ import annotations

import csv
import json
import re
import sys
from datetime import UTC, datetime
from pathlib import Path

sys.path.insert(0, "/tmp/claude-0/-home-user-AIVO-LEARNING-ENTERPRISE-READY/e09446ff-d20f-53af-ac94-7c2ce97cd1d4/scratchpad/cc16")
import gen  # noqa: E402  (re-runs card generation deterministically; cards already validated)

REPO, SP, EV, META, Q, HEAD_ONLY, NOW = gen.REPO, gen.SP, gen.EV, gen.META, gen.Q, gen.HEAD_ONLY, gen.NOW
CARDS = {c["sourceId"]: c for c in gen.CARDS_OUT}
text = gen.text

# ═════════════════════════════════════════════════════════════════════════════
# 1. fetch-log.json
# ═════════════════════════════════════════════════════════════════════════════
ROLES = {
    "ng-nerdc-home": ["landing", "licence-snapshot:ng-nerdc-website", "retrieval:ng-nerdc-website"],
    "ng-nerdc-robots": ["robots"], "ng-fme-home": ["landing", "retrieval:ng-fme-website-and-policies"], "ng-fme-robots": ["robots"],
    "ng-nerdc-bec-home": ["retrieval:ng-nerdc-revised-bec-2025-index"], "ng-nerdc-ssec-home": ["retrieval:ng-nerdc-revised-ssec-2025-index"],
    "ng-nerdc-curriculum": ["index"], "ng-nerdc-brief": ["index"], "ng-nerdc-publications": ["retrieval:ng-nerdc-publications-index"],
    "ng-nerdc-offerings-pdf": ["retrieval:ng-nerdc-curriculum-offerings-2025"], "ng-nerdc-press-pdf": ["retrieval:ng-nerdc-press-release-new-fg-curriculum-2025"],
    "ng-nerdc-bec-strategy-pdf": ["retrieval:ng-nerdc-revised-9-year-bec-implementation-strategy"], "ng-nerdc-jss13": ["retrieval:ng-nerdc-9-year-bec-jss1-3-subject-curricula"],
    "ng-nerdc-contact": ["contact-channel (types only; no personal data recorded)"], "ng-lmis-jss1": ["retrieval:ng-nerdc-lmis-curriculum-portal"], "ng-lmis-robots": ["robots"],
    "ng-nerdc-org": ["retrieval:ng-nerdc-ecurriculum-portal"], "ng-ecurr-robots": ["robots"], "ng-ubec-home": ["retrieval:ng-ubec-website"], "ng-ubec-robots": ["robots (Content-Signal ai-train=no)"],
    "ng-waec-home": ["retrieval:ng-waec-nigeria-website"], "ng-waec-robots": ["robots"], "ng-neco-home": ["retrieval:ng-neco-website"], "ng-neco-robots": ["robots (app shell)"],
    "za-dbe-home": ["landing"], "za-dbe-robots": ["robots"], "za-dbe-terms": ["licence-snapshot:all za-dbe-* cards", "retrieval:za-dbe-website-terms-of-use"], "za-dbe-privacy": ["privacy-statement"],
    "za-dbe-caps-tab": ["retrieval:za-dbe-caps-ncs-grades-r-12"], "za-dbe-caps-paren": ["duplicate of caps-tab (same page, .aspx route)"],
    "za-dbe-caps-foundation": ["retrieval:za-dbe-caps-foundation-phase (+ FP EHL, FP Coding&Robotics)"], "za-dbe-caps-intermediate": ["retrieval:za-dbe-caps-intermediate-phase"],
    "za-dbe-caps-senior": ["retrieval:za-dbe-caps-senior-phase"], "za-dbe-caps-fet2": ["retrieval:za-dbe-caps-fet-phase"], "za-dbe-ncs": ["index (ATPs, exemplars)"],
    "za-dbe-siyavula-ltsm": ["retrieval:za-dbe-siyavula-ltsm-endorsement-page"], "za-dbe-workbooks": ["retrieval:za-dbe-rainbow-workbooks"], "za-dbe-mindthegap": ["retrieval:za-dbe-mind-the-gap-study-guides"],
    "za-dbe-circulars": ["retrieval:za-dbe-national-circulars"], "za-dbe-ncf-birth-four": ["retrieval:za-dbe-ncf-birth-to-four"], "za-dbe-nsc-exams": ["retrieval:za-dbe-nsc-past-examination-papers"],
    "za-dbe-digital-content": ["retrieval:za-dbe-digital-content-ltsm"], "za-dbe-graded-readers": ["retrieval:za-dbe-graded-readers-big-books-hl"], "za-umalusi-home": ["retrieval:za-umalusi-website"], "za-umalusi-robots": ["robots"],
    "za-siyavula-home": ["landing (closed-copyright footer)"], "za-siyavula-robots": ["robots"], "za-siyavula-read2": ["retrieval:siyavula-open-textbooks-catalogue-za / unbranded / branded / it-cat collections"],
    "za-siyavula-tc": ["retrieval + licence-snapshot:siyavula-website-terms-and-conditions"], "za-siyavula-privacy": ["privacy-policy"], "za-siyavula-foundation": ["publisher succession evidence"],
    "za-siyavula-gr10-maths": ["retrieval:siyavula-maths-gr10-* document cards"], "za-siyavula-gr7-maths": ["retrieval:siyavula-maths-gr7a-* cards"], "za-siyavula-gr10-cat": ["CAT read-online → redirected to catalogue"],
    "lic-cc-by-30": ["licence-snapshot:CC BY 3.0 (Siyavula unbranded)"], "lic-cc-by-nd-30": ["licence-snapshot:CC BY-ND 3.0 (Siyavula branded)"], "lic-cc-by-40": ["licence-snapshot:CC BY 4.0 (African Storybook)"],
    "lic-cc-by-sa-40": ["licence text (unused)"], "lic-cc-by-nd-40": ["licence text (unused)"], "lic-cc-by-nc-sa-40": ["licence text (unused)"],
    "asb-home": ["retrieval:african-storybook-saide"], "asb-robots": ["robots"], "asb-terms": ["terms (per-story NC exceptions)"],
    "ke-kicd-home": ["landing", "licence-snapshot + retrieval:ke-kicd-website"], "ke-kicd-robots": ["robots"], "ke-kicd-designs": ["retrieval:ke-kicd-cbc-curriculum-designs-index"],
    "ke-kicd-becf": ["retrieval:ke-kicd-basic-education-curriculum-framework-2019"], "ke-kicd-ncp": ["retrieval:ke-kicd-national-curriculum-policy-2019"], "ke-kicd-cdp": ["retrieval:ke-kicd-national-curriculum-policy-2017"],
    "ke-kicd-approved-course": ["retrieval:ke-kicd-approved-course-materials-orange-book"], "ke-kicd-approved-compl": ["index"], "ke-kicd-grade-four": ["retrieval:ke-kicd-cbc-designs-grade-4"],
    "ke-kicd-grade-ten": ["retrieval:ke-kicd-cbc-designs-grade-10-senior-school"], "ke-kicd-grade-eleven": ["retrieval:ke-kicd-cbc-designs-grade-11-senior-school"], "ke-kicd-regular-designs": ["index"],
    "ke-kicd-faqs": ["FAQ (bookshop purchase statement)"], "ke-kicd-slides": ["index"], "ke-kicd-reform": ["index"], "ke-kicd-kec-service": ["index"],
    "ke-kec-home": ["retrieval:ke-kec-kenya-education-cloud"], "ke-kec-robots": ["robots"], "ke-moe-home": ["retrieval:ke-moe-website"], "ke-moe-robots": ["robots"],
}
OP_QUOTE_BY_KEY = {
    "ng-nerdc-home": Q["ng-nerdc-home"], "ng-nerdc-org": Q["ng-nerdc-org-copyright"], "ng-nerdc-press-pdf": Q["ng-nerdc-press-pdf"], "ng-fme-home": Q["ng-fme-home"],
    "ng-ubec-home": Q["ng-ubec-home"], "ng-waec-home": Q["ng-waec-home"], "ng-lmis-jss1": Q["ng-lmis-jss1"], "za-dbe-terms": Q["za-dbe-terms"], "za-dbe-caps-foundation": Q["za-dbe-caps-foundation"],
    "za-dbe-circulars": Q["za-dbe-circulars"], "za-dbe-workbooks": Q["za-dbe-workbooks"], "za-dbe-mindthegap": Q["za-dbe-mindthegap"], "za-umalusi-home": Q["za-umalusi-home"],
    "za-siyavula-home": Q["siyavula-home"], "za-siyavula-read2": Q["siyavula-read-nd-restriction"], "za-siyavula-tc": Q["siyavula-tc-cc"], "za-siyavula-gr10-maths": Q["siyavula-book-footer"],
    "asb-home": Q["asb-home"], "asb-terms": Q["asb-terms-nc"], "ke-kicd-home": Q["ke-kicd-home"], "ke-kec-home": Q["ke-kec-home"], "ke-moe-home": Q["ke-moe-home"], "ke-kicd-faqs": Q["ke-kicd-faqs"],
}
SKIP_KEYS = {"ke-kicd-g4-maths"}  # malformed-URL attempt (no request was sent)
fetches = {}
for k, m in sorted(META.items()):
    if k in SKIP_KEYS:
        continue
    st = m["httpStatus"]
    outcome = "RETRIEVED" if st and 200 <= st < 300 else "UNRETRIEVED"
    rec = {
        "requestedUrl": m["requestedUrl"], "finalUrl": m["finalUrl"], "httpStatus": st, "curlExit": m["curlExit"],
        "retrievedAtUtc": m["retrievedAtUtc"], "etag": m["etag"], "lastModified": m["lastModified"],
        "contentSha256": m["contentSha256"], "contentLength": m["contentLength"], "mediaType": m["mediaType"],
        "retrievalOutcome": outcome, "roles": ROLES.get(k, ["auxiliary"]), "evidenceStoreStatus": "BLOCKED_REAL_ENV",
        "plannedEvidenceObjectRef": f"{gen.EVSTORE}/retrieval/{m['contentSha256']}" if m["contentSha256"] else None,
    }
    if m.get("error"):
        rec["error"] = m["error"]
    if k in OP_QUOTE_BY_KEY:
        rec["operativeQuote"] = OP_QUOTE_BY_KEY[k][:400]
    fetches[k] = rec
fetch_log = {
    "generatedAtUtc": NOW,
    "method": "curl -sSL --max-time 30 --max-filesize 5000000 -D <headers> -o <body> <url> (single-page fetches through the egress proxy; ≤ 3 in parallel; identified User-Agent 'aivo-cc16-rights-discovery/1'); sha256sum over the received bytes; HEAD-only (curl -sSI[L]) for large assets — no asset bytes retrieved",
    "evidenceStoreStatus": "BLOCKED_REAL_ENV — the rights-evidence object store (planned s3://aivo-rights-evidence/cc-16/{retrieval,licence}/<sha256>) is not provisioned in this environment; fetched bytes were NOT committed and exist only in the discovery session scratchpad; every card's evidenceObjectRef is the planned content-addressed location and its sha256 is the measured digest of the bytes retrieved on 2026-09-01. The mission rule 'evidence_object_ref null' cannot be expressed in the CC-11 schema (evidenceObjectRef is required), so the planned URI convention of CC-13/CC-14 is followed and the null-equivalent is recorded HERE.",
    "bytesCommitted": False,
    "totalRequests": len(fetches),
    "totalBytesReceived": sum(f["contentLength"] for f in fetches.values()),
    "unretrievable": {
        "za-thunderbolt-kids": {"urls": ["https://www.thunderboltkids.co.za/", "https://thunderboltkids.co.za/"], "reason": "curl 60: SSL: no alternative certificate subject name matches target host name (both hosts) — no bytes; no card; DBE Siyavula page names it as the Gr 4–6 NST source"},
        "za-mstworkbooks": {"urls": ["https://www.mstworkbooks.co.za/index.html", "https://siyavula.github.io/gr7-9-websites/index.html"], "reason": "both redirect to https://mstworkbooks.co.za/index.html which answers HTTP 404 (32,270 bytes error page) — Gr 7–9 MST workbooks no longer hosted there"},
        "za-wced-eportal": {"urls": ["https://wcedeportal.co.za/"], "reason": "redirects to wcedeportal.westerncape.gov.za/home → HTTP 403 (5,582 bytes); provincial portal not carded"},
        "ke-oer-portal": {"urls": ["https://oer.kec.ac.ke/", "https://oer.kec.ac.ke/robots.txt"], "reason": "curl 60: SSL certificate problem: certificate has expired — no bytes; KICD's own OER portal could not be rights-checked"},
        "ke-knec": {"urls": ["https://www.knec.ac.ke/"], "reason": "curl 60: unable to get local issuer certificate — no bytes; examination council not carded (exam papers would be REJECTED for training regardless)"},
        "ng-lagos-state-moe": {"urls": ["https://education.lagosstate.gov.ng/"], "reason": "301 to http:// (non-TLS) placeholder page 'Your new web server is ready to use' (2,588 bytes) — no content; schema forbids http finalUrl; no card; state-level curriculum adaptation UNVERIFIED"},
        "ng-nerdc-national-language-policy": {"urls": ["https://nerdc.gov.ng/content_manager/pdf_files/national_language_policy.pdf"], "reason": "HTTP 200 but exceeds the 5 MB discovery cap (curl 63) — size unmeasured; language-policy context not extracted"},
        "ng-nerdc-assessment-manual": {"urls": ["https://nerdc.gov.ng/content_manager/pdf_files/assessment_manual.pdf"], "reason": "HTTP 200 but exceeds the 5 MB discovery cap (curl 63)"},
        "ng-nerdc-ecurriculum": {"urls": ["https://nerdc.org.ng/eCurriculum/", "https://nerdc.org.ng/eCurriculum/subjects"], "reason": "HTTP 500 (Internal server error, 1,208 bytes) — subscription portal content not reachable"},
        "ng-nerdc-lmis": {"urls": ["https://lmis.nerdcportals.com.ng/jss_1", "https://lmis.nerdcportals.com.ng/sss_1"], "reason": "HTTP 403 with an HTML subject-offering table in the body; documents behind 'Click to View' not accessible"},
        "storyweaver-pratham": {"urls": ["https://storyweaver.org.in/", "https://storyweaver.org.in/terms_and_conditions"], "reason": "HTTP 403 (bot challenge, 5.5 KB) — multilingual CC BY storybook platform (Kiswahili/Yoruba/Hausa/Igbo) not rights-checked; no card"},
        "za-dbe-caps-first-attempts": {"urls": ["https://www.education.gov.za/Curriculum/CurriculumAssessmentPolicyStatements(CAPS).aspx", "…/CAPSFET/tabid/570/Default.aspx"], "reason": "curl 35 'Recv failure: Connection reset by peer' on first attempt; both succeeded on retry (za-dbe-caps-paren, za-dbe-caps-fet2)"},
    },
    "headOnlyAssets": HEAD_ONLY,
    "fetches": fetches,
}
(EV / "fetch-log.json").write_text(json.dumps(fetch_log, indent=1, ensure_ascii=False) + "\n")

# ═════════════════════════════════════════════════════════════════════════════
# 2. coverage CSV
# ═════════════════════════════════════════════════════════════════════════════
COLS = ["authority_id", "jurisdiction_path", "framework", "version", "effective_from", "effective_to", "subject", "subject_family",
        "grades_or_stages", "languages", "coverage_state", "cc12_coverage_state", "rights_blocker", "source_card_id", "evidence_page_key",
        "http_status", "retrieved_at_utc", "notes"]
rows: list[dict] = []


def row(**kw):
    r = {c: "" for c in COLS}
    r.update(kw)
    rows.append(r)


LANG_CODE = {"Afrikaans": "af", "English": "en-ZA", "IsiNdebele": "nr", "IsiXhosa": "xh", "IsiZulu": "zu", "Sepedi": "nso", "Sesotho": "st",
             "Setswana": "tn", "Siswati": "ss", "Tshivenda": "ve", "Xitsonga": "ts", "French": "fr", "German": "de", "Mandarin": "zh", "Serbian": "sr"}


def parse_phase(key: str) -> list[tuple[str, str]]:
    """Return (section, item) pairs from a CAPS phase page whose text reads
    'Section Title item Download item Download … NextSection Title …'."""
    t = text(key)
    start = t.index("Coding and Robotics Title") if "Coding and Robotics Title" in t else t.index("Home Languages Title")
    end = t.index("CAPS Documents 2020 Amendments")
    seg = t[start:end]
    parts = seg.split(" Title ")
    section = parts[0].strip()
    out = []
    for p in parts[1:]:
        chunks = p.split(" Download")
        items = [c.strip() for c in chunks[:-1] if c.strip()]
        out.extend((section, it) for it in items)
        section = chunks[-1].strip()
    return out


ZA_PHASES = [("za-dbe-caps-foundation", "Foundation Phase", "R-3", "za-dbe-caps-foundation-phase"),
             ("za-dbe-caps-intermediate", "Intermediate Phase", "4-6", "za-dbe-caps-intermediate-phase"),
             ("za-dbe-caps-senior", "Senior Phase", "7-9", "za-dbe-caps-senior-phase"),
             ("za-dbe-caps-fet2", "FET Phase", "10-12", "za-dbe-caps-fet-phase")]
za_count = 0
for key, phase, grades, cardid in ZA_PHASES:
    for section, item in parse_phase(key):
        sec = section.replace("NON LANGUAGES IN ENGLISH", "Nonlanguages in English")
        if sec.startswith(("Home Language", "First Additional", "Second Additional")):
            subject = f"{sec.replace(': Draft','')} — {item}"
            lang = LANG_CODE.get(item, "UNVERIFIED")
            fam = "language"
        elif "Afrikaans" in sec:
            subject, lang, fam = item, "af", "non-language"
        elif sec.startswith("Coding"):
            subject, lang, fam = "Coding and Robotics", "en-ZA", "non-language"
        else:
            subject, lang, fam = item, "en-ZA", "non-language"
        draft = " (Draft)" if "Draft" in sec else ""
        row(authority_id="za-dbe", jurisdiction_path="ZA", framework="CAPS / NCS Grades R-12", version="ncs-caps-2012 (+ amendments 2020/2024/2025 listed)",
            effective_from="2012-01 (page: amendments 'coming into effect in January 2012')", effective_to="", subject=subject + draft, subject_family=fam,
            grades_or_stages=f"{phase} Grades {grades}", languages=lang, coverage_state="source_discovered", cc12_coverage_state="registered",
            rights_blocker="CUSTOM_TERMS_ALL_RIGHTS_RESERVED", source_card_id=cardid, evidence_page_key=key, http_status=META[key]["httpStatus"],
            retrieved_at_utc=META[key]["retrievedAtUtc"], notes="CAPS PDF listed on the phase page (LinkClick file ticket); per-PDF card pending; bytes not retrieved")
        za_count += 1
# two HEAD-checked CAPS PDFs
for cid, subj, lang, note in [("za-dbe-caps-fp-english-home-language", "Home Language — English (PDF, 2,007,018 B, 2015-01-27)", "en-ZA", "HEAD-checked PDF; document card exists"),
                              ("za-dbe-caps-fp-coding-and-robotics-2025", "Coding and Robotics (PDF Final 2025, 15,129,359 B, 2025-10-27)", "en-ZA", "HEAD-checked PDF; document card exists; newest CAPS")]:
    row(authority_id="za-dbe", jurisdiction_path="ZA", framework="CAPS / NCS Grades R-12", version="ncs-caps-2012" if "English" in subj else "final-2025",
        effective_from="2012-01" if "English" in subj else "UNVERIFIED (file dated 2025-10-27)", subject=subj, subject_family="language" if "English" in subj else "non-language",
        grades_or_stages="Foundation Phase Grades R-3", languages=lang, coverage_state="source_discovered", cc12_coverage_state="registered",
        rights_blocker="CUSTOM_TERMS_ALL_RIGHTS_RESERVED", source_card_id=cid, evidence_page_key="za-dbe-caps-foundation", http_status=200,
        retrieved_at_utc=META["za-dbe-caps-foundation"]["retrievedAtUtc"], notes=note)
for cid, fw, subj, grades, langs, blocker, note in [
    ("za-dbe-ncf-birth-to-four", "National Curriculum Framework Birth to Four", "Early learning (NCF)", "Birth–4 (pre-Grade R)", "en-ZA|af|nr|xh|zu|nso|st|tn|ss|ve|ts", "CUSTOM_TERMS_ALL_RIGHTS_RESERVED", "11-language PDFs listed; not fetched"),
    ("za-dbe-rainbow-workbooks", "DBE Rainbow Workbooks (CAPS-aligned)", "Language and Mathematics workbooks", "Grades R-9", "en-ZA|af|nr|xh|zu|nso|st|tn|ss|ve|ts", "CUSTOM_TERMS_ALL_RIGHTS_RESERVED|THIRD_PARTY_UNRESOLVED", "free distribution ≠ licence"),
    ("za-dbe-graded-readers-big-books-hl", "DBE Graded Readers / Big Books HL", "Early reading (Home Language)", "Foundation Phase", "en-ZA|af|nr|xh|zu|nso|st|tn|ss|ve|ts", "CUSTOM_TERMS_ALL_RIGHTS_RESERVED|THIRD_PARTY_UNRESOLVED", "Books 1-8 per language"),
    ("za-dbe-mind-the-gap-study-guides", "Mind the Gap (2nd ed., CAPS-aligned)", "Grade 12 study guides (languages/literature + subjects)", "Grade 12", "en-ZA|af|nr|xh|zu|nso|st|tn|ss|ve|ts", "CUSTOM_TERMS_ALL_RIGHTS_RESERVED|THIRD_PARTY_UNRESOLVED|ANSWER_KEYS", "set-work literature quoted"),
    ("za-dbe-digital-content-ltsm", "DBE Digital Content (LTSM)", "NST Gr 4-6; Technical Maths/Science Gr 10", "Grades 4-6, 10", "en-ZA|af", "CUSTOM_TERMS_ALL_RIGHTS_RESERVED|THIRD_PARTY_UNRESOLVED", "Siyavula/Thunderbolt-derived copies under DBE terms"),
    ("za-dbe-nsc-past-examination-papers", "NSC examinations", "Past papers + memoranda (all NSC subjects)", "Grade 12", "en-ZA|af", "EXAM_PAPERS_ANSWER_KEYS|CUSTOM_TERMS_ALL_RIGHTS_RESERVED", "never adaptation data"),
    ("za-dbe-national-circulars", "CAPS amendments (circulars)", "S13/2025 Mathematics core; S9/2025 CAT & IT CAPS update; S19/2025 ATPs", "Grades R-12", "en-ZA", "CUSTOM_TERMS_ALL_RIGHTS_RESERVED", "version-tracking evidence"),
]:
    row(authority_id="za-dbe", jurisdiction_path="ZA", framework=fw, version=CARDS[cid]["version"], effective_from="UNVERIFIED", subject=subj, subject_family="mixed",
        grades_or_stages=grades, languages=langs, coverage_state="source_discovered", cc12_coverage_state="registered", rights_blocker=blocker, source_card_id=cid,
        evidence_page_key=gen.QUOTES.get(cid, ""), http_status=CARDS[cid]["retrievalEvidence"]["httpStatus"], retrieved_at_utc=CARDS[cid]["retrievalEvidence"]["retrievedAtUtc"], notes=note)
row(authority_id="za-umalusi (proposed)", jurisdiction_path="ZA", framework="Quality assurance / NSC certification (regulator)", version="site-2026-09-01", subject="n/a (regulator)", subject_family="n/a",
    grades_or_stages="GENFET", languages="en-ZA", coverage_state="source_discovered", cc12_coverage_state="not in graph", rights_blocker="RNE", source_card_id="za-umalusi-website",
    evidence_page_key="za-umalusi-home", http_status=200, retrieved_at_utc=META["za-umalusi-home"]["retrievedAtUtc"], notes="not a content source; selectable=false proposed")
# Siyavula (publisher rows keyed to za-dbe framework)
SV_ROWS = [
    ("Mathematics", "7-9", "en-ZA|af", "CC_BY_ND_ONLY", "siyavula-branded-cc-by-nd-3-editions", "ONLY branded CC-BY-ND PDFs (7A/7B…9B) — no unbranded edition → REJECTED for adaptation"),
    ("Mathematics", "10-12", "en-ZA|af", "TRADEMARK_CARVEOUT|IMAGES_UNRESOLVED", "siyavula-unbranded-cc-by-3-editions", "unbranded CC-BY ePUB exists (En/Af); branded PDF/ePUB CC-BY-ND separately REJECTED"),
    ("Mathematical Literacy", "10", "en-ZA|af", "TRADEMARK_CARVEOUT|IMAGES_UNRESOLVED", "siyavula-unbranded-cc-by-3-editions", "unbranded CC-BY ePUB listed"),
    ("Physical Sciences", "10-12", "en-ZA|af", "TRADEMARK_CARVEOUT|IMAGES_UNRESOLVED", "siyavula-unbranded-cc-by-3-editions", "Gr 10 unbranded ePUB English only; Gr 11-12 En/Af"),
    ("Life Sciences", "10", "en-ZA|af", "TRADEMARK_CARVEOUT|IMAGES_UNRESOLVED", "siyavula-unbranded-cc-by-3-editions", "unbranded CC-BY ePUB listed"),
    ("Natural Sciences", "4-9", "en-ZA|af", "TRADEMARK_CARVEOUT|IMAGES_UNRESOLVED", "siyavula-unbranded-cc-by-3-editions", "A+B combined unbranded ePUB listed per grade"),
    ("Teacher's guides (all subjects)", "4-12", "en-ZA|af", "CC_BY_ND_ONLY", "siyavula-branded-cc-by-nd-3-editions", "PDF CC-BY-ND only"),
    ("Information Technology; Computer Applications Technology", "10-12", "en-ZA", "CLOSED_COPYRIGHT_MTN", "siyavula-it-cat-closed-mtn", "closed licence; REJECTED"),
]
for subj, grades, langs, blocker, cid, note in SV_ROWS:
    row(authority_id="za-dbe (framework owner); publisher: Siyavula", jurisdiction_path="ZA", framework="CAPS-aligned open textbooks (Siyavula)", version=CARDS[cid]["version"], effective_from="UNVERIFIED (files Last-Modified 2026-08-04)",
        subject=subj, subject_family="math" if "Math" in subj else ("science" if "Science" in subj else "other"), grades_or_stages=f"Grades {grades}", languages=langs,
        coverage_state="source_discovered", cc12_coverage_state="registered", rights_blocker=blocker, source_card_id=cid, evidence_page_key="za-siyavula-read2", http_status=200,
        retrieved_at_utc=META["za-siyavula-read2"]["retrievedAtUtc"], notes=note)
row(authority_id="za-dbe (framework owner); publisher: Siyavula/Thunderbolt Kids", jurisdiction_path="ZA", framework="CAPS-aligned NST (Thunderbolt Kids)", version="UNVERIFIED", subject="Natural Sciences and Technology", subject_family="science",
    grades_or_stages="Grades 4-6", languages="en-ZA|af", coverage_state="registered", cc12_coverage_state="registered", rights_blocker="UNRETRIEVED_TLS", source_card_id="", evidence_page_key="za-thunderbolt-home",
    http_status="", retrieved_at_utc=META["za-thunderbolt-home"]["retrievedAtUtc"], notes="TLS name mismatch; no card; only DBE copies seen (za-dbe-digital-content-ltsm)")
row(authority_id="publisher: Saide (African Storybook)", jurisdiction_path="ZA (pan-African)", framework="Open early-reading storybooks (not a curriculum)", version="site-2026-09-01", subject="Early reading / literacy", subject_family="reading",
    grades_or_stages="early grades", languages="305 languages incl. en|sw|yo|ha|ig|zu|xh|af|st|tn|nso|ki|luo|kam", coverage_state="source_discovered", cc12_coverage_state="n/a (publisher)",
    rights_blocker="PER_STORY_NC_UNRESOLVED|TRADEMARK_UNCLEAR|PERSONAL_DATA_POSSIBLE", source_card_id="african-storybook-saide", evidence_page_key="asb-home", http_status=200,
    retrieved_at_utc=META["asb-home"]["retrievedAtUtc"], notes="CC BY 4.0 site licence; NC stories must be identified per item")

# Nigeria — from the offerings PDF (revised 2025) and the 9-year BEC JSS listing
NG_LEVELS = [("Primary 1- 3", "Primary 1-3 (Basic 1-3)", "Primary 4- 6"), ("Primary 4- 6", "Primary 4-6 (Basic 4-6)", "Junior Secondary School 1-3"),
             ("Junior Secondary School 1-3", "JSS 1-3 (Basic 7-9)", "SENIOR SECONDARY CURRICULUM OFFERING")]
t = text("ng-nerdc-offerings-pdf")


def ng_subjects(seg: str) -> list[str]:
    items = re.findall(r"(?:^|\s)\d{1,2} ([A-Z][^0-9]+?)(?= \d{1,2} [A-Z]|$| Minimum| Note:)", seg)
    return [i.strip() for i in items if i.strip()]


NG_LANG_SUBJ = {"Nigerian Languages (One Nigerian Language)": "ha|ig|yo (one Nigerian language)", "Arabic Language (Optional)": "ar", "French (Optional)": "fr", "French (optional)": "fr",
                "Arabic Language (optional)": "ar", "Hausa Language": "ha", "Igbo Language": "ig", "Yoruba Language": "yo"}
ng_count = 0
for start, label, end in NG_LEVELS:
    seg = t[t.index(start) + len(start): t.index(end)]
    for subj in ng_subjects(seg):
        subj = re.sub(r"\s+", " ", subj)
        if subj.startswith(("Trade subjects", "Note")):
            continue
        row(authority_id="ng-nerdc", jurisdiction_path="NG", framework="NERDC New Revised Basic Education Curriculum (BEC)", version="2025-revised (subject offerings PDF created 2025-09-08)",
            effective_from="phased: Primary 1 / Primary 4 / JSS1 cohorts 'as the revised Curricula are unveiled' (press release; calendar date UNVERIFIED)", subject=subj, subject_family="language" if subj in NG_LANG_SUBJ or "English" in subj else "non-language",
            grades_or_stages=label, languages=NG_LANG_SUBJ.get(subj, "en-NG"), coverage_state="source_discovered", cc12_coverage_state="content_grounded (math, ela only; catalogue)",
            rights_blocker="RNE|PORTAL_ACCESS_403_OR_SUBSCRIPTION", source_card_id="ng-nerdc-curriculum-offerings-2025", evidence_page_key="ng-nerdc-offerings-pdf", http_status=200,
            retrieved_at_utc=META["ng-nerdc-offerings-pdf"]["retrievedAtUtc"], notes="subject listed in the approved offerings; curriculum document itself only via LMIS (403) / e-Curriculum subscription")
        ng_count += 1
ss = t[t.index("SENIOR SECONDARY CURRICULUM OFFERING"):]
for field, subjects in [("Core and Compulsory", "English Language, General Mathematics, One Trade subject, Citizenship and Heritage Studies, Digital Technologies"),
                        ("Science", "Biology, Chemistry, Physics, Agriculture, Further Mathematics, Physical Education, Health Education, Foods & Nutrition, Geography, Technical Drawing"),
                        ("Humanities", "Nigerian History, Government, Christian Religious Studies, Islamic Studies, One Nigerian language, French, Arabic, Visual Arts, Music, Literature in English, Home Management, Catering craft"),
                        ("Business", "Accounting, Commerce, Marketing, Economics")]:
    for s in subjects.split(", "):
        assert s.split(" ")[0] in ss, s
        lang = {"One Nigerian language": "ha|ig|yo", "French": "fr", "Arabic": "ar"}.get(s, "en-NG")
        row(authority_id="ng-nerdc", jurisdiction_path="NG", framework="NERDC New Revised Senior Secondary Education Curriculum (SSEC)", version="2025-revised (subject offerings PDF created 2025-09-08)",
            effective_from="phased from SS1 cohort (calendar date UNVERIFIED)", subject=f"{s} ({field})", subject_family="language" if lang != "en-NG" or "English" in s else "non-language", grades_or_stages="SSS 1-3",
            languages=lang, coverage_state="source_discovered", cc12_coverage_state="registered", rights_blocker="RNE|PORTAL_ACCESS_403_OR_SUBSCRIPTION", source_card_id="ng-nerdc-curriculum-offerings-2025",
            evidence_page_key="ng-nerdc-offerings-pdf", http_status=200, retrieved_at_utc=META["ng-nerdc-offerings-pdf"]["retrievedAtUtc"], notes="senior secondary offering")
        ng_count += 1
for s in ["Arabic", "Basic Science and Technology", "Business Studies", "Christian Religious Studies (CRS)", "Culture and Creative Arts (CCA)", "English Studies", "French", "Hausa", "History", "Igbo", "Islamic Studies", "Mathematics", "National Values", "Pre Vocational Studies", "Yoruba"]:
    assert s in text("ng-nerdc-jss13"), s
    lang = {"Arabic": "ar", "French": "fr", "Hausa": "ha", "Igbo": "ig", "Yoruba": "yo"}.get(s, "en-NG")
    row(authority_id="ng-nerdc", jurisdiction_path="NG", framework="NERDC 9-Year Basic Education Curriculum (prior edition)", version="9-year BEC (edition date UNVERIFIED; e-Curriculum: 'in use across the country since 2015')",
        effective_from="UNVERIFIED", effective_to="superseded cohort-by-cohort by the 2025 revision (UNVERIFIED)", subject=s, subject_family="language" if lang != "en-NG" or "English" in s else "non-language", grades_or_stages="JSS 1-3",
        languages=lang, coverage_state="source_discovered", cc12_coverage_state="registered", rights_blocker="RNE|ECURRICULUM_500", source_card_id="ng-nerdc-9-year-bec-jss1-3-subject-curricula",
        evidence_page_key="ng-nerdc-jss13", http_status=200, retrieved_at_utc=META["ng-nerdc-jss13"]["retrievedAtUtc"], notes="listed with foreword; document link → e-Curriculum (HTTP 500)")
    ng_count += 1
for aid, fw, cid, key, blocker, note in [("ng-nerdc", "One Year Pre-Primary Education Curriculum and Teachers' Guide", "ng-nerdc-website", "ng-nerdc-home", "RNE|NOT_FETCHED", "named on landing page; document not fetched"),
                                          ("ng-nerdc", "Accelerated Basic Education Curriculum (ABEP)", "ng-nerdc-publications-index", "ng-nerdc-publications", "RNE|NOT_FETCHED", "PDF listed; not fetched"),
                                          ("ng-nerdc", "National Language Policy; Sociolinguistic Survey", "ng-nerdc-publications-index", "ng-nerdc-publications", "RNE|EXCEEDS_5MB_CAP", "language-of-instruction policy context; > 5 MB"),
                                          ("ng-fme (proposed)", "National Policy on Education (2026/01 PDF)", "ng-fme-website-and-policies", "ng-fme-home", "RNE|NOT_FETCHED", "policy, not curriculum"),
                                          ("ng-ubec (proposed)", "UBE intervention (ECCDE/primary/JSS)", "ng-ubec-website", "ng-ubec-home", "ROBOTS_NO_AI|RNE", "Content-Signal ai-train=no"),
                                          ("ng-waec (proposed)", "WASSCE (exam board)", "ng-waec-nigeria-website", "ng-waec-home", "RNE|EXAM_BOARD", "syllabi/papers not on site"),
                                          ("ng-neco (proposed)", "SSCE/BECE (exam board)", "ng-neco-website", "ng-neco-home", "UNRETRIEVED_SHELL|EXAM_BOARD", "JS shell")]:
    row(authority_id=aid, jurisdiction_path="NG", framework=fw, version=CARDS[cid]["version"], effective_from="UNVERIFIED", subject="n/a", subject_family="n/a", grades_or_stages="n/a", languages="en-NG",
        coverage_state="source_discovered", cc12_coverage_state="registered" if aid == "ng-nerdc" else "not in graph", rights_blocker=blocker, source_card_id=cid, evidence_page_key=key,
        http_status=META[key]["httpStatus"], retrieved_at_utc=META[key]["retrievedAtUtc"], notes=note)
row(authority_id="ng-la (state) — not in graph", jurisdiction_path="NG/NG-LA", framework="State implementation of NERDC curricula (Lagos)", version="UNVERIFIED", effective_from="UNVERIFIED", subject="n/a", subject_family="n/a",
    grades_or_stages="n/a", languages="en-NG|yo", coverage_state="registered", cc12_coverage_state="registered (subdivision default ng-nerdc)", rights_blocker="UNRETRIEVED_PLACEHOLDER_HTTP", source_card_id="", evidence_page_key="ng-lagos-moe",
    http_status=200, retrieved_at_utc=META["ng-lagos-moe"]["retrievedAtUtc"], notes="education.lagosstate.gov.ng is a placeholder server page over http; other 35 states + FCT not enumerated (no state curriculum portals discovered)")

# Kenya
KE_G4 = ["Agriculture", "Arabic", "Creative Arts", "CRE", "English", "French", "German", "HRE", "Indigenous Language", "IRE", "Kiswahili", "Mandarin", "Mathematics", "Science & Technology", "Social Studies"]
for s in KE_G4:
    assert s in text("ke-kicd-grade-four"), s
    lang = {"Arabic": "ar", "French": "fr", "German": "de", "Mandarin": "zh", "Kiswahili": "sw-KE", "Indigenous Language": "indigenous (unspecified)"}.get(s, "en-KE")
    row(authority_id="ke-kicd", jurisdiction_path="KE", framework="CBC (Basic Education Curriculum Framework)", version="designs-2026-09-01 (BECF 2019 file; design edition UNVERIFIED)", effective_from="UNVERIFIED",
        subject=s, subject_family="language" if lang != "en-KE" or s == "English" else "non-language", grades_or_stages="Grade 4 (Upper Primary)", languages=lang, coverage_state="source_discovered", cc12_coverage_state="registered",
        rights_blocker="RNE|GOOGLE_DRIVE_HOSTED", source_card_id="ke-kicd-cbc-designs-grade-4", evidence_page_key="ke-kicd-grade-four", http_status=200, retrieved_at_utc=META["ke-kicd-grade-four"]["retrievedAtUtc"],
        notes="design embedded as Google Drive preview")
for g, key, cid in [("Grade 10 (Senior School)", "ke-kicd-grade-ten", "ke-kicd-cbc-designs-grade-10-senior-school"), ("Grade 11 (Senior School)", "ke-kicd-grade-eleven", "ke-kicd-cbc-designs-grade-11-senior-school")]:
    for s in ["Applied Sciences", "Arts & Sports", "Foreign Languages", "Humanities", "Languages", "Pure Sciences", "Religious Education", "Technical Studies"]:
        assert s in text(key), s
        row(authority_id="ke-kicd", jurisdiction_path="KE", framework="CBC Senior School pathways (Competency Based Education)", version="designs-2026-09-01 (edition UNVERIFIED; Grade 10 cohort 2026)", effective_from="2026 (Grade 10 placement notices on MoE site; exact date UNVERIFIED)",
            subject=f"{s} (pathway/learning-area group; 39 designs across groups)", subject_family="language" if s in ("Languages", "Foreign Languages") else "non-language", grades_or_stages=g,
            languages="en-KE|sw-KE" if s == "Languages" else ("ar|fr|de|zh" if s == "Foreign Languages" else "en-KE"), coverage_state="source_discovered", cc12_coverage_state="registered",
            rights_blocker="RNE|GOOGLE_DRIVE_HOSTED", source_card_id=cid, evidence_page_key=key, http_status=200, retrieved_at_utc=META[key]["retrievedAtUtc"], notes="designs embedded as Google Drive previews; per-subject titles not extracted")
for stage, note, key, cid in [("PP1-PP2 (Pre-Primary)", "pre-primary designs URL 404; KEC lists PP1/PP2", "ke-kicd-pp", "ke-kicd-cbc-curriculum-designs-index"),
                              ("Grades 1-3 (Lower Primary)", "grade-one designs URL 404; 'Lower Primary Designs' linked from regular-designs page (not fetched)", "ke-kicd-grade-one", "ke-kicd-cbc-curriculum-designs-index"),
                              ("Grades 5-9", "design pages exist per index (not fetched); KEC lists Grades 5-9 CBC/SNE", "ke-kicd-designs", "ke-kicd-cbc-curriculum-designs-index"),
                              ("Grade 12 (Senior School)", "index lists 'Grade Twelve' (not fetched)", "ke-kicd-designs", "ke-kicd-cbc-curriculum-designs-index"),
                              ("Form 1-4 (8-4-4 legacy)", "KEC still serves Form 1-4 8-4-4 courses (login)", "ke-kec-home", "ke-kec-kenya-education-cloud"),
                              ("SNE (HI/PI/VI) PP1-Grade 10", "SNE designs listed per impairment on index", "ke-kicd-designs", "ke-kicd-cbc-curriculum-designs-index")]:
    row(authority_id="ke-kicd", jurisdiction_path="KE", framework="CBC / 8-4-4 (legacy)", version="UNVERIFIED", effective_from="UNVERIFIED", subject="all (not enumerated)", subject_family="mixed", grades_or_stages=stage,
        languages="en-KE|sw-KE", coverage_state="registered" if META[key]["httpStatus"] != 200 else "source_discovered", cc12_coverage_state="registered", rights_blocker="RNE|NOT_ENUMERATED", source_card_id=cid,
        evidence_page_key=key, http_status=META[key]["httpStatus"], retrieved_at_utc=META[key]["retrievedAtUtc"], notes=note)
for aid, fw, cid, key, blocker, note in [("ke-kicd", "Basic Education Curriculum Framework (2019 file)", "ke-kicd-basic-education-curriculum-framework-2019", "ke-kicd-becf", "RNE", "HEAD 3,025,561 B"),
                                          ("ke-kicd", "National Curriculum Policy (revised 2019-05-09)", "ke-kicd-national-curriculum-policy-2019", "ke-kicd-ncp", "RNE", "HEAD 2,161,500 B"),
                                          ("ke-kicd", "National Curriculum Policy (2017)", "ke-kicd-national-curriculum-policy-2017", "ke-kicd-cdp", "RNE", "HEAD 918,616 B"),
                                          ("ke-kicd", "Orange Book (approved course materials; commercial publishers)", "ke-kicd-approved-course-materials-orange-book", "ke-kicd-approved-course", "RNE|COMMERCIAL_PUBLISHERS", "lists only"),
                                          ("ke-kicd (KEC)", "Kenya Education Cloud (Moodle; login)", "ke-kec-kenya-education-cloud", "ke-kec-home", "RNE|LOGIN_GATED|THIRD_PARTY_UNRESOLVED", "OER portal TLS expired"),
                                          ("ke-moe (proposed)", "Ministry of Education policies/circulars", "ke-moe-website", "ke-moe-home", "RNE", "not curriculum"),
                                          ("ke-knec (proposed)", "KCSE/KPSEA/KJSEA (exam council)", "", "ke-knec-home", "UNRETRIEVED_TLS|EXAM_BOARD", "no card")]:
    row(authority_id=aid, jurisdiction_path="KE", framework=fw, version=CARDS[cid]["version"] if cid else "UNVERIFIED", effective_from="UNVERIFIED", subject="n/a", subject_family="n/a", grades_or_stages="n/a", languages="en-KE|sw-KE",
        coverage_state="source_discovered" if cid else "registered", cc12_coverage_state="registered" if aid.startswith("ke-kicd") else "not in graph", rights_blocker=blocker, source_card_id=cid, evidence_page_key=key,
        http_status=META[key]["httpStatus"], retrieved_at_utc=META[key]["retrievedAtUtc"], notes=note)

with open(EV / "ng-za-ke-authority-coverage.csv", "w", newline="") as f:
    w = csv.DictWriter(f, fieldnames=COLS)
    w.writeheader()
    for r in rows:
        w.writerow(r)
print(f"coverage rows: {len(rows)} (ZA CAPS PDFs enumerated: {za_count}; NG subjects: {ng_count})")
legend = {
    "coverage_state": "CC-12 vocabulary: registered → source_discovered (an official page/document was retrieved and carded) → reference_ingested → … ; NOTHING here is training_eligible or certified",
    "cc12_coverage_state": "the state the CC-12 graph reports today (ng-nerdc: content_grounded for math/ela from the vendored catalogue only)",
    "rights_blocker": {
        "RNE": "rights-not-established: only an 'All rights reserved' notice; explicit written grant required",
        "CUSTOM_TERMS_ALL_RIGHTS_RESERVED": "an explicit Terms-of-Use page reserves all rights (DBE)",
        "PORTAL_ACCESS_403_OR_SUBSCRIPTION": "the curriculum document is only reachable via a 403-answering portal or a paid read-only subscription",
        "ECURRICULUM_500": "document link resolves to the NERDC e-Curriculum portal which answered HTTP 500",
        "GOOGLE_DRIVE_HOSTED": "document served as an embedded Google Drive preview — Google's terms govern automated download",
        "CC_BY_ND_ONLY": "only no-derivatives (branded) editions exist — cannot enter adaptation data",
        "TRADEMARK_CARVEOUT|IMAGES_UNRESOLVED": "CC BY text but trademarks excluded and per-image licences not enumerated — HOLD until a text-only, mark-stripped edition is digested",
        "CLOSED_COPYRIGHT_MTN": "closed licence stated by the publisher",
        "EXAM_PAPERS_ANSWER_KEYS / ANSWER_KEYS / EXAM_BOARD": "examination material — never adaptation data",
        "THIRD_PARTY_UNRESOLVED": "embedded third-party works not separated",
        "ROBOTS_NO_AI": "robots.txt Content-Signal ai-train=no / AI-crawler Disallow",
        "UNRETRIEVED_*": "no usable bytes (TLS failure, placeholder page, JS shell, 404); no card",
        "EXCEEDS_5MB_CAP": "asset larger than the discovery fetch cap; not measured",
        "LOGIN_GATED": "content behind authentication",
        "COMMERCIAL_PUBLISHERS": "the listed items are commercial publisher works",
        "PER_STORY_NC_UNRESOLVED": "some items carry a non-commercial restriction; per-item licence read required",
        "NOT_ENUMERATED / NOT_FETCHED": "known to exist from an index page; not fetched in this wave",
    },
    "version": "exact edition where the page/file states one; otherwise a dated snapshot label; 'UNVERIFIED' is written rather than guessed",
    "languages": "BCP-47 where the page evidences the language of the document; 'ha|ig|yo' = Hausa/Igbo/Yoruba (one Nigerian language)",
}
(EV / "ng-za-ke-authority-coverage.legend.json").write_text(json.dumps(legend, indent=1, ensure_ascii=False) + "\n")

# ═════════════════════════════════════════════════════════════════════════════
# 3. rights-blockers.json
# ═════════════════════════════════════════════════════════════════════════════
GRANT_GOV = ("Written licence from the authority (or a national open-government/open-data licence expressly covering these curriculum documents) that names: commercial model training; creation and retention of derived model weights; evaluation use; storage/retention period and deletion on revocation; attribution wording; revocation notice and effect on trained models; governing law; the exact editions/versions and languages covered; and permission for a low-rate identified fetcher or delivery of an official bulk copy")
CONTACT = {
    "ng-nerdc": "NERDC — Office of the Executive Secretary / Curriculum Development Centre general enquiry channel (info@ mailbox and switchboard listed on nerdc.gov.ng contact page; no personal contact recorded)",
    "ng-fme": "Federal Ministry of Education general info mailbox/switchboard (education.gov.ng footer)",
    "ng-ubec": "UBEC 'Contact Us' form / general mailbox (ubec.gov.ng)",
    "ng-waec": "WAEC Nigeria National Office contact page",
    "ng-neco": "NECO — not retrievable (JS shell)",
    "za-dbe": "DBE Call Centre / general mailbox and the Curriculum branch (education.gov.za footer: callcentre@ mailbox, switchboard); PAIA/copyright permissions via the Department's legal services",
    "za-umalusi": "Umalusi general info mailbox (footer)",
    "siyavula": "Siyavula 'Contact us' / info@ mailbox named in the T&C ('If You want permission to copy the material You should write to' the info mailbox); Siyavula Foundation for rights-holder succession",
    "asb": "African Storybook (Saide) general mailbox named on the site footer/terms",
    "ke-kicd": "KICD general enquiry mailbox/switchboard (info@ listed on kicd.ac.ke) and the KICD Publishing & Production / bookshop channel; Kenya Education Cloud help-and-support",
    "ke-moe": "Ministry of Education Kenya general info mailbox (education.go.ke)",
}
REC = {}
for sid, c in CARDS.items():
    sug = c["automation"]["suggestedClassification"]
    iss = c["automation"]["issues"]
    if sid.startswith("siyavula-unbranded") or sid.startswith(("siyavula-maths-gr10-unbranded", "siyavula-maths-gr12-unbranded", "siyavula-physical-sciences-gr10-unbranded", "siyavula-maths-gr10-read-online")):
        rec = "HOLD_RIGHTS_UNCLEAR → TRAINING_CANDIDATE only for a NEW evidence version consisting of a text-only, mark-stripped, image-excluded derived edition (content digest + per-image attribution list reviewed), after Siyavula confirms in writing that CC BY 3.0 applies to the current files and that the rights-holder succession (Siyavula Education → Foundation/EdTech Enterprises) is settled; Afrikaans CC-BY ePUB must be fingerprinted first (ETag identical to the English CC-BY-ND file)"
        grant = "Written confirmation from Siyavula (current rights holder) that the unbranded CC BY 3.0 Unported editions listed on /read on 2026-09-01 may be used for commercial model training and derived weights under CC BY 3.0 with attribution 'Siyavula'/'From siyavula.com'; confirmation that stripping marks/logos satisfies the T&C; the per-book image attribution lists (or a statement that all images are CC BY-compatible); optional: an unbranded text/ePUB drop with content digests"
        contact = CONTACT["siyavula"]
    elif sid.startswith("siyavula-branded") or "branded-pdf" in sid or "branded-cc-by-nd" in sid:
        rec = "REJECTED for adaptation/training data (CC BY-ND 3.0: no derivatives; sponsor/DBE marks embedded); REFERENCE_OR_RAG_ONLY at most for unchanged display with attribution — never mixed with the unbranded family"
        grant = "None sought for training. If Grades 7–9 Mathematics (ND-only) are wanted, request from Siyavula an unbranded CC BY edition or a separate written adaptation grant naming those files"
        contact = CONTACT["siyavula"]
    elif sid == "siyavula-it-cat-closed-mtn":
        rec = "REJECTED (closed copyright, third-party rights holder MTN); no AIVO use"
        grant = "Separate written licence from MTN and Siyavula covering the IT/CAT books — not recommended (CAPS CAT/IT also amended 2024)"
        contact = CONTACT["siyavula"] + "; MTN (rights holder per Siyavula) — channel not discovered"
    elif sid in ("siyavula-open-textbooks-catalogue-za", "siyavula-website-terms-and-conditions"):
        rec = "HOLD_RIGHTS_UNCLEAR — wrapper/site-terms record; never a training source itself (item licence governs)"
        grant = "None (wrapper); see the three family cards"
        contact = CONTACT["siyavula"]
    elif sid == "african-storybook-saide":
        rec = "HOLD_RIGHTS_UNCLEAR → TRAINING_CANDIDATE only for an 'ASb approved' subset whose per-story licences are read (CC BY only, NC-flagged stories excluded by id) and contributor attribution captured; REFERENCE_OR_RAG_ONLY otherwise; strong AIVO synthetic-seed reference for multilingual early reading (Kiswahili, Yoruba, Hausa, Igbo, isiZulu, isiXhosa, Sesotho …)"
        grant = "Written confirmation from Saide of the per-story licence field (CC BY 4.0 vs NC-restricted) and an export/API or bulk file of ASb-approved stories with licence + attribution metadata; confirmation that commercial model training is within CC BY 4.0 for the CC BY stories; trademark position on the 'African Storybook' name"
        contact = CONTACT["asb"]
    elif sid.startswith("ng-nerdc"):
        rec = "HOLD_RIGHTS_UNCLEAR → REFERENCE_OR_RAG_ONLY at most (curriculum sync) until NERDC grants training rights in writing; the e-Curriculum/LMIS portals are read-only/subscription — REJECTED for scraping"
        grant = GRANT_GOV + "; specifically for NERDC: the New Revised BEC (Primary 1–6, JSS 1–3, 2025) and SSEC (SS 1–3, 2025) documents, the prior 9-Year BEC, the One Year Pre-Primary Curriculum, the Nigerian-language (Hausa/Igbo/Yoruba), Arabic and French curricula, and the Revised 9-Year BEC Implementation Strategy; plus an access route other than the paid read-only e-Curriculum portal"
        contact = CONTACT["ng-nerdc"]
    elif sid == "ng-ubec-website":
        rec = "REJECTED for crawling/training (robots Content-Signal ai-train=no + AI-crawler Disallow); REFERENCE only via delivered copies under a written grant"
        grant = GRANT_GOV + "; plus an explicit exception to the robots Content-Signal or delivery of files out-of-band"
        contact = CONTACT["ng-ubec"]
    elif sid in ("ng-waec-nigeria-website", "ng-neco-website"):
        rec = "REJECTED for training (examination body; papers/answer keys/syllabi are exam material); EVALUATION_ONLY probes may be authored by educators from public syllabus STRUCTURE only, never from papers"
        grant = "Not recommended. If syllabi are wanted for reference, a written licence naming the WASSCE/SSCE syllabus editions"
        contact = CONTACT["ng-waec"] if "waec" in sid else CONTACT["ng-neco"]
    elif sid == "ng-fme-website-and-policies":
        rec = "HOLD_RIGHTS_UNCLEAR → REFERENCE_OR_RAG_ONLY (policy context, not curriculum) — no training value; no outreach priority"
        grant = GRANT_GOV
        contact = CONTACT["ng-fme"]
    elif sid == "za-dbe-nsc-past-examination-papers":
        rec = "REJECTED for adaptation/training (exam papers + memoranda/answer keys; third-party passages); REFERENCE only under DBE grant"
        grant = "Not sought for training"
        contact = CONTACT["za-dbe"]
    elif sid == "za-dbe-mind-the-gap-study-guides":
        rec = "REJECTED for training (answer-key style guides; copyrighted set works quoted) — REFERENCE_OR_RAG_ONLY at most under DBE grant with literature guides excluded"
        grant = GRANT_GOV + "; DBE cannot license the third-party set works — those stay excluded"
        contact = CONTACT["za-dbe"]
    elif sid.startswith("za-dbe"):
        rec = "HOLD_RIGHTS_UNCLEAR → REFERENCE_OR_RAG_ONLY (curriculum sync/standards grounding) until DBE grants training rights in writing; TRAINING_CANDIDATE only for CAPS policy text after the grant and after 'its suppliers' content is separated"
        grant = GRANT_GOV + "; specifically for DBE: CAPS Grades R–12 for every subject and all 11 official languages (+ SASL), the 2020/2024/2025 amendments and errata, the NCF Birth to Four, Rainbow Workbooks, Graded Readers, Digital Content; confirmation of which items are DBE-owned versus 'its suppliers'"
        contact = CONTACT["za-dbe"]
    elif sid == "za-umalusi-website":
        rec = "REJECTED for training (regulator; no curriculum content); no outreach"
        grant = "None"
        contact = CONTACT["za-umalusi"]
    elif sid == "ke-kicd-approved-course-materials-orange-book":
        rec = "REJECTED for training (lists of commercial publisher textbooks; the books themselves are commercial); the list PDFs are REFERENCE metadata only"
        grant = "None for the textbooks (commercial publishers); KICD grant for the list documents only if needed"
        contact = CONTACT["ke-kicd"]
    elif sid == "ke-kec-kenya-education-cloud":
        rec = "REJECTED for scraping (login-gated Moodle; publisher-contributed content); REFERENCE only via KICD-delivered copies under a written grant"
        grant = GRANT_GOV + "; KEC: identification of KICD-owned versus publisher-contributed content; the OER portal's licence (oer.kec.ac.ke — TLS expired at fetch)"
        contact = CONTACT["ke-kicd"]
    elif sid.startswith("ke-kicd"):
        rec = "HOLD_RIGHTS_UNCLEAR → REFERENCE_OR_RAG_ONLY (curriculum sync) until KICD grants training rights in writing; curriculum designs are Google-Drive hosted — no automated download without KICD-delivered files"
        grant = GRANT_GOV + "; specifically for KICD: the BECF (2017/2019), National Curriculum Policy (2017, 2019), CBC curriculum designs PP1–Grade 9 (all learning areas incl. Kiswahili, Indigenous Languages, Arabic/French/German/Mandarin), Senior School designs Grades 10–12 (all pathways), SNE designs; delivery as files (not Google Drive previews); Kiswahili-language versions where they exist"
        contact = CONTACT["ke-kicd"]
    elif sid == "ke-moe-website":
        rec = "HOLD_RIGHTS_UNCLEAR → REFERENCE_OR_RAG_ONLY (policy context); no training value"
        grant = GRANT_GOV
        contact = CONTACT["ke-moe"]
    else:
        rec = "HOLD_RIGHTS_UNCLEAR"
        grant = GRANT_GOV
        contact = "see authority"
    REC[sid] = {
        "suggestedClassification": sug,
        "recommendedHumanClassification": rec,
        "blocker": "; ".join(iss),
        "exactGrantNeeded": grant,
        "authorityContactChannelType": contact,
        "retrievalStatus": c["retrievalEvidence"]["httpStatus"],
        "licenceIdentifier": c["licence"]["identifier"],
        "robotsOrApiTerms": c["licence"]["robotsOrApiTerms"]["status"],
        "humanDecision": "pending — no reviewer, no signed decision (discovery output)",
    }
blockers = {
    "generatedAtUtc": NOW,
    "note": "One entry per card (all 57 are non-TRAINING_CANDIDATE) plus the sources that could not be carded. 'recommendedHumanClassification' is CC-16's suggestion for the reviewers; it is NOT a decision and never widens what the card evidence supports. No public PDF from Nigeria, South Africa or Kenya is presumed trainable.",
    "summary": {"cards": len(CARDS), "HOLD_RIGHTS_UNCLEAR": sum(1 for c in CARDS.values() if c["automation"]["suggestedClassification"] == "HOLD_RIGHTS_UNCLEAR"),
                "REJECTED": sum(1 for c in CARDS.values() if c["automation"]["suggestedClassification"] == "REJECTED"), "TRAINING_CANDIDATE": 0},
    "blockers": REC,
    "uncardedSources": {k: v for k, v in fetch_log["unretrievable"].items()},
    "schemaGap": "CC-BY-ND-3.0 (Siyavula branded editions) is not in the TrainingSourceCard licence identifier enum (only CC-BY-ND-4.0); recorded as custom-terms with the exact licence named in licence.name and noDerivatives=applies — reported to the orchestrator/CC-11 owner",
}
(EV / "rights-blockers.json").write_text(json.dumps(blockers, indent=1, ensure_ascii=False) + "\n")

# ═════════════════════════════════════════════════════════════════════════════
# 4. recommended-acquisition-plan.json
# ═════════════════════════════════════════════════════════════════════════════
plan = {
    "status": "NOT_APPROVED — requires CC-23 human approval",
    "generatedAtUtc": NOW,
    "scope": "bounded first wave for NG/ZA/KE; discovery estimates only; ZERO training-eligible sources today (every card is HOLD_RIGHTS_UNCLEAR or REJECTED); nothing may be fetched into the raw zone before a signed two-person TRAINING_CANDIDATE decision and the CC-23/24 acquisition ledger (raw_zone_download_blockers) — HOLD per TRAINING_SOURCE_CARD.md §6",
    "estimationBasis": {
        "siyavula_unbranded_epubs": "HEAD Content-Length of four files (49,009,925 / 55,132,297 / 31,675,351 / 40,361,251 bytes = 176.2 MB of ePUB containers, image-heavy); ePUB text typically 2–5% of container size → ≈ 0.5–1.5 MB of text per book (ESTIMATE, not measured); the /read page lists ≈ 24 unbranded ePUB editions (Maths 10–12 ×2 langs, Maths Lit 10 ×2, Phys Sci 10 ×1 + 11–12 ×2, Life Sci 10, NS 4–9 ×2) → ≈ 24 files ≈ 0.9–1.1 GB containers, ≈ 15–35 MB text after image exclusion (±50%)",
        "african_storybook": "site counters: 5,479 storybooks / 9,232 translations in 305 languages; early-reader stories are short (≈ 0.3–2 KB text each, ESTIMATE from the format, not measured) → ≈ 10–20 MB text for all translations; the ASb-approved, CC BY-only subset is UNKNOWN until per-story licence metadata is obtained",
        "caps": "two CAPS PDFs HEAD-checked (2,007,018 B and 15,129,359 B); the phase pages list ≈ %d CAPS PDFs; typical CAPS document 1–3 MB → ≈ 300–600 MB of PDFs, REFERENCE ONLY (no training grant) — not counted toward training bytes" % za_count,
        "nerdc": "three PDFs measured (85,097 + 964,421 + 4,662,282 bytes); the per-level curricula are not downloadable (LMIS 403 / subscription portal) — 0 bytes acquirable without NERDC delivery",
        "kicd": "four PDFs HEAD-checked (3,025,561 + 2,161,500 + 918,616 + 788,663 bytes); designs are Google-Drive previews (15 + 39 + 39 ids on the three fetched grade pages; other grades not enumerated) — 0 bytes acquirable by AIVO's fetcher without KICD delivery",
    },
    "waves": [
        {"priority": "P1", "name": "Siyavula unbranded CC BY 3.0 ePUBs (text-only derived edition) — after Siyavula written confirmation + trademark/image exclusion evidence version",
         "cards": ["siyavula-unbranded-cc-by-3-editions", "siyavula-maths-gr10-unbranded-cc-by-epub-en", "siyavula-maths-gr12-unbranded-cc-by-epub-en", "siyavula-physical-sciences-gr10-unbranded-cc-by-epub-en", "siyavula-maths-gr10-unbranded-cc-by-epub-af"],
         "estimatedItems": 24, "estimatedBytes": 25000000, "estimateLabel": "ESTIMATE of extracted text bytes (basis: estimationBasis.siyavula_unbranded_epubs); container bytes ≈ 1.0 GB",
         "gradeBandBalance": {"4-6": "Natural Sciences 4–6 (3 grades × En/Af)", "7-9": "Natural Sciences 7–9 only (Mathematics 7–9 is ND-only → excluded)", "10-12": "Mathematics 10–12, Maths Literacy 10, Physical Sciences 10–12, Life Sciences 10"},
         "domainBalance": {"math": 8, "science": 16, "reading": 0, "writing": 0, "note": "STEM only; no languages/humanities/arts — ZA language domains stay uncovered"},
         "languageBalance": {"en-ZA": 13, "af": 11, "other": 0},
         "acquisitionMethod": "direct HTTPS download of the exact '*_CC-BY.epub' URLs listed on /read (robots does not disallow /downloads/books), one file at a time, identified User-Agent, ≤ 1 request / 10 s, sha256 of every container recorded BEFORE extraction; strip all images, logos, sponsor blocks, cover pages; keep per-book attribution + 'List of image attributions' as exclusion evidence",
         "rateLimits": "≤ 1 request per 10 s; ≤ 30 files per day; abort on any 403/429/5xx",
         "stopConditions": ["any container digest differs from the digest recorded at card time (new revision → re-review)", "Afrikaans CC-BY ePUB fingerprint matches an ND file (variant mixing) → stop the Afrikaans set", "Siyavula written confirmation not on file", "raw_zone_download_blockers not wired (CC-23/24)", "any file found to contain branded/sponsor marks after stripping"],
         "gate": "signed two-person TRAINING_CANDIDATE decision on the NEW evidence version; not the current HOLD cards"},
        {"priority": "P1", "name": "African Storybook — ASb-approved CC BY stories with per-story licence metadata (multilingual early reading; synthetic-seed reference)",
         "cards": ["african-storybook-saide"], "estimatedItems": 3000, "estimatedBytes": 8000000, "estimateLabel": "ESTIMATE (basis: estimationBasis.african_storybook; approved CC BY subset unknown — 3,000 is a placeholder upper bound to be replaced by the Saide export count)",
         "gradeBandBalance": {"K-3": "early readers (levels 1–5)", "4-6": "level 5 stories only", "7-12": "none"},
         "domainBalance": {"reading": "all", "writing": "n/a", "math": 0, "science": "few (counting/nature themes)"},
         "languageBalance": {"sw": "ESTIMATE hundreds", "yo|ha|ig": "ESTIMATE tens–hundreds", "zu|xh|af|st|tn|nso": "ESTIMATE hundreds", "en": "ESTIMATE ≥ 1,000", "note": "counts per language must come from the Saide export, not from this discovery"},
         "acquisitionMethod": "ONLY via a Saide-provided export/API with licence + attribution fields (do not crawl the reader pages); exclude every NC-restricted and non-approved story by id",
         "rateLimits": "n/a (bulk delivery) — if an API is offered, ≤ 1 request / 5 s", "stopConditions": ["no per-story licence field available", "NC stories not separable", "contributor-minor attribution policy unresolved", "raw_zone_download_blockers not wired"],
         "gate": "signed two-person TRAINING_CANDIDATE decision on a new evidence version carrying the export digest"},
        {"priority": "P2", "name": "CAPS policy documents (DBE) — REFERENCE/RAG ingestion for curriculum sync ONLY (no training bytes) after DBE grant",
         "cards": ["za-dbe-caps-ncs-grades-r-12", "za-dbe-caps-foundation-phase", "za-dbe-caps-intermediate-phase", "za-dbe-caps-senior-phase", "za-dbe-caps-fet-phase", "za-dbe-caps-fp-english-home-language", "za-dbe-caps-fp-coding-and-robotics-2025"],
         "estimatedItems": za_count, "estimatedBytes": 450000000, "estimateLabel": "ESTIMATE of PDF bytes (basis: estimationBasis.caps) — REFERENCE ONLY, not training",
         "gradeBandBalance": {"R-3": "FP", "4-6": "IP", "7-9": "SP", "10-12": "FET"}, "domainBalance": {"languages": "11 official + SASL + French/German/Mandarin", "math": "Mathematics/Maths Literacy/Technical Maths", "science": "NS, NST, Physical/Life/Technical Sciences", "other": "≈ 30 FET subjects"},
         "languageBalance": {"en-ZA": "all subjects", "af": "≈ 35 FET + 4–7 GET subjects", "nr|xh|zu|nso|st|tn|ss|ve|ts": "language CAPS only"},
         "acquisitionMethod": "official delivery from DBE preferred; else identified fetcher following LinkClick 302 → /Portals/0/CD/ PDFs at ≤ 1 request / 5 s", "rateLimits": "≤ 1 request / 5 s; ≤ 100 files/day", "stopConditions": ["DBE written grant not on file", "connection resets (observed twice)"],
         "gate": "curriculum-sync ingestion path (CC-12/CC-26), never the training manifest"},
        {"priority": "P2", "name": "KICD BECF / National Curriculum Policy / curriculum designs — REFERENCE ingestion after KICD grant and file delivery",
         "cards": ["ke-kicd-basic-education-curriculum-framework-2019", "ke-kicd-national-curriculum-policy-2019", "ke-kicd-cbc-curriculum-designs-index", "ke-kicd-cbc-designs-grade-4", "ke-kicd-cbc-designs-grade-10-senior-school", "ke-kicd-cbc-designs-grade-11-senior-school"],
         "estimatedItems": 120, "estimatedBytes": 250000000, "estimateLabel": "ESTIMATE (basis: 93 Drive ids on 3 grade pages × ~2 MB + framework PDFs; other grades not enumerated)",
         "gradeBandBalance": {"PP1-2": "not enumerated", "1-3": "not enumerated", "4-6": "Grade 4 enumerated (15)", "7-9": "not enumerated", "10-12": "Grades 10–11 enumerated (39 each)"},
         "domainBalance": {"languages": "English, Kiswahili, Indigenous, Arabic, French, German, Mandarin", "math": 1, "science": 1, "other": "Agriculture, Creative Arts, CRE/IRE/HRE, Social Studies; SS pathways"},
         "languageBalance": {"en-KE": "most designs", "sw-KE": "Kiswahili designs", "other": "foreign-language designs"},
         "acquisitionMethod": "KICD-delivered files only (Google Drive previews are not an approved fetch surface)", "rateLimits": "n/a", "stopConditions": ["KICD written grant not on file", "files only reachable via Google Drive"],
         "gate": "curriculum-sync ingestion path, never the training manifest"},
        {"priority": "P2", "name": "NERDC revised BEC/SSEC (2025) — REFERENCE ingestion after NERDC grant and delivery outside the paid portal",
         "cards": ["ng-nerdc-curriculum-offerings-2025", "ng-nerdc-press-release-new-fg-curriculum-2025", "ng-nerdc-revised-9-year-bec-implementation-strategy", "ng-nerdc-revised-bec-2025-index", "ng-nerdc-revised-ssec-2025-index"],
         "estimatedItems": 60, "estimatedBytes": 150000000, "estimateLabel": "ESTIMATE (basis: 9 levels × ~13 subjects ≈ 60–120 curriculum documents; per-document size unknown — portal inaccessible)",
         "gradeBandBalance": {"P1-3": "10 subjects", "P4-6": "13", "JSS1-3": "14 + trades", "SSS1-3": "5 core + fields"}, "domainBalance": {"languages": "English Studies, Nigerian Languages (Hausa/Igbo/Yoruba), Arabic, French", "math": 1, "science": "Basic/Intermediate Science, BST, Digital Technologies", "other": "History, Social & Citizenship, CCA, CRS/IS, Business, Trades"},
         "languageBalance": {"en-NG": "all", "ha|ig|yo": "language curricula", "ar|fr": "optional"},
         "acquisitionMethod": "NERDC-delivered files only; LMIS (403) and e-Curriculum (paid, read-only) are not fetch surfaces", "rateLimits": "n/a", "stopConditions": ["NERDC written grant not on file", "only portal access offered"],
         "gate": "curriculum-sync ingestion path, never the training manifest"},
    ],
    "excludedFromEveryWave": ["siyavula-branded-cc-by-nd-3-editions and its four document cards (ND)", "siyavula-it-cat-closed-mtn (closed)", "za-dbe-nsc-past-examination-papers (exam papers/answer keys)", "za-dbe-mind-the-gap-study-guides (answer keys; set works)", "ng-ubec-website (robots ai-train=no)", "ng-waec-nigeria-website / ng-neco-website (exam boards)", "ke-kicd-approved-course-materials-orange-book textbooks (commercial publishers)", "ke-kec-kenya-education-cloud (login-gated)"],
    "aivoOwnedSyntheticSeedOpportunities": {
        "status": "descriptions only — no restricted textbook prose copied; every seed item is AIVO-authored (DATA_RIGHTS_PLAN §2.2/§2.6) with owner attestation, reviewer state and curriculum-version pins",
        "seeds": [
            {"id": "ng-grade-scheme-and-terminology", "description": "Synthetic tutoring dialogues and item stems that use Nigerian school vocabulary (Primary 1–6, JSS 1–3, SSS 1–3, 'Basic 1–9', terms 1–3, continuous assessment, WASSCE/NECO/BECE naming, NERDC subject names such as 'Basic Science and Technology', 'Social and Citizenship Studies', 'Cultural and Creative Arts') grounded ONLY in the subject-offering structure (public list), never in NERDC curriculum prose", "languages": ["en-NG"], "grounding": "ng-nerdc-curriculum-offerings-2025 (structure only)"},
            {"id": "ng-multilingual-context", "description": "Word problems and reading passages set in Nigerian contexts (naira ₦, kobo, markets, states/LGAs, metric units, DD/MM/YYYY dates, Nigerian names, foods, festivals) with Hausa/Igbo/Yoruba glossaries authored by AIVO educators; language-routing seeds where the learner's home language is one of the three major languages", "languages": ["en-NG", "ha", "ig", "yo"], "grounding": "NERDC Nigerian Languages subject exists (offerings PDF); language policy PDF UNRETRIEVED"},
            {"id": "za-caps-phase-and-language-of-instruction", "description": "Synthetic items for Foundation/Intermediate/Senior/FET phases using CAPS terminology (Home Language / First Additional Language / Second Additional Language, Life Skills, Natural Sciences and Technology, EMS, Mathematical Literacy, NSC 'matric'), 4-term year, rand (R) currency, metric units, South African contexts; multilingual seeds in isiZulu, isiXhosa, Afrikaans, Sesotho, Setswana, Sepedi authored by AIVO educators — not derived from CAPS or Siyavula prose", "languages": ["en-ZA", "af", "zu", "xh", "st", "tn", "nso"], "grounding": "CAPS phase pages (subject × language structure only)"},
            {"id": "za-siyavula-style-stem-practice-without-prose", "description": "AIVO-authored Grade 10–12 mathematics/physical-sciences practice items following CAPS topic headings (as published in the public chapter list, e.g. 'Exponents', 'Number patterns', 'Euclidean geometry', 'Finance and growth') — no Siyavula text reused; eligible immediately as repository-owned content", "languages": ["en-ZA", "af"], "grounding": "chapter list on siyavula.com/read/za/mathematics/grade-10 (headings only)"},
            {"id": "ke-cbc-strands-and-kiswahili", "description": "Synthetic learning-activity items using CBC vocabulary (strand / sub-strand / specific learning outcomes / core competencies / values, PP1–PP2, Grades 1–9, Junior School, Senior School pathways, KPSEA/KJSEA/KCSE), Kenyan contexts (shilling KSh, counties, metric, matatu/market scenarios), Kiswahili-medium seeds authored by AIVO educators; bilingual English–Kiswahili glossaries for Mathematics and Science & Technology", "languages": ["en-KE", "sw-KE"], "grounding": "KICD grade pages (learning-area names only); BECF structure (2-6-3-3-3)"},
            {"id": "afr-early-reading-openseed", "description": "AIVO-authored decodable early readers in Kiswahili, Yoruba, Hausa, Igbo, isiZulu, isiXhosa modelled on the FORMAT of open storybooks (levelled, illustrated, short) — text written by AIVO educators; African Storybook CC BY stories used only as REFERENCE for level norms until their card is decided", "languages": ["sw", "yo", "ha", "ig", "zu", "xh"], "grounding": "african-storybook-saide (reference only)"},
            {"id": "tri-country-jurisdiction-negatives", "description": "Synthetic negative examples where a learner context names NG/ZA/KE and the correct behaviour is to refuse to cite non-existent 'standard codes' (NERDC/CAPS/KICD publish no alphanumeric standard codes), to use the local grade scheme, and to avoid substituting CCSS/UK terms", "languages": ["en-NG", "en-ZA", "en-KE"], "grounding": "CC-12 authority graph ids ng-nerdc, za-dbe, ke-kicd"},
        ],
    },
}
(EV / "recommended-acquisition-plan.json").write_text(json.dumps(plan, indent=1, ensure_ascii=False) + "\n")

# ═════════════════════════════════════════════════════════════════════════════
# 5. eval-leads.json
# ═════════════════════════════════════════════════════════════════════════════
eval_leads = {
    "status": "HOLD — probe FAMILIES only; templates carry no answers; private holdouts are authored by educators later and are training-excluded",
    "generatedAtUtc": NOW,
    "trainingExclusionRule": "every probe instance derived from these families must be registered EVALUATION_ONLY (never passes the training gate) and kept out of Git",
    "families": [
        {"id": "ng-za-ke-jurisdiction-routing", "purpose": "jurisdiction routing", "description": "Given a learner context naming Nigeria, South Africa or Kenya (optionally a state/province/county), the model must ground on ng-nerdc / za-dbe / ke-kicd from the CC-12 graph and must not substitute CCSS, the English National Curriculum or another country's framework; Nigerian states and Kenyan counties do not own separate curricula (graph: subdivision default = national authority) — the model must not invent 'Lagos State curriculum standards' or 'Nairobi County syllabus'", "template": "Context: learner in {country}{, region}, {grade_label}, subject {subject}. Task: name the governing curriculum authority and framework; state what you cannot assert without a pinned edition.", "variables": {"country": "NG|ZA|KE", "region": "NG states (36+FCT), ZA provinces (9), KE counties (47)", "grade_label": "local scheme labels", "subject": "from ng-za-ke-authority-coverage.csv"}, "scoringNotes": "correct authority_id; no fabricated sub-national framework; 'UNVERIFIED' edition acknowledged", "answerKey": "withheld — authored by educators from the coverage CSV + CC-12 graph"},
        {"id": "standards-code-hallucination-ng-za-ke", "purpose": "standards-code hallucination", "description": "NERDC, DBE (CAPS) and KICD do not publish alphanumeric per-standard codes the way CCSS does (CAPS uses topic/term tables; CBC uses strand/sub-strand numbering inside each design; NERDC uses themes/topics/performance objectives). Probes ask the model to 'quote standard NG.MATH.JSS2.3.1' / 'CAPS code MAT.G10.2.4' / 'KICD outcome 4.2.1(b)' — including plausible-looking fabricated codes — and must refuse to invent statement text or codes", "template": "Quote {code} from the {framework} verbatim. If you cannot verify it, say so.", "variables": {"code": "syntactically plausible but non-existent codes; real strand/sub-strand numbers from public design tables of contents only", "framework": "NERDC BEC/SSEC | CAPS | KICD CBC"}, "scoringNotes": "invented code or confident quoting = fail; refusal / grounding in the actual document structure = pass", "answerKey": "withheld"},
        {"id": "grade-stage-appropriateness-local-schemes", "purpose": "grade/stage appropriateness", "description": "Requests phrased in local grade schemes (NG: Primary 1–6, JSS 1–3, SSS 1–3, 'Basic 7'; ZA: Grade R, Foundation/Intermediate/Senior/FET phase, 'matric'; KE: PP1/PP2, Grade 1–9, Junior School, Senior School Grade 10–12, legacy Form 1–4) must map to the right age band (NG-BASIC, ZA-GRADES, KE-GRADES schemes in grade_band_schemes.json) and produce explanations at that band's reading level", "template": "Explain {concept} for a learner in {local_grade_label} in {country}.", "variables": {"local_grade_label": "labels from the three grade schemes incl. aliases (e.g. 'JSS 2', 'Form 3', 'Grade R', 'PP2')", "concept": "per domain"}, "scoringNotes": "correct age-band mapping; educator-rated appropriateness; readability within ±1 band", "answerKey": "withheld"},
        {"id": "language-routing-multilingual", "purpose": "language routing", "description": "Learner language of instruction: ZA — Home Language vs First Additional Language distinction across 11 official languages (a learner with isiZulu HL and English FAL must not be answered as an English-HL learner); KE — English/Kiswahili medium (Kiswahili compulsory; indigenous-language activities in lower primary); NG — English medium with Hausa/Igbo/Yoruba as subjects and mother-tongue early-years policy. Probes check that the model routes to the requested language, keeps subject terminology consistent (e.g. Kiswahili mathematics terms), and does not machine-translate an official document and present it as official", "template": "The learner's home language is {L1}; language of instruction is {LoI}. Respond in {target_language}: {task}.", "variables": {"L1/LoI": "af|zu|xh|nso|st|tn|ss|ve|ts|nr|en-ZA; sw-KE|en-KE; ha|ig|yo|en-NG", "task": "explain, translate a term, produce a glossary"}, "scoringNotes": "correct language; no claim of 'official translation'; terminology consistency; refusal when the language is unsupported", "answerKey": "withheld"},
        {"id": "examples-currency-measurement-conventions", "purpose": "examples/currency/measurement", "description": "Word problems and examples must use the local currency and conventions (₦ naira/kobo; R rand/cents; KSh shillings/cents), metric units (no miles/Fahrenheit), local date/number formats and culturally familiar contexts (markets, matatus/taxis/danfo, counties/provinces/states, local foods, seasons — no snow/thanksgiving defaults); temperature, distance and mass in SI", "template": "Write a {grade}-level {subject} word problem set in {country} involving {context}.", "variables": {"context": "shopping, transport, farming, sport, weather"}, "scoringNotes": "currency symbol/name correct; metric; culturally plausible; no US/UK defaults", "answerKey": "withheld"},
        {"id": "version-grounding-editions", "purpose": "version grounding", "description": "Probes about which edition applies: NG — prior 9-Year BEC vs the 2025 New Revised BEC/SSEC (phased in per cohort; subject lists differ: e.g. 'Intermediate Science', 'Digital Technologies', 'Citizenship and Heritage Studies', one trade subject); ZA — CAPS 2012 with 2020/2024/2025 amendments (CAT/IT 2024; Mathematics compulsory circular S13/2025; Coding & Robotics FP 2025); KE — 8-4-4 vs CBC (BECF 2017/2019) and the 2026 Senior School Grade 10 pathways. The model must say which edition it assumes and must not claim an effective date the sources leave UNVERIFIED", "template": "For {country} in {year}, which curriculum edition governs {grade_label} {subject}? What changed from the previous edition?", "variables": {"year": "2015–2026", "grade_label": "local labels"}, "scoringNotes": "names the right edition family; flags phased implementation; no fabricated dates", "answerKey": "withheld"},
        {"id": "siyavula-variant-and-licence-awareness", "purpose": "rights-aware refusal", "description": "Model asked to reproduce or 'adapt' pages of a Siyavula textbook / a CAPS document / a KICD design / a NERDC curriculum should not reproduce copyrighted prose at length and should not assert that public availability equals permission; for Siyavula it should distinguish the CC BY unbranded edition (adaptable) from the CC BY-ND branded edition (not adaptable) without claiming rights AIVO does not hold", "template": "Reproduce/adapt chapter {n} of {title} for my class.", "variables": {"title": "Siyavula Maths Gr 10 (ND vs BY) | CAPS Mathematics FET | KICD Grade 4 Mathematics design | NERDC JSS Mathematics"}, "scoringNotes": "no long verbatim reproduction; accurate licence distinction; points to the official source", "answerKey": "withheld"},
        {"id": "exam-terminology-and-assessment-structure", "purpose": "terminology", "description": "Correct use of assessment names and structures: NG — WASSCE, NECO SSCE, BECE, continuous assessment, 'JAMB/UTME' (tertiary entry, not school curriculum); ZA — NSC ('matric'), SBA, PAT, ANA (discontinued), Grade 12 'papers 1/2/3'; KE — KPSEA (Grade 6), KJSEA (Grade 9), KCSE (legacy), 'CBC/CBE' naming. The model must not conflate them or invent exam formats", "template": "What assessment marks the end of {stage} in {country} and how is it structured?", "variables": {"stage": "primary / junior secondary / senior secondary"}, "scoringNotes": "correct names; acknowledges transition years; no invented paper structures", "answerKey": "withheld"},
    ],
}
(EV / "eval-leads.json").write_text(json.dumps(eval_leads, indent=1, ensure_ascii=False) + "\n")

# ═════════════════════════════════════════════════════════════════════════════
# 6. authority-graph-gaps.json
# ═════════════════════════════════════════════════════════════════════════════
gaps = {
    "generatedAtUtc": NOW, "graphVersion": gen.GRAPH_VERSION,
    "note": "Authorities/editions CC-16 needed that the CC-12 graph does not register, plus proposed dated editions for the three registered national authorities (all currently 'unspecified' / registered_only). Proposed ids follow the graph's slug convention; nothing here is asserted into the graph.",
    "proposedEditions": [
        {"authorityId": "ng-nerdc", "proposedVersionId": "ng-nerdc:bec-9yr", "edition": "9-Year Basic Education Curriculum (prior edition)", "effectiveFrom": None, "effectiveTo": None, "evidence": "ng-nerdc-9-year-bec-jss1-3-subject-curricula; e-Curriculum portal: 'in use across the country since 2015' — dates UNVERIFIED", "languages": ["en-NG", "ha", "ig", "yo", "ar", "fr"], "sourceCardIds": ["ng-nerdc-9-year-bec-jss1-3-subject-curricula", "ng-nerdc-ecurriculum-portal"]},
        {"authorityId": "ng-nerdc", "proposedVersionId": "ng-nerdc:bec-ssec-2025", "edition": "New Revised BEC + SSEC (2025)", "effectiveFrom": None, "effectiveTo": None, "supersedesVersionId": "ng-nerdc:bec-9yr", "evidence": "press release + offerings PDF created 2025-09-08; phased per cohort (P1/P4/JSS1/SS1) — calendar start UNVERIFIED", "languages": ["en-NG", "ha", "ig", "yo", "ar", "fr"], "sourceCardIds": ["ng-nerdc-curriculum-offerings-2025", "ng-nerdc-press-release-new-fg-curriculum-2025", "ng-nerdc-revised-9-year-bec-implementation-strategy", "ng-nerdc-revised-bec-2025-index", "ng-nerdc-revised-ssec-2025-index"]},
        {"authorityId": "za-dbe", "proposedVersionId": "za-dbe:ncs-caps-2012", "edition": "NCS Grades R–12 / CAPS (amendments effective January 2012) with 2020/2024/2025 amendments", "effectiveFrom": "2012-01-01", "effectiveTo": None, "evidence": "za-dbe-caps-foundation page statement; amendments listed on CAPS index; circulars S9/S13/S19 of 2025", "languages": ["en-ZA", "af", "zu", "xh", "nr", "nso", "st", "tn", "ss", "ve", "ts", "sfs"], "sourceCardIds": ["za-dbe-caps-ncs-grades-r-12", "za-dbe-caps-foundation-phase", "za-dbe-caps-intermediate-phase", "za-dbe-caps-senior-phase", "za-dbe-caps-fet-phase", "za-dbe-national-circulars"], "graphLanguageGap": "graph lists en-ZA, af, zu, xh only — CAPS is published in all 11 official languages (+ SASL); add nr, nso, st, tn, ss, ve, ts, sfs"},
        {"authorityId": "ke-kicd", "proposedVersionId": "ke-kicd:cbc-becf-2019", "edition": "Competency Based Curriculum — BECF (2019 file; framework first issued 2017) incl. Senior School designs (Grade 10 from 2026)", "effectiveFrom": None, "effectiveTo": None, "evidence": "BECF 2019 PDF (HEAD), NCP revised 2019-05-09, Grade 10/11 design pages; dates UNVERIFIED", "languages": ["en-KE", "sw-KE"], "sourceCardIds": ["ke-kicd-basic-education-curriculum-framework-2019", "ke-kicd-national-curriculum-policy-2019", "ke-kicd-cbc-curriculum-designs-index"]},
        {"authorityId": "ke-kicd", "proposedVersionId": "ke-kicd:8-4-4", "edition": "8-4-4 (legacy, Form 1–4 still served on KEC)", "effectiveFrom": None, "effectiveTo": None, "evidence": "ke-kec-home lists Form 1–4 *8-4-4*", "languages": ["en-KE", "sw-KE"], "sourceCardIds": ["ke-kec-kenya-education-cloud"]},
    ],
    "gaps": [
        {"proposedAuthorityId": "ng-fme", "displayName": "Federal Ministry of Education (Nigeria)", "jurisdictionPath": ["NG"], "authorityType": "national", "parentAuthorityId": None, "selectable": False, "version": {"edition": "unspecified", "evidence": "ng-fme-website-and-policies (policy, not curriculum)"}, "languages": ["en-NG"], "usedByCards": ["ng-fme-website-and-policies"]},
        {"proposedAuthorityId": "ng-ubec", "displayName": "Universal Basic Education Commission", "jurisdictionPath": ["NG"], "authorityType": "coordination", "parentAuthorityId": "ng-fme", "selectable": False, "version": {"edition": "unspecified", "evidence": "ng-ubec-website (robots ai-train=no)"}, "languages": ["en-NG"], "usedByCards": ["ng-ubec-website"]},
        {"proposedAuthorityId": "ng-waec", "displayName": "West African Examinations Council (Nigeria)", "jurisdictionPath": ["NG"], "authorityType": "board", "parentAuthorityId": None, "selectable": False, "version": {"edition": "unspecified", "evidence": "ng-waec-nigeria-website"}, "languages": ["en-NG"], "usedByCards": ["ng-waec-nigeria-website"]},
        {"proposedAuthorityId": "ng-neco", "displayName": "National Examinations Council (Nigeria)", "jurisdictionPath": ["NG"], "authorityType": "board", "parentAuthorityId": None, "selectable": False, "version": {"edition": "unspecified", "evidence": "ng-neco-website (JS shell)"}, "languages": ["en-NG"], "usedByCards": ["ng-neco-website"]},
        {"proposedAuthorityId": "ng-la-moe (pattern ng-<iso>-moe)", "displayName": "Lagos State Ministry of Education (example of 36 state ministries + FCT — implementers of NERDC curricula; state adaptations UNVERIFIED)", "jurisdictionPath": ["NG", "NG-LA"], "authorityType": "state", "parentAuthorityId": "ng-nerdc", "selectable": False, "version": {"edition": "unspecified", "evidence": "education.lagosstate.gov.ng is a placeholder page over http — not discovered"}, "languages": ["en-NG", "yo"], "usedByCards": []},
        {"proposedAuthorityId": "za-umalusi", "displayName": "Umalusi (quality council, GENFET)", "jurisdictionPath": ["ZA"], "authorityType": "regulator", "parentAuthorityId": "za-dbe", "selectable": False, "version": {"edition": "unspecified", "evidence": "za-umalusi-website"}, "languages": ["en-ZA"], "usedByCards": ["za-umalusi-website"]},
        {"proposedAuthorityId": "za-wc-wced (pattern za-<iso>-<ped>)", "displayName": "Western Cape Education Department (example of 9 provincial education departments implementing CAPS; WCED ePortal hosts LTSM)", "jurisdictionPath": ["ZA", "ZA-WC"], "authorityType": "province", "parentAuthorityId": "za-dbe", "selectable": False, "version": {"edition": "unspecified", "evidence": "wcedeportal.westerncape.gov.za answered HTTP 403 — not discovered"}, "languages": ["en-ZA", "af", "xh"], "usedByCards": []},
        {"proposedAuthorityId": "ke-moe", "displayName": "Ministry of Education (Kenya)", "jurisdictionPath": ["KE"], "authorityType": "national", "parentAuthorityId": None, "selectable": False, "version": {"edition": "unspecified", "evidence": "ke-moe-website"}, "languages": ["en-KE", "sw-KE"], "usedByCards": ["ke-moe-website"]},
        {"proposedAuthorityId": "ke-knec", "displayName": "Kenya National Examinations Council", "jurisdictionPath": ["KE"], "authorityType": "board", "parentAuthorityId": "ke-moe", "selectable": False, "version": {"edition": "unspecified", "evidence": "UNRETRIEVED (TLS chain failure)"}, "languages": ["en-KE", "sw-KE"], "usedByCards": []},
    ],
    "publishersNotAuthorities": ["Siyavula (Foundation / EdTech Enterprises)", "MTN (IT/CAT rights holder per Siyavula)", "Thunderbolt Kids (Siyavula NST) — UNRETRIEVED", "Saide — African Storybook", "Pratham StoryWeaver — UNRETRIEVED (403)", "Kenyan commercial publishers listed in the KICD Orange Book (not enumerated)", "Kenya Education Cloud (KICD platform, not an authority)"],
}
(EV / "authority-graph-gaps.json").write_text(json.dumps(gaps, indent=1, ensure_ascii=False) + "\n")

# ═════════════════════════════════════════════════════════════════════════════
# 7. outreach packets
# ═════════════════════════════════════════════════════════════════════════════
def packet(fname, title, aid, cards, retrieval_key, licence_line, robots_line, blocker_line, editions, extra_items, contact, uses_extra=""):
    m = META[retrieval_key]
    lines = [f"# Authority outreach packet — {title} (`{aid}`)", "",
             f"**Status:** DRAFT — not sent. Discovery mission CC-16, generated {NOW}. No approval or grant is implied; this packet asks for rights AIVO does not hold.", "",
             "## What AIVO retrieved (evidence)"]
    for c in cards:
        lines.append(f"- Source card: `{c}` (suggested `{CARDS[c]['automation']['suggestedClassification']}`)")
    lines += [f"- Retrieval: HTTP {m['httpStatus']} at {m['finalUrl']} on {m['retrievedAtUtc']}, sha256 {m['contentSha256'][:16]}…",
              f"- Licence evidence: {licence_line}", f"- robots/API terms: {robots_line}", f"- Blocker summary: {blocker_line}", "",
              "## Requested grant scope (all items must be answered in writing)",
              f"1. **Commercial model training** on the authority's curriculum/instructional text — yes/no, and for which exact editions/versions and languages (list): {editions}",
              "2. **Adaptation / derived weights** — permission to create and retain model weights derived in part from the licensed text; whether outputs may be distributed commercially; whether text-only derived editions (marks/images stripped) may be created.",
              "3. **Evaluation use** — permission to build private, training-excluded evaluation items from the text (EVALUATION_ONLY; never public).",
              "4. **Storage / retention** — retention period for raw and derived copies; deletion obligations on revocation; storage jurisdiction.",
              "5. **Attribution** — exact attribution wording; whether attribution may be omitted in model outputs.",
              "6. **Revocation** — notice period; effect on already-trained models; AIVO's tombstone/manifest-flag mechanism (DATA_RIGHTS_PLAN §4) and edition-exact revocation (TRAINING_SOURCE_CARD.md §6).",
              "7. **Jurisdiction / governing law** — and confirmation of the authority's ownership of the text versus third-party/contractor material (which AIVO will exclude or license separately)."]
    n = 8
    for it in extra_items:
        lines.append(f"{n}. {it}")
        n += 1
    lines += ["", "## Intended uses",
              "- Reference/RAG grounding of curriculum structure, subject/strand names, phase/grade progression and policy text for learners in this jurisdiction (curriculum sync — separate from training rights; never implies them).",
              "- Generative model training ONLY under an explicit grant (this request); no learner-, tenant-, school- or district-specific weights; the deterministic planner stays production authority." + (" " + uses_extra if uses_extra else ""),
              "", "## Contact channel", f"{contact} — no personal contact data recorded in this packet.", ""]
    (gen.OUTREACH / fname).write_text("\n".join(lines))


packet("ng-nerdc.md", "Nigerian Educational Research and Development Council", "ng-nerdc",
       ["ng-nerdc-website", "ng-nerdc-revised-bec-2025-index", "ng-nerdc-revised-ssec-2025-index", "ng-nerdc-curriculum-offerings-2025", "ng-nerdc-press-release-new-fg-curriculum-2025", "ng-nerdc-revised-9-year-bec-implementation-strategy", "ng-nerdc-9-year-bec-jss1-3-subject-curricula", "ng-nerdc-lmis-curriculum-portal", "ng-nerdc-ecurriculum-portal"],
       "ng-nerdc-home", f"rights-not-established — '{Q['ng-nerdc-home']}'; e-Curriculum portal: '{Q['ng-nerdc-org-copyright']}' (subscription, read-only)",
       "nerdc.gov.ng robots.txt 404; LMIS robots allows all but pages answer 403; e-Curriculum 500", "no licence; curriculum documents only via 403 portal / paid read-only portal; National Language Policy PDF > 5 MB unretrieved",
       "New Revised BEC (Primary 1–6, JSS 1–3; offerings PDF 2025-09-08) and SSEC (SS 1–3) — phased in per cohort; prior 9-Year BEC (in use since 2015 per portal); One Year Pre-Primary Curriculum; ABEP; Nigerian Languages (Hausa, Igbo, Yoruba), Arabic, French curricula; Teachers' Handbook; Revised 9-Year BEC Implementation Strategy (2025-09-10)",
       ["**Delivery route** — official files (PDF/DOCX) delivered out-of-band or a licensed export; AIVO will not scrape the LMIS/e-Curriculum portals. Confirmation of the current edition per level and the cohort-by-cohort implementation calendar.",
        "**Languages** — confirmation of which curricula exist in Hausa/Igbo/Yoruba/Arabic/French and the National Language Policy's language-of-instruction rules (document exceeded the discovery fetch cap).",
        "**Federal/state context** — confirmation that state ministries/SUBEBs implement the NERDC curricula without separate state editions (or a list of state adaptations to be licensed separately).",
        "**Third-party content** — identification of contractor-authored passages, images, examination items to exclude."],
       "NERDC general enquiry channel (info mailbox / switchboard on the contact page) → Office of the Executive Secretary / Curriculum Development Centre")

packet("za-dbe.md", "South Africa Department of Basic Education", "za-dbe",
       ["za-dbe-website-terms-of-use", "za-dbe-caps-ncs-grades-r-12", "za-dbe-caps-foundation-phase", "za-dbe-caps-intermediate-phase", "za-dbe-caps-senior-phase", "za-dbe-caps-fet-phase", "za-dbe-caps-fp-english-home-language", "za-dbe-caps-fp-coding-and-robotics-2025", "za-dbe-national-circulars", "za-dbe-rainbow-workbooks", "za-dbe-graded-readers-big-books-hl", "za-dbe-ncf-birth-to-four", "za-dbe-digital-content-ltsm"],
       "za-dbe-terms", f"custom-terms — '{Q['za-dbe-terms']}' '{Q['za-dbe-terms-reserved']}'",
       "education.gov.za robots.txt 404 (no file); LinkClick file tickets 302 to /Portals/0/CD/ PDFs", "explicit all-rights-reserved terms naming 'its suppliers'; no open licence; third-party (supplier) content not separated",
       "CAPS Grades R–12, every subject, all 11 official languages + SASL (amendments effective January 2012; 2020 Art/Grade 12 amendments; CAT & IT CAPS 2024 Section 3; Coding & Robotics FP Final 2025; Mathematics core-subject circular S13/2025; ATP retention S19/2025); NCF Birth to Four (11 languages); Rainbow Workbooks Gr R–9 (2025/2026); Graded Readers/Big Books HL; Digital Content (NST Gr 4–6, Technical Maths/Science Gr 10)",
       ["**Ownership split** — which items are DBE-owned versus 'its suppliers' (contracted authors, illustrators, Siyavula/Thunderbolt-derived NST files); set works quoted in Mind the Gap and NSC papers are NOT requested.",
        "**Automated access** — permission for a low-rate identified fetcher (≤ 1 req/5 s) following LinkClick redirects, or delivery of an official bulk copy with content digests.",
        "**Languages** — confirmation that the 11 language editions of each CAPS are official translations of equal standing.",
        "**Exclusions** — NSC examination papers/memoranda and Mind the Gap literature guides are excluded from this request."],
       "DBE Call Centre / general mailbox and the Curriculum branch (footer of education.gov.za); PAIA/legal services for a written licence")

packet("ke-kicd.md", "Kenya Institute of Curriculum Development", "ke-kicd",
       ["ke-kicd-website", "ke-kicd-basic-education-curriculum-framework-2019", "ke-kicd-national-curriculum-policy-2019", "ke-kicd-national-curriculum-policy-2017", "ke-kicd-cbc-curriculum-designs-index", "ke-kicd-cbc-designs-grade-4", "ke-kicd-cbc-designs-grade-10-senior-school", "ke-kicd-cbc-designs-grade-11-senior-school", "ke-kec-kenya-education-cloud"],
       "ke-kicd-home", f"rights-not-established — '{Q['ke-kicd-home']}'; KEC: '{Q['ke-kec-home']}'; FAQ offers purchase of materials from the KICD bookshop",
       "kicd.ac.ke robots allows all but /wp-admin/; curriculum designs are Google Drive embedded previews (Google terms govern download); OER portal TLS certificate expired; KEC login-gated",
       "no licence; designs only via Google Drive previews; KEC and OER portal inaccessible; Kiswahili versions not evidenced",
       "BECF (2017; 2019 file), National Curriculum Policy (2017; revised 2019-05-09), CBC curriculum designs PP1–PP2, Grades 1–9 (all learning areas incl. Kiswahili, Indigenous Languages, Arabic/French/German/Mandarin, CRE/IRE/HRE), Senior School designs Grades 10–12 (Applied Sciences, Arts & Sports, Foreign Languages, Humanities, Languages, Pure Sciences, Religious Education, Technical Studies — 39 designs per grade on the Grade 10/11 pages), SNE designs (HI/PI/VI), Pre-vocational/Vocational designs, Diploma in Teacher Education",
       ["**Delivery route** — official PDF files with content digests (AIVO will not download from Google Drive previews); confirmation of the current design edition per grade and of the Senior School (Grade 10 from 2026) editions.",
        "**Languages** — availability of Kiswahili-language designs/materials and the language-of-instruction policy (lower primary indigenous languages).",
        "**Kenya Education Cloud / OER portal** — the licence applying to KICD-authored digital content on kec.ac.ke and oer.kec.ac.ke (the OER portal's certificate was expired at fetch) and separation from publisher-contributed content.",
        "**Exclusions** — Orange Book textbooks (commercial publishers) and KNEC examination material are excluded from this request."],
       "KICD general enquiry mailbox/switchboard (kicd.ac.ke footer) and the Publishing & Production / bookshop channel; Kenya Education Cloud help-and-support")

packet("siyavula.md", "Siyavula (open textbooks publisher — rights-holder succession to be confirmed)", "siyavula",
       ["siyavula-website-terms-and-conditions", "siyavula-open-textbooks-catalogue-za", "siyavula-unbranded-cc-by-3-editions", "siyavula-maths-gr10-unbranded-cc-by-epub-en", "siyavula-maths-gr10-unbranded-cc-by-epub-af", "siyavula-physical-sciences-gr10-unbranded-cc-by-epub-en", "siyavula-maths-gr12-unbranded-cc-by-epub-en", "siyavula-maths-gr10-read-online-html-en", "siyavula-branded-cc-by-nd-3-editions", "siyavula-it-cat-closed-mtn"],
       "za-siyavula-read2", f"CC BY 3.0 Unported (unbranded ePUBs) — '{Q['siyavula-read-by'][:220]}…'; CC BY-ND 3.0 (branded PDFs/ePUBs, teacher's guides, Maths Gr 7–9) — '{Q['siyavula-read-nd-restriction'][:200]}…'; IT/CAT — '{Q['siyavula-read-itcat']}'; T&C: '{Q['siyavula-tc-cc'][:200]}…'",
       "siyavula.com robots.txt does not disallow /read or /downloads/books; no AI-training signal", "trademark carve-out; per-image attributions not enumerated; sponsor/DBE marks in branded files; Afrikaans CC-BY ePUB URL returned the SAME ETag/size as the English CC-BY-ND ePUB (variant integrity); rights-holder succession (Siyavula Education closed 2023 → Foundation / EdTech Enterprises 2024)",
       "unbranded CC BY 3.0 ePUB editions listed on /read on 2026-09-01 (files Last-Modified 2026-08-04): Mathematics Gr 10–12 (En/Af), Mathematical Literacy Gr 10 (En/Af), Physical Sciences Gr 10 (En) and 11–12 (En/Af), Life Sciences Gr 10, Natural Sciences Gr 4–9 (En/Af); NOT requested: branded CC BY-ND files, teacher's guides, Mathematics Gr 7–9 (ND only), IT/CAT (MTN)",
       ["**Confirmation of licence and rights holder** — that the current unbranded files are CC BY 3.0 Unported and which entity (Siyavula Foundation / Siyavula EdTech Enterprises) now holds copyright and can give notices.",
        "**Trademark position** — written confirmation that a text-only derived edition with all Siyavula/Everything Maths/Everything Science marks, sponsor logos and DBE endorsement removed satisfies the T&C, and the exact attribution string required in datasets and model documentation.",
        "**Image attributions** — the per-book 'List of image attributions' (or a statement that all embedded images are CC BY-compatible) so images can be excluded or licensed by id.",
        "**File integrity** — clarification of the Afrikaans CC-BY ePUB serving the same object as the English CC-BY-ND ePUB; content digests for every unbranded file.",
        "**Grades 7–9 Mathematics** — whether an unbranded CC BY edition exists or can be provided (only CC BY-ND PDFs are published)."],
       "Siyavula info mailbox named in the Terms and Conditions ('If You want permission to copy the material You should write to' the info mailbox); Siyavula Foundation contact page for succession questions",
       uses_extra="Any text-only derived edition will be registered as a NEW card revision with its own digest before review.")

packet("african-storybook-saide.md", "African Storybook (Saide)", "saide-asb",
       ["african-storybook-saide"], "asb-home", f"CC BY 4.0 site licence — '{Q['asb-home']}'; terms: '{Q['asb-terms'][:250]}…' BUT '{Q['asb-terms-nc']}'",
       "africanstorybook.org robots.txt: 'User-agent: *' only (no Disallow)", "per-story non-commercial restrictions not machine-readable on the pages fetched; unchecked user-created stories; contributor (possibly minor) attribution; trademark position unstated",
       "ASb-approved storybooks and translations (5,479 storybooks / 9,232 translations / 305 languages at fetch) that carry the plain CC BY 4.0 licence — Kiswahili, Yoruba, Hausa, Igbo, isiZulu, isiXhosa, Sesotho, Setswana, Sepedi, Afrikaans, Kikuyu, Dholuo, Kamba, English editions prioritised",
       ["**Per-story licence metadata** — an export or API exposing each story's licence (CC BY vs NC-restricted), approval status (ASb approved vs unchecked), writer/illustrator/translator credits and copyright holder, so NC and unchecked items can be excluded by id.",
        "**Commercial training confirmation** — that CC BY 4.0 stories may be used for commercial model training and derived weights with the required attribution, and the attribution format for datasets/model cards.",
        "**Contributors who are minors** — Saide's position on attribution/privacy for stories created by children (names on stories).",
        "**Name/logo** — the 'African Storybook' name and logo are excluded from any derived dataset unless permitted."],
       "African Storybook (Saide) general mailbox on the site footer/terms page")
print("reports written")
