# D20 · District integrations and family notices

**English draft for counsel review before publication.** Begin the other nine translations only after counsel clears the English draft. This wording describes the requirements for release. It does not establish that a connection, notice or deletion process is live.

The [signed direction of 15 December 2026](../switch-on/answer-counsel-2026-12-15.md) settles the provider classification and deletion schedule. The [D20 decisions](../DECISIONS.md#d20--district-integrations-owner-direction-2026-12-14) set the data limits. The revisions below replace the open classification question and the unspecified retention period. The family notice is new.

## Privacy policy · revised

### School systems and classroom information

Aivo receives roster and classroom information only at the school district’s direction and under the district’s own agreements with the providers it chooses. These systems may include Clever, Google Classroom, Instructure (Canvas), PowerSchool and ClassLink. The district decides which systems to connect and records its authority to share student data before it connects them.

A roster may include names, school identifiers, grade levels, classes, teachers and enrollments. Where the district shares guardian information through Clever, Aivo may receive a guardian’s name, email address and link to the learner. Aivo uses these details to identify the correct family and explain what the school shares.

For classwork, we read assignment titles and descriptions from Google Classroom or Canvas. We do not read the contents of attachments. An assignment can guide lessons only after the teacher confirms its learning objective. If the district enables grade return, we can send grades for Aivo-created assignments back to the connected classroom system. We do not return grades for teacher-created work.

### When a district disconnects a system

Aivo immediately revokes access and refresh tokens and other API credentials, disables webhooks and sync jobs, and stops outgoing family notices for that connection. Within 30 days of disconnect, or immediately if the district requests earlier deletion, Aivo permanently deletes the imported roster data and guardian contact records for that connection and removes all personal information from its family notice records. If proof of delivery is needed, Aivo keeps only the time and type of notice, with no personal information or external identifiers.

### When a learner’s record is erased

Aivo immediately deletes the provider’s student ID and erases the learner’s personal information from guardian and family notice records. Aivo also deletes the guardian contact record immediately unless the guardian is actively linked to another learner in the same district whose record has not been erased. Keeping that contact never preserves the erased learner’s identifier.

## Sub-processor list · revised

### Systems your school district directs

Your district chooses and contracts with these providers. Aivo receives roster and classroom information only at the district’s direction and under the district’s agreement with the provider. These district-directed systems are separate from Aivo’s sub-processors.

- Clever
- Google Classroom
- Instructure (Canvas)
- PowerSchool
- ClassLink

## Family notice · new

**Editorial instruction.** Use only the source line that matches the verified connection and the data actually shared. Show the school, district and sharing start date from that connection. If the source is unknown, use the fallback below. Never infer a provider or date.

| Verified system | Source line for the family |
| --- | --- |
| Clever | Aivo receives your child’s class list from Clever only at your district’s direction and under the district’s agreement with Clever. |
| Google Classroom | Aivo receives assignment titles and descriptions from Google Classroom only at your district’s direction and under the district’s agreement with Google. |
| Instructure (Canvas) | Aivo receives assignment titles and descriptions from Instructure (Canvas) only at your district’s direction and under the district’s agreement with Instructure. |
| PowerSchool | Aivo receives your child’s class list from PowerSchool only at your district’s direction and under the district’s agreement with PowerSchool. |
| ClassLink | Aivo receives your child’s class list from ClassLink only at your district’s direction and under the district’s agreement with ClassLink. |

**After the source line**

No action is required. This notice does not change your consent. Contact your school office to ask what it shares or to request that it stop sharing your child’s information with Aivo.

**If the source is unavailable**

We couldn’t confirm which system your school uses to share information with Aivo. Contact your school office to check what it shares or to ask it to stop.

## Before publication · internal notes

- **Counsel and the lead.** Review the English against privacy policy §§5.4 and 10–12, including the school data retention row and the separate backup period. Place the district list beside the Trust Center register, outside the table of vendors Aivo engages. Reconcile the claims registry before publication. The five names describe the district’s contracts, without promising availability.
- **Service verification.** Confirm that guardian phone numbers are excluded from imports. Remove any phone numbers already held along with names, emails and provider student IDs when purging personal information. Verify export and erasure for both `roster_guardian_contacts` and `integration_family_notices`, including the shared-guardian exception. Keep `INTEGRATION_DISCONNECT_PURGE_ENABLED` unset until both handlers are verified and the production setting has separate owner approval.
- **Disconnect and notices.** Confirm the supported route, the receipt and the service’s deletion date. Check expedited deletion, the 30-day maximum and immediate revocation for each provider. Report any outstanding provider action. A scheduled deletion is distinct from a completed deletion. Verify that syncs, webhooks and notices stop immediately. The disconnect control, receipt and family screens remain pending.
