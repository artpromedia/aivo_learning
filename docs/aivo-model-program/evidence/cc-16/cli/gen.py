#!/usr/bin/env python3
"""CC-16 deliverable generator — turns the single-page fetch metadata in the discovery
scratchpad into source cards + reports. Nothing here downloads anything; every digest,
byte count, status and quote comes from the recorded fetch metadata / bodies."""
from __future__ import annotations

import csv
import hashlib
import json
import re
import sys
from datetime import UTC, datetime
from html.parser import HTMLParser
from pathlib import Path

REPO = Path("/home/user/AIVO-LEARNING-ENTERPRISE-READY")
SP = Path(
    "/tmp/claude-0/-home-user-AIVO-LEARNING-ENTERPRISE-READY/e09446ff-d20f-53af-ac94-7c2ce97cd1d4/scratchpad/cc16"
)
FETCH = SP / "fetch"
EV = REPO / "docs/aivo-model-program/evidence/cc-16"
CARDS = EV / "source-cards"
OUTREACH = EV / "authority-outreach"
sys.path.insert(0, str(REPO / "ml/src"))
from aivo_ml.corpus.source_cards import card_issues, suggest_classification  # noqa: E402

NOW = datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
BASE_SHA = "1118c73a3d206b7e4e6f977187fa5679efc1ab5e"
GRAPH_VERSION = "cag-f75e67554498d8f4"
EXTRACTOR = "cc16-discovery-extractor/1"
EVSTORE = "s3://aivo-rights-evidence/cc-16"

# ── fetch metadata ────────────────────────────────────────────────────────────
META: dict[str, dict] = {}
for f in sorted(FETCH.glob("*.meta.json")):
    m = json.loads(f.read_text())
    META[m["key"]] = m


class _P(HTMLParser):
    def __init__(self):
        super().__init__()
        self.t = []
        self.skip = 0

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style"):
            self.skip += 1

    def handle_endtag(self, tag):
        if tag in ("script", "style") and self.skip:
            self.skip -= 1

    def handle_data(self, d):
        if not self.skip:
            self.t.append(d)


_TEXT: dict[str, str] = {}


def text(key: str) -> str:
    if key in _TEXT:
        return _TEXT[key]
    body = FETCH / f"{key}.body"
    raw = body.read_bytes()
    if raw[:5] == b"%PDF-":
        import pypdf

        r = pypdf.PdfReader(str(body))
        t = " ".join((p.extract_text() or "") for p in r.pages)
    else:
        p = _P()
        p.feed(raw.decode("utf-8", "replace"))
        t = " ".join(p.t)
    t = re.sub(r"\s+", " ", t).strip()
    _TEXT[key] = t
    return t


def quote(key: str, needle: str, maxlen: int = 400) -> str:
    """Verbatim substring of the retrieved page text — refuses to fabricate."""
    t = text(key)
    i = t.find(needle)
    if i < 0:
        raise SystemExit(f"quote not found in {key}: {needle[:60]!r}")
    return redact(t[i : i + maxlen])


_EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
_PHONE_RE = re.compile(r"(?<![0-9A-Za-z])\+?[0-9][0-9 ()-]{7,}[0-9](?![0-9A-Za-z])")


def redact(s: str) -> str:
    """Institutional mailboxes/phone numbers scraped from footers are replaced — the
    brief records contact CHANNEL TYPES only, never addresses."""
    s = _EMAIL_RE.sub("[email-redacted]", s)
    return _PHONE_RE.sub("[phone-redacted]", s)


def ev(key: str) -> dict:
    m = META[key]
    if not m.get("contentSha256"):
        raise SystemExit(f"no bytes for {key}; cannot build retrieval evidence")
    out = {
        "retrievedAtUtc": m["retrievedAtUtc"],
        "httpStatus": m["httpStatus"],
        "finalUrl": m["finalUrl"],
        "contentSha256": m["contentSha256"],
        "contentLength": m["contentLength"],
        "evidenceObjectRef": {
            "uri": f"{EVSTORE}/retrieval/{m['contentSha256']}",
            "sha256": m["contentSha256"],
        },
    }
    if m.get("etag"):
        out["etag"] = m["etag"]
    if m.get("lastModified"):
        out["lastModified"] = m["lastModified"]
    if m.get("mediaType"):
        out["mediaType"] = m["mediaType"][:128]
    return out


def snap(key: str) -> dict:
    m = META[key]
    return {
        "sha256": m["contentSha256"],
        "retrievedAtUtc": m["retrievedAtUtc"],
        "evidenceObjectRef": {
            "uri": f"{EVSTORE}/licence/{m['contentSha256']}",
            "sha256": m["contentSha256"],
        },
    }


ROBOTS_NOTES = {
    "ng-nerdc-robots": ("does_not_apply", "nerdc.gov.ng/robots.txt answered HTTP 404 (no robots file published); only single-page terms/landing fetches were made"),
    "ng-lmis-robots": ("does_not_apply", "lmis.nerdcportals.com.ng/robots.txt: 'User-agent: * / Disallow:' (empty — nothing disallowed); the curriculum pages themselves answer HTTP 403 to a plain GET"),
    "ng-ecurr-robots": ("does_not_apply", "nerdc.org.ng/robots.txt answered HTTP 404; the e-Curriculum portal is subscription/login gated (read-only online view) and /eCurriculum/ answered HTTP 500"),
    "ng-fme-robots": ("does_not_apply", "education.gov.ng/robots.txt: 'User-agent: * / Allow: /'"),
    "ng-ubec-robots": ("applies", "ubec.gov.ng/robots.txt carries 'Content-Signal: search=yes,ai-train=no,use=reference' plus 'Disallow: /' for Amazonbot, Applebot-Extended, Bytespider, CCBot, ClaudeBot, Google-Extended, GPTBot, meta-externalagent — AI-training collection is explicitly refused"),
    "ng-waec-robots": ("does_not_apply", "waecnigeria.org/robots.txt is a Drupal default (disallows /core/, /admin/, /search/, /user/*); no AI-training signal; exam papers are not published on this site"),
    "ng-neco-robots": ("unclear", "neco.gov.ng/robots.txt returns the JavaScript application shell (HTML, 464 bytes), not a robots file — crawl intent unverifiable"),
    "za-dbe-robots": ("does_not_apply", "education.gov.za/robots.txt answered HTTP 404 (IIS detailed error page); no robots file published; only single-page fetches were made"),
    "za-siyavula-robots": ("does_not_apply", "siyavula.com/robots.txt disallows account/practice/assessment/API paths (e.g. /api, /practice, /dashboard, /@@textbook-catalogue) but not /read or /downloads/books; no AI-training signal"),
    "za-umalusi-robots": ("does_not_apply", "umalusi.org.za/robots.txt answered HTTP 404 (WordPress 'Page not found'); no robots file published"),
    "ke-kicd-robots": ("does_not_apply", "kicd.ac.ke/robots.txt: 'User-agent: * / Disallow: /wp-admin/ / Allow: /wp-admin/admin-ajax.php'; curriculum-design PDFs are embedded from drive.google.com (Google Drive terms govern any download)"),
    "ke-kec-robots": ("does_not_apply", "kec.ac.ke/robots.txt answered HTTP 404; the Moodle platform requires login for course content"),
    "ke-moe-robots": ("does_not_apply", "education.go.ke/robots.txt: 'User-agent: * / Disallow:' (empty)"),
    "asb-robots": ("does_not_apply", "africanstorybook.org/robots.txt contains only 'User-agent: *' (no Disallow)"),
}


def robots(key: str) -> dict:
    status, note = ROBOTS_NOTES[key]
    m = META[key]
    return {"status": status, "url": m["finalUrl"], "snapshotSha256": m["contentSha256"], "note": note}


UNCLEAR_ALL = dict(
    commercialUse="unclear", modelTraining="unclear", redistribution="unclear", attribution="unclear",
    shareAlike="unclear", noDerivatives="unclear", trademarkRestrictions="unclear",
)


def lic(identifier: str, snapshot_key: str, url: str, name: str, rob: dict, **perm) -> dict:
    out = {"identifier": identifier, "name": name[:255], "url": url, "snapshot": snap(snapshot_key)}
    out.update(UNCLEAR_ALL)
    out.update(perm)
    out["robotsOrApiTerms"] = rob
    return out


CARDS_OUT: list[dict] = []
QUOTES: dict[str, str] = {}


def card(sourceId, version, level, title, authority, rightsOwner, jur, language, sourceUrl, retrieval_key,
         licence, *, assetUrl=None, parent=None, parentVersion=None, additionalLanguages=None,
         privacy=None, third=None, quote_key=None):
    c = {
        "cardContractVersion": "1.0.0",
        "sourceId": sourceId,
        "version": version,
        "level": level,
        "title": title[:500],
        "authority": authority,
        "rightsOwner": rightsOwner[:255],
        "jurisdictionPath": jur,
        "language": language,
        "sourceUrl": sourceUrl,
        "retrievalEvidence": ev(retrieval_key),
        "licence": licence,
        "privacy": privacy or {"childData": "none", "personalData": "none"},
        "thirdPartyExclusions": third or [],
        "review": {},
        "decisions": [],
    }
    if additionalLanguages:
        c["additionalLanguages"] = additionalLanguages
    if assetUrl:
        c["assetUrl"] = assetUrl
    if parent:
        c["parentSourceId"] = parent
        c["parentVersion"] = parentVersion
    issues = card_issues(c, NOW)
    c["automation"] = {
        "extractor": EXTRACTOR,
        "extractedAtUtc": NOW,
        "discoveredBy": "CC-16",
        "suggestedClassification": suggest_classification(c, NOW),
        "issues": issues,
    }
    # key order as the worked example
    ordered = {k: c[k] for k in [
        "cardContractVersion", "sourceId", "version", "level", "parentSourceId", "parentVersion", "title",
        "authority", "rightsOwner", "jurisdictionPath", "language", "additionalLanguages", "sourceUrl",
        "assetUrl", "retrievalEvidence", "licence", "privacy", "thirdPartyExclusions", "automation",
        "review", "decisions"] if k in c}
    CARDS_OUT.append(ordered)
    if quote_key:
        QUOTES[sourceId] = quote_key
    return ordered


# ── authorities ───────────────────────────────────────────────────────────────
NERDC = {"name": "Nigerian Educational Research and Development Council (NERDC) — authority_id ng-nerdc", "kind": "curriculum_agency"}
FME = {"name": "Federal Ministry of Education, Nigeria (proposed authority_id ng-fme)", "kind": "national_ministry"}
UBEC = {"name": "Universal Basic Education Commission (UBEC), Nigeria — federal parastatal (proposed authority_id ng-ubec)", "kind": "national_ministry"}
WAEC = {"name": "West African Examinations Council, Nigeria National Office (proposed authority_id ng-waec)", "kind": "examination_board"}
NECO = {"name": "National Examinations Council, Nigeria (proposed authority_id ng-neco)", "kind": "examination_board"}
DBE = {"name": "South Africa Department of Basic Education (DBE) — authority_id za-dbe", "kind": "national_ministry"}
UMALUSI = {"name": "Umalusi — Council for Quality Assurance in General and Further Education and Training (proposed authority_id za-umalusi, regulator)", "kind": "examination_board"}
SIYAVULA = {"name": "Siyavula (Siyavula Foundation / Siyavula EdTech Enterprises; open textbooks endorsed by DBE)", "kind": "open_educational_publisher"}
SAIDE = {"name": "Saide — African Storybook initiative", "kind": "nonprofit_organization"}
KICD = {"name": "Kenya Institute of Curriculum Development (KICD) — authority_id ke-kicd", "kind": "curriculum_agency"}
KEC = {"name": "Kenya Education Cloud (KICD digital platform)", "kind": "curriculum_agency"}
KEMOE = {"name": "Ministry of Education, Kenya (proposed authority_id ke-moe)", "kind": "national_ministry"}

ZA_LANGS = ["af", "zu", "xh", "nr", "nso", "st", "tn", "ss", "ve", "ts"]
NG_LANGS = ["ha", "ig", "yo", "ar", "fr"]

# ── verbatim operative statements (asserted by search, never typed from memory) ─
Q = {}
Q["ng-nerdc-home"] = quote("ng-nerdc-home", "© Copyright NERDC All rights reserved.")
Q["ng-nerdc-org"] = quote("ng-nerdc-org", "A Read-only Online view electronic distribution of Curriculum and Core Learning Resources to End Users of Teachers and Students")
Q["ng-nerdc-org-copyright"] = quote("ng-nerdc-org", "Copyright © 2014–2025 NERDC. All Rights Reserved.")
Q["ng-nerdc-press-pdf"] = quote("ng-nerdc-press-pdf", "Implementation commences at the beginning of each 3-year education circle")
Q["ng-nerdc-offerings-pdf"] = quote("ng-nerdc-offerings-pdf", "Basic Education Curriculum Offering Primary 1- 3")
Q["ng-nerdc-bec-strategy-pdf"] = quote("ng-nerdc-bec-strategy-pdf", "The revised 9-Year Basic Education Curriculum a competency and outcome-based")
Q["ng-lmis-jss1"] = quote("ng-lmis-jss1", "NEW REVISED BASIC EDUCATION CURRICULUM - JSS 1 Subject Offering")
Q["ng-fme-home"] = quote("ng-fme-home", "Copyright © 2012 – | All Rights Reserved | Federal Ministry of Education")
Q["ng-ubec-home"] = quote("ng-ubec-home", "Copyright © 2024 Universal Basic Education Commission (UBEC). All rights reserved.")
Q["ng-waec-home"] = quote("ng-waec-home", "© 2020 WAEC. All rights reserved.")
Q["za-dbe-terms"] = quote("za-dbe-terms", "COPYRIGHT AND TRADEMARK NOTICES: All contents of the National Department of Basic Education Web Site are: Copyright: Department of Basic Education 2026 and/or its suppliers. All rights reserved.")
Q["za-dbe-terms-reserved"] = quote("za-dbe-terms", "Any rights not expressly granted herein are reserved.")
Q["za-dbe-caps-tab"] = quote("za-dbe-caps-tab", "A National Curriculum and Assessment Policy Statement is a single, comprehesive, and concise policy document")
Q["za-dbe-caps-foundation"] = quote("za-dbe-caps-foundation", "To improve implementation, the National Curriculum Statement was amended, with the amendments coming into effect in January 2012.")
Q["za-dbe-circulars"] = quote("za-dbe-circulars", "Circular S13 of 2025: Compulsory inclusion of Mathematics as a core subject Circular S9 of 2025: Updating of CAT and IT CAPS")
Q["za-dbe-workbooks"] = quote("za-dbe-workbooks", "This has enabled the Department to make these workbooks, in all the official languages, available at no cost.")
Q["za-dbe-mindthegap"] = quote("za-dbe-mindthegap", "The second edition of Mind the Gap is aligned to the Curriculum and Assessment Policy Statement (CAPS).")
Q["za-dbe-siyavula-ltsm"] = quote("za-dbe-siyavula-ltsm", "Formerly seeded by the Shuttleworth Foundation, Siyavula supports and encourages communities of teachers to work together, openly share their teaching resources")
Q["za-dbe-ncf-birth-four"] = quote("za-dbe-ncf-birth-four", "NCF documents Afrikaans English IsiNdebele IsiXhosa IsiZulu Sepedi Sesotho Setswana Siswati Tshivenda Xitsonga")
Q["za-dbe-nsc-exams"] = quote("za-dbe-nsc-exams", "The National Senior Certificate (NSC) examinations commonly referred to as")
Q["za-dbe-digital-content"] = quote("za-dbe-digital-content", "Digital Content to promote e-learning Grade 4-6 Natural Sciences & Technology Textbooks")
Q["za-dbe-graded-readers"] = quote("za-dbe-graded-readers", "BIG BOOKS AFRIKAANS Book 1")
Q["za-umalusi-home"] = quote("za-umalusi-home", "© 2026 Umalusi | All Rights Reserved")
Q["siyavula-home"] = quote("za-siyavula-home", "Except where otherwise noted, this site is covered by a closed copyright license. All rights reserved.")
Q["siyavula-read-intro"] = quote("za-siyavula-read2", "Better than just free, these books are also openly-licensed (except Information Technology and Computer Applications Technology)!")
Q["siyavula-read-nd"] = quote("za-siyavula-read2", "CC-BY-ND (branded versions) You are allowed and encouraged to freely copy these versions.")
Q["siyavula-read-nd-restriction"] = quote("za-siyavula-read2", "The only restriction is that you cannot adapt or change these versions of the textbooks, their content or covers in any way as they contain the relevant Siyavula brands, the sponsorship logos and are endorsed by the Department of Basic Education. For more information, visit Creative Commons Attribution-NoDerivs 3.0 Unported")
Q["siyavula-read-by"] = quote("za-siyavula-read2", "CC-BY (unbranded versions) These unbranded versions of the same content are available for you to share, adapt, transform, modify or build upon in any way, with the only requirement being to give appropriate credit to Siyavula. For more information, visit Creative Commons Attribution 3.0 Unported")
Q["siyavula-read-itcat"] = quote("za-siyavula-read2", "Information Technology and Computer Applications Technology These books have been provided by MTN and are under a closed copyright license.")
Q["siyavula-book-footer"] = quote("za-siyavula-gr10-maths", "All Siyavula textbook content made available on this site is released under the terms of a Creative Commons Attribution License . Embedded videos, simulations and presentations from external sources are not necessarily covered by this license.")
Q["siyavula-tc-cc"] = quote("za-siyavula-tc", "Only material that is clearly marked with a Creative Commons license can be re-used without permission. The Creative Commons license refers only to copyright for clearly marked material and does not grant any rights over trademarks, brands, Uniform Resource Locators, patents, designs or other Intellectual Property in or related to the Creative Commons licensed material.")
Q["siyavula-tc-arr"] = quote("za-siyavula-tc", "Unless indicated otherwise the copyright of all material on the Website is All Rights Reserved. You may not copy it without permission.")
Q["siyavula-tc-remix"] = quote("za-siyavula-tc", "If You remix the material under the Creative Commons license You may not include any logos, brand marks or trademarks in Your remix except to comply with attribution requirements specified above, or suggest endorsement by Us.")
Q["asb-home"] = quote("asb-home", "© 2015-2026 Saide - Creative Commons Licence CC-BY-4.0")
Q["asb-terms"] = quote("asb-terms", "The stories on the African Storybook Project (ASb) website are openly licensed. An open licence means that you can read, download, print, copy, adapt and translate the stories without asking for permission, and without paying a fee. But you must acknowledge the writers, illustrators, translators of the stories and the people who hold the copyright.")
Q["asb-terms-nc"] = quote("asb-terms", "Some people who contribute stories don’t want other people to make money out of their work. So they ask for a non-commercial restriction when their stories are published.")
Q["ke-kicd-home"] = quote("ke-kicd-home", "© 2026 Kenya Institute of Curriculum Development. All Rights Reserved")
Q["ke-kicd-designs"] = quote("ke-kicd-designs", "Curriculum Designs for Regular Learners Go to Regular Designs Curriculum Designs for Learners with Special Needs Go to SNE Designs")
Q["ke-kicd-grade-four"] = quote("ke-kicd-grade-four", "Grade 4 Designs Agriculture Arabic Creative Arts CRE English French German HRE Indigenous Language IRE Kiswahili Mandarin Mathematics Science & Technology Social Studies")
Q["ke-kicd-grade-ten"] = quote("ke-kicd-grade-ten", "Grade 10 Designs Applied Sciences Arts & Sports Foreign Languages Humanities Languages Pure Sciences Religious Education Technical Studies")
Q["ke-kicd-grade-eleven"] = quote("ke-kicd-grade-eleven", "Grade 11 Designs Applied Sciences Arts & Sports Foreign Languages Humanities Languages Pure Sciences Religious Education Technical Studies")
Q["ke-kicd-faqs"] = quote("ke-kicd-faqs", "Can I purchase books or any other education content from KICD?")
Q["ke-kec-home"] = quote("ke-kec-home", "Kenya Education Cloud © 2024. All rights reserved.")
Q["ke-kec-structure"] = quote("ke-kec-home", "Pre-Primary Education Pre-Primary 1 Pre-Primary 2 Primary Education Grade 1 *CBC* *SNE*")
Q["ke-moe-home"] = quote("ke-moe-home", "© Copyright 2023 . Ministry of Education. All Rights Reserved.")
Q["ng-nerdc-jss13"] = quote("ng-nerdc-jss13", "JSS 1-3 Arabic Curriculum JSS 1-3 Foreword: Basic Science and Technology Curriculum")
Q["ng-nerdc-publications"] = quote("ng-nerdc-publications", "Publications Download PDF Version Revised 9 Year BEC Implementation Strategy Basic Education Curriculum Offering Accelerated Basic Education Curriculum")

# HEAD-only asset metadata (no bytes retrieved; recorded from the HEAD responses of 2026-09-01)
HEAD_ONLY = {
    "https://www.siyavula.com/downloads/books/maths/Gr10_Mathematics_Learner_Eng_CC-BY.epub": {"httpStatus": 200, "contentLength": 49009925, "mediaType": "application/epub+zip", "etag": "\"8bc76385d940a36dd75b9f9acd6a970c-3\"", "lastModified": "Tue, 04 Aug 2026 07:10:58 GMT"},
    "https://www.siyavula.com/downloads/books/maths/Gr10_Mathematics_Learner_Eng_v11.pdf": {"httpStatus": 200, "contentLength": 7089873, "mediaType": "application/pdf", "etag": "\"c57294ec5310bd651432ca68d3411d15\"", "lastModified": "Tue, 04 Aug 2026 07:10:57 GMT"},
    "https://www.siyavula.com/downloads/books/maths/Gr10_Mathematics_Learner_Eng_CC-BY-ND.epub": {"httpStatus": 200, "contentLength": 55132297, "mediaType": "application/epub+zip", "etag": "\"3560224c710600335d8d994afa591401-4\"", "lastModified": "Tue, 04 Aug 2026 07:11:13 GMT"},
    "https://www.siyavula.com/downloads/books/maths/Gr10_Mathematics_Learner_Afr_CC-BY.epub": {"httpStatus": 200, "contentLength": 55132297, "mediaType": "application/epub+zip", "etag": "\"3560224c710600335d8d994afa591401-4\"", "lastModified": "Tue, 04 Aug 2026 07:11:04 GMT", "note": "IDENTICAL ETag and Content-Length to the English CC-BY-ND ePUB — the Afrikaans CC-BY URL may serve the wrong object; variant identity cannot be trusted by filename, only by content fingerprint"},
    "https://www.siyavula.com/downloads/books/science/Gr10_PhysicalSciences_Learner_Eng_CC-BY.epub": {"httpStatus": 200, "contentLength": 31675351, "mediaType": "application/epub+zip", "etag": "\"11e81361d79ff4a7370bb90d4c2704bd-2\"", "lastModified": "Tue, 04 Aug 2026 07:11:28 GMT"},
    "https://www.siyavula.com/downloads/books/maths/Gr12_Mathematics_Learner_Eng_CC-BY.epub": {"httpStatus": 200, "contentLength": 40361251, "mediaType": "application/epub+zip", "etag": "\"604c42c5c20042a278360f033499fea2-3\"", "lastModified": "Tue, 04 Aug 2026 07:11:03 GMT"},
    "https://www.siyavula.com/downloads/books/maths/Gr7A_Mathematics_Learner_Eng.pdf": {"httpStatus": 200, "contentLength": 32791794, "mediaType": "application/pdf", "etag": "\"25994f170b93e5f1c1a0f3b3fbfc0c35-2\"", "lastModified": "Tue, 04 Aug 2026 07:11:42 GMT"},
    "https://www.siyavula.com/downloads/books/maths/Gr7A_Mathematics_Learner_Afr.pdf": {"httpStatus": 200, "contentLength": 33166784, "mediaType": "application/pdf", "etag": "\"a2b974c1bd6b8cd20e6739ee66368e6d-2\"", "lastModified": "Tue, 04 Aug 2026 07:11:24 GMT"},
    "https://kicd.ac.ke/wp-content/uploads/2019/08/BASIC-EDUCATION-CURRICULUM-FRAMEWORK-2019.pdf": {"httpStatus": 200, "contentLength": 3025561, "mediaType": "application/pdf", "etag": "\"2e2a99-5de2c16eb4d00\"", "lastModified": "Wed, 04 May 2022 09:17:08 GMT"},
    "https://kicd.ac.ke/wp-content/uploads/2019/05/National-curriculum-policy-revised-on-may-9-2019.pdf": {"httpStatus": 200, "contentLength": 2161500, "mediaType": "application/pdf", "etag": "\"20fb5c-5de2c16713b00\"", "lastModified": "Wed, 04 May 2022 09:17:00 GMT"},
    "https://kicd.ac.ke/wp-content/uploads/2017/10/national-curriculum-policy.pdf": {"httpStatus": 200, "contentLength": 918616, "mediaType": "application/pdf", "etag": "\"e0458-5de2c11e99000\"", "lastModified": "Wed, 04 May 2022 09:15:44 GMT"},
    "https://kicd.ac.ke/wp-content/uploads/2026/03/UPDATED-LIST-OF-APPROVED-GRADE-10-COURSE-BOOKS-PATHWAYS-MARCH-2026.pdf": {"httpStatus": 200, "contentLength": 788663, "mediaType": "application/pdf", "etag": "\"c08b7-64cc316bc4e1e\"", "lastModified": "Wed, 11 Mar 2026 17:37:24 GMT"},
    "https://www.education.gov.za/Portals/0/CD/National%20Curriculum%20Statements%20and%20Vocational/CAPS%20English%20HL%20GRADES%20R-3%20FS.pdf?ver=2015-01-27-154201-167": {"httpStatus": 200, "contentLength": 2007018, "mediaType": "application/pdf", "etag": "\"3fbd2b7373ad01:0\"", "lastModified": "Tue, 27 Jan 2015 13:42:01 GMT", "note": "reached via 302 from LinkClick.aspx?fileticket=D86-onzL9kg%3d&tabid=571&portalid=0&mid=1560"},
    "https://www.education.gov.za/Portals/0/CD/National%20Curriculum%20Statements%20and%20Vocational/FP%20Coding%20and%20Robotics%20CAPS%20Final%202025.pdf?ver=2025-10-27-133557-637": {"httpStatus": 200, "contentLength": 15129359, "mediaType": "application/pdf", "etag": "\"8d30bbdc3547dc1:0\"", "lastModified": "Mon, 27 Oct 2025 11:35:57 GMT", "note": "reached via 302 from LinkClick.aspx?fileticket=JWRqJtLQntQ%3d&tabid=571&portalid=0&mid=13003"},
}

# ═════════════════════════════════════════════════════════════════════════════
# NIGERIA
# ═════════════════════════════════════════════════════════════════════════════
NG_ROB = robots("ng-nerdc-robots")
NG_LIC = lambda key: lic(  # noqa: E731
    "rights-not-established", key, META[key]["finalUrl"],
    "No licence stated — footer '© Copyright NERDC All rights reserved.'; Nigerian Copyright Act 2022 protects government works; explicit written grant required",
    NG_ROB,
)

card("ng-nerdc-website", "site-2026-09-01", "collection",
     "NERDC official website (nerdc.gov.ng) — landing/index pages for the New Revised Basic Education Curriculum (BEC), New Revised Senior Secondary Education Curriculum (SSEC), Revised 9-Year BEC Implementation Strategy, One Year Pre-Primary Curriculum, publications; footer '© Copyright NERDC All rights reserved.' — no open licence, no terms-of-use page found (faqs.html 404)",
     NERDC, "Nigerian Educational Research and Development Council (NERDC)", ["NG"], "en-NG",
     "https://nerdc.gov.ng/", "ng-nerdc-home", NG_LIC("ng-nerdc-home"),
     additionalLanguages=NG_LANGS,
     third=[{"description": "Photographs of officials and partner/sponsor logos on the landing page are not curriculum text and carry no stated licence", "scope": "landing-page images", "status": "excluded"}],
     quote_key="ng-nerdc-home")

card("ng-nerdc-revised-bec-2025-index", "2025-revised", "document",
     "New Revised Basic Education Curriculum (BEC) — index page listing Primary School 1–6 and Junior Secondary School 1–3 curricula; per-level documents are served only through the LMIS portal (lmis.nerdcportals.com.ng, HTTP 403 to plain GET) and the subscription e-Curriculum portal (nerdc.org.ng); implementation from Primary 1 / Primary 4 / JSS1 cohorts per the September 2025 press release",
     NERDC, "Nigerian Educational Research and Development Council (NERDC)", ["NG"], "en-NG",
     "https://nerdc.gov.ng/", "ng-nerdc-bec-home", NG_LIC("ng-nerdc-bec-home"),
     assetUrl="https://nerdc.gov.ng/content_manager/new_curriculum_home.html",
     parent="ng-nerdc-website", parentVersion="site-2026-09-01", additionalLanguages=NG_LANGS)

card("ng-nerdc-revised-ssec-2025-index", "2025-revised", "document",
     "New Revised Senior Secondary Education Curriculum (SSEC) — index page listing Senior Secondary School 1–3 curricula; documents served only via LMIS portal (HTTP 403) / e-Curriculum subscription portal; implementation from SS1 cohort per the September 2025 press release",
     NERDC, "Nigerian Educational Research and Development Council (NERDC)", ["NG"], "en-NG",
     "https://nerdc.gov.ng/", "ng-nerdc-ssec-home", NG_LIC("ng-nerdc-ssec-home"),
     assetUrl="https://nerdc.gov.ng/content_manager/new_senior_curriculum_home.html",
     parent="ng-nerdc-website", parentVersion="site-2026-09-01", additionalLanguages=NG_LANGS)

card("ng-nerdc-curriculum-offerings-2025", "2025-09-08", "document",
     "'Basic and Senior Secondary Education Curriculum Offerings' (PDF, 3 pages, 85,097 bytes, PDF CreationDate 2025-09-08) — approved subject lists for Primary 1–3 (9–10 subjects), Primary 4–6 (11–13), JSS 1–3 (12–14 incl. one trade subject) and Senior Secondary (5 core: English Language, General Mathematics, one Trade subject, Citizenship and Heritage Studies, Digital Technologies; Science / Humanities / Business fields). Reference for subject enumeration only; no licence stated",
     NERDC, "Nigerian Educational Research and Development Council (NERDC)", ["NG"], "en-NG",
     "https://nerdc.gov.ng/", "ng-nerdc-offerings-pdf", NG_LIC("ng-nerdc-home"),
     assetUrl="https://nerdc.gov.ng/content_manager/Basic%20and%20Senior%20Secondary%20Education%20Curriculum%20Offerings.pdf",
     parent="ng-nerdc-website", parentVersion="site-2026-09-01", additionalLanguages=NG_LANGS,
     quote_key="ng-nerdc-offerings-pdf")

card("ng-nerdc-press-release-new-fg-curriculum-2025", "2025-09-08", "document",
     "NERDC press release 'Special notice on the list of approved subjects/offerings for the newly revised Basic and Senior Secondary Education Curriculum' (PDF, 3 pages, 964,421 bytes, CreationDate 2025-09-08): authentic subject lists; 'Implementation commences at the beginning of each 3-year education circle (Primary 1, Primary 4, JSS1 and SS1) as the revised Curricula are unveiled.' Contains the Executive Secretary's name and office address (public office, not learner data)",
     NERDC, "Nigerian Educational Research and Development Council (NERDC)", ["NG"], "en-NG",
     "https://nerdc.gov.ng/", "ng-nerdc-press-pdf", NG_LIC("ng-nerdc-home"),
     assetUrl="https://nerdc.gov.ng/content_manager/Press%20Release%20On%20New%20FG%20Curriculum.pdf",
     parent="ng-nerdc-website", parentVersion="site-2026-09-01",
     privacy={"childData": "none", "personalData": "possible", "note": "letterhead names a public official (Executive Secretary) — public-office information, not learner/family data"},
     quote_key="ng-nerdc-press-pdf")

card("ng-nerdc-revised-9-year-bec-implementation-strategy", "2025-09-10", "document",
     "'Revised 9-Year Basic Education Curriculum Implementation Strategy' (PDF, 19 pages, 4,662,282 bytes, CreationDate 2025-09-10, CorelDRAW export — text extractable but layout-heavy; OCR/extraction quality risk): competency framework, core competencies (ICT/digital, literacy, critical thinking, …), curriculum structure (themes, learning outcomes, performance objectives, content, activities, resources, evaluation guides)",
     NERDC, "Nigerian Educational Research and Development Council (NERDC)", ["NG"], "en-NG",
     "https://nerdc.gov.ng/", "ng-nerdc-bec-strategy-pdf", NG_LIC("ng-nerdc-home"),
     assetUrl="https://nerdc.gov.ng/content_manager/Revised%209%20Year%20BEC%20Implementation%20Strategy%203.pdf",
     parent="ng-nerdc-website", parentVersion="site-2026-09-01",
     privacy={"childData": "none", "personalData": "possible", "note": "PDF metadata carries an author name (document designer) — not learner data"},
     quote_key="ng-nerdc-bec-strategy-pdf")

card("ng-nerdc-9-year-bec-jss1-3-subject-curricula", "9-year-bec-listing-2026-09-01", "document",
     "Junior Secondary School (JSS) 1–3 Basic Education Curriculum — subject listing page (prior 9-Year BEC edition; edition date UNVERIFIED — e-Curriculum portal states the 9-year BEC has been 'in use across the country since 2015'): Arabic, Basic Science and Technology, Business Studies, CRS, Cultural and Creative Arts, English Studies, French, Hausa, History, Igbo, Islamic Studies, Mathematics, National Values, Pre-Vocational Studies, Yoruba. Document links resolve to the e-Curriculum portal (HTTP 500 at fetch)",
     NERDC, "Nigerian Educational Research and Development Council (NERDC)", ["NG"], "en-NG",
     "https://nerdc.gov.ng/", "ng-nerdc-jss13", NG_LIC("ng-nerdc-jss13"),
     assetUrl="https://nerdc.gov.ng/content_manager/jss1-3.html",
     parent="ng-nerdc-website", parentVersion="site-2026-09-01", additionalLanguages=NG_LANGS,
     quote_key="ng-nerdc-jss13")

card("ng-nerdc-publications-index", "2026-09-01", "document",
     "NERDC Publications page — downloadable PDFs: Revised 9 Year BEC Implementation Strategy, Basic Education Curriculum Offering, Accelerated Basic Education Curriculum, Manual for the Assessment and Quality Assurance of Instructional and Learning Resources, National Language Policy, Sociolinguistic Survey of Language Diversity and Use in Nigeria, National Reading Framework, Teachers Handbook BEC. National Language Policy and Assessment Manual exceed the 5 MB discovery fetch cap (curl 63) — UNRETRIEVED, sizes not measured",
     NERDC, "Nigerian Educational Research and Development Council (NERDC)", ["NG"], "en-NG",
     "https://nerdc.gov.ng/", "ng-nerdc-publications", NG_LIC("ng-nerdc-publications"),
     assetUrl="https://nerdc.gov.ng/content_manager/publications.html",
     parent="ng-nerdc-website", parentVersion="site-2026-09-01", additionalLanguages=NG_LANGS,
     quote_key="ng-nerdc-publications")

card("ng-nerdc-lmis-curriculum-portal", "2026-09-01", "collection",
     "NERDC LMIS portal (lmis.nerdcportals.com.ng) — the only online host of the New Revised BEC/SSEC per-level curricula (jss_1 … sss_3). Plain GET answers HTTP 403 while returning an HTML subject-offering table ('NEW REVISED BASIC EDUCATION CURRICULUM - JSS 1 Subject Offering': English Studies, Mathematics, Hausa, Igbo, Yoruba, PHE, CRS, IS, Nigerian History, Social and Citizenship Studies, CCA, Arabic, French, Intermediate Science …); documents are behind 'Click to View' — access terms not published",
     NERDC, "Nigerian Educational Research and Development Council (NERDC)", ["NG"], "en-NG",
     "https://lmis.nerdcportals.com.ng/jss_1", "ng-lmis-jss1",
     lic("rights-not-established", "ng-lmis-jss1", "https://lmis.nerdcportals.com.ng/jss_1/",
         "No licence or terms page found; HTTP 403 on the curriculum pages; NERDC copyright presumed (all rights reserved on nerdc.gov.ng)", robots("ng-lmis-robots")),
     additionalLanguages=NG_LANGS, quote_key="ng-lmis-jss1")

card("ng-nerdc-ecurriculum-portal", "2014-2025", "collection",
     "NERDC e-Curriculum Portal (nerdc.org.ng) — 'Nigeria's Official Digital Curriculum': subscription-gated, 'A Read-only Online view electronic distribution of Curriculum and Core Learning Resources to End Users of Teachers and Students'; 'Copyright © 2014–2025 NERDC. All Rights Reserved.'; /eCurriculum/ answered HTTP 500; 9-year BEC 'in use across the country since 2015'. Paid read-only access: no download/redistribution right is offered",
     NERDC, "Nigerian Educational Research and Development Council (NERDC); portal 'Powered by Sidmach Technologies'", ["NG"], "en-NG",
     "https://nerdc.org.ng/", "ng-nerdc-org",
     lic("rights-not-established", "ng-nerdc-org", "https://nerdc.org.ng/",
         "Subscription read-only portal; 'Copyright © 2014–2025 NERDC. All Rights Reserved.'; no licence; subscription terms not retrievable (HTTP 500)", robots("ng-ecurr-robots")),
     additionalLanguages=NG_LANGS,
     third=[{"description": "Portal software and any embedded lecture recordings/slides are supplied by third parties (Sidmach Technologies; contributing teachers) — ownership unresolved", "scope": "portal media", "status": "unresolved"}],
     quote_key="ng-nerdc-org")

card("ng-fme-website-and-policies", "site-2026-09-01", "collection",
     "Federal Ministry of Education, Nigeria (education.gov.ng) — national policies (National Policy on Education PDF 2026/01, National Teacher Policy, Almajiri policy, Non-State Schools policy) and links to NERDC, UBEC, NECO; footer 'Copyright © 2012 – | All Rights Reserved | Federal Ministry of Education'; robots allows all; policy PDFs not fetched (sizes unmeasured)",
     FME, "Federal Ministry of Education, Federal Republic of Nigeria", ["NG"], "en-NG",
     "https://education.gov.ng/", "ng-fme-home",
     lic("rights-not-established", "ng-fme-home", "https://education.gov.ng/", "No licence stated — 'All Rights Reserved | Federal Ministry of Education'", robots("ng-fme-robots")),
     quote_key="ng-fme-home")

card("ng-ubec-website", "site-2026-09-01", "collection",
     "Universal Basic Education Commission (ubec.gov.ng) — federal basic-education intervention agency (ECCDE, primary, junior secondary; instructional materials procurement); 'Copyright © 2024 Universal Basic Education Commission (UBEC). All rights reserved.'; robots.txt carries Content-Signal ai-train=no and blocks AI crawlers — automated AI-training collection is refused; privacy-policy page 404",
     UBEC, "Universal Basic Education Commission (UBEC), Nigeria", ["NG"], "en-NG",
     "https://ubec.gov.ng/", "ng-ubec-home",
     lic("rights-not-established", "ng-ubec-home", "https://ubec.gov.ng/", "No licence stated — 'All rights reserved'; robots Content-Signal ai-train=no", robots("ng-ubec-robots")),
     quote_key="ng-ubec-home")

card("ng-waec-nigeria-website", "site-2026-09-01", "collection",
     "West African Examinations Council — Nigeria (waecnigeria.org): WASSCE registration/results portal; '© 2020 WAEC. All rights reserved. Powered by Vatebra Limited.'; syllabi and past examination papers are not published on this site (exam papers/answer keys are never training candidates)",
     WAEC, "The West African Examinations Council", ["NG"], "en-NG",
     "https://www.waecnigeria.org/", "ng-waec-home",
     lic("rights-not-established", "ng-waec-home", "https://www.waecnigeria.org/", "No licence stated — '© 2020 WAEC. All rights reserved.'", robots("ng-waec-robots")),
     quote_key="ng-waec-home")

card("ng-neco-website", "site-2026-09-01", "collection",
     "National Examinations Council (neco.gov.ng) — client-rendered application shell (464 bytes, no text; robots.txt returns the same shell); terms UNRETRIEVED as text; examination body (SSCE/BECE) — exam papers/answer keys never training candidates",
     NECO, "National Examinations Council, Nigeria", ["NG"], "en-NG",
     "https://neco.gov.ng/", "ng-neco-home",
     lic("rights-not-established", "ng-neco-home", "https://neco.gov.ng/", "Terms UNRETRIEVED (JavaScript shell); no licence statement captured", robots("ng-neco-robots")))

# ═════════════════════════════════════════════════════════════════════════════
# SOUTH AFRICA — DBE
# ═════════════════════════════════════════════════════════════════════════════
ZA_ROB = robots("za-dbe-robots")
DBE_LIC = lic("custom-terms", "za-dbe-terms", "https://www.education.gov.za/terms.aspx",
              "DBE website Terms Of Use: 'All contents … are: Copyright: Department of Basic Education 2026 and/or its suppliers. All rights reserved.' 'Any rights not expressly granted herein are reserved.' No open licence; state copyright (Copyright Act 98 of 1978 s.5)",
              ZA_ROB)

card("za-dbe-website-terms-of-use", "terms-2026-09-01", "collection",
     "South Africa Department of Basic Education website (education.gov.za) — Terms Of Use page: copyright notice 'Department of Basic Education 2026 and/or its suppliers. All rights reserved.'; 'Any rights not expressly granted herein are reserved.'; robots.txt 404; privacy statement present; no open-licence grant for curriculum documents",
     DBE, "Department of Basic Education, Republic of South Africa (and/or its suppliers)", ["ZA"], "en-ZA",
     "https://www.education.gov.za/", "za-dbe-terms", DBE_LIC, additionalLanguages=ZA_LANGS,
     third=[{"description": "Terms name 'its suppliers' as co-owners of site contents — third-party supplier content (textbook extracts, set works, images) is not separated on the site", "scope": "all documents", "status": "unresolved"}],
     quote_key="za-dbe-terms")

card("za-dbe-caps-ncs-grades-r-12", "ncs-caps-2012", "collection",
     "National Curriculum Statement (NCS) Grades R–12 / Curriculum and Assessment Policy Statements (CAPS) — CAPS index page: one CAPS per approved subject; amendments 'coming into effect in January 2012'; listed amendments/errata: 2020 Amendments (Art Subjects; Grade 12 Abridged Section 4), CAT CAPS 2024 Section 3, IT CAPS 2024 Section 3, History CAPS amendment (call for comments), CAPS Errata (African Languages; Grade 12 and SP), Draft CAPS Technical Occupational Subjects (Government Notice 42829, 8 Nov 2019), SA Sign Language CAPS; phases: Foundation (R–3), Intermediate (4–6), Senior (7–9), FET (10–12)",
     DBE, "Department of Basic Education, Republic of South Africa", ["ZA"], "en-ZA",
     "https://www.education.gov.za/Curriculum/CurriculumAssessmentPolicyStatements(CAPS).aspx", "za-dbe-caps-tab", DBE_LIC,
     additionalLanguages=ZA_LANGS + ["sfs"],
     quote_key="za-dbe-caps-tab")

PHASES = [
    ("za-dbe-caps-foundation-phase", "za-dbe-caps-foundation", "Foundation Phase (Grades R–3)",
     "Coding and Robotics (English); Home Language, First Additional Language, Second Additional Language (draft), Mathematics, Mathematics Grade R, Life Skills — each in all 11 official languages (Afrikaans, English, IsiNdebele, IsiXhosa, IsiZulu, Sepedi, Sesotho, Setswana, Siswati, Tshivenda, Xitsonga)"),
    ("za-dbe-caps-intermediate-phase", "za-dbe-caps-intermediate", "Intermediate Phase (Grades 4–6)",
     "Coding and Robotics (English); Home Language (11 languages + a 'Serbian' entry as listed), First Additional Language (11), Second Additional Language (incl. French, German, Mandarin, Serbian); non-languages in English and Afrikaans: Life Skills, Mathematics, Natural Sciences and Technology, Social Sciences"),
    ("za-dbe-caps-senior-phase", "za-dbe-caps-senior", "Senior Phase (Grades 7–9)",
     "Coding and Robotics (English); Home Language, First Additional Language, Second Additional Language (incl. French, German, Mandarin, Serbian); non-languages in English and Afrikaans: Creative Arts, Economic and Management Sciences, Life Orientation, Mathematics, Natural Sciences, Social Sciences, Technology"),
    ("za-dbe-caps-fet-phase", "za-dbe-caps-fet2", "Further Education and Training Phase (Grades 10–12)",
     "Home/First Additional/Second Additional Language CAPS (11 official languages; SAL incl. French, Mandarin); 36 non-language subjects in English (Accounting … Visual Arts, incl. Computer Applications Technology, Information Technology, Mathematics, Mathematical Literacy, Physical Sciences, Life Sciences, Technical Mathematics/Sciences, Marine/Nautical/Equine studies) and 35 in Afrikaans"),
]
for sid, key, phase, subjects in PHASES:
    card(sid, "ncs-caps-2012", "document",
         f"CAPS — {phase}: index page enumerating downloadable CAPS PDFs (LinkClick.aspx file tickets → /Portals/0/CD/… PDFs): {subjects}. Per-PDF cards are pending (only two PDFs HEAD-checked); every listed subject × language is enumerated in ng-za-ke-authority-coverage.csv",
         DBE, "Department of Basic Education, Republic of South Africa", ["ZA"], "en-ZA",
         "https://www.education.gov.za/Curriculum/CurriculumAssessmentPolicyStatements(CAPS).aspx", key, DBE_LIC,
         assetUrl=META[key]["finalUrl"], parent="za-dbe-caps-ncs-grades-r-12", parentVersion="ncs-caps-2012",
         additionalLanguages=ZA_LANGS + (["fr", "de", "zh"] if "FET" in phase or "Intermediate" in phase or "Senior" in phase else []),
         quote_key=key if key == "za-dbe-caps-foundation" else None)

card("za-dbe-caps-fp-english-home-language", "2011-file-2015-01-27", "document",
     "CAPS English Home Language Grades R–3 (Foundation Phase) — PDF 'CAPS English HL GRADES R-3 FS.pdf' (HEAD only: 2,007,018 bytes, application/pdf, Last-Modified 2015-01-27, reached via LinkClick.aspx?fileticket=D86-onzL9kg%3d 302 redirect); bytes NOT retrieved; text-layer/OCR quality unmeasured",
     DBE, "Department of Basic Education, Republic of South Africa", ["ZA"], "en-ZA",
     "https://www.education.gov.za/Curriculum/CurriculumAssessmentPolicyStatements(CAPS)/CAPSFoundation/tabid/571/Default.aspx", "za-dbe-caps-foundation", DBE_LIC,
     assetUrl="https://www.education.gov.za/Portals/0/CD/National%20Curriculum%20Statements%20and%20Vocational/CAPS%20English%20HL%20GRADES%20R-3%20FS.pdf?ver=2015-01-27-154201-167",
     parent="za-dbe-caps-foundation-phase", parentVersion="ncs-caps-2012")

card("za-dbe-caps-fp-coding-and-robotics-2025", "final-2025", "document",
     "CAPS Coding and Robotics — Foundation Phase, 'FP Coding and Robotics CAPS Final 2025.pdf' (HEAD only: 15,129,359 bytes, application/pdf, Last-Modified 2025-10-27, via LinkClick.aspx?fileticket=JWRqJtLQntQ%3d 302 redirect); newest CAPS document found; English only on the page",
     DBE, "Department of Basic Education, Republic of South Africa", ["ZA"], "en-ZA",
     "https://www.education.gov.za/Curriculum/CurriculumAssessmentPolicyStatements(CAPS)/CAPSFoundation/tabid/571/Default.aspx", "za-dbe-caps-foundation", DBE_LIC,
     assetUrl="https://www.education.gov.za/Portals/0/CD/National%20Curriculum%20Statements%20and%20Vocational/FP%20Coding%20and%20Robotics%20CAPS%20Final%202025.pdf?ver=2025-10-27-133557-637",
     parent="za-dbe-caps-foundation-phase", parentVersion="ncs-caps-2012")

card("za-dbe-national-circulars", "2026-09-01", "document",
     "DBE National Circulars page — amendment/version evidence for CAPS: S19 of 2025 (retention of Grades R–12 2023/2024 ATPs), S20 of 2025 (vocational/occupational pilot extension), S13 of 2025 (compulsory Mathematics as a core subject), S9 of 2025 (updating of CAT and IT CAPS), S7 of 2025 (literature assignment exemplar), S8 of 2023 (revised FET subject weightings), 2024/2023/2022 circulars (linked PDFs not fetched)",
     DBE, "Department of Basic Education, Republic of South Africa", ["ZA"], "en-ZA",
     "https://www.education.gov.za/Curriculum/NationalCirculars.aspx", "za-dbe-circulars", DBE_LIC,
     assetUrl="https://www.education.gov.za/Curriculum/NationalCirculars.aspx",
     parent="za-dbe-website-terms-of-use", parentVersion="terms-2026-09-01", quote_key="za-dbe-circulars")

card("za-dbe-rainbow-workbooks", "2026", "collection",
     "DBE Rainbow Workbooks Grades R–9 (2026 Workbooks 1 / Term 3–4; 2025 Workbooks 1–2): 128 worksheets per workbook, language and mathematics, 'in all the official languages, available at no cost' — free distribution is not a licence; 'All rights reserved' terms apply; illustrated (third-party illustration rights not separated)",
     DBE, "Department of Basic Education, Republic of South Africa", ["ZA"], "en-ZA",
     "https://www.education.gov.za/Curriculum/LearningandTeachingSupportMaterials(LTSM)/Workbooks.aspx", "za-dbe-workbooks", DBE_LIC,
     additionalLanguages=ZA_LANGS,
     third=[{"description": "Workbook illustrations/photographs and any contracted-author content — ownership between DBE and suppliers unresolved", "scope": "all workbook PDFs", "status": "unresolved"}],
     quote_key="za-dbe-workbooks")

card("za-dbe-mind-the-gap-study-guides", "2nd-edition", "collection",
     "DBE 'Mind the Gap' Grade 12 study guides, second edition, CAPS-aligned: Languages (Afrikaans HL, English FAL/HL, IsiNdebele, IsiXhosa, IsiZulu, Sepedi, Sesotho, Setswana, … HL literature guides on set works e.g. Hamlet, Life of Pi, Lord of the Flies, To Kill a Mockingbird) and subject guides; PDF sizes listed on page (1–30 MB). Literature guides quote copyrighted set works of commercial publishers — third-party content unresolved; exam-preparation content",
     DBE, "Department of Basic Education, Republic of South Africa", ["ZA"], "en-ZA",
     "https://www.education.gov.za/Curriculum/LearningandTeachingSupportMaterials(LTSM)/MindtheGapStudyGuides.aspx", "za-dbe-mindthegap", DBE_LIC,
     additionalLanguages=ZA_LANGS,
     third=[{"description": "Prescribed literature set works (novels, plays, poetry anthologies) quoted/summarised in the language study guides are owned by their authors/publishers, not DBE", "scope": "language literature guides", "status": "unresolved"},
            {"description": "Exam-style questions and worked answers (answer-key material) — never adaptation/training data", "scope": "all guides", "status": "excluded"}],
     quote_key="za-dbe-mindthegap")

card("za-dbe-digital-content-ltsm", "2026-09-01", "collection",
     "DBE 'Digital Content to promote e-learning': Grade 4–6 Natural Sciences & Technology learner books/teacher guides (English and Afrikaans, 7–31 MB each), Grade 10 Technical Mathematics and Technical Science (32–105 MB), 'Thunderbolt Kids Extras' concept maps — mixed provenance (Siyavula/Thunderbolt Kids-derived NST content republished on the DBE site under DBE terms); per-file licences not stated on the page",
     DBE, "Department of Basic Education and/or its suppliers (Siyavula-derived material for NST Grades 4–6 is asserted by the DBE Siyavula page, licence on these copies not stated)", ["ZA"], "en-ZA",
     "https://www.education.gov.za/Curriculum/LearningandTeachingSupportMaterials(LTSM)/DigitalContent.aspx", "za-dbe-digital-content", DBE_LIC,
     additionalLanguages=["af"],
     third=[{"description": "Thunderbolt Kids / Siyavula-derived NST Grades 4–6 books and concept maps — original CC licence not stated on the DBE copies; thunderboltkids.co.za UNRETRIEVED (TLS certificate name mismatch)", "scope": "NST Gr 4-6 files; Thunderbolt Kids Extras", "status": "unresolved"}],
     quote_key="za-dbe-digital-content")

card("za-dbe-graded-readers-big-books-hl", "2026-09-01", "collection",
     "DBE Graded Readers and Big Books (Home Language) — Books 1–8 in each of the 11 official languages (Afrikaans, English, IsiNdebele, IsiXhosa, IsiZulu, Sepedi, Sesotho, Setswana, Siswati, Tshivenda, Xitsonga); early-grade reading material with illustrations; PDFs linked by file ticket (not fetched); no licence stated",
     DBE, "Department of Basic Education, Republic of South Africa", ["ZA"], "en-ZA",
     "https://www.education.gov.za/Curriculum/LearningandTeachingSupportMaterials(LTSM)/GradedReadersandBigBookHL.aspx", "za-dbe-graded-readers", DBE_LIC,
     additionalLanguages=ZA_LANGS,
     third=[{"description": "Illustrations and stories may be contracted third-party works — ownership not stated", "scope": "all readers", "status": "unresolved"}],
     quote_key="za-dbe-graded-readers")

card("za-dbe-ncf-birth-to-four", "ncf-2015-page-2026-09-01", "document",
     "South African National Curriculum Framework for Children from Birth to Four (NCF) — page with NCF documents in 11 official languages (Afrikaans, English, IsiNdebele, IsiXhosa, IsiZulu, Sepedi, Sesotho, Setswana, Siswati, Tshivenda, Xitsonga); PDFs linked by file ticket (not fetched); edition date on page UNVERIFIED (NELDS 2009 antecedent stated)",
     DBE, "Department of Basic Education, Republic of South Africa", ["ZA"], "en-ZA",
     "https://www.education.gov.za/Curriculum/NationalCurriculumFrameworkforChildrenfromBirthtoFour.aspx", "za-dbe-ncf-birth-four", DBE_LIC,
     assetUrl="https://www.education.gov.za/Curriculum/NationalCurriculumFrameworkforChildrenfromBirthtoFour.aspx",
     parent="za-dbe-website-terms-of-use", parentVersion="terms-2026-09-01", additionalLanguages=ZA_LANGS,
     quote_key="za-dbe-ncf-birth-four")

card("za-dbe-nsc-past-examination-papers", "2026-09-01", "collection",
     "DBE National Senior Certificate (NSC) examinations page — past exam papers 2016–2025 (Nov/May-June), memoranda, PATs, exemplars; examination papers and marking guidelines (answer keys) — REFERENCE at most, never adaptation/training data; third-party passages (comprehension texts, literature extracts) embedded",
     DBE, "Department of Basic Education, Republic of South Africa", ["ZA"], "en-ZA",
     "https://www.education.gov.za/Curriculum/NationalSeniorCertificate(NSC)Examinations.aspx", "za-dbe-nsc-exams", DBE_LIC,
     additionalLanguages=ZA_LANGS,
     third=[{"description": "Examination papers and memoranda (answer keys) — excluded from adaptation data by policy", "scope": "all papers", "status": "excluded"},
            {"description": "Comprehension passages, cartoons, literature extracts reproduced in papers belong to third parties", "scope": "language papers", "status": "unresolved"}],
     quote_key="za-dbe-nsc-exams")

card("za-dbe-siyavula-ltsm-endorsement-page", "2026-09-01", "document",
     "DBE 'Siyavula Textbooks' LTSM page — evidences DBE endorsement of Siyavula open textbooks: Grade 4–6 NST 'Thunderbolt Kids' (thunderboltkids.co.za — UNRETRIEVED, TLS name mismatch), Grade 7–9 MST workbooks (mstworkbooks.co.za — HTTP 404), Grade 10–12 Maths/Physical Sciences (everythingmaths/everythingscience.co.za); page itself under DBE terms",
     DBE, "Department of Basic Education, Republic of South Africa", ["ZA"], "en-ZA",
     "https://www.education.gov.za/Curriculum/LearningandTeachingSupportMaterials(LTSM)/SiyavulaTextbooks/tabid/591/Default.aspx", "za-dbe-siyavula-ltsm", DBE_LIC,
     assetUrl="https://www.education.gov.za/Curriculum/LearningandTeachingSupportMaterials(LTSM)/SiyavulaTextbooks/tabid/591/Default.aspx",
     parent="za-dbe-website-terms-of-use", parentVersion="terms-2026-09-01", quote_key="za-dbe-siyavula-ltsm")

card("za-umalusi-website", "site-2026-09-01", "collection",
     "Umalusi (umalusi.org.za) — quality-assurance council for GENFET qualifications (NSC certification, accreditation, standardisation); '© 2026 Umalusi | All Rights Reserved | Terms & Conditions | Privacy Policy | PAIA Manual'; regulator, not a curriculum content source; robots.txt 404",
     UMALUSI, "Umalusi Council for Quality Assurance in General and Further Education and Training", ["ZA"], "en-ZA",
     "https://www.umalusi.org.za/", "za-umalusi-home",
     lic("rights-not-established", "za-umalusi-home", "https://www.umalusi.org.za/", "No licence stated — 'All Rights Reserved'; T&C page not fetched", robots("za-umalusi-robots")),
     quote_key="za-umalusi-home")

# ═════════════════════════════════════════════════════════════════════════════
# SIYAVULA — three separate licence families (never mixed)
# ═════════════════════════════════════════════════════════════════════════════
SV_ROB = robots("za-siyavula-robots")
SV_TC = lic("custom-terms", "za-siyavula-tc", "https://www.siyavula.com/info/terms-and-conditions",
            "Siyavula Terms and Conditions: 'Unless indicated otherwise the copyright of all material on the Website is All Rights Reserved.' Only clearly CC-marked material is reusable; CC licence grants no rights over Siyavula/Everything Maths/Everything Science trademarks, brands, URLs",
            SV_ROB, trademarkRestrictions="applies")

card("siyavula-website-terms-and-conditions", "tc-2026-09-01", "collection",
     "Siyavula website (siyavula.com) Terms and Conditions — site-wide closed copyright except clearly CC-marked material; 'The Creative Commons license refers only to copyright for clearly marked material and does not grant any rights over trademarks, brands, Uniform Resource Locators, patents, designs or other Intellectual Property'; remixes may not include logos/brand marks except for attribution; Siyavula Education (Pty) Ltd closed 2023, Siyavula EdTech Enterprises spun out 2024 (rights-holder succession to be confirmed)",
     SIYAVULA, "Siyavula Education (Pty) Ltd (closed 2023) / Siyavula Foundation / Siyavula EdTech Enterprises — succession to be confirmed in writing", ["ZA"], "en-ZA",
     "https://www.siyavula.com/info/terms-and-conditions", "za-siyavula-tc", SV_TC,
     third=[{"description": "Everything Maths, Everything Science, Intelligent Practice, Siyavula and Siyavula Education marks — excluded from any CC grant", "scope": "trademarks/logos", "licenceIdentifier": "custom-terms", "status": "excluded"}],
     quote_key="siyavula-tc-cc")

card("siyavula-open-textbooks-catalogue-za", "catalogue-2026-09-01", "collection",
     "Siyavula Open Textbooks catalogue for South Africa (CAPS) — /read: per-title downloads labelled PDF (CC-BY-ND), ePUB (CC-BY-ND), ePUB (CC-BY); three licence families stated at the foot of the page: CC-BY-ND 3.0 Unported branded versions (Siyavula brands, sponsor logos, DBE endorsement — no adaptation), CC-BY 3.0 Unported unbranded versions (share/adapt with credit to Siyavula), and IT/CAT books 'provided by MTN and are under a closed copyright license'. Mixed-licence wrapper: item licence governs; families carded as separate roots",
     SIYAVULA, "Siyavula (and, for IT/CAT, MTN); per-item licence governs", ["ZA"], "en-ZA",
     "https://www.siyavula.com/read", "za-siyavula-read2",
     lic("custom-terms", "za-siyavula-read2", "https://www.siyavula.com/read",
         "Mixed per-item licences (CC BY-ND 3.0 branded; CC BY 3.0 unbranded; closed MTN IT/CAT) — the catalogue as a whole carries no single licence",
         SV_ROB, attribution="required", trademarkRestrictions="applies"),
     additionalLanguages=["af"],
     third=[{"description": "IT and CAT books (MTN, closed copyright) — excluded from every open family", "scope": "IT Gr 10-12; CAT Gr 10-12", "licenceIdentifier": "custom-terms", "status": "excluded"},
            {"description": "Branded CC BY-ND PDFs/ePUBs — excluded from adaptation data (separate REJECTED family card)", "scope": "*_CC-BY-ND.epub; all learner/teacher PDFs", "status": "excluded"},
            {"description": "Sponsor logos, DBE endorsement marks, embedded videos/simulations, per-image third-party attributions — unresolved at item level", "scope": "all titles", "status": "unresolved"}],
     quote_key="siyavula-read-intro")

SV_BY = lambda: lic(  # noqa: E731
    "CC-BY-3.0", "lic-cc-by-30", "https://creativecommons.org/licenses/by/3.0/legalcode",
    "Creative Commons Attribution 3.0 Unported — /read: 'CC-BY (unbranded versions) … share, adapt, transform, modify or build upon in any way, with the only requirement being to give appropriate credit to Siyavula'; trademarks excluded by Siyavula T&C",
    SV_ROB, commercialUse="permitted", modelTraining="permitted", redistribution="permitted", attribution="required",
    shareAlike="does_not_apply", noDerivatives="does_not_apply", trademarkRestrictions="applies",
    attributionText="Siyavula open textbook (unbranded edition), licensed CC BY 3.0 Unported; 'From siyavula.com'; Siyavula/Everything Maths/Everything Science marks excluded",
)
SV_BY_THIRD = [
    {"description": "Siyavula, Everything Maths, Everything Science, Intelligent Practice marks and any sponsor/DBE logos — excluded (T&C: no logos/brand marks in remixes except for attribution)", "scope": "trademarks/logos", "licenceIdentifier": "custom-terms", "status": "excluded"},
    {"description": "Embedded videos, simulations and presentations from external sources 'are not necessarily covered by this license' (book page footer) — excluded from any payload", "scope": "embedded external media", "status": "excluded"},
    {"description": "Images/figures carry per-image attributions ('List of image attributions' section per book) — per-image licences not yet enumerated", "scope": "embedded images", "status": "unresolved"},
]

card("siyavula-unbranded-cc-by-3-editions", "cc-by-unbranded-2026-08-04", "collection",
     "Siyavula UNBRANDED CC BY 3.0 ePUB editions (the only adaptation-eligible family) as listed on /read on 2026-09-01: Mathematics Gr 10, 11, 12 (English + Afrikaans ePUB (CC-BY)), Mathematical Literacy Gr 10 (En/Af), Physical Sciences Gr 10 (En), 11, 12 (En/Af), Life Sciences Gr 10, Natural Sciences Gr 4–9 (En/Af, A+B combined). NOT available unbranded: Mathematics Gr 7–9 (PDF CC-BY-ND only), all teacher's guides (PDF CC-BY-ND only), IT/CAT (closed). Files Last-Modified 2026-08-04 (HEAD); 31–55 MB each",
     SIYAVULA, "Siyavula (copyright holder; attribution 'Siyavula'/'From siyavula.com')", ["ZA"], "en-ZA",
     "https://www.siyavula.com/read", "za-siyavula-read2", SV_BY(), additionalLanguages=["af"],
     third=SV_BY_THIRD, quote_key="siyavula-read-by")

for sid, title, asset, lang in [
    ("siyavula-maths-gr10-unbranded-cc-by-epub-en", "Siyavula Mathematics Grade 10 — unbranded ePUB (CC-BY), English: Gr10_Mathematics_Learner_Eng_CC-BY.epub (HEAD only: 49,009,925 bytes, application/epub+zip, Last-Modified 2026-08-04, ETag 8bc76385…-3); retrieval evidence is the book's read-online page whose footer states the CC BY licence and the external-media exclusion", "https://www.siyavula.com/downloads/books/maths/Gr10_Mathematics_Learner_Eng_CC-BY.epub", "en-ZA"),
    ("siyavula-maths-gr10-unbranded-cc-by-epub-af", "Siyavula Wiskunde Graad 10 — unbranded ePUB (CC-BY), Afrikaans: Gr10_Mathematics_Learner_Afr_CC-BY.epub (HEAD only: 55,132,297 bytes, ETag 3560224c…-4 — IDENTICAL to the English CC-BY-ND ePUB's ETag/size: the URL may serve the wrong variant; content fingerprint required before any use)", "https://www.siyavula.com/downloads/books/maths/Gr10_Mathematics_Learner_Afr_CC-BY.epub", "af"),
    ("siyavula-physical-sciences-gr10-unbranded-cc-by-epub-en", "Siyavula Physical Sciences Grade 10 — unbranded ePUB (CC-BY), English: Gr10_PhysicalSciences_Learner_Eng_CC-BY.epub (HEAD only: 31,675,351 bytes, Last-Modified 2026-08-04)", "https://www.siyavula.com/downloads/books/science/Gr10_PhysicalSciences_Learner_Eng_CC-BY.epub", "en-ZA"),
    ("siyavula-maths-gr12-unbranded-cc-by-epub-en", "Siyavula Mathematics Grade 12 — unbranded ePUB (CC-BY), English: Gr12_Mathematics_Learner_Eng_CC-BY.epub (HEAD only: 40,361,251 bytes, Last-Modified 2026-08-04)", "https://www.siyavula.com/downloads/books/maths/Gr12_Mathematics_Learner_Eng_CC-BY.epub", "en-ZA"),
]:
    card(sid, "cc-by-epub-2026-08-04", "document", title, SIYAVULA, "Siyavula", ["ZA"], lang,
         "https://www.siyavula.com/read", "za-siyavula-gr10-maths", SV_BY(), assetUrl=asset,
         parent="siyavula-unbranded-cc-by-3-editions", parentVersion="cc-by-unbranded-2026-08-04",
         third=SV_BY_THIRD, quote_key="siyavula-book-footer")

card("siyavula-maths-gr10-read-online-html-en", "html-2026-09-01", "document",
     "Siyavula Mathematics Grade 10 — read-online HTML edition (siyavula.com/read/za/mathematics/grade-10, 158,393 bytes retrieved): 14 chapters; footer 'All Siyavula textbook content made available on this site is released under the terms of a Creative Commons Attribution License' (link → CC BY 3.0) with 'Embedded videos, simulations and presentations from external sources are not necessarily covered'; 'Sponsored By' block and 'List of image attributions' present — a distinct edition from the PDF/ePUB files",
     SIYAVULA, "Siyavula", ["ZA"], "en-ZA",
     "https://www.siyavula.com/read/za/mathematics/grade-10", "za-siyavula-gr10-maths", SV_BY(),
     assetUrl="https://www.siyavula.com/read/za/mathematics/grade-10",
     parent="siyavula-unbranded-cc-by-3-editions", parentVersion="cc-by-unbranded-2026-08-04",
     third=SV_BY_THIRD + [{"description": "'Sponsored By' logos rendered on the HTML page", "scope": "sponsor block", "status": "excluded"}],
     quote_key="siyavula-book-footer")

SV_ND = lambda: lic(  # noqa: E731
    "custom-terms", "lic-cc-by-nd-30", "https://creativecommons.org/licenses/by-nd/3.0/legalcode",
    "Creative Commons Attribution-NoDerivs 3.0 Unported (identifier CC-BY-ND-3.0 is NOT in the card schema enum → recorded as custom-terms) — branded versions: 'you cannot adapt or change these versions of the textbooks, their content or covers in any way as they contain the relevant Siyavula brands, the sponsorship logos and are endorsed by the Department of Basic Education'",
    SV_ROB, commercialUse="permitted", modelTraining="unclear", redistribution="permitted", attribution="required",
    shareAlike="does_not_apply", noDerivatives="applies", trademarkRestrictions="applies",
)
SV_ND_THIRD = [
    {"description": "Siyavula brands, sponsorship logos (corporate sponsors) and DBE endorsement marks embedded in every branded file — the stated reason for the ND restriction", "scope": "covers, front matter, page furniture", "status": "excluded"},
    {"description": "Per-image third-party attributions — not enumerated", "scope": "embedded images", "status": "unresolved"},
]

card("siyavula-branded-cc-by-nd-3-editions", "cc-by-nd-branded-2026-08-04", "collection",
     "Siyavula BRANDED CC BY-ND 3.0 editions — every learner PDF and every '*_CC-BY-ND.epub' on /read, and ALL teacher's guides (PDF only), plus Mathematics Grades 7–9 (7A/7B … 9A/9B PDFs, En/Af) for which NO unbranded edition exists. No-derivatives: cannot enter adaptation/training data; copying/distribution permitted unchanged. Files Last-Modified 2026-08-04 (HEAD)",
     SIYAVULA, "Siyavula (with embedded sponsor and DBE marks)", ["ZA"], "en-ZA",
     "https://www.siyavula.com/read", "za-siyavula-read2", SV_ND(), additionalLanguages=["af"],
     third=SV_ND_THIRD, quote_key="siyavula-read-nd-restriction")

for sid, title, asset, lang in [
    ("siyavula-maths-gr10-branded-pdf-en-v11", "Siyavula Mathematics Grade 10 — branded PDF version 1.1 (CC-BY-ND), English: Gr10_Mathematics_Learner_Eng_v11.pdf (HEAD only: 7,089,873 bytes, application/pdf, Last-Modified 2026-08-04)", "https://www.siyavula.com/downloads/books/maths/Gr10_Mathematics_Learner_Eng_v11.pdf", "en-ZA"),
    ("siyavula-maths-gr10-branded-cc-by-nd-epub-en", "Siyavula Mathematics Grade 10 — branded ePUB (CC-BY-ND), English: Gr10_Mathematics_Learner_Eng_CC-BY-ND.epub (HEAD only: 55,132,297 bytes, ETag 3560224c…-4, Last-Modified 2026-08-04)", "https://www.siyavula.com/downloads/books/maths/Gr10_Mathematics_Learner_Eng_CC-BY-ND.epub", "en-ZA"),
    ("siyavula-maths-gr7a-branded-pdf-en", "Siyavula Mathematics Grade 7A — branded PDF (CC-BY-ND), English: Gr7A_Mathematics_Learner_Eng.pdf (HEAD only: 32,791,794 bytes, Last-Modified 2026-08-04) — Grades 7–9 Mathematics exist ONLY as CC-BY-ND PDFs (no unbranded ePUB): REJECTED for adaptation data", "https://www.siyavula.com/downloads/books/maths/Gr7A_Mathematics_Learner_Eng.pdf", "en-ZA"),
    ("siyavula-maths-gr7a-branded-pdf-af", "Siyavula Wiskunde Graad 7A — branded PDF (CC-BY-ND), Afrikaans: Gr7A_Mathematics_Learner_Afr.pdf (HEAD only: 33,166,784 bytes, Last-Modified 2026-08-04) — no unbranded edition exists", "https://www.siyavula.com/downloads/books/maths/Gr7A_Mathematics_Learner_Afr.pdf", "af"),
]:
    card(sid, "cc-by-nd-2026-08-04", "document", title, SIYAVULA, "Siyavula (with embedded sponsor and DBE marks)", ["ZA"], lang,
         "https://www.siyavula.com/read", "za-siyavula-read2" if "gr7" not in sid else "za-siyavula-gr7-maths", SV_ND(), assetUrl=asset,
         parent="siyavula-branded-cc-by-nd-3-editions", parentVersion="cc-by-nd-branded-2026-08-04", third=SV_ND_THIRD)

card("siyavula-it-cat-closed-mtn", "closed-2026-09-01", "collection",
     "Siyavula Information Technology (IT) and Computer Applications Technology (CAT) Grades 10–12 — '/read' states: 'These books have been provided by MTN and are under a closed copyright license.'; read-online URL /read/za/cat/grade-10 redirected to the catalogue (no open access); rights owner MTN/Siyavula unclear; REJECTED for every AIVO use absent a separate written grant (CAT/IT CAPS also amended 2024 per DBE circular S9 of 2025)",
     SIYAVULA, "MTN (per Siyavula statement) / Siyavula — closed copyright", ["ZA"], "en-ZA",
     "https://www.siyavula.com/read", "za-siyavula-read2",
     lic("custom-terms", "za-siyavula-read2", "https://www.siyavula.com/read",
         "Closed copyright licence (MTN-provided IT/CAT books) — no reproduction, adaptation or training right offered",
         SV_ROB, commercialUse="prohibited", modelTraining="prohibited", redistribution="prohibited", attribution="unclear",
         shareAlike="does_not_apply", noDerivatives="applies", trademarkRestrictions="applies"),
     third=[{"description": "MTN-provided content and MTN marks", "scope": "all IT/CAT titles", "licenceIdentifier": "custom-terms", "status": "excluded"}],
     quote_key="siyavula-read-itcat")

# ═════════════════════════════════════════════════════════════════════════════
# AFRICAN STORYBOOK (Saide) — multilingual OER seed (ZA-based, pan-African)
# ═════════════════════════════════════════════════════════════════════════════
card("african-storybook-saide", "site-2026-09-01", "collection",
     "African Storybook (Saide, Johannesburg) — 305 languages, 5,479 storybooks, 9,232 translations (site counters at fetch); footer '© 2015-2026 Saide - Creative Commons Licence CC-BY-4.0'; Terms of Use: stories 'openly licensed … read, download, print, copy, adapt and translate … without asking for permission' with mandatory attribution of writers, illustrators, translators and copyright holders, BUT some stories carry a non-commercial restriction at the contributor's request → item-level licence must be read per story; 'ASb approved' vs unchecked website/app-created stories (quality tiers); contributors may be minors with guardian permission",
     SAIDE, "Saide (African Storybook) and individual writers/illustrators/translators per story", ["ZA"], "en-ZA",
     "https://www.africanstorybook.org/", "asb-home",
     lic("CC-BY-4.0", "lic-cc-by-40", "https://creativecommons.org/licenses/by/4.0/legalcode",
         "CC BY 4.0 site licence with per-story exceptions: 'Some people who contribute stories don’t want other people to make money out of their work. So they ask for a non-commercial restriction when their stories are published.' → commercial use is item-dependent",
         robots("asb-robots"), commercialUse="unclear", modelTraining="unclear", redistribution="permitted", attribution="required",
         shareAlike="does_not_apply", noDerivatives="does_not_apply", trademarkRestrictions="unclear",
         attributionText="African Storybook (Saide), CC BY 4.0 — writer, illustrator, translator and copyright holder named per story"),
     additionalLanguages=["sw", "yo", "ha", "ig", "zu", "xh", "af", "st", "tn", "nso", "ki", "luo", "kam"],
     privacy={"childData": "none", "personalData": "possible", "note": "contributor names (writers/illustrators/translators, possibly minors with guardian consent) appear on every story — attribution data, not learner data"},
     third=[{"description": "Stories published with a non-commercial restriction at the contributor's request — must be identified per story and excluded from any commercial-training set", "scope": "per-story NC-restricted items", "licenceIdentifier": "CC-BY-NC-4.0", "status": "unresolved"},
            {"description": "Unchecked 'Storybooks Website' / 'Storybooks App' user-created items (not ASb approved) — quality/rights unverified", "scope": "non-approved stories", "status": "unresolved"}],
     quote_key="asb-terms")

# ═════════════════════════════════════════════════════════════════════════════
# KENYA — KICD / CBC
# ═════════════════════════════════════════════════════════════════════════════
KE_ROB = robots("ke-kicd-robots")
KE_LIC = lambda key: lic(  # noqa: E731
    "rights-not-established", key, META[key]["finalUrl"],
    "No licence stated — footer '© 2026 Kenya Institute of Curriculum Development. All Rights Reserved'; KICD Act No. 4 of 2013; Kenya Copyright Act 2001 protects government works; explicit written grant required",
    KE_ROB,
)

card("ke-kicd-website", "site-2026-09-01", "collection",
     "Kenya Institute of Curriculum Development (kicd.ac.ke) — CBC materials (curriculum designs PP1–Grade 12, SNE designs, approved course materials 'Orange Book'), curriculum reform (BECF, National Curriculum Policy), Kenya Education Cloud; footer '© 2026 Kenya Institute of Curriculum Development. All Rights Reserved'; FAQ offers purchase of materials from the KICD bookshop; no open licence",
     KICD, "Kenya Institute of Curriculum Development (KICD)", ["KE"], "en-KE",
     "https://kicd.ac.ke/", "ke-kicd-home", KE_LIC("ke-kicd-home"), additionalLanguages=["sw-KE"],
     quote_key="ke-kicd-home")

card("ke-kicd-basic-education-curriculum-framework-2019", "2019", "document",
     "Basic Education Curriculum Framework (BECF) — PDF 'BASIC-EDUCATION-CURRICULUM-FRAMEWORK-2019.pdf' embedded via pdf.js on the KICD page (HEAD only: 3,025,561 bytes, application/pdf, Last-Modified 2022-05-04); the foundational CBC framework (2-6-3-3-3 structure: PP1–2, Grades 1–6, Junior School 7–9, Senior School 10–12); bytes NOT retrieved",
     KICD, "Kenya Institute of Curriculum Development (KICD)", ["KE"], "en-KE",
     "https://kicd.ac.ke/curriculum-reform/basic-education-curriculum-framework/", "ke-kicd-becf", KE_LIC("ke-kicd-becf"),
     assetUrl="https://kicd.ac.ke/wp-content/uploads/2019/08/BASIC-EDUCATION-CURRICULUM-FRAMEWORK-2019.pdf",
     parent="ke-kicd-website", parentVersion="site-2026-09-01", additionalLanguages=["sw-KE"])

card("ke-kicd-national-curriculum-policy-2019", "revised-2019-05-09", "document",
     "National Curriculum Policy (revised on May 9, 2019) — PDF embedded via pdf.js (HEAD only: 2,161,500 bytes, application/pdf, Last-Modified 2022-05-04); policy basis for CBC implementation; bytes NOT retrieved",
     KICD, "Kenya Institute of Curriculum Development / Ministry of Education, Kenya", ["KE"], "en-KE",
     "https://kicd.ac.ke/curriculum-reform/national-curriculum-policy/", "ke-kicd-ncp", KE_LIC("ke-kicd-ncp"),
     assetUrl="https://kicd.ac.ke/wp-content/uploads/2019/05/National-curriculum-policy-revised-on-may-9-2019.pdf",
     parent="ke-kicd-website", parentVersion="site-2026-09-01")

card("ke-kicd-national-curriculum-policy-2017", "2017-10", "document",
     "National Curriculum Policy (2017 upload, embedded on the 'Curriculum Reform Policy' page; HEAD only: 918,616 bytes, application/pdf, Last-Modified 2022-05-04) — predecessor of the May 2019 revision; bytes NOT retrieved",
     KICD, "Kenya Institute of Curriculum Development / Ministry of Education, Kenya", ["KE"], "en-KE",
     "https://kicd.ac.ke/curriculum-reform/curriculum-development-policy/", "ke-kicd-cdp", KE_LIC("ke-kicd-cdp"),
     assetUrl="https://kicd.ac.ke/wp-content/uploads/2017/10/national-curriculum-policy.pdf",
     parent="ke-kicd-website", parentVersion="site-2026-09-01")

card("ke-kicd-cbc-curriculum-designs-index", "designs-2026-09-01", "collection",
     "KICD CBC Curriculum Designs index — Regular designs: Pre-Primary, Lower Primary, Grade 4–9, Grade 10–12 (Senior School pathways), Diploma in Teacher Education; SNE designs (Hearing Impaired, Physically Impaired, Visually Impaired PP1–Grade 10), Pre-vocational and Vocational level designs. Individual designs are embedded as Google Drive previews (drive.google.com/file/d/<id>/preview) — download is governed by Google Drive terms, not by kicd.ac.ke; Pre-Primary and Grade-One design URLs answered HTTP 404",
     KICD, "Kenya Institute of Curriculum Development (KICD)", ["KE"], "en-KE",
     "https://kicd.ac.ke/cbc-materials/curriculum-designs/", "ke-kicd-designs", KE_LIC("ke-kicd-designs"),
     additionalLanguages=["sw-KE"],
     third=[{"description": "Designs are served from Google Drive (third-party platform; Google Terms of Service and Drive abuse/quota rules govern automated download) — the hosting relationship is not a licence", "scope": "all design PDFs", "status": "unresolved"}],
     quote_key="ke-kicd-designs")

for sid, key, title, langs in [
    ("ke-kicd-cbc-designs-grade-4", "ke-kicd-grade-four", "KICD CBC Curriculum Designs — Grade 4 (Upper Primary): Agriculture, Arabic, Creative Arts, CRE, English, French, German, HRE, Indigenous Language, IRE, Kiswahili, Mandarin, Mathematics, Science & Technology, Social Studies — 15 subject designs embedded as Google Drive previews (15 distinct Drive ids); language of the designs: English (Kiswahili design in Kiswahili; Indigenous Language design generic)", ["sw-KE", "ar", "fr", "de", "zh"]),
    ("ke-kicd-cbc-designs-grade-10-senior-school", "ke-kicd-grade-ten", "KICD Senior School Curriculum Designs — Grade 10 (first Senior School cohort 2026): pathways/learning areas Applied Sciences, Arts & Sports, Foreign Languages, Humanities, Languages, Pure Sciences, Religious Education, Technical Studies — 39 subject designs embedded as Google Drive previews (39 distinct Drive ids)", ["sw-KE", "ar", "fr", "de", "zh"]),
    ("ke-kicd-cbc-designs-grade-11-senior-school", "ke-kicd-grade-eleven", "KICD Senior School Curriculum Designs — Grade 11: same eight pathway groups as Grade 10 — 39 subject designs embedded as Google Drive previews (39 distinct Drive ids)", ["sw-KE", "ar", "fr", "de", "zh"]),
]:
    card(sid, "designs-2026-09-01", "document", title, KICD, "Kenya Institute of Curriculum Development (KICD)", ["KE"], "en-KE",
         "https://kicd.ac.ke/cbc-materials/curriculum-designs/", key, KE_LIC(key), assetUrl=META[key]["finalUrl"],
         parent="ke-kicd-cbc-curriculum-designs-index", parentVersion="designs-2026-09-01", additionalLanguages=langs,
         third=[{"description": "Google Drive-hosted PDFs (drive.google.com/file/d/…/preview) — third-party platform terms govern download", "scope": "all embedded designs", "status": "unresolved"}],
         quote_key=key)

card("ke-kicd-approved-course-materials-orange-book", "orange-book-2017-addendum-2025-10-13-g10-2026-03", "document",
     "KICD Approved CBC Course Materials ('Orange Book'): Orange-book-secondary-2017.pdf, ADDENDUM-TO-ORANGE-BOOK-13th-October-2025.pdf, UPDATED-LIST-OF-APPROVED-GRADE-10-COURSE-BOOKS-PATHWAYS-MARCH-2026.pdf (HEAD only: 788,663 bytes, Last-Modified 2026-03-11) — lists of approved textbooks by COMMERCIAL publishers (KLB, Longhorn, Oxford, Moran, Spotlight, Mentor … as commonly listed; contents not extracted); the approved course books themselves are commercial publisher content → REJECTED for training; the lists are reference metadata only",
     KICD, "Kenya Institute of Curriculum Development (KICD); listed textbooks owned by their commercial publishers", ["KE"], "en-KE",
     "https://kicd.ac.ke/cbc-materials/approved-cbc-course-materials/", "ke-kicd-approved-course", KE_LIC("ke-kicd-approved-course"),
     assetUrl="https://kicd.ac.ke/wp-content/uploads/2026/03/UPDATED-LIST-OF-APPROVED-GRADE-10-COURSE-BOOKS-PATHWAYS-MARCH-2026.pdf",
     parent="ke-kicd-website", parentVersion="site-2026-09-01", additionalLanguages=["sw-KE"],
     third=[{"description": "Approved course books are commercial publisher works — excluded from any AIVO training set", "scope": "all listed textbooks", "status": "excluded"}])

card("ke-kec-kenya-education-cloud", "site-2026-09-01", "collection",
     "Kenya Education Cloud (kec.ac.ke) — KICD Moodle platform: Pre-Primary 1–2, Grades 1–9 (CBC and SNE tracks), Secondary Form 1–4 (8-4-4 legacy track still served), Elimika courses, OER Portal (oer.kec.ac.ke — UNRETRIEVED: TLS certificate expired), Accessible Digital Textbooks, Orange Book; course content requires login; 'Kenya Education Cloud © 2024. All rights reserved.'; robots.txt 404",
     KEC, "Kenya Institute of Curriculum Development (KICD) and contributing publishers", ["KE"], "en-KE",
     "https://kec.ac.ke/", "ke-kec-home",
     lic("rights-not-established", "ke-kec-home", "https://kec.ac.ke/", "No licence stated — 'All rights reserved'; Terms & Conditions link present but not retrievable as a URL; login-gated content", robots("ke-kec-robots")),
     additionalLanguages=["sw-KE"],
     third=[{"description": "Digital textbooks and courses contributed by publishers/partners (Accessible Digital Textbook programme, Elimika) — ownership per item unresolved", "scope": "all courses", "status": "unresolved"}],
     quote_key="ke-kec-home")

card("ke-moe-website", "site-2026-09-01", "collection",
     "Ministry of Education, Kenya (education.go.ke) — policies, circulars, Grade 10 senior-school placement notices; '© Copyright 2023 . Ministry of Education. All Rights Reserved.'; robots allows all; Google-Translate widget offers Swahili/Igbo/Yoruba/Somali UI translations (machine translations — not official Kiswahili documents)",
     KEMOE, "Ministry of Education, Republic of Kenya", ["KE"], "en-KE",
     "https://www.education.go.ke/", "ke-moe-home",
     lic("rights-not-established", "ke-moe-home", "https://www.education.go.ke/", "No licence stated — 'All Rights Reserved'", robots("ke-moe-robots")),
     additionalLanguages=["sw-KE"], quote_key="ke-moe-home")

# ═════════════════════════════════════════════════════════════════════════════
# WRITE CARDS
# ═════════════════════════════════════════════════════════════════════════════
CARDS.mkdir(parents=True, exist_ok=True)
OUTREACH.mkdir(parents=True, exist_ok=True)
for old in CARDS.glob("*.json"):
    old.unlink()
ids = [c["sourceId"] for c in CARDS_OUT]
assert len(ids) == len(set(ids)), "duplicate sourceId"
known = {(c["sourceId"], c["version"]) for c in CARDS_OUT}
for c in CARDS_OUT:
    if "parentSourceId" in c:
        assert (c["parentSourceId"], c["parentVersion"]) in known, c["sourceId"]
    (CARDS / f"{c['sourceId']}.json").write_text(json.dumps(c, indent=2, ensure_ascii=False) + "\n")
print(f"{len(CARDS_OUT)} cards written")
json.dump({"quotes": Q, "cardQuoteKeys": QUOTES, "now": NOW}, open(SP / "work" / "quotes.json", "w"), indent=1, ensure_ascii=False)
