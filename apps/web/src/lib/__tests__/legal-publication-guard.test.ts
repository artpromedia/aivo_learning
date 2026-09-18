/**
 * L-C1 — the legal publication guard must catch the drafting phrases the
 * 2026-09-18 legal review actually observed surviving in PUBLISHED documents
 * (the unmodified guard returned zero violations for all nine docs at the
 * reviewed SHA), without banning legitimate legal language, citations,
 * markdown links, or real operational workflow states.
 *
 * Negative fixtures are verbatim lines from the pre-review documents.
 * Positive fixtures include the nine current published documents themselves:
 * finalized content must pass with zero violations.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { findLegalContentViolations } from "../legal-publication-guard";
import { LEGAL_KEYS } from "@/content/legal/publication";

const LEGAL_DIR = path.join(process.cwd(), "src/content/legal");

describe("observed drafting phrases are caught (negative fixtures)", () => {
  const mustFlag: Array<[string, string]> = [
    // privacy.md §12 note (pre-review, verbatim)
    ["*Bracketed periods are defaults to confirm and finalize.* Parents and schools may request deletion at any time.", "retention drafting note"],
    // privacy.md annex preamble (pre-review, verbatim)
    ["*These annexes provide element-level granularity. Bracketed values are configuration- or operations-specific and should be confirmed before publication.*", "annex drafting preamble"],
    // terms.md Annex A marker (pre-review, verbatim)
    ["*Illustrative; the plan terms and any order form/District Agreement control. Bracketed values to confirm.*", "Annex A confirm marker"],
    // terms.md retry-day example list (pre-review, verbatim)
    ["| **Payment fails** | We retry per a defined schedule (e.g., on days [1, 3, 5, 7]), notify you, and may suspend access. |", "retry-day value list"],
    // privacy.md Annex A unresolved retention values (pre-review, verbatim)
    ["| 6 | Learner date of birth | Learner setup | U | Age verification | N | K,O | Hosting | Minimized; [as required] |", "[as required] cell"],
    ["| 27 | Billing postal code | Checkout | U | Tax | N | K,O | Accounting | [5–7]y |", "[5–7]y cell"],
    // privacy.md Annex B cure-period placeholders (pre-review, verbatim; U+2011 hyphens)
    ["| Colorado (CPA) | Access, correct, delete | 45 days | +45 days | [60‑day cure (sunset per statute)] | Yes |", "bracketed cure period"],
    ["| Utah (UCPA) | Access, delete | 45 days | +45 days | [30‑day cure] | Not mandated |", "bracketed 30-day cure"],
    ["| Connecticut (CTDPA) | Access | 45 days | +45 days | [Cure (sunset per statute)] | Yes |", "bracketed Cure placeholder"],
    ["| California (CCPA/CPRA) | Know, access | 45 days | +45 days w/ notice | [As provided] | Yes |", "[As provided] cell"],
    // classic markers that must keep firing
    ["TODO: finalize this section before launch", "TODO marker"],
    ["**Effective date:** [Date]", "[Date] placeholder"],
    ["**Effective:** [Month Year]", "unresolved [Month Year] date"],
    ["Retention: [12] months from collection", "bracketed numeric period"],
  ];

  for (const [fixture, label] of mustFlag) {
    it(`flags ${label}`, () => {
      expect(findLegalContentViolations(fixture)).not.toEqual([]);
    });
  }
});

describe("legitimate legal language passes (positive fixtures)", () => {
  const mustPass: Array<[string, string]> = [
    // statutory citations with parentheses and digits
    ["Consistent with 34 CFR § 99.31(a)(1)(i)(B)(1)–(3), AIVO performs an institutional service.", "CFR citation"],
    ["the school-official exception, **34 CFR § 99.31(a)(1)(i)(B)**, and §§ 300.610–300.626 of IDEA", "bold CFR citation"],
    // ordinary markdown links, internal and external
    ["Read this together with our **[Privacy Policy](/privacy-policy)** and the **[COPPA Notice](/coppa-compliance)**.", "internal links"],
    ["Live status is published on the [status page](https://help.aivolearning.com/status).", "external link"],
    // real operational workflow states — never banned wholesale
    ["It is queued immediately, and you see its status on the same screen (with the option to cancel while it is still pending).", "pending deletion state"],
    ["Parent corrections are reviewed rather than silently applied.", "profile-correction review state"],
    ["K. Tran — invited Sep 15 · no access until they accept the invitation.", "invited collaborator state"],
    ["Per-district executed DPAs continue to be recorded individually as they are signed.", "unsigned-agreement state"],
    // finalized retention/billing language
    ["We complete the erasure of personal data within **30 days**, and residual copies in encrypted backups are removed within **90 days**.", "final retention periods"],
    ["We respond within 45 days (extendable by an additional 45 days with notice).", "response windows"],
    ["Fees are retained as required by tax and accounting law, then deleted.", "tax-law retention"],
    // plain parentheticals that are not drafting verbs
    ["A payment-card transaction (for example, starting a paid plan) that provides notice of the charge.", "example parenthetical"],
  ];

  for (const [fixture, label] of mustPass) {
    it(`passes ${label}`, () => {
      expect(findLegalContentViolations(fixture)).toEqual([]);
    });
  }
});

describe("every published document passes the guard with zero violations", () => {
  for (const key of LEGAL_KEYS) {
    it(`${key}.md is publishable`, () => {
      const md = fs.readFileSync(path.join(LEGAL_DIR, `${key}.md`), "utf8");
      expect(findLegalContentViolations(md)).toEqual([]);
    });
  }
});
