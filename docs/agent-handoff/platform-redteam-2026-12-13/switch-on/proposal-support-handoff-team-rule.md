# Proposal B6.13 — Support Case Handoff Owning-Team Rule

- **Status:** Proposal only — nothing built.
- **Scope:** `services/admin-svc/src/routes/support.ts` (`HANDOFF_TEAM_READ_CAPS`, `HANDOFF_TEAM_RESOLVE_CAPS`, `actorCanReadHandoffTeam`, `actorCanResolveHandoffTeam`, `GET /api/admin-svc/support/handoffs`, `PATCH /api/admin-svc/support/handoffs/:handoffId`).

## 1. Current Defect

Today `support.ts:79-106` maps each `targetTeam` (`finance`, `security`, `devops`, `content`, `engineering`) to coarse platform capabilities:

- `HANDOFF_TEAM_RESOLVE_CAPS.finance` includes `billing.read` (a read-only capability can resolve/decline a finance hand-off).
- `HANDOFF_TEAM_RESOLVE_CAPS.security` uses `security.read` (read-only).
- `HANDOFF_TEAM_RESOLVE_CAPS.devops` and `HANDOFF_TEAM_RESOLVE_CAPS.engineering` both map to `platform.read` (read-only, and any `platform.read` holder can resolve both teams' hand-offs).
- `PLATFORM_ADMIN` bypasses team ownership unconditionally.

## 2. Proposed Rule

1. **Read vs. Resolve separation:**
   - **Read (`GET /api/admin-svc/support/handoffs?team=<team>`):** requires `support.read`, `PLATFORM_ADMIN`, OR the target team's read capability (`finance` → `billing.read`, `security` → `security.read`, `devops` → `platform.read`, `engineering` → `platform.read`, `content` → `content.read`).
   - **Resolve / Acknowledge / Decline (`PATCH /api/admin-svc/support/handoffs/:handoffId`):** MUST require a **write** capability owned by that team (never a read-only capability):
     - `finance` → `billing.manage`
     - `security` → `security.write`
     - `content` → `content.manage`
     - `devops` → `platform.manage` (or explicit `devops` team claim once team claims exist)
     - `engineering` → `platform.manage` (or explicit `engineering` team claim once team claims exist)
     - `PLATFORM_ADMIN` remains allowed only when audited (`support_handoff_updated` records `actorRole` and `override: true` if outside the team).
2. **Tenant isolation unchanged:** `canAccessTicket(actor, ticket.tenantId)` continues to return `404 handoff_not_found` across tenants.
3. **No new migration or route:** purely an authorization narrowing inside `support.ts` + regression tests proving read-only operators receive `403 handoff_team_forbidden` on `PATCH`.

## 3. Verification Plan (when approved)

- Add negative tests in `services/admin-svc/tests/d18-proposal2-reply-fixes-handoffs.test.ts` proving `billing.read`-only, `security.read`-only, and `platform.read`-only actors can `GET` their team's hand-offs (`200`) but are refused (`403 handoff_team_forbidden`) on `PATCH`.
