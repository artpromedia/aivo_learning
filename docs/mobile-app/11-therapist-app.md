# Therapist app

Four labelled tabs: **Home, Clients, Sessions, Messages**; six more behind More.

| Surface | Screen | Reads / writes |
| --- | --- | --- |
| Home | `TherapistHome` | `getTherapistKpis`, `listCaseload`, `listTodaySessions` |
| Caseload | `TherapistHome` (`clients`) | `listCaseload` |
| Sessions | `TherapistSessions` | `listTherapySessions`, `listTherapySessionNotes`, `createTherapySessionNote` |
| Notes | `TherapistNotes` | `listCaseload`, `listObservations`, `createObservation` |
| Goals | `TherapistGoals` | `listCaseload`, `listTherapyGoals` |
| Calendar | `TherapistCalendar` | `listTherapySessions` |
| Reports | `RoleReports` | `listTherapistReports` |
| Access | `TherapistAccess` | grant/assignment status |
| Living IEP | `IepLiving` / `IepCreate` / `IepImport` | shared vertical, discipline-scoped |

`/therapist/clients` is a documented alias of the canonical
`/therapist/caseload` — the app previously had two real routes for one job; one
is now the alias, and neither was deleted.

Web has no `/therapist/calendar` route; the mobile calendar tab renders the
therapist's real session schedule as an agenda. This is a declared platform
exception in the nav registry, not drift.

## Clinical notes

Notes are visible only to authorized roles; server-side scoping decides, not
the client. A session note is confirmed only from the create call's success
envelope — the E2E flow asserts exactly that banner, so a locally-optimistic
note would fail it.

## Badge

`notes.due` on Notes reads `GET /api/family/therapist/notes-due-count`. "Due"
is a stored fact, not an inferred deadline: a session whose date has passed
whose notes column is empty. A whitespace-only note counts as missing — a
saved-but-blank note is not a written note. A future session is never due. A
failed read shows no badge rather than a 0.
