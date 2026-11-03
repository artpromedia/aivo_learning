# District approval for sensitive health & SEL content — jurisdiction-aware design

Status: **proposal for owner + counsel review**. Proposed repo path: `docs/redesign/whole-learner-district-policy.md`.
Scope: BH-09 follow-up ("no admin UI writes the district's `wholeLearnerSensitiveContent` approval"), the parent consent it implies, and the backend contract Claude needs to build first.

> This is an engineering design informed by the laws listed below. It is not legal advice. Every rule is shipped as **versioned data that a named reviewer approves**, never as code, and the product never tells a district it "is compliant".

## 1. Why one boolean can't serve every district

Claude's BH-09 reads `district_settings.feature_overrides.wholeLearnerSensitiveContent = { approved: true }`. That's a safe fail-closed gate, but it can't express what the law actually varies on:

- **who must agree:** the district, a parent's written opt-in, a parent's opt-out, or the student once rights transfer at 18;
- **which topics:** feelings check-ins, mental-health literacy, nutrition, puberty, relationships, substance use, safety;
- **which grades** each topic is allowed in;
- **what notice parents get first**, and the right to inspect materials;
- **who receives a shared reflection or a crisis signal.**

These differ by country, by US state and by district board policy.

## 2. Legal requirements that shape the design (counsel to verify each before a pack is approved)

### United States — federal baseline (applies to every US district)

| Law | What it requires (summary) | Design consequence |
|---|---|---|
| **PPRA**, 20 U.S.C. §1232h; 34 CFR Part 98 | Surveys, analyses or evaluations that reveal 8 protected areas need parent rights. The areas include mental or psychological problems of the student or family, sex behavior or attitudes, and illegal, anti-social or self-incriminating behavior. If the survey is ED-funded and required, prior written consent is needed. Otherwise districts need a policy, annual notice, opt-out, and parent inspection of the instrument and instructional materials. Rights transfer to the student at 18 or emancipation. | Feelings check-ins (HAR-CHECK, VIG-FEEL) are treated as possible PPRA instruments. Each topic carries a consent mode, a parent preview/inspection link, and an annual-notice record. The platform default is the strictest: written opt-in. |
| **FERPA**, 20 U.S.C. §1232g; 34 CFR Part 99 | Stored reflections are education records. Parents can inspect them (45 days). Vendors may access them only as a "school official" under direct district control. Rights transfer to an eligible student (18+). | Shares go only to adults whose record-access right is verified. Non-custodial parents keep access unless a court order says otherwise, which needs a district override field. Records are included in export/DSAR, and retention follows the district. |
| **COPPA**, 15 U.S.C. §6501–6506; 16 CFR 312 (amended 2025, compliance by 2026-04-22) | For children under 13, a school may authorize collection for educational purposes only. The amended rule adds a written security program, a retention policy, and separate consent for non-integral third-party disclosure. | Sensitive answers are never used for model training or analytics outside the educational purpose. Retention is per district and capped. There is no third-party disclosure path. |
| **ESSA Title IV §4001(a)** (verify citation) | Prior written, informed parent consent before a child under 18 takes part in a mental-health assessment or service funded under Title IV. | A district that funds the program with Title IV must be forced to written opt-in for any check-in. This is a toggle on the district form, and the pack enforces it. |
| **IDEA** (34 CFR 300) / **Section 504** (34 CFR 104) | Counseling and social-emotional goals are decided by the IEP/504 team. | A learner whose plan addresses SEL or health gets these topics only as the team decides. This reuses the existing "IEP-affecting changes use the IEP team process" rule. |
| **State mandatory-reporting laws** (CAPTA, 42 U.S.C. §5106a, requires states to have them) | School staff are mandated reporters. Aivo is not, but it must get signals to the district's designated humans quickly. | A topic with a check-in can't be enabled until the district records a crisis protocol: a named responder role, hours, an after-hours fallback, and the 988 line shown to learners. This connects to BH-03's `learning.safety.crisis_detected`. |
| **HIPAA** | Generally doesn't apply to FERPA education records (45 CFR 160.103 excludes them). School-based clinics may be covered. | Not a blocker. Note it in the pack, so a district running a clinic gets counsel review. |

### United States — vary by state (examples; each state pack lists its own citations)

- **Human-sexuality / health instruction consent mode:**
  - opt-in examples: Utah (Utah Code §53G-10-403); Texas (Educ. Code §28.004, opt-in since 2021);
  - opt-out example: California (Educ. Code §51938, CHYA).
  - A pack sets the floor; a district can only tighten it.
- **Advance parent notice / permission for well-being questionnaires and health screenings:** e.g. Florida §1001.42(8)(c), which needs K–3 parental permission (verify the current text).
- **Minor-consent mental-health counseling:** e.g. California Fam. Code §6924 / Health & Safety Code §124260 (age 12+). This is why who receives a share is configurable (counselor and/or parent) and not hard-coded.
- **Student-data privacy statutes:** CA SOPIPA (Bus. & Prof. Code §22584), NY Educ. Law §2-d, IL SOPPA (105 ILCS 85), CT §10-234aa ff. These cover DPA terms, no profiling or targeted ads, breach notice and deletion. They're mostly covered by existing DPA/retention infrastructure; the pack references them.
- **Suicide-prevention policy laws:** e.g. CA Educ. Code §215. The district's protocol must exist before check-ins.

### Outside the US (the app ships ar, de, es, fr, hi, ja, ko, pt, zh)

| Jurisdiction | Key rules | Consequence |
|---|---|---|
| EU/EEA **GDPR** | Health data is special-category (Art. 9) and needs an Art. 9(2) basis. Child consent age is 16, or 13–16 by member state (Art. 8): e.g. Spain 14, France 15, Germany 16. A DPIA is required (Art. 35). Schools usually rely on public task, not consent. | Country packs carry the age of digital consent and the lawful basis. A topic needs the district to attest that a DPIA is on file. |
| **UK** GDPR + DPA 2018 + ICO Children's Code; England RSHE | Parents can request withdrawal from sex education, but not relationships education. | The UK pack splits the categories the same way. |
| **India** DPDP Act 2023 §9 (+ DPDP Rules, verify) | Verifiable parental consent under 18. No tracking, behavioural monitoring or targeted ads at children. | The IN pack forces parent opt-in for every learner under 18, and no derived wellbeing analytics. |
| **Brazil** LGPD Art. 11, 14 | Health data is sensitive. Children's data needs a parent's specific consent, in the child's best interest. | Parent opt-in. |
| **China** PIPL Art. 28, 29, 31 | Under-14 data is sensitive and needs guardian consent plus separate consent. Localization may apply. | Opt-in with separate consent; residency comes from `tenant.dataResidency`. |
| **Korea** PIPA Art. 22-2, 23 | Under 14 needs legal-representative consent. Health data needs separate consent. | Opt-in with separate consent. |
| **Japan** APPI Art. 2(3), 20(2) | "Special care-required" information needs prior consent. Minors' consent goes through a guardian per PPC guidance. | Opt-in. |
| **Saudi Arabia** PDPL (verify) | Health data is sensitive. Guardian consent applies to those lacking capacity. | Opt-in. |

Any jurisdiction with **no approved pack** gets nothing sensitive. This is the "every district can be served" guarantee: a district is either served under its own reviewed rules or shown a calm, truthful "not available in your region yet".

## 3. Model: reuse the IEP compliance-pack engine

`docs/iep-platform/COMPLIANCE_PACK_ARCHITECTURE.md` already does this for IEPs: versioned packs, layers `federal_baseline → state_required → district_policy`, overlays that tighten only, and statuses `draft → legal_review → approved → active` with a named reviewer. The platform never ships a pack approved. Use the same engine, with a new pack domain `whole_learner`:

```
WholeLearnerTopicRule {
  ruleId, layer, topic,                        // see topics below
  allowed: boolean, gradeBands: GradeBand[],   // floor: where it may be offered at all
  consentMode: "not_permitted" | "parent_opt_in_written" | "parent_opt_in_separate" | "notice_opt_out",
  noticeLeadDays: number, annualNoticeRequired: boolean,
  parentInspectionRequired: boolean,
  rightsTransferAge: number,                   // 18 (US), country-specific elsewhere
  digitalConsentAge?: number,                  // GDPR Art. 8 etc.
  shareRecipients: ("parent_with_record_rights" | "counselor" | "case_manager")[],
  crisisProtocolRequired: boolean, dpiaRequired: boolean,
  retentionMaxDays: number, analyticsAllowed: false,
  citations: { authority, citation, url? }[], severity: "blocking" }
```

**Topics:**
- `feelings_checkin` (HAR-CHECK, VIG-FEEL);
- `mental_health_literacy`;
- `nutrition_general`, which isn't sensitive (VIG-LIT `general`, today's behavior);
- `human_growth_puberty`;
- `relationships_sexual_health`;
- `substance_use`;
- `personal_safety_abuse_prevention`.

**Resolution:** the effective rule is the strictest of the national, state/province and district layers. Order from loosest to strictest: `notice_opt_out` < `parent_opt_in_written` < `parent_opt_in_separate` < `not_permitted`. Grade bands are the intersection of the layers, and the lead time is the largest. A district proposal looser than the floor is rejected with the rule and its citation.

## 4. Serving rule (extends Claude's BH-09; still fail-closed)

A sensitive step is served only when **all** of these hold, checked at serve time and again at answer time:

1. the release flag `AIVO_FEATURE_WHOLE_LEARNER_HEALTH_SEL` is on;
2. the tenant has a known jurisdiction (`country` + ISO 3166-2 subdivision). Today tenants have no reliable field, so it's captured at district setup and verified against `nces_districts.state` for US districts;
3. an **active** reviewed pack exists for that jurisdiction;
4. an **active district policy version** enables the topic for the learner's grade band;
5. the learner's consent is satisfied for that topic and policy version:
   - for opt-in, a granted `consents` row (`consentType = whole_learner.<topic>`, `policyVersion` = the district version, not revoked or expired);
   - for opt-out, a delivered notice at least `noticeLeadDays` old and no revoke;
   - once the learner reaches `rightsTransferAge`, the student's own consent;
6. no IEP/504 team decision excludes the topic;
7. for check-in topics, a crisis protocol is on file.

Anything else serves Claude's neutral placeholder: "Not available right now".

Revocation, whether of the district version, the parent consent or the pack, takes effect at the next request. Mid-task answers are recorded neutrally, which BH-09 already does.

## 5. District approval workflow (server-authoritative, auditable, versioned)

- An immutable `district_whole_learner_policies` row per version, with `proposed → approved → active → superseded | revoked`. It is never edited in place.
- **Two-person rule:** a district admin proposes. A *different* user with the `district.compliance_approve` role approves; that's the superintendent's designee or compliance officer. Both actions need step-up authentication and write hash-chained `admin_audit_log` rows.
- The proposal records:
  - per-topic choices;
  - the board policy reference, as a number and/or uploaded PDF;
  - the funding attestation (Title IV yes/no);
  - DPIA on file (where required);
  - the crisis protocol;
  - share-recipient rules;
  - the notice template language(s);
  - the effective date;
  - the approver's attestation: "I am authorized to adopt this on behalf of the district".
- Activating sends parents the notice through comms in their language, with a link to inspect the materials. For opt-in topics, nothing is served until each parent opts in.
- The audit export lists every version, actor, timestamp and citation. Wording is always "configured under your district's policy", never "compliant".

## 6. Backend contract request for Claude (proposed names; Claude's names win)

| Method & path | Purpose | Errors |
|---|---|---|
| `GET /api/district/whole-learner/policy` | Jurisdiction, pack id/version/status, per-topic floor with citations, active version, pending proposal, readiness blockers | `policy.jurisdiction_unknown`, `policy.pack_not_active` |
| `POST /api/district/whole-learner/policy/proposals` (step-up) | Create a proposal version | `policy.looser_than_floor{ruleId,citation}`, `policy.crisis_protocol_required`, `policy.dpia_required`, `policy.step_up_required` |
| `POST …/proposals/:id/approve` / `reject` (step-up, different user) | Activate or reject | `policy.same_approver`, `policy.version_conflict` |
| `POST /api/district/whole-learner/policy/revoke` (step-up) | Immediate revoke; one approver, because turning off is always allowed | — |
| `GET /api/district/whole-learner/policy/history` | Versions with actors and citations | — |
| `GET/PUT /api/family/learners/:learnerId/whole-learner/consents` | Parent view and grant/revoke per topic, writing `consents` rows | `consent.not_required`, `consent.rights_transferred` |
| `GET /api/family/learners/:learnerId/whole-learner/materials` | Parent inspection of instruments and materials (PPRA) | — |
| Platform admin: pack import / legal-review / activate | Same as the IEP compliance-pack admin | — |

**Migration:** the BH-09 resolver reads the active version from the new table. The `featureOverrides.wholeLearnerSensitiveContent` boolean is retired, and read as "not approved" until migrated.

**Acceptance tests:**
- a looser-than-floor proposal is rejected and the citation is returned;
- the same user can't approve their own proposal;
- revoke takes effect on the next serve and answer;
- an opt-in topic without consent serves the placeholder;
- an unknown jurisdiction serves the placeholder;
- a learner at the rights-transfer age needs their own consent;
- audit rows are hash-chained.

## 7. Screens (Devin builds these once the API exists; until then they show a truthful unavailable state)

1. **District admin → Sensitive health & SEL content** (`/admin/district/whole-learner-content`):
   - a jurisdiction and policy-pack status card;
   - a topic table showing the legal floor, with citations, next to the district's choice;
   - the crisis protocol;
   - a parent notice preview in each language;
   - the proposal → second-approver panel;
   - version history.
   - Every state is truthful: pack in legal review, region not yet supported, awaiting second approver, active, revoked.
2. **Parent app (web and native) → learner → Health & wellbeing topics:** per-topic consent cards, "See what your child will see" for inspection, and revoke at any time.
3. **Platform admin → Compliance packs:** adds the `whole_learner` domain to the existing pack console.

## 8. Decisions for the owner

1. **Default consent mode where a pack is silent:** recommend `parent_opt_in_written` everywhere. It's the strictest and satisfies PPRA, ESSA, India and China alike.
2. **Two-person approval for enabling:** recommend yes, with revoke allowed for one person.
3. **First packs to send to counsel:** recommend `US` federal baseline plus the states of current district customers. Every other region stays "not available yet".
