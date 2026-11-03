# B0 wire contract (for Devin)

B0 is read-only and changes no request or response shape. This note records what the frontend can rely on **today** at `main` `7714c218`, and what B1 to B6 will change, so the F-packets can plan around it. The authoritative new shapes will arrive with each B packet's own wire contract.

## Stable today (safe to build on)

| Surface | Endpoint | Notes |
|---|---|---|
| Lesson prepare / complete (web and mobile, same hook) | `POST /api/learning/lesson-shell/prepare`, `POST /api/learning/lesson-shell/:id/complete` | Mobile uses `apps/web/src/lib/lesson-shell/useLessonSession.ts` through the `@` alias. |
| Below-grade refusal | prepare returns `content_variant_unavailable` or `content_variant_preparing` | The UI must render both as states, never as an error. B2 may add a fallback state (owner decision pending). |
| Parent suggestions (web) | `GET /api/recommendations/learner/:learnerId`, `POST /api/recommendations/:id/accept` (also amend, decline, not now) | v2 system. |
| Teacher decision denied | `403 {"error":"approval_role_not_allowed"}` | Today the same code covers "role can never decide" and "district has not delegated". B4 splits it into typed reasons (see below). Until then, show "Your district has not enabled teacher approval" rather than a generic error. |
| Parent in-app link for a new suggestion | `/parent/learners/:learnerId#recommendations` | The `?recommendation=:id` link used in task-centre rows is read by nothing today. |

## Known gaps the frontend should not paper over

- **Mobile has no v2 suggestion client and no approval screen.** The mobile parent inbox reads the legacy `GET /api/family/recommendations/:learnerId` (`brain_recommendations`). Do not wire mobile approvals to the legacy table; B4 provides the v2 contract for mobile.
- **No push notification** is sent for new suggestions (in-app and email only).
- **The access-plan preview** `GET /api/learning/learners/:learnerId/access-plan` does not use the learner's profile and can differ from the served plan (defect D8). Do not show it to adults until B1 fixes it.
- **Learner-facing ranking and streaks on mobile Play** (sibling leaderboard, visible day streak) contradict the web rules. B5 removes them from the learner API; the owner decides first.
- **Mobile Complete** labels XP as "stars" (`apps/mobile/src/screens/Complete.tsx:53`).

## Coming changes (shapes to be published per packet)

| Packet | What the frontend will receive |
|---|---|
| B1 | Plan explainability for adults: profile version used, fields that shaped the lesson, why. Same plan for web and mobile for the same learner and profile version. |
| B2 | Fallback state when no variant exists; adaptations applied; refusal reasons for adults. |
| B3 | Presentation flags only for the learner when difficulty or support changes; an adult-facing move log. |
| B4 | Suggestion list, decide, amend, undo, expiry; typed 403 reasons (`approval_role_not_allowed`, `delegation_not_enabled`, `parent_grant_missing`, `iep_process_required`, `multi_party_pending`); push deep links; teacher, therapist and parent read models; the mobile v2 client contract. |
| B5 | Recognition events, challenge choice, quest progress, adult recognition settings; identical data for web and mobile. |
| B6 | API fixtures for Maestro device lanes. |
