# Clever — setup guide

Audience: platform operators + district admins. Clever is a **roster/SIS**
source (Secure Sync): schools, users, terms, courses, sections and
enrollments. **Clever does not carry syllabi, coursework or materials**, so
it cannot align instruction on its own. Pair it with Canvas, Google Classroom
or teacher/adult-supplied plans for the instructional side.

## 1. Platform prerequisites (once)

1. AIVO's Clever application must be approved by Clever for district-app
   (Secure Sync) access.
2. Configure the redirect URI
   `https://api.aivolearning.com/api/integrations/oauth/callback` (from Helm
   values) on the Clever application.
3. Set `CLEVER_CLIENT_ID` and `CLEVER_CLIENT_SECRET` on integration-svc.

## 2. District flow

1. The district adds AIVO in its Clever district dashboard and shares the
   schools/data it wants synced (district authorization).
2. District console → Integrations → **Clever** → *Connect* (initiates
   `GET /api/integrations/oauth/clever/authorize`; requires platform OAuth
   credentials `CLEVER_CLIENT_ID` / `CLEVER_CLIENT_SECRET`, `AIVO_FEATURE_SIS_SYNC`,
   and the lead-managed BFF allowlist entries for Clever OAuth authorize and
   roster sync); the district admin signs in with Clever.
3. AIVO resolves the admin's district from `GET /v3.0/me`, then fetches the
   **district-app token** from `GET https://clever.com/oauth/tokens?district=<id>`
   using HTTP Basic client authentication. Only the district ID and district
   token are stored (encrypted). The admin's SSO token is never used for
   district-wide sync.
4. If the district has not authorized AIVO in Clever yet, the connect fails
   closed and returns to `/admin/district/integrations?error=…`; an existing
   connection without a district token reports `REAUTH_REQUIRED`.
5. Continue in the readiness panel: roster sync → map sections to AIVO
   classes → connect an instructional source for syllabus alignment.

## 3. Flags and rollback

Same as Canvas: `AIVO_FEATURE_*` env defaults, per-district
`district_settings.feature_overrides`, kill switches win. Disconnecting or
turning the override off stops sync; roster data is not deleted.

## 4. Live verification

`services/integration-svc/src/__tests__/clever-live.gated.test.ts` runs only
through the **LMS connector live** workflow (provider `clever`) with the repo
secret `CLEVER_SANDBOX_DISTRICT_TOKEN` (a sandbox district-app token, not an
SSO token). Without it the run fails as skipped. Until an operator runs it,
Clever support is verified against recorded provider shapes only.
