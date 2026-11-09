# Main Brain on mobile

The Main Brain experience is **one capability inside the parent app**, not the
application. It has four surfaces:

| Surface | Screen | Role | Reads |
| --- | --- | --- | --- |
| Task centre | `ParentBrain` | parent, caregiver | `listBrainTasks`, `markBrainTaskRead`, `completeBrainTask` |
| Build / readiness watch | `BrainCloneWatch` | parent | `getBrainCloneReadiness`, `getBrainProfile`, `getBrainCloneState`, `approveBrainClone`, `regenerateBrainClone` |
| Professional insights | `BrainInsights` | teacher, therapist | `listFindings`, `listMasteryEvidence` |
| Profile + change history | `LearnerDetail` (brain tab) | parent | `getBrainProfile`, `listBrainProfileChanges`, `getLearnerProgress` |

## The visualization

`BrainCloneVisual` draws the AIVO Main Brain on the left synthesizing and
personalizing the learner's Learning Brain on the right, labelled with the
**real selected learner's** first name and driven by the server's actual reveal
ratio and revealed regions — not a canned animation.

Language is deliberate: **"synthesizes & personalizes"**, never "copies" or
"clones a mind". The labels state that the destination brain is "becoming
personalized" until the server reports it complete, at which point it reads
"personalized & distinct".

Accessibility: the whole visual is one accessibility element with a full
sentence description (now localized), and its decorative internals are hidden
from assistive tech rather than announced as a pile of shapes.

## Governance

The build completes when the **server** says so. Approval is an explicit parent
action; nothing is auto-approved, and the task centre's rows are server-
persisted with a read/complete lifecycle — a failed delivery is shown, not
hidden. Tasks deep-link through the same route-parity resolver as every other
link, so a task can only ever land on a declared, role-scoped screen.
