# One console: the plan for the owner (D18, choice 1)

Written by the lead on 2026-12-14. **Nothing here is built.** It answers choice 1 of `BRIEF.md` section 8 and waits for the owner. Paths are under `apps/platform-admin/src` unless they start elsewhere.

Read from the code and the repository's documents. Not checked: pull requests #578 to #590 on GitHub (their contents are taken from `evidence/staff-journeys/ops.md:85-99` and `docs/admin/platform-admin-backend-build-list.md`), and nothing was run in a browser.

## 1. What exists today

A staff member can meet three different consoles, chosen in `app/platform/layout.tsx:20-53`:

| Who | Condition | What they get |
| --- | --- | --- |
| Signed in through Okta | a workforce session exists (`:23-28`) | `WorkforceConsole`: one hash-routed screen, its own styles, eight roles |
| Signed in with a password, flag off | `AIVO_PLATFORM_CONTROL_PLANE_V2` unset (`:38-53`) | `PlatformShell`: the live console, nine role families |
| Signed in with a password, flag on | the flag is exactly `"true"` (`:32-33`) | `ControlPlaneShell` and `PlaneFrame`: the V2 console |

The flag is set nowhere. It is read in about 28 files outside tests. So today password staff see `PlatformShell`, and anyone who signs in through Okta sees a different product.

### The two sessions

| | Password | Okta |
| --- | --- | --- |
| Route | `POST /api/auth/login` to identity `/api/auth/admin-login` | `/api/auth/sso/start`, then the callback to identity `/api/auth/admin-sso-exchange` |
| Cookie | `aivo_platform_session` | the same cookie, with `credentialFamily: "workforce.v1"` |
| Permissions in the session | from identity | an empty list (`sso/callback/route.ts:164-178`) |
| Roles | nine families through `platformRoleFromWire` (`lib/rbac/roles.ts:221-237`) | eight: sys, sales, marketing, support, finance, audit, ops, privacy (`packages/security/src/staff-policy-catalog.ts:2`) |
| Role chosen | the staff member's role | the earliest non-emergency assignment (`services/identity-svc/src/lib/workforce-sso.ts:36-53`) |

**Security has no workforce role.** `packages/security/src/staff-migration.ts:25-27` maps Customer Care to support and DevOps and Engineering to ops, and has no entry for Security (finding OPS-4).

### What only the other two consoles have

**V2 (`PlaneFrame`), behind the flag:**

- `/platform` shows `CommandHome`, reading usage trends, seats, AI costs, support tickets and security incidents from admin-svc (`lib/dashboard/command-read.ts`).
- `/platform/tenants` and `/platform/access` show `Records` (`components/control-records/records.tsx`): a directory with panes for audit, support tickets, integrations, pilots and deployments. Four panes are closed because their reads do not exist: seats, billing, contracts (B2) and learners (B4).
- `/platform/learners` shows a boundary with no read. `/platform/notifications` shows a "not configured" panel (B10a). The scoped feed has no implementation.
- `/platform/intel` shows a pipeline view, and 13 intel pages gain a header or a restricted stage.
- The sign-in page has a second look (`ControlBrand.tsx`, `ControlLogin.module.css`).
- `app/control-plane.css` (122 lines) remaps brand and slate colours to a monochrome set when the flag is on.

**The workforce console (`components/workforce/console.tsx`, 411 lines, `workforce.css`, 353 lines):**

- 13 areas and 12 more from `workflows.json`, all reading and writing `/api/staff/v1/**` through the staff gateway to identity, data-governance, admin, audit, reports and billing.
- What it has that `PlatformShell` lacks: access requests and approvals, staff assignments, sessions, report runs and schedules, exports, audit evidence, AI holds, connector changes, announcements, refunds, spend, privacy cases, reviews, support cases, and district and trial lists.

## 2. Recommendation

**One console: `PlatformShell`, on the D14 parts, for both sign-in methods.** `PlaneFrame` and the workforce console are retired as screens. Their service routes and records stay and are shown on `PlatformShell` pages. `AIVO_PLATFORM_CONTROL_PLANE_V2` stays unset until its last reader is deleted, and is then removed.

Why this one: it is the console staff use today, it has all nine role families including Security, its home is the one D14 rebuilt, and its 1,728 unit tests and four browser specs pin it. The other two are not reachable by most staff and each lacks roles.

## 3. The role model

One session, whatever the sign-in method, carrying one of the nine role families and the permissions identity returns.

| Step | What changes | Lane | Gate |
| --- | --- | --- | --- |
| R1 | A workforce role for Security, and a map from each of the eight workforce roles (plus Security) to the nine console families. Proposed: sys to super; ops to devops or engineering by the staff member's legacy role; audit and privacy to security until the owner says otherwise | Devin (`packages/security`), lead (console map and its test) | Gate B proposal 11. **The owner decides where audit and privacy land** |
| R2 | The Okta exchange returns the same permissions the password sign-in returns, in place of an empty list | Devin (identity-svc) | Gate B proposal 11 |
| R3 | `layout.tsx` stops sending a workforce session to `WorkforceConsole`; both sessions reach `PlatformShell` | lead | after R1 and R2 pass a test for each of the nine roles through both sign-ins |
| R4 | The role chosen at sign-in is the staff member's primary assignment, with a visible switcher if they hold more than one (the workforce console has `me/active-role` for this) | Devin, Codex | Gate B |

Until R1 to R3 land, Okta staff keep the workforce console. Nothing is taken away before its replacement passes.

## 4. What moves, and where

| From | To a `PlatformShell` page | Needs |
| --- | --- | --- |
| V2 `Records` on tenants and access | the record header and timeline parts Codex builds in `packages/admin-ui` (Phase A samples), on `/platform/tenants/[id]` and `/platform/access` | B2 (#579) for seats, billing and contracts; B4 (#580) for learners; B1 (#581) for search |
| V2 `CommandHome` | nothing. The D14 home replaces it. Any figure D14 lacks is added to the dashboard registry | lead (registry), Devin (reads) |
| V2 notifications placeholder and the scoped feed | `/platform/notifications`, filtered by source | B10a (#578) and B8 (#590) for badge counts |
| V2 intel pipeline, header and restricted stage | the existing intel pages, without the flag | B10b, B10i, B7 (#587 to #589) |
| Workforce: access requests, approvals, assignments, sessions | `/platform/access` | the staff gateway routes as they are |
| Workforce: refunds, spend, accounts | the finance pages (Phase B step 4) | Gate B proposal 9 |
| Workforce: support cases, privacy cases, reviews | the support queue (Phase B step 1) and the security pages (step 3) | Gate B proposals 1 to 3 and 11 |
| Workforce: districts and trials | the sales pages (Phase B step 2) | Gate B proposals 4 and 6, B10d (#582) |
| Workforce: reports, runs, schedules, exports, audit evidence | the reports and audit pages (Phase B step 3) | Gate B proposal 8 |
| Workforce: AI holds, connector changes, announcements | the DevOps and config pages (Phase B step 3) | Gate B proposal 11 |

## 5. How pull requests #578 to #590 are kept

All are open drafts behind the flag. Their **service** work is what this brief needs, so none is closed.

| PR | Work | Kept as |
| --- | --- | --- |
| #581 (B1) | record search, admin-svc | the search on every record page |
| #579 (B2) | tenant summary, admin-svc | the tenant record page |
| #580 (B4) | case-bound learner context, identity-svc | account lookup from a support case (proposal 12) |
| #586 (B3) | saved views and preferences, migration 0515 | queue filters |
| #589 (B7), #587 (B10b), #588 (B10i) | intel pipeline, policy, evaluation | the intel pages |
| #590 (B8) | workspace badge counts | the navigation badges |
| #578 (B10a) | source-filtered notifications | the notifications page |
| #582 (B10d) | pilot ledger, migration 0512 | the pilot lifecycle (proposal 6) |
| #583 (B10e) | recovery notice, migration 0513 | finance |
| #584 (B10f) | flag inventory | the config page |
| #585 (B10g) | support session status and receipt, migration 0514 | support view (proposal 12) |

For each: Devin rebases the service half onto the integration branch as its Phase B step arrives; the screen half is rewritten on `PlatformShell` by Codex and the flag check is dropped. Four of them carry migrations (0512 to 0515), which need the owner's approval under rule 9 and a number check against the branch at the time.

## 6. What is retired, and when

Each is deleted only after the page that replaces it passes its role journey test.

| Retired | Size | After |
| --- | --- | --- |
| `WorkforceConsole`, `workforce.css` and `components/workforce/**` | 411 and 353 lines, plus tasks and access | R3, and every row of section 4 that starts "Workforce" |
| `ControlPlaneShell`, `PlaneFrame`, `control-plane-nav.ts` | 123-line stylesheet, 84-line nav | the Records and intel rows of section 4 |
| The V2 sign-in branch (`ControlBrand.tsx`, `ControlLogin.module.css`, the `controlPlane` prop) | 72 and 245 lines | at once, when the owner answers choice 1; no one sees it today |
| `app/control-plane.css` (the monochrome remap) and `data-control-plane="v2"` | 122 lines | with `PlaneFrame` |
| `AIVO_PLATFORM_CONTROL_PLANE_V2` and its readers | | last |
| The tests that pin them (nine files) | | each with the thing it pins, replaced by a test of the new page |

## 7. Recommended order

1. **Owner answers choice 1** and where the audit and privacy roles land.
2. **Retire the V2 sign-in branch.** No one sees it; it removes a second look from the first screen.
3. **R1 and R2** (Security's role, one set of permissions), under Gate B proposal 11, with a test for each of the nine roles through both sign-ins.
4. **Phase B step 1, support**, built on `PlatformShell` only. B1, B4 and B10g are rebased as it needs them.
5. **R3:** Okta staff land in `PlatformShell`. The workforce console stays reachable at its own path for the areas not yet moved.
6. **Phase B steps 2 to 4**, each moving its workforce areas and V2 pieces.
7. **Delete** the workforce console, `PlaneFrame`, the remap and the flag.

## 8. What can go wrong

- **An Okta user loses a screen at R3.** The workforce console keeps its own path until step 7, and R3 waits for the nine-role test.
- **A workforce role maps to too much.** The map is pinned by the capability-parity test (the console never grants what `@aivo/security` refuses), and the services authorise every call.
- **A draft's migration number collides.** 0512 to 0515 are claimed by four drafts; the branch may have moved past them. Each is renumbered when rebased.
- **The trial Okta organisation expires** before R2 is tested. See `production-settings.md` section 2.

## 9. What the lead needs from the owner

1. Choice 1: `PlatformShell` as the one console, yes or no.
2. Where the audit and privacy workforce roles land among the nine families (recommended: Security).
3. Whether the V2 sign-in branch may be removed now (step 2), ahead of the gate.

## 10. After the owner's answer on Okta (2026-12-14)

The owner dropped Okta; Cloudflare is the staff identity gate. This makes the plan shorter. Sections 1 to 9 are left as written for the record; where they differ, this section holds.

- **One sign-in is left.** Staff pass Cloudflare Access, then sign in with a password and MFA. That session already carries the nine role families, with Security. Steps R1, R2 and R4 of section 3 (a Security workforce role, matching permissions, a role switcher) are no longer needed for sign-in.
- **The workforce console becomes unreachable** once the Okta path is removed, because only an Okta session opens it. Its areas still move to `PlatformShell` pages as section 4 says, and its `/api/staff/v1/**` routes stay; they are then called with the password session, which Devin confirms route by route (some authorise on the workforce token today).
- **New first step: bind the Cloudflare identity to the session (OPS-13).** The console already verifies the Access token and forwards its email. The sign-in should refuse when that email is not the email of the staff member signing in, and the activity log should record both. Lane: Devin, with a test; the lead's allowlist and manifests are unchanged.
- **Removed with Okta:** the SSO start and callback routes, `exchangeWorkforceSso`, the `PLATFORM_SSO_*` settings, the "Sign in with SSO" control, and the Okta step-up for privileged actions, which is replaced by the console's own MFA.
- **The order becomes:** owner answers choice 1; retire the V2 sign-in branch; bind the Cloudflare identity; move the workforce areas with each Phase B step; remove the Okta path and the workforce console; delete `PlaneFrame`, the remap and the flag.
- **For the owner:** the identity source behind Cloudflare Access, and whether a passkey or security key is required for privileged actions.
