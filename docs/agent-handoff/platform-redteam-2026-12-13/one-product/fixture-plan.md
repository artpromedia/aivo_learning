# Deterministic fixture plan for hermetic browser lanes (D15 Phase A.6)

**Author:** Devin
**Branch:** `integration/platform-redteam-2026-12-13`
**Refs:** SHARED-BRIEF rule 5 (tests never create their own prerequisites), `prompt-devin.md` §Phase A.6

---

## Goal
Provide deterministic, fictional data for family, educator, IEP, and assessment screens across all six required UI states — **populated**, **empty**, **partial**, **failed**, **not measured**, and **not enabled** — without any browser test creating its own users, learners, or IEP rows, and with a hard compile/runtime refusal in production builds.

## Smallest mechanism (production-refused)
Reuse the existing `AIVO_FIXTURE_SCENARIO` / `NEXT_PUBLIC_SCENARIO` pattern already guarded by `fixtureFallbackEnabled()` (`apps/web/src/lib/api/wire/transport.ts:130`), extended with a **server-side BFF fixture controller** active ONLY when:
1. `NODE_ENV !== "production"` AND `AIVO_E2E_FIXTURES === "1"` (a production build refuses to load or register the fixture middleware — `if (process.env.NODE_ENV === "production") throw new Error("fixtures forbidden in production")`).
2. A pre-run seed/controller command (`pnpm fixtures:d15:load --state <state>`) loads deterministic JSON snapshots into the hermetic PGlite DB / BFF mock responder **before** Playwright starts. Individual tests only navigate and assert — they never POST to create prerequisites.

## Six deterministic states (fictional personas, zero PII)

| State | Persona / learner fixture | What the BFF / PGlite returns | What the browser lane asserts |
|---|---|---|---|
| **1. Populated** | Parent `Pat Rivera`, Learner `Sam Rivera` (Grade 4), Teacher `Ms. Alvarez`, Therapist `Dr. Chen` | Active IEP with 3 goals + 2 accommodations, 6 lesson runs in last 7 days, non-zero mastery (`sourceAsOf` fixed to `2026-12-10T15:00:00Z`), 2 pending recommendations, 1 care-team member. | Full cards, tables, timestamps, and localized labels render with zero console errors. |
| **2. Empty** | Parent `Pat Empty`, Learner `Kai Empty` (brand-new) | `200 []` for lesson runs, reports, recommendations, sessions, goals, team members; `200` zeroed engagement. | Honest empty states ("No lessons yet", "No goals yet") — distinct from error state. |
| **3. Partial** | Parent `Pat Partial`, Learner `Maya Partial` | Dashboard `200` populated, `getIEPForLearner` `502 SERVICE_UNREACHABLE`, `listTeamMembers` `200 []`. | Dashboard renders populated data while ONLY the IEP card renders the shared unavailable state + Retry (no full-page crash, no "0 goals"). |
| **4. Failed** | Any persona with `x-aivo-fixture-state: failed` (or BFF route returning `502 SERVICE_UNREACHABLE`) | `502 { status: "error", error: { code: "SERVICE_UNREACHABLE" } }` on family/educator reads. | Shared unavailable state with Retry button on every read; never "0", never "No goals", never "Add a learner". |
| **5. Not measured** | Learner `Leo Unmeasured` | `placementDeferral: { status: "deferred", enrolledGrade: "4" }`, `mastery: { evidenceCount: 0, overallPct: 0, skills: [] }`, `readiness.sources` incomplete. | "Not measured yet" / placement-deferred copy; never "0% mastery" as a measured score. |
| **6. Not enabled** | `INTERVENER` / `SCHOOL_NURSE` / `COUNSELOR` / `PARAPROFESSIONAL` / `CASE_MANAGER` sign-in; unconfigured optional service (`503 SERVICE_UNCONFIGURED`) | Provisionable support role lands on translated `/signin/workspace-not-set-up` or `RoleDenied` (no loop); unconfigured optional module renders quiet "not enabled" state. | Translated not-set-up page with sign-out / back-to-sign-in + `mailto:support@aivolearning.com`. |

## Production safety guarantee
- Fixture files live under `apps/web/src/test-fixtures/d15/` (excluded from production Next.js bundle via `serverExternalPackages` / `NODE_ENV === "production"` dead-code guard).
- A unit test asserts `loadD15Fixture()` throws when `NODE_ENV === "production"`.
