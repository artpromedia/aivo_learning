# 06. P0 and P1 gaps that realistically cannot close by Tuesday

Assumption behind "cannot": from Saturday night, there are about two and a half working days. Agents can run in parallel, but reviews, staging runs and operator steps are serial. The P0 hotfixes (B01 to B04, B06) are small and should land. The items below either need infrastructure that cannot be built and proven safely in that time, need a third party, or are too large to test properly.

For each item: the mitigation for launch, and a risk statement a non-engineer can read.

## G-010 Production runs on single servers with no failover

**Mitigation.** (1) Run and time a full restore drill before launch (D-15) so the recovery time is known, not guessed. (2) Launch to a limited cohort (invite-only districts and the existing waitlist) instead of open signup, so an outage affects fewer families. (3) Freeze infrastructure changes from Monday 18:00 to Friday. (4) Put the status page and a prepared outage notice on standby. (5) Schedule the streaming replica and second control-plane node for week one.
**Plain-language risk.** AIVO's database, message system and cache each run on one machine. If one of those machines fails, the whole product is down until we rebuild from backup, which could take hours. We have not yet measured how many. Families and schools would see the product as unavailable during that time. We reduce the impact by starting with fewer users and by rehearsing the recovery before launch.

## G-030 Database-level tenant isolation (RLS) is built but switched off

**Mitigation.** The specific holes found (G-001, G-002, G-014, G-015) are fixed in B02 and B03, and B01 removes browser access to routes that were never meant to be public. The B19 regression suite runs cross-tenant tests on every merge. Switching services to the restricted database role is scheduled for the first two weeks, one service at a time, starting with family, learning and engagement.
**Plain-language risk.** The database has a safety net that would stop one school's data being shown to another school even if a programmer made a mistake. That net is not turned on yet, so we rely on every piece of code being correct. We have fixed the mistakes we found and added tests that check for this on every change, but a new mistake would not be caught by the database.

## G-028 and G-008 Account deletion is incomplete for active learners

**Mitigation.** Land the B07 fan-out for comms, engagement, research and reports if it is green by Monday 18:00; otherwise ship it in week one. Until both are complete: (1) deletion requests are accepted in the product as today, (2) the system marks them `blocked_review` instead of "complete" (B07 change 6, small and can land alone), (3) a named privacy operator completes them by the documented manual runbook within 30 days (GDPR) and 45 days (CCPA), and confirms to the family by email. Add the runbook to `docs/runbooks/` before launch.
**Plain-language risk.** When a parent asks us to delete their child's data, the system cannot yet delete everything automatically. Some data, such as messages and emotional check-ins, would be left behind. Until the automatic process is finished, a staff member will finish each deletion by hand within the legal deadline. If that process is not followed, we could break privacy law.

## G-027 No automatic deletion of old data under retention rules

**Mitigation.** B20 ships in dry-run in week two once Legal sets periods (D-06). At launch the platform's oldest data is from pilots, so few records are past any plausible retention period. Publish no retention period in customer-facing material that the system does not yet enforce, or state that deletion after the period is performed by our staff.
**Plain-language risk.** Our contracts and privacy policy promise to delete data after a set time. The system does not yet do that automatically. Because the platform is new, very little data is old enough to matter right now, but this must be finished before the first retention deadline arrives.

## G-029 Sensitive records are not encrypted inside the database

**Mitigation.** Get written confirmation of disk-level encryption from the hosting provider (D-05). If it cannot be confirmed by Monday noon, remove "encrypted at rest" wording for database contents from public pages. Plan field-level encryption for IEP narratives, diagnoses, SEL profiles and tutor transcripts as a post-launch project.
**Plain-language risk.** Records such as IEPs, diagnoses and children's chat transcripts are stored as readable text in the database. If someone stole a copy of the database disk, they could read them unless the hosting provider encrypts the disk. We must either confirm that encryption or stop saying the data is encrypted.

## G-023 AI safety filtering is strongest in English only

**Mitigation.** B09 turns on the responsible-AI check in blocking mode for learner output and sends all non-English learner output through the semantic check. If B09 is not green by Monday 18:00, the go/no-go meeting chooses between (a) AI tutor and homework chat off for all learners via the B08 kill switch `AIVO_KILL_AI`, with lessons still available, or (b) launch with the current regex filter and explicitly accept the risk under D-04. There is no per-locale switch today; adding one is a small follow-up, not something to improvise on Monday.
**Plain-language risk.** Our filter that stops harmful AI replies to children recognizes English words best. In other languages it is weaker. Until the stronger check is proven, we either turn the AI chat off on day one (lessons still work) or knowingly accept that weaker filtering.

## G-036 Staging can reach the production database network

**Mitigation.** B17 fences the staging namespace before launch. Production network policies are committed but stay off until week one, after a staged rollout. Rotate the production DB password if staging ever held it (D-07).
**Plain-language risk.** Our test environment runs on the same network as the live system. A problem in the test environment could reach real customer data. We are closing that path for the test environment before launch and will tighten the live environment right after.

## G-042 No proof the system holds launch-day traffic

**Mitigation.** B14 runs the launch load profile on staging on Monday. If it fails, launch to the limited cohort only (same as G-010) and widen access as capacity is proven. Alerts on DB connections (B14) and AI spend (B10) page on-call.
**Plain-language risk.** We have not yet tested AIVO with as many people as we expect on launch day. If we get more traffic than the system can handle, pages could fail to load. We will run a test on Monday and, if needed, start with fewer users.

## G-038 Many outdated libraries with known security issues

**Mitigation.** B18 prioritizes the advisories on login, SAML, file upload and the SQL library. Remaining advisories get an allowlist entry with an expiry no later than 2026-11-10.
**Plain-language risk.** Some of the software libraries AIVO uses have publicly known security flaws. We are updating the ones that protect login and file uploads before launch and the rest within two weeks.

## G-045 and G-046 Mobile apps

**Mitigation.** If store credentials, Apple Team ID and Android fingerprints are not in place by Monday noon (D-09, D-10), launch on web only. Mobile users are directed to the web app. Mobile follows when store review completes.
**Plain-language risk.** The phone apps may not be ready for the app stores by Tuesday. If so, families use AIVO in a web browser at first, which works on phones too.

## G-104 Our own AI models have not passed safety and curriculum evaluation

**Mitigation.** B08 removes every outside AI vendor and makes the AI features report "not available right now" when no approved model is serving. Unless the evaluation scorecards and a production approval exist by the Monday 16:00 go/no-go (D-23), launch with AI tutoring, homework help and AI-generated content turned off. Lessons, assessments, IEP tools, family features and billing do not depend on the AI model. Turn AI on per cohort once the model passes evaluation, using the existing canary rollout controls.
**Plain-language risk.** AIVO now runs AI only on its own models, which is good for privacy. Those models have not yet passed the safety and curriculum tests we require before children use them. If they are not ready by Monday, families get AIVO without the AI tutor at first; everything else works.

## Speech Buddy and AI images

**Mitigation.** These features used outside vendors for speech and images and have no in-house replacement yet. B08 turns them off with an honest "not ready yet" message (F03). Re-enable when self-hosted speech and image models are qualified.
**Plain-language risk.** The talking practice feature and AI-drawn pictures will not be available at launch.

## G-039 Backups not yet proven

This is not in the "launch anyway" category. If the restore drill (D-15) fails or cannot run by Sunday night, that is a **no-go**. There is no acceptable mitigation for launching without a proven restore.
