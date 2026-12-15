# School integrations · D20 design review

Open [index.html](index.html) locally with the adjacent `2026-12-clean` folder in place. The file uses sample records from a fictional district. It does not sign in, collect credentials, call a provider, send a message, or update an account. Switching screens resets the scene. Each audience shows an independent moment in the same example.

## Walk through the design

1. In [District](index.html#district), compare Clever’s class lists with Google Classroom and Canvas assignments. Choose **Connect** on Canvas. Select a basis and confirm the record before continuing. Copy the redirect address, try a redirect mismatch, then grant access and review the Class 5B link. Start a sync and inspect its outcome. **Preview states** lets you change every provider independently.
2. Try **Disconnect** and **Stay connected**. Compare the example deletion date with **Deletion date unavailable**. The second state keeps access in place until the district can see the consequence. The example assumes a December 14, 2026 disconnect. The 30-day interval and January 13 date are examples. The deletion schedule remains with counsel.
3. [School](index.html#school) shows status and the district contact without district actions. The preview controls change only the fictional scenario.
4. In [Teacher](index.html#teacher), review three imports inside the syllabus review. Compare the suggested objective with the assignment description, correct the match or decide how to use the work. Try the journal entry with no match and the save failure. **My class** shows the linked course or who can connect it.
5. In [Lesson](index.html#lesson), compare class work, preparation and independent practice. Try the four reading supports, grade bands and low-stimulation or CVI presentation. Open the source cue. Audio uses a local English device voice when available.
6. In [Family](index.html#family), check who supplied the work, when sharing began and how to contact the school. Copying the suggested message leaves it for the family to send.
7. In [Sign in](index.html#signin), switch between adults, learners and the youngest learners. Try a school badge, an account mismatch or canceled access. The sample stops before the provider opens.

Use the language control for [district](index.html#district-ar), [school](index.html#school-ar) and [teacher](index.html#teacher-ar) in Arabic. On narrow screens, use the menu next to the Aivo logo.

## Review boundaries

The [D20 decision record](../../../docs/agent-handoff/platform-redteam-2026-12-13/report-codex-integrations.md) covers the approved samples, proposals 1–7, migrations 0516–0520 and choices 1–10. The owner chose Canvas LMS and deferred selection of the first district and provider to the lead’s pilot plan.

The Google example uses one administrator’s grant. Teachers review assignment titles and descriptions and confirm objectives before they guide lessons. Grade return applies only to Aivo-created assignments where enabled. The badge preview illustrates a choice on Clever’s screen. Proposal 1 excludes a new Aivo badge scanner for Clever. Connection and deletion receipts are examples. They establish no district authorization, retention policy or live callback.

The official [Clever login button](https://dev.clever.com/docs/clever-sso-assets) and [Google Identity buttons](https://developers.google.com/identity/branding-guidelines) are whole assets. The teacher tools use the same source names as the school’s records. The adjacent clean samples provide Inter, Noto Sans Arabic and Cloud Coach.

## Offline checks

Run `python3 verify.py` here with Python Playwright and Chromium installed. Set `CHROMIUM` to a local executable if needed. An optional first argument selects another local copy of the review page. The check runs offline at 1440, 1024, 768, 390 and 320 CSS pixels. It checks provider file hashes, layout, target sizes, confirmation, error paths, read-only and denied screens, both directions, and the absence of external requests.
