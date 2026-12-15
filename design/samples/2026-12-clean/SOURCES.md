# Learner sample data and review boundaries

The [Home](home.html), [Arabic Home](home-ar.html), [teen Home](teen.html) and [picture-first Home](aac.html) pages embed the same small Today projection in the non-executable JSON element `today-vm`. Its task controls the Start affordance and the lesson title on the two English text-based Homes. The Arabic view uses a localized title. All pages are stand-alone design samples. The browser does not request learner records or call a service.

## Trace the primary task

The baseline is `artpromedia/aivo_learning` at `8771b9f1a2de0dd5bbf902fa3867b87250166149`. The approved Studio handoff supplies the activity and art.

| Source | Use |
| --- | --- |
| `packages/ui-state-contracts/src/payloads.ts` lines 147–148, 471–510 | The prepared goal and Nova’s ready title both say “Put fractions on a number line”. The Tutors panel also uses Sage’s practice-only “Main idea and details”. The timestamp comes from the same readiness fixture. No learner ID, delivery band, basis, etag or identity appears in the projection. |
| `packages/stage-runtime/src/learner/today.ts` lines 132–156 | The start mission uses `kind: start`, `tutorSlug: nova`, the readiness title and null resume, deadline and estimate fields. With no lesson ID supplied, the projected task is `lesson:nova` with target kind `lesson`, tutor ID `nova` and state `ready`. It is the sole primary task. This is a static rendering of the schema shape. No runtime service or eligibility decision was invoked. |
| Same file, lines 158–183, 339 onward | The Home review panels correspond to pending, empty day, unavailable and offline. Empty day has no tasks. It is distinct from missing or partial service data. The alternate panels are isolated presentation examples selected by query string. |
| `packages/ui-state-contracts/src/lessonShell.ts` lines 10–34 | The activity uses `step`. The alternate lesson and math views use `preparing`, `empty-curriculum`, `error-recoverable` and `offline`. Retry returns to the ready sample. It does not perform a network retry. |
| Studio `Prototype/gate1/slots.csv`, row s7 | The Show activity asks for one third on a fresh line from zero to one. Four tap positions have accessible names. Interior marks report ordinal positions. The learner can review or change a choice. No expected response, grade or score is supplied. |
| Studio `Prototype/bot0.webp` and Aivo brand mark | The grayscale robot is a review asset. Release rights and final exports require review. Sound lab and City forms use original vector scenes. See [Art and type](ART.md) for the separate Count to five pilot. |

## What to try

Use the review controls below each screen. Choose the warm or cool page, select a reading style and turn on low stimulation. Use Tab or a switch mapped to Tab to follow the order drawn below the learner pages. Use Enter on links and Enter or Space on buttons. Escape closes the review and support dialogs. The scan diagrams describe the ready view. Hidden options are outside the tab order.

In the [lesson](lesson.html), open Path to see all six beats. Select a mark and review it. Choose Type instead to use the [keypad](math.html). The format check handles entry mistakes only. Work it out opens a local pad. The explicit handwriting error example demonstrates the recovery step. Drawing does not run handwriting recognition. Closing the page clears the drawing. Talk board displays short messages on the screen. Get my adult sends no notification.

The [adult and admin examples](ADULTS.md) use separate fixture observations. The [public pages](MARKETING.md) use the claim registry and the same local lesson. Store images in [Home](store/home.png), [lesson](store/lesson.png) and [math](store/math.png) frame real 390 × 844 sample captures at three times device scale within 1320 × 2868 artwork. They are proposed compositions for review, without any listing or availability claim.
