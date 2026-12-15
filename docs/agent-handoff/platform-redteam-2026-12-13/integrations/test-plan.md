# Journey & live sandbox test plan: district integrations (D20, Phase A)

**Owner:** Antigravity  
**Scope:** (1) Hermetic CI end-to-end journey test plan chaining provider pull → Redis/BullMQ queue & worker → ingest & student matching → teacher review → teacher confirmation → lesson planner, with tenant and role refusals at every step; (2) Phase C live sandbox test plan for Clever, Google Workspace for Education, and Canvas, including the exact sandbox accounts the owner must create.  
**References:** `integrations/BRIEF.md`, `integrations/interaction-spec.md`, `evidence/integrations.md` (IN-1 to IN-20), `e2e/utils/lms-stack/launcher.ts`, `e2e/tests/classroom-sync.spec.ts`, `e2e/tests/district-learner-adoption.spec.ts`.

---

## Part 1: Hermetic CI journey test plan (stubbed provider, real queue & worker)

### 1.1 Runtime topology (lead's N4 CI lane)

Unlike `e2e/utils/lms-stack/launcher.ts` today (which boots `integration-svc` without Redis/BullMQ — hiding IN-4), the D20 CI lane boots:

1. **Postgres 16** (scratch database, all migrations applied).
2. **Redis** (real queue backing BullMQ — no in-process sync bypass).
3. **Real services (unmodified `buildApp()` factories):**
   - `identity-svc` (verified tokens, learner/teacher/admin RBAC, Clever OAuth sign-in verifier once Proposal 1 lands, closed `/api/sso/instant/*` route);
   - `tenant-svc` (district, school, classroom, co-teacher, enrollment, and district authorization basis);
   - `integration-svc` API (`ROLE=api`, `AIVO_FEATURE_CLASSROOM_SYNC=true`, `REDIS_URL` set);
   - `integration-svc` worker (`ROLE=worker`, `REDIS_URL` set — proves N4 queue consumption);
   - `family-svc` (teacher syllabus workspace, review mutations, parent notice read);
   - `learning-svc` (`AIVO_FEATURE_CLASSROOM_SYNC_FOCUS=true`, `instructional-target` + `lesson-shell/prepare`).
4. **Network-boundary provider stubs (`installFakeInternet`):**
   - Stub Google Classroom API (`classroom.googleapis.com`), Stub Canvas REST API (`canvas.e2e-district.example`), and Stub Clever OAuth + Data API (`clever.com`, `api.clever.com`).
   - Only external HTTPS calls are intercepted at the network seam; every internal service route, DB write, queue job, worker handler, and auth check is real.
   - **Retries off (`--retries=0`)**; zero `test.skip` or loosened assertions.

### 1.2 Fixtures seeded per run (two isolated tenants)

- **Tenant A (`district-a`):**
  - `district_admin_a` (district admin, records district authorization basis);
  - `school_admin_a` (school admin for School A1);
  - `teacher_a1` (primary teacher of Class A1 — 5th Grade Math) and `coteacher_a1` (co-teacher of Class A1);
  - `teacher_a2` (teacher of Class A2 — 5th Grade ELA, NOT in Class A1);
  - `learner_matched_sis` (Aivo learner with SIS ID matching stub provider student);
  - `learner_matched_email` (Aivo learner with no SIS ID, email matching stub provider student);
  - `learner_override_only` (Aivo learner targeted by a Canvas `only_visible_to_overrides` assignment);
  - `learner_unmatched_external` (stub provider student with no matching Aivo learner — must land in school admin review queue);
  - `parent_a1` (guardian of `learner_matched_sis`).
- **Tenant B (`district-b`):**
  - `district_admin_b`, `school_admin_b`, `teacher_b1`, `learner_b1`, and Class B1 (`"Secret Tenant B Fractions"` — used to verify zero cross-tenant leakage in IN-17 course matching).

### 1.3 Chained 6-step end-to-end journey (run for both Google Classroom and Canvas)

| Step | Action | Real boundary exercised | Assertions (pass criteria) |
| --- | --- | --- | --- |
| **1. Provider pull** | `district_admin_a` connects stub provider (OAuth callback validates `state`), discovers courses, confirms Class A1 mapping, and triggers `POST /api/classroom-sync/connections/:id/sync` (`domain: "instructional.full"`). Stub serves 1 whole-class assignment (`"Add fractions with unlike denominators"`, no due date) + 1 Canvas override-only assignment for `learner_override_only`. | `integration-svc` OAuth callback, encrypted token storage (Proposal 7), course discovery & mapping, sync enqueue route. | HTTP 202/200 with `syncId`; job present in Redis BullMQ queue; audit events recorded for connect, map, and sync; zero secrets in logs or response bodies. |
| **2. Queue & worker** | Real `integration-svc` (`ROLE=worker`) consumes the BullMQ job from Redis and executes the connector pull against the stub HTTPS API. | BullMQ worker process, provider HTTP client (including 429 retry/backoff case), sync run status transitions (`queued → running → completed`). | Sync run reaches `completed` without manual drain; stub records real paginated pull; `lastSyncAt` updated; watchdog `error` connection recovers when re-synced (N8). |
| **3. Ingest & student matching** | Worker runs `ingest.ts` and automatic student matching (Proposal 3). | `external_classwork_items`, `external_learner_assignments`, student-match resolver, school-admin unmatched queue. | `learner_matched_sis` matched by SIS ID; `learner_matched_email` matched by email; `learner_unmatched_external` queued in School A1 admin queue (no learner assignment row created); Canvas override assignment assigned **only** to `learner_override_only` (and to **zero** learners when override IDs fail to fetch — IN-16). |
| **4. Item in teacher review** | Convergence (Proposal 2) publishes the imported item into Class A1's syllabus review draft. Both `teacher_a1` and `coteacher_a1` read the review workspace. | `instructional/convergence.ts`, `family-svc` syllabus review read, co-teacher class-scope guard (IN-15). | Item appears with source chip (`From Google Classroom` / `From Canvas`), suggested objective, and `unconfirmed` state; `coteacher_a1` gets HTTP 200 (not 404); before confirmation, `learning-svc` does **not** steer `learner_matched_sis` to this objective. |
| **5. Teacher confirmation** | `teacher_a1` confirms the objective match (and in a second sub-case corrects the exact objective — not unit-only — verifying the machine-picked objective is replaced, IN-15). A third unmatched item is tested for `ignore` and `supplemental`. | Teacher review mutation route, objective replacement in `alignment.ts`, audit log write. | Named actor (`teacher_a1`) and timestamp recorded; corrected objective ID persists (stale machine objective removed); ignored item excluded from steering; audit event written. |
| **6. Lesson planner & learner/family surfaces** | `learner_matched_sis` prepares a Math lesson (`POST /api/learning/lesson-shell/prepare`), reads `/learner/work`, and `parent_a1` reads the family notice. | `learning-svc` `internal-instructional-focus` + `instructional-target.ts`, learner Work feed, parent notice read. | Prepared lesson selects the exact teacher-confirmed objective; lesson provenance carries provider + assignment reference so the learner cue renders (`From Google Classroom` / `From Canvas`) with **no invented deadline**; `parent_a1` sees the school connection notice naming the provider, active date, data flow, and school contact path. |

### 1.4 Mandatory refusal matrix (executed at every step)

| Step | Unauthorized actor | Request | Expected refusal & invariant |
| --- | --- | --- | --- |
| **1. Connect / Sync / Disconnect** | `district_admin_b` (Tenant B) | `POST .../connections/:tenantAConnId/sync` or `DELETE .../disconnect` | **403/404**; zero jobs enqueued; Tenant A connection untouched. |
| **1. Connect / Disconnect** | `school_admin_a` (Tenant A) | `POST /api/integrations/clever/connect`, `POST .../connections/:id/sync`, `DELETE .../disconnect` | **403**; school admins have read-only status + unmatched student queue only (IN-6). |
| **2. Push receiver (queue down)** | Google Pub/Sub push with Redis stopped/unreachable | `POST /api/classroom-sync/notifications/google` (valid OIDC token) | **503** (never 200/204 that silently drops the event). |
| **3. Course matching isolation** | `district_admin_a` | Course discovery & auto-match while Tenant B has matching class name `"Secret Tenant B Fractions"` | Match reasons and candidates contain **zero** Tenant B class IDs or names (IN-17). |
| **3. SIS import route** | `teacher_a1` / `learner_matched_sis` | `POST /api/sis/import-export` | **403**; requires district or platform admin (IN-9/N2). |
| **4. Teacher overview & review** | `teacher_a2` (another class in Tenant A) | `GET` overview or `POST` confirm/correct/ignore on Class A1 item | **403/404**; alignment state unchanged. |
| **4. Teacher overview & review** | `teacher_b1` (Tenant B) | Same against Class A1 item | **403/404**; zero Tenant A titles returned. |
| **5. Learner focus & Work feed** | `learner_b1` (Tenant B) or another student not in Class A1 | `GET` learner classwork or `prepare` for `learner_matched_sis` | **403/404**; Tenant A classwork never leaks. |
| **6. Sign-in (N1 regression)** | Unauthenticated client with `tenantId` + `learner_matched_sis` email or external ID | `POST /api/sso/instant/clever/login` (direct and via BFF) | **403** `provider_assertion_required` direct / **404** via BFF; zero session rows, zero cookies (IN-1). |

### 1.5 Additional Phase B browser & mobile regression specs

- **District console Playwright suite (`--retries=0`):** Connect, Test connection, Sync, Reconnect, Disconnect (typed confirmation + token revoke + deletion receipt), Canvas redirect-URI display & copy, school-admin read-only state, and all 7 Clever states (N7).
- **Teacher & learner browser Playwright suite (`--retries=0`):** Source chips, exact-objective correction, Ignore/Supplemental, draft retention across navigation, keyboard-only & `axe-core` passes (`44 px` adult / `64 px` learner targets), and Arabic RTL mirroring.
- **Mobile parity & Maestro flows:** Clever OAuth sign-in flow (`Login.tsx`), learner classwork cue on welcome + `LearnerMyWork.tsx`, teacher planned focus with imported work (`TeacherWeekly.tsx`).

---

## Part 2: Live sandbox test plan (Phase C — staging + real providers)

Live sandbox tests run **only** on staging via manual lead dispatch after Phase B passes in CI and the owner has provisioned the sandbox accounts and seeded staging Vault (`integrations/credentials.md`). All test personas are strictly **fictional** (no real students, teachers, or families — SHARED-BRIEF rule 6).

### 2.1 Accounts & sandboxes the owner must create

| Provider | Portal / account to provision | Credentials for staging Vault (lead seeds, never committed) | Fictional sandbox test fixtures to create in provider |
| --- | --- | --- | --- |
| **Clever** | Clever Developer Sandbox District (`dev.clever.com`, District App with Secure Sync + Clever SSO / Badges enabled) | `CLEVER_CLIENT_ID`, `CLEVER_CLIENT_SECRET`, district sandbox redirect URI (`https://api.staging.../api/integrations/oauth/callback` + Clever SSO callback from Proposal 1) | 1 sandbox district (`Aivo Sandbox USD`), 1 school (`Maple Sandbox Elementary`), 2 teachers (`Ms. Rivera`, `Mr. Park` co-teacher), 1 class (`Math 5A`), 3 students (`Sam S.`, `Maya M.`, `Alex W.` — `Alex W.` used for withdrawal/reconcile test), 1 guardian contact linked to `Sam S.`, and 1 Clever Badge for `Sam S.`. |
| **Google Workspace for Education** | Google Cloud project (staging OAuth client with Classroom scopes only — **no** `announcements.readonly`, **no** Drive scope unless Choice 5 approves) + Google Workspace for Education test domain (`sandbox.aivolearning.test` or owner-owned test domain) | `GOOGLE_CLASSROOM_CLIENT_ID`, `GOOGLE_CLASSROOM_CLIENT_SECRET`, `GC_PUBSUB_TOPIC`, `GC_PUBSUB_PUSH_AUDIENCE` | 1 test Google admin/teacher account with Classroom enabled, 1 co-teacher account, 1 Google Classroom course (`Grade 5 Math Sandbox`), 2 test student accounts enrolled in the course (`sam.sandbox@...`, `maya.sandbox@...`), 1 published assignment (`"Unit 3: Compare Fractions"`) with no due date and 1 with a real future due date. |
| **Canvas (Instructure)** | Canvas Free-for-Teacher or Instructure test/sandbox instance (`<sandbox>.instructure.com`) with Admin Developer Keys enabled | District admin enters per-district Canvas URL + Developer Key Client ID & Secret directly through staging `CanvasConnectDialog` (plus LTI 1.3 Developer Key for LTI regression check) | 1 Canvas admin account, 1 course (`Math 5 Canvas Sandbox`), 1 teacher + 1 co-teacher, 2 enrolled students (`sam.canvas@...`, `maya.canvas@...`), 1 whole-class published assignment, and 1 differentiated assignment assigned **only** to `maya.canvas@...` (`only_visible_to_overrides: true`). |

### 2.2 Live sandbox test cases (staging)

#### A. Clever live sandbox (`clever-live`)
1. **Console status & connect:** District admin opens `/admin/district/integrations` on staging, confirms Clever shows `Not connected` (credentials verified configured in staff posture without exposing values), records district authorization basis, clicks **Connect**, completes real Clever OAuth consent in the sandbox district, and returns to `Connected`.
2. **Real roster sync:** Admin clicks **Sync** → BullMQ worker pulls real sandbox schools, teachers, students, classes, enrollments, and guardian contacts (verifying `roles`-nested Clever v3.0 mapping, IN-10) and applies full records to `identity-svc` and `tenant-svc` (N3).
3. **Real Clever sign-in (web & mobile):**
   - `Sam S.` signs in via real `"Sign in with Clever"` OAuth on web and mobile → verified `LEARNER` session opens; bare-email `/api/sso/instant/clever/login` still returns 403/404.
   - `Ms. Rivera` signs in via real `"Sign in with Clever"` OAuth → verified `TEACHER` session opens on Class `Math 5A`.
   - Unrostered sandbox user attempting Clever sign-in is refused cleanly with no JIT account created.
4. **Nightly / reconcile removal:** Remove `Alex W.` from Clever sandbox section, run sync → `Alex W.`'s enrollment is soft-removed in Aivo.
5. **Family notice:** Guardian linked from Clever contacts signs in and sees `"Connected by Aivo Sandbox USD through Clever"`.
6. **Disconnect:** Admin disconnects Clever via typed confirmation → grant cleared, scheduled deletion queued, receipt verified.

#### B. Google Classroom live sandbox (`google-classroom-live`)
1. **Connect & scope audit:** District admin completes real Google OAuth consent → verify granted scopes exclude `announcements.readonly` and match the documented list.
2. **Discover, map & ingest:** Admin discovers `Grade 5 Math Sandbox`, confirms mapping to Class A1, triggers sync (and verifies Pub/Sub push on a newly posted assignment once `GC_PUBSUB_TOPIC` is seeded).
3. **Automatic matching & teacher review:** `sam.sandbox` and `maya.sandbox` match automatically; `Ms. Rivera` and `Mr. Park` (co-teacher) both see the assignment marked `From Google Classroom`; `Ms. Rivera` confirms the exact objective.
4. **Learner steering & cue:** `Sam S.` starts a Math lesson on web and mobile → lesson teaches the confirmed objective, shows the D13-appropriate `"From Google Classroom"` cue, shows no due date on the undated assignment, and shows the calm due date on the dated assignment.
5. **Family notice:** Parent sees `"Connected by Aivo Sandbox USD through Google Classroom"` with active date, data-flow truth, and school contact path.
6. **Disconnect & real token revocation:** Admin disconnects Google Classroom → verify Google's token revocation endpoint succeeded (subsequent API call with the old token returns HTTP 401) and imported data deletion job completes.

#### C. Canvas live sandbox (`canvas-live`)
1. **Connect with Developer Key:** District admin opens `CanvasConnectDialog`, verifies exact staging callback URI is displayed and copyable, enters Canvas sandbox URL + Developer Key, and completes real Canvas OAuth2 consent (plus a negative test verifying a mismatched redirect URI surfaces the exact required URI).
2. **Whole-class vs override-targeted ingest:** Sync pulls both assignments → whole-class assignment reaches both `Sam S.` and `Maya M.`; differentiated override assignment reaches **only** `Maya M.` (never `Sam S.`, verifying IN-16).
3. **Teacher review & learner steering:** `Ms. Rivera` confirms the objective in syllabus review → `Maya M.`'s next lesson teaches the confirmed objective with `"From Canvas"` cue.
4. **Grade write-back boundary:** Completing a teacher-written Canvas assignment in Aivo sends **zero** grade writes back to Canvas; completing an Aivo-created LTI 1.3 deep-linked assignment writes back only when enabled and disclosed (D20 choice 8).
5. **Disconnect & real token revocation:** Admin disconnects Canvas → verify Canvas OAuth token is revoked at the sandbox instance and imported coursework is deleted on schedule.

### 2.3 Exit criteria for Phase C & single-district pilot

- All three live sandbox suites (`clever-live`, `google-classroom-live`, `canvas-live`) pass on staging with `--retries=0`, and evidence (run URLs, audit log excerpts, zero cross-tenant or PII-leak findings) is recorded by the lead.
- Only after owner approval does the lead enable the tenant-override flags for the single pilot district in production (D20 choice 11).
