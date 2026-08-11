# Global Curriculum Authority Synchronization — Source & License Status

Honest per-authority state as of 2026-08-11 (base
`39a0a5ba0ddac93b5ae9182c9fdfa19bc053c01e` + this change). "Live-verified"
below means the full hardened pipeline (discover → fetch → parse →
normalize → gates) ran against the REAL authority endpoints as a dry run
and produced zero gate issues — evidence under `evidence/`. It does NOT
mean the source is verified in the product sense: `curriculum_sources`
verification is a dated human decision that no repository change can make.

## Connector coverage matrix

| Source | Jurisdiction | Kind | Adapter | Fixtures | Live-verified (env) | Staging-verified | Schedulable today |
|---|---|---|---|---|---|---|---|
| `us-ccss-csp` — Common Core via Common Standards Project API | US | json_api | ✅ `CcssConnector` | ✅ vendored official sets (18) | ✅ 2026-08-11 — 18 parts, 1129 statements, 0 gate issues | ❌ not yet (ops step) | after human verification |
| `gb-national-curriculum` — England national curriculum via GOV.UK Content API | GB (England) | html_publication | ✅ `GbNationalCurriculumConnector` | ✅ recorded live content items (3 programmes) | ✅ 2026-08-11 — 591 statutory statements, 0 gate issues | ❌ not yet (ops step) | after human verification |
| `ng-nerdc` — NERDC Basic Education curriculum | NG | pdf_publication | ✅ adapter + pinned extraction rules | ✅ labeled SYNTHETIC fixtures + real-PDF text path | ⛔ BLOCKED by design (`rights-not-established`) | ⛔ | ⛔ blocked-external |
| `ae-moe` — UAE Ministry of Education curriculum | AE | pdf_publication | ✅ adapter + pinned extraction rules | ✅ labeled SYNTHETIC fixtures | ⛔ BLOCKED by design (`rights-not-established`) | ⛔ | ⛔ blocked-external |
| Every other jurisdiction in `frameworks.py` (CA_INT, AU, NZ, IE, SG, IN, ZA, PH, KE, JP, KR, DE, FR, BR, MX) | — | — | ❌ unsupported (no adapter) | — | — | — | ⛔ create-API refuses (no registered adapter) |

## License / rights matrix

| Source | License | Rights holder | Instructional | Redistribution | Commercial | Model training | Evidence |
|---|---|---|---|---|---|---|---|
| `us-ccss-csp` | CC-BY-3.0-US | NGA Center / CCSSO | ✅ | ✅ | ✅ | ❌ (not negotiated — separate right, sync never feeds training) | per-file license in vendored sources; attribution carried into every draft |
| `gb-national-curriculum` | OGL-UK-3.0 | Crown copyright (DfE) | ✅ | ✅ | ✅ | ❌ (not negotiated) | Open Government Licence v3.0; attribution carried |
| `ng-nerdc` | `rights-not-established` | NERDC | ❌ | ❌ | ❌ | ❌ | none — this is the blocker |
| `ae-moe` | `rights-not-established` | UAE MoE | ❌ | ❌ | ❌ | ❌ | none — this is the blocker |

`modelTrainingUseAllowed` is false for every launch source and is consumed
by NOTHING in the sync pipeline — synchronized curriculum is never added
to a training corpus; the ml/ corpus manifest has its own license gates.

## What "unblocking" NG/AE takes (exact external requirements)

1. A written rights agreement with the authority, recorded as
   `proprietary-agreement` + `agreementReference` on the descriptor and
   mirrored on the source's licensing metadata.
2. Officially obtained publications pinned by a platform operator
   (`pinnedPublications` — partKey encodes subject + native band).
3. A dated human verification of the source.
Nothing else changes: the adapters, gates, review flow and tests already
exist and are exercised in CI.
