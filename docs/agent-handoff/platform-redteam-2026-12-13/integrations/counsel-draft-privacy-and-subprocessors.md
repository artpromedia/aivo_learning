# Counsel Draft — Privacy Policy & Subprocessor Updates for District Integrations (D20 N9)

> **Status:** Draft for legal/counsel review only. **No public legal pages have been edited.** Counsel owns final wording and publication.

## 1. Summary of Integration Data Flows to Reflect

When a school district connects an SIS or LMS (Clever, Google Classroom, Canvas, ClassLink, or—if approved by the owner—Canva) to Aivo:

1. **Roster & Identity Data (Clever, ClassLink, OneRoster CSV, Google Classroom):**
   - Schools, academic terms, classes/sections, teacher names/emails, student names/grade levels/SIS IDs/emails (when provided), enrollments, and (if Proposal 5 is approved) guardian/contact details.
   - **Consent gate:** Student records are imported only when the district has a live student-data consent basis on file (`ferpa_school_official` or `district_collected_parental_consent`). Without a live basis, student rows are skipped and audited.
   - **Sign-in (Proposal 1, pending Gate B):** Verified server-side OAuth sign-in via Clever (and Google for students if district-enabled) binds only to an existing district-rostered account; no account is created at sign-in.

2. **Instructional & Classwork Data (Google Classroom, Canvas):**
   - Courses, topics/modules, assignment titles/descriptions/due dates, submission status, and (for Canvas `only_visible_to_overrides`) per-student override targeting (failing closed to zero students if override IDs are unreadable).
   - **Human review:** Imported coursework enters the teacher syllabus-review pipeline; a named adult confirms course mappings before imported work steers lessons.
   - **Attachments:** Metadata-only by default. Reading Google Drive file content (Proposal 8) requires an explicit owner decision, Google Drive read scope, and separate disclosure before enablement.
   - **Write-back:** Read-only by default. Optional gated write-back (Google Classroom assignment/grade passback behind tenant/policy flags; Canvas LTI 1.3 AGS grade passback when configured by the district) must be accurately described rather than claiming "never writes back."

3. **Token Storage, Disconnect & Deletion (Proposals 6 & 7, pending Gate B):**
   - Provider OAuth tokens are encrypted at rest with a dedicated provider-token key (rotation-capable) and are never displayed in staff or district consoles.
   - Disconnecting revokes provider tokens where supported (Google, Canvas) and schedules deletion of imported district data with an auditable receipt.

## 2. Proposed Privacy Policy Additions (for Counsel Review)

- **District-Directed Third-Party Integrations:** Explain that when a school district authorizes an integration (Clever, Google Classroom, Canvas, ClassLink, or LTI 1.3), Aivo acts as a school official / data processor under FERPA and the district's DPA, receiving only the scopes authorized by the district administrator.
- **Google API Services User Data Policy (Limited Use):** State explicitly that Aivo's use and transfer of information received from Google APIs adheres to the Google API Services User Data Policy, including the Limited Use requirements (no advertising, no third-party model training on Google Classroom data, read-only scopes unless the district explicitly enables gated grade passback).
- **Retention & Disconnect:** State the district's right to disconnect any provider, triggering token revocation (where supported by the provider) and scheduled deletion of synced external records according to the district's retention schedule.

## 3. Subprocessor / Connected-Provider Register Review

Clarify the distinction between **Aivo subprocessors** (vendors Aivo engages to host/operate the service) and **District-Directed Connected Platforms** (Clever, Google Workspace for Education / Google Classroom, Instructure Canvas, ClassLink, and—if approved—Canva) that the district independently contracts with and authorizes Aivo to connect to via OAuth/LTI. Confirm with counsel whether Connected Platforms should appear in a separate "District-Authorized Integrations" table alongside the Subprocessor list.
