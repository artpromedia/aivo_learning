# D18 staff journeys | Phase 0 and Phase A

## 1. Revision and scope

Work started on `0b10c81cee6acc342eaabe02329af918e56ea327` on `integration/platform-redteam-2026-12-13`. The last implementation commit is `de2e2a401a4be9501760097040c41ae83e74071c`. This report follows it. The owner authorized these phases while the D14 Step 6 dependencies are outstanding. Step 6 remains in its original lane. Phase B awaits the owner.

## 2. Work items and evidence

**Phase 0.** Status here concerns the assigned work. Release verification and the permanent application tests remain open. Paths below are relative to `apps/platform-admin/src` unless stated otherwise. Review the focused evidence in section 3.

| Item | Status | File and result | Proof or limit |
| --- | --- | --- | --- |
| T1 | Conditional, unchanged | `apps/web/src/lib/api/index.ts` still omitted `couponCode` from the learner checkout request on the inspected base. | No release miss has been confirmed. The fallback in `apps/web/messages` applies only if the checkout fix cannot land in time. The sample is no evidence of a real discount. |
| T15 · `1af283a6` | Closed for copy | `apps/help-center/src/app/(site)/contact/success/page.tsx` localizes the metadata and preserves the confirmation checks. | Signed confirmation, unavailable and unconfirmed examples. No email delivery or production settings checked. |
| T5 · `95274cb5` | Copy complete, test pending | `app/platform/provision/ProvisionWizard.tsx` directs staff to check for an existing pilot after an uncertain result. | Failed response and lost connection are distinct from an invitation problem. |
| T5 | Same | `app/platform/pilots/PilotsClient.tsx` gives the same guidance in the dialog. | The quote action now reads “Mark as issued”. The committed test still looks for the old label. |
| T6 · `465caa9f` | Closed for copy | Both compliance catalogue entries describe the page’s omissions after the lead’s allowlist change `a4f5d7b7`. | No claim about missing APIs. Security and super access alone is unproven. See section 6. |
| T7 · `cb580cf9` and `3cfc1926` | Closed for UI | `app/platform/audit/page.tsx` identifies one source and five exclusions. Only two figures remain, scoped to the first unfiltered page. | No inferred success or failure totals. An unavailable read produces no fabricated counts. |
| T7 | Same | `app/platform/audit/AuditClient.tsx` shows the actor’s localized role and local event and refresh times with a zone. | Filters use `resourceId`, `tenantId`, `result`, `from` and `to`. Tested inclusive dates across a 23-hour day, malformed reads, role fallback, missing outcomes and a cursor change. |
| T7 | Same | `components/ui/AdminDataGrid.tsx` accepts a filter form, date formatter and an option to hide previous results while a request is pending or failed. | Audit opts in. Checked retry, stale totals, pagination, URL state and dashboard return context. |
| T7 | Same | `components/ui/StatStrip.tsx` localizes the audit summary and stale snapshot times after hydration. | Server markup and other consumers keep UTC. Tests cover both sides of the daylight-saving change. |
| T12 · `7668af44` | Closed for interim UI | `app/platform/system-health/page.tsx` omits the strip on an unavailable read. | Both unavailable and measured cases tested. The current adapter represents missing data as an empty array. |
| T12 | Same | `app/platform/support/page.tsx` labels all four counts “in the newest 50 cases”. | A full backlog count requires Devin’s read. |
| T13 · `dd7bd78c` | Copy complete, behavior pending | Two catalogue entries identify the denied page and the role that can grant access. | Tested interpolation in all locales. Antigravity owns the route and response. |

**Catalogue files.** The two columns describe every changed message file. Platform admin has 36 changed keys per locale across T5, T6, T7, T12 and T13. Help center has nine per locale for T15 covering the form, receipt, uncertain states and follow-up. The page promises no confirmation message, delivery channel or response time.

| `apps/platform-admin/messages/` | `apps/help-center/messages/` |
| --- | --- |
| `ar.json` | `ar.json` |
| `de.json` | `de.json` |
| `en.json` | `en.json` |
| `es.json` | `es.json` |
| `fr.json` | `fr.json` |
| `hi.json` | `hi.json` |
| `ja.json` | `ja.json` |
| `ko.json` | `ko.json` |
| `pt.json` | `pt.json` |
| `zh.json` | `zh.json` |

**Phase A.** Complete for design review. All files are in [the staff sample folder](../../../design/samples/2026-12-staff/). Open the [width viewer](../../../design/samples/2026-12-staff/sizes.html) from a checkout. Only fictional records and local actions appear. No application file is part of this sample commit.

| File | Review coverage |
| --- | --- |
| `README.md` | Entry points for all 23 views, proposed decisions and local verification instructions. |
| `index.html` | Offline review with the embedded official logo. |
| `sizes.html` | 1440, 1024, 768 and 390 px frames with one branded page inside. |
| `staff.js` | English and Arabic navigation, six alternate states and the two options for choice 14. |
| `staff.css` | D14 shell adjustments, reading order, responsive controls and field spacing. |
| `views.js` | Password and Okta sign-in with verification, Security registers, public incident update, team-filtered log, Care and Engineering. |
| `records.js` | Lead, organization and case records, logged outreach and follow-up, public and internal entries, hand-off and pipeline. |
| `records.css` | Record layout, timeline, private note treatment and responsive board. |
| `commerce.js` | Price campaign, code request and funnel, second approval with reason and receipt, pilot, deployment, provisioning and export. |
| `commerce.css` | Editor fields, stages, verification and receipts. |
| `customer.js` | Contact and case status, decline, consent, viewing banner, revocation, expiry, plan code and quote email. |
| `customer.css` | Public forms, status, consent and price layouts. |
| `GLOSSARY.md` | Record distinctions and plain-language handling of services, reason codes, unknown values and enums. |
| `glossary.json` | Proposed catalogue of 20 labels in ten locales for adoption after the gate. |
| `MIGRATION.md` | Ordered mapping of 80 platform pages plus two login pages. The render-error fixture is explicitly excluded. Includes 21 original field styles plus T7’s field class, 22 dialog declarations in 15 files and two ReadFailure components. |
| `verify-inventory.mjs` | Checks the route list, parts, field styles, dialogs, failures and glossary against source. |
| `verify.py` | Offline layout, navigation, direction, logo pin, restricted state, overflow and target checks. |
| `verify-flows.py` | Offline interaction checks including both sign-ins, local receipts, consent and keyboard navigation. |

## 3. Verification

The checkout was sparse. GitHub blob IDs were checked for the changed source and catalogues. The browser ran against the design files on disk with networking disabled. The application checks used isolated local dependencies, simulated reads and fictional fixtures. No production test file changed. The local harness paths in this section describe the evidence run and are outside the repository.

| Command or suite | Baseline passed / failed | Candidate passed / failed |
| --- | ---: | ---: |
| `node copy/verify.cjs T15` | 0 / 20 | 20 / 0 |
| `node copy/verify.cjs T5` | 4 / 15 | 19 / 0 |
| `node copy/verify.cjs T6` | 1 / 11 | 12 / 0 |
| T7 new cases from `t7/run.sh` | 2 / 22 | 24 / 0 |
| `node --test states/check.cjs` for T12 | 30 / 20 | 50 / 0 |
| Same command for T13 | 0 / 10 | 10 / 0 |
| **Distinct focused cases** | **37 / 98** | **135 / 0** |
| Unmodified admin Vitest selection, seven files | 58 / 0 | 57 / 1 |
| Unmodified help center Vitest selection, two files | 15 / 0 | 15 / 0 |
| Four existing audit and grid suites, `t7/harness/existing.sh` | 36 / 0 | 36 / 0 |
| Section state and provenance units on T7 before and after the follow-up | 22 / 0 | 22 / 0 |
| `pnpm --filter @aivo/admin-ui test` | 101 / 0 | 101 / 0 |

The copy command took `base` or the candidate checkout as its last argument. The states command used the matching `REPO`. For T7, `./run.sh base` and `./run.sh final` gave 13/35 and 35/35 including 11 existing tests already counted in the four suites. The intermediate T7 revision passed 31/35. Four new failures covered local summary times, hydration and stale metadata during pending and failed requests. Scoped `tsc --noEmit` and ESLint passed. The BFF check covered 237 sites and 272 requests on both versions.

The seven platform files cover catalogue parity, deal and order actions, provisioning, pilot actions and layout, compliance evidence and rendering. The help center files cover catalogue parity and request confirmation. The one failing assertion in the candidate is reproducible with the unchanged selector. In a separate scratch copy, requiring “Mark as issued” and rejecting “Issue to customer” while retaining the click and step-up assertions gave 57/58 on base and 58/58 on the candidate. Additional proposed cases in that isolated copy gave 57/61 to 61/61 for platform and 15/20 to 20/20 for help. The latter required a local UI module substitute in the sparse harness. These exploratory counts overlap and do not replace the unchanged test results.

| Repository command | Before and after |
| --- | --- |
| `node scripts/run-all-audits.mjs` | Failed both times. 32/67 passed and 35 failed, including ten missing findings files. Per-gate results, counts and failure reasons matched. |
| `node scripts/ci/check-design-ratchets.mjs` | Failed both times. The same 42 discrepancies were reported in the partial source tree. No ledger edits. |
| `pnpm turbo lint` | One available web task passed. The sparse checkout lacks the workspace lockfile. This does not establish full workspace lint. |
| `node scripts/ci/check-official-logo.mjs` | Passed with the existing open entries. The local sample verifier separately pins the staff image because the repository gate does not enumerate this folder. |
| `node packages/design-tokens/scripts/check-raw-colours.mjs` | Passed, 76 paths. |
| `pnpm prod:gaps` | Exit 0 with the same two P2 findings. The aggregate audit still treats them as blocking. |
| `pnpm check:admin-e2e-wiring` | Passed. |
| `node scripts/check-language-surface-copy.mjs` | Passed with zero blocking findings. |

Sample checks run under `design/samples/2026-12-staff` against the final files.

- `node verify-inventory.mjs` passed 6/6. The verifier alone without the maps passed 0/6. The maps against the pre-T7 source passed 5/6. The inventory check also rejected eight deliberate discrepancies in scratch.
- `python3 verify.py --chromium /tmp/chromium --shots <temporary-directory>` passed 460/460 with 184 screenshots and 4,286 control measurements. The first pass caught the read-only Finance renderer, Arabic field heights and open disclosure icons. A later pass caught an overlong English follow-up. Each was fixed in the draft. The expanded `--all-widths` run passed 1,288/1,288 checks, covering 184 default layouts, 1,104 state selections and 14,360 target measurements. The two runs overlap.
- `python3 verify-flows.py --chromium /tmp/chromium` passed 4/4 combinations of English and Arabic at 1440 and 390 px, including all four width presets.

## 4. Requests for the lead

1. Route the T5 test update to Antigravity per owner direction. In `apps/platform-admin/src/app/platform/leads/[leadId]/deal/__tests__/DealWorkspaceAndOrdersQueue.test.tsx`, replace the old lookup near line 215 with the exact new label, reject the old one and retain the click, version, step-up and Finance checks. Have Antigravity land the permanent Phase 0 regressions.
2. For T13, have Antigravity resolve `shell.nav.items.<navKey>` on the server and pass that translated page into `errors.consoleDeniedTitle` as `page`. Use `errors.consoleDeniedBody` for the grant role. The scoped client messages omit most nav labels. Keep login denials separate and verify no redirect or protected content.
3. Confirm the T1 release timetable with Devin and finance. If it will miss, change both the promo intro and discount note in all ten web catalogues before release. The interim wording should tell the parent to check the final total before paying. Have Devin confirm when support totals can replace the newest-50 disclosure.
4. Recheck the full workspace and signed-in journeys independently. Present both internal band options, the glossary and migration map with the other D18 decisions. Keep production settings, grants and flags with the lead.

## 5. Expected behavior and counterevidence

| Item | What the next checks should show | What would disprove it |
| --- | --- | --- |
| T1 | A reserved code reaches the checkout request and affects the final price once Devin’s fix lands. | A code appears on the card but is absent from the session request or price. |
| T5 | Marking a quote issued starts verification. An uncertain pilot prompts a list check. | The old selector still fails until updated. A second pilot, an automatic send claim or a blind retry would indicate a product problem. |
| T6 | The compliance notice describes what the page displays. | A localized notice still denies the existence of the register sources. |
| T7 | Local dates reach the API with inclusive bounds, actor role and zone appear, and old counts disappear during unsuccessful filters. | Shifted bounds, missing roles, stale totals or a failed request shown as empty. |
| T12 | Unavailable health has no numeric strip. Every support tile states its scope. | Zeroes on failure or a first page presented as a backlog. |
| T13 | Once wired, denied staff stay on the requested path and learn who grants access. | Redirect, a raw route key or protected data reaching a denied view. |
| T15 | Only a verified saved request gets a receipt. No version promises a reply or delivery time. | A false success or an email promise on any locale or error path. |
| Phase A | The 23 local examples remain reviewable in both directions. No application path or mobile behavior changes from the sample commit. | Any real request, broken narrow layout, missing official mark or app import from the samples. |

## 6. Remaining gaps

The service currently authorizes the register reads through a permission also held by DevOps and Engineering, as the lead recorded. Copy cannot enforce the proposed role boundary. No grants, services, routes, application test files, workflow files, flags or production settings were changed in this lane. Full installation, complete builds and suites, authenticated browser and assistive technology checks, mobile E2E, staging and production verification were not performed. The samples do not certify data persistence, real MFA, access control, discount application, email delivery or auditing across stores.
