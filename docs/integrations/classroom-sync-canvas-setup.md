# Canvas — Classroom Sync setup guide

Audience: platform operators + district admins connecting a district's Canvas
instance to AIVO (ADR 0016). Canvas is an **instructional** source: courses,
modules, assignments, pages/files/links, submission state and the course
syllabus. Classroom Sync REST import is read-only. Optional grade passback
exists separately via Canvas **LTI 1.3 Assignment and Grade Services (AGS)**
when explicitly configured and enabled for a tenant (`routes/lti.ts`,
`passback/writers.ts`).

## 1. What the district admin needs

- The Canvas instance address, e.g. `https://district.instructure.com`
  (HTTPS only; AIVO stores the origin and only calls that origin).
- One of:
  - **Developer Key (recommended)**: a Canvas account admin creates an
    *API Developer Key* (Admin → Developer Keys → + API Key) with redirect URI
    `https://api.aivolearning.com/api/integrations/oauth/callback` (from Helm
    values), turns it
    **ON**, and gives the district admin its client ID and secret.
  - **Admin API token (pilots only)**: an access token generated from a
    Canvas admin account (Account → Settings → + New Access Token). It does
    not refresh on its own and should be revoked after the pilot.

## 2. District console flow

1. District console → Integrations → **Canvas** → *Connect*.
2. Enter the Canvas address and choose Developer Key or API token.
3. Developer Key: *Continue to Canvas* redirects to
   `https://<instance>/login/oauth2/auth`; a Canvas user with access to the
   courses approves it. AIVO exchanges the code at
   `https://<instance>/login/oauth2/token` (PKCE) and stores the access and
   refresh tokens encrypted. Canvas access tokens last one hour; AIVO
   refreshes them automatically. A revoked key surfaces as
   `REAUTH_REQUIRED` and the connection asks to be reconnected.
4. API token: the token is encrypted on save; it is never shown again.
5. Denied consent or a failed callback returns to
   `/admin/district/integrations?error=…` with a visible error.
6. Continue in the readiness panel: map Canvas courses to AIVO classes →
   review the imported curriculum draft (including the **Course syllabus**
   unit built from `syllabus_body`) → publish → enable focus.

## 3. What gets imported and how it is governed

| Canvas data | AIVO use |
|---|---|
| Course + `syllabus_body` | sanitized text, a **Course syllabus** unit on the reviewable curriculum draft (no objectives, no assignments created) |
| Modules | topics / draft units |
| Assignments, pages, files, links | classwork items (attachments are metadata only) |
| Submissions | submission state (when the submissions flag is on) |

Imported content always lands as a `NEEDS_REVIEW` draft; nothing is
learner-visible until a human publishes it. Published versions are immutable.
Canvas deletions are tombstoned.

## 4. LTI 1.3 (optional launch)

LTI 1.3 launch is separate from sync. Register AIVO as an LTI 1.3 Developer
Key (Admin → Developer Keys → + LTI Key) using the tool configuration from
the LTI registration page, then install it by client ID in the account's
Apps settings. LTI is gated by `AIVO_FEATURE_LTI13`. It does not replace
the API Developer Key above: sync needs API access.

## 5. Environment and flags

| Var | Purpose |
|---|---|
| `AIVO_FEATURE_CLASSROOM_SYNC` | fleet default for Classroom Sync (default off) |
| `AIVO_FEATURE_CLASSROOM_SYNC_SUBMISSIONS` / `_FOCUS` | submission read / focus influence |
| `AIVO_KILL_CLASSROOM_SYNC*` | kill switches; they win over every district override |

No Canvas client secret is configured server-side: every district brings its
own Developer Key, stored encrypted on its connection.

**Pilot one district** without changing the fleet default by setting
`district_settings.feature_overrides` to e.g.
`{"classroomSync": true, "classroomSyncFocus": true}` for that tenant.
Precedence is kill switch → district override → env default. Changes are
picked up within 30 seconds. **Rollback**: set the override to `false`
(or engage the kill switch); sync stops and no data is deleted.

## 6. Live verification

The read-only live suite
`services/integration-svc/src/__tests__/canvas-live.gated.test.ts` runs only
through the manually dispatched **LMS connector live** workflow
(`.github/workflows/lms-connector-live.yml`, provider `canvas`) with repo
secrets `CANVAS_SANDBOX_URL`, `CANVAS_SANDBOX_TOKEN` and optionally
`CANVAS_SANDBOX_COURSE_ID`. A run without secrets fails as *skipped*, never
as a pass. Until an operator runs it, Canvas support is verified against
recorded provider shapes only.
