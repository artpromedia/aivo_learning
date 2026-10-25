# AIVO launch red team, 2026-10-24 (launch Tuesday 2026-10-27)

Audited tree: `97da40e3` on `claude/bold-archimedes-6wmlu8`. Nothing in the product was changed; this directory holds findings and fix prompts only.

| File | Contents |
|---|---|
| [01-inventory.md](01-inventory.md) | Platform map: apps and routes by role, endpoints by service, DB, jobs and webhooks, integrations, env vars, CI/CD, tests, and where the pass stopped |
| [02-gap-register.md](02-gap-register.md) | 106 gaps with evidence, P0 expansions, P1 closure map |
| [03-backend-prompts/](03-backend-prompts/) | 20 Claude Code prompts (B01 to B20) |
| [04-frontend-prompts/](04-frontend-prompts/) | 8 Devin prompts (F01 to F08) |
| [05-human-decisions.md](05-human-decisions.md) | 23 decisions with owner role and deadline |
| [06-cannot-fix-by-tuesday.md](06-cannot-fix-by-tuesday.md) | Mitigations and plain-language risk statements |
| [07-launch-checklist.md](07-launch-checklist.md) | Monday to Wednesday checklist, go/no-go criteria, rollback triggers |

Agents write their change summaries to `CHANGES.md` in this directory under their prompt number.

## Summary

**Totals: 106 gaps.** P0 13, P1 36, P2 47, P3 10. By owner: backend 71, frontend 8, both 11 (split into linked prompts), human 16. **28 prompts** generated (20 backend, 8 frontend), plus 23 human decisions.

Revision 2026-10-25: the owner confirmed AIVO serves only its own open-weight models and no longer uses Anthropic or any other model vendor. The repo did not reflect that, so G-005 to G-007 were rewritten, G-104 to G-106 added, and B08 to B10, F03, D-01 and D-23 revised.

How this was produced: nine parallel audits (frontend apps, auth, learning domain, AI layer, billing, comms and data governance, data layer, CI/CD and ops, tests), each required to cite file and line. I then re-read the code for every P0 and the P1s that decide severity, ran `pnpm audit --prod`, and ran the repo's own 62-gate static audit battery (61 pass; the one failure is a missing helm binary in this container, not a repo defect).

One structural finding changes the severity of several others. The web BFF proxy (`apps/web/src/app/api/bff/[svc]/[...path]/route.ts`) forwards any path on 18 services with the caller's identity. So a service route guarded only by "is authenticated" is callable by any signed-in learner or parent from a browser. That is why four service-level bugs are P0.

### The five findings most likely to hurt on launch day

1. **Any parent account can read any child's emotional check-ins on the platform (G-001).** engagement-svc checks the caller's role, not their relationship to the child, and the BFF exposes the route. One curious parent iterating learner IDs is a reportable children's-data breach in launch week. Fix: B02 (small).
2. **The database will run out of connections when traffic scales (G-009).** 24 services × 3 to 20 replicas × 10 connections each is 720 to 4,800 against a limit of 200, with no pooler. postgres.js opens connections lazily, so this passes every quiet test and fails the moment autoscaling reacts to real load. Fix: B14 pooler plus pool budget, proven by the Monday load run.
3. **Any signed-in user can send email as noreply@aivolearning.com (G-003).** Arbitrary recipient, subject and HTML, SPF/DKIM aligned. A single abuser can phish parents with fake password resets from our real domain and wreck sender reputation in the week when invites and verification emails matter most. Fix: B04 (small).
4. **The "own models only" policy is not what production does, and the own models are not cleared to serve (G-005, G-006, G-104).** Production config still routes AI to Anthropic, then Gemini, sends Speech Buddy audio to OpenAI, and falls back to vendors whenever the self-hosted plane hiccups. Meanwhile `aivo-tutor` and `aivo-reasoner` have no passing safety or curriculum scorecard and no production approval. B08 removes the vendors and fails closed; D-23 decides whether AI is on at launch at all.
5. **Account deletion and consent records cannot be trusted (G-004, G-008, G-028).** Any authenticated user can write or revoke the consent that gates COPPA processing, and erasure reports "complete" while comms, engagement, research and reports data survive. Fix: B06 now, B07 partly by Tuesday, manual runbook for the rest.

Close behind: assessment results can be created and completed for any child (G-002, B02), the production data plane is single-host everywhere while Terraform claims HA (G-010), and the production certificate is on HOLD over four marketing claims (G-011, an hour of copy work once someone decides).

### Is Tuesday achievable?

**A reduced launch is achievable. A full open launch on Tuesday is not, in my assessment.**

What can realistically be done: the P0 code fixes are mostly small and well-located (B01 to B04, B06 are each a focused session). B08, B11, B13 and B14 are a day of agent work each, with review. The repo's release machinery is unusually strong: fail-closed promotion, digest pinning, tested rollback, and migrations exercised up and down on every PR. That lowers the risk of the fixes themselves.

What makes a full launch unrealistic: the data plane has no failover (G-010), and there is no evidence the system holds launch traffic (G-042). AI features depend on owned models that have not passed evaluation (G-104), so they are likely off on day one. RLS isolation is dormant (G-030), and deletion is incomplete (G-008, G-028). Restore has never been proven in production (G-039). Several items also depend on people, not agents, before Monday noon: the vendor decision, the restore drill, the bank import, the credential reconciliation and the DNS check.

My recommendation: go on Tuesday only if the go/no-go criteria in `07-launch-checklist.md` hold. The launch should be web only unless the mobile items close, to a limited cohort (invite-only districts and the waitlist), and with AI features off unless an owned model passes its safety and curriculum evaluation by Monday (D-23). Widen access during week one as the load test, replica and deletion fan-out land. If the restore drill or the P0 fixes are not green by Monday 16:00, the honest answer is to slip.

## Prompt order and dependencies

Run prompts in waves. Backend contract changes land before the frontend prompt that depends on them.

| Wave | Prompt | Depends on | Closes (main) |
|---|---|---|---|
| 1 (Sat night) | B01 BFF allowlist | none | G-013, G-103 |
| 1 | B02 engagement + assessment access | none | G-001, G-002 |
| 1 | B03 learning/mastery/homework access | none | G-014, G-015, G-073 |
| 1 | B04 comms send lockdown | none | G-003, G-089, G-060, G-061 |
| 1 | B06 consent ledger authz | none | G-004, G-065 |
| 1 | F01 error boundaries + loading | none | G-044, G-083 |
| 1 | F02 API timeouts | none | G-082 |
| 1 | F06 platform-admin hardening | none | G-085, G-094 |
| 2 (Sun) | B18 deps, gitleaks, seeds | B01-B04, B06 | G-038, G-037, G-091 |
| 2 | B08 self-hosted-only inference, consent, kill switch | B06, B13 | G-005, G-006, G-007, G-026, G-106 |
| 2 | B11 identity lockout + impersonation consent | B06 | G-022, G-021, G-057 |
| 2 | B13 SSRF, error masking, curriculum scope | none | G-017, G-016, G-018, G-074 |
| 2 | B14 DB pooler, indexes, load test | D-02 | G-009, G-031, G-042 |
| 2 | B05 email deliverability | B04 | G-043, G-062, G-063, G-096 |
| 3 (Sun PM-Mon AM) | B07 DSAR fan-out | none (coordinate with B02, B04) | G-008, G-028, G-066 |
| 3 | B09 AI output safety + injection | B08, D-04 | G-023, G-024, G-067, G-068 |
| 3 | B10 AI cost controls | B08 | G-025 |
| 3 | B12 impersonation enforcement + audit RBAC | B11 | G-020, G-019, G-056 |
| 3 | B15 billing refunds/disputes/guardrails | none | G-033, G-047 to G-051, G-055 |
| 3 | B16 durable event delivery | D-02 | G-032 |
| 3 | B17 ops: alerts, env, network, backups | none | G-034, G-035, G-036, G-039, G-078 |
| 3 | B19 launch-critical test lanes | B02, B04, B06 (B07 for deletion) | G-040, G-041, G-028 |
| 3 | F03 AI permission/availability states | B08, B10 | G-007, G-025, G-026 (frontend) |
| 3 | F04 public claims copy | D-03 | G-011 |
| 3 | F05 sign-in lockout UX | B11 | G-022 (frontend) |
| 3 | F07 support revoke console | B15 | G-033, G-092 |
| 3 | F08 billing i18n + dates | none | G-084, G-094 |
| Post-launch | B20 retention executor | B07, D-06 | G-027 |

P2 and P3 gaps not covered by a prompt (for example G-054, G-059, G-064, G-069 to G-072, G-075 to G-077, G-087, G-088, G-090, G-093, G-095, G-097, G-098, G-101) stay in the register for the first two weeks or the backlog.
