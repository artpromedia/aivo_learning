# Candidate persona sheet — TEMPLATE

Copy this file per candidate (do not commit filled copies with anything but
references). Every credential below is a **secret-store reference**, never a
value. Every person is fictional (`*.invalid` / `example.com`).

| Field | Value |
|---|---|
| Candidate commit (40-hex) | `{{CANDIDATE_SHA}}` |
| Release manifest | `release-manifest` artifact of build-artifacts run `{{BUILD_RUN_ID}}` |
| Staging deploy run | deploy-staging run `{{DEPLOY_RUN_ID}}` |
| Release verify record | `{{RELEASE_VERIFY_OUT}}` (`aivo.staging-release-verify/v1`, `verified: true`) |
| Seeded at (UTC) | `{{SEEDED_AT}}` |

## URLs

| Surface | URL |
|---|---|
| Learner / family / school web | https://staging.aivolearning.com (also https://app.staging.aivolearning.com) |
| Staff console (platform-admin) | https://admin.staging.aivolearning.com |
| Help center | https://help.staging.aivolearning.com |
| Shop | https://shop-staging.aivolearning.com |
| iOS / Android | EAS build `{{EAS_BUILD_IDS}}` pointed at staging |

## Secret references

| Name | Reference | Used by |
|---|---|---|
| Persona password | `{{SECRET_REF:STAGING_PERSONA_PASSWORD}}` | P1–P5, community facilitator |
| Release-certification password | `{{SECRET_REF:CERT_PASSWORD}}` | release-certification identities |
| Workforce staff password / PIN | `{{SECRET_REF:AIVO_TEST_PASSWORD}}`, `{{SECRET_REF:AIVO_TEST_PIN}}` | eight staff roles until DV-2 workforce OIDC lands |
| Staff TOTP seeds | `{{SECRET_REF:STAFF_TOTP_SEEDS}}` | staff MFA |

## How to sign in

Web personas: open the learner web URL → **Sign in** → email + persona
password. Staff: open the staff console → sign in with the staff email (until
DV-2 lands this is the email-code/password door, not workforce SSO — record
that on any staff receipt).

### November 27 personas (P1–P5) — `services/identity-svc` persona seed

| Persona | Sign in as | Role | Journey |
|---|---|---|---|
| P1 family | `p1-guardian-synthetic@staging.aivo.invalid` | PARENT | Spanish guardian, grade-7 child with IEP |
| P1 caregiver | `p1-caregiver@staging.aivo.invalid` | CAREGIVER | invited caregiver |
| P1 teacher | `p1-teacher@staging.aivo.invalid` | TEACHER | child's teacher |
| P2 district admin | `p2-district-admin@staging.aivo.invalid` | DISTRICT_ADMIN | district |
| P2 approver | `p2-district-approver@staging.aivo.invalid` | DISTRICT_ADMIN | approvals |
| P2 school admin | `p2-school-admin@staging.aivo.invalid` | SCHOOL_ADMIN | school |
| P2 teacher | `p2-teacher-1@staging.aivo.invalid` | TEACHER | class of 30 synthetic learners |
| P2 SLP | `p2-slp-1@staging.aivo.invalid` | THERAPIST | 5-learner caseload |
| P2 SPED lead | `p2-sped-lead@staging.aivo.invalid` | SPED_LEAD | IEP oversight |
| P3 sponsor admin | `p3-sponsor-admin@staging.aivo.invalid` | FOUNDATION_ADMIN | seat pool, voucher |
| P3 community facilitator | `p3-community-facilitator@staging.aivo.invalid` | COMMUNITY_FACILITATOR | cohort workspace, check-ins |
| P3 family | `p3-guardian@staging.aivo.invalid` | PARENT | redeems voucher |
| P4 high-support | via P2 teacher / SLP (learner sign-in from the device) | LEARNER | AAC + switch access |
| P5 leaving family | `p5-guardian@staging.aivo.invalid` | PARENT | downgrade, cancel, delete one child |

Learner sign-in (devices): use the learner PIN/QR flow from the guardian or
teacher account; learner credentials come from `E2E_PERSONA_FIXTURES_JSON`
(`scripts/ops/seed-staging-personas.mjs --fixtures-out`), stored as
`{{SECRET_REF:E2E_PERSONA_FIXTURES_JSON}}`.

### Release-certification identities — `packages/db/src/release-certification-fixture.ts`

District A/B admins, the multi-campus principal, the revoked principal, SPED
lead, sponsor admin, teachers and guardians, ids `ce57…`. Emails: see
`CERT_USERS` in the fixture. Password: `{{SECRET_REF:CERT_PASSWORD}}`.

### Workforce staff (eight roles) — `packages/db/src/completeness-audit-fixture.ts`

| Role | Sign in as |
|---|---|
| sys | `cmp-staff-sys@example.com` |
| sales | `cmp-staff-sales@example.com` |
| marketing | `cmp-staff-marketing@example.com` |
| support | `cmp-staff-support@example.com` |
| finance | `cmp-staff-finance@example.com` |
| audit | `cmp-staff-audit@example.com` |
| ops | `cmp-staff-ops@example.com` |
| privacy | `cmp-staff-privacy@example.com` |
