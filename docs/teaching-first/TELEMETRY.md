# Teaching telemetry

Teaching actions are unscored runtime events. They record exposure and learner support, not answer evidence or credit.

## Imports

- Web: `apps/web/src/components/learner/lesson-shell/teaching/TeachingTelemetry`
- Native: `apps/mobile/src/components/teaching/TeachingTelemetry`
- Payload types and validation: `@aivo/lesson-shell/client`

Both modules export `TeachingTelemetryProvider` and `useTeachingTelemetry()`. The provider takes `{ stepId, onTeachingEvent, children }`; `onTeachingEvent` has the `useLessonSession().teachingEvent` signature:

```ts
teachingEvent(eventType: TeachingShellEventType, stepId: string | null, payload?: Record<string, unknown>): void
```

`useTeachingTelemetry()` returns:

```ts
{
  beatViewed({ segmentId, beat, beatId?, stage? }): void;
  guidedAttempt({ segmentId, taskId?, pickedCount, correct, hintIndex? }): void;
  misconceptionAnswered({ segmentId, claimId?, correct? }): void;
  reteachViewed({ segmentId, taskId? }): void;
  skipped({ segmentId, stage? }): void;
  cursor({ segmentId, stage, beat, variant? }): void;
}
```

Every payload is validated with `validateTeachingEvent` before dispatch. Calls without a provider are no-ops. Beat views are debounced once per `(segmentId, beat)` for the provider lifetime.

## Action mapping

| Method | Event | Call when |
| --- | --- | --- |
| `beatViewed` | `teaching_beat_viewed` | A model or reteach beat is shown |
| `guidedAttempt` | `teaching_guided_attempt` | A learner checks a guided pick; include picks so far, correctness, and hints shown |
| `misconceptionAnswered` | `teaching_misconception_answered` | A learner answers a misconception claim |
| `reteachViewed` | `teaching_reteach_viewed` | Reteach begins |
| `skipped` | `teaching_skipped` | The learner selects “Skip to my turn” |
| `cursor` | `teaching_cursor` | The studio cursor changes |

Native studios share this cursor contract:

```ts
interface TeachingCursorProps {
  initialCursor?: { stage: string; beat: number; variant?: TeachingVariantId | null } | null;
  onCursorChange?: (cursor: { stage: string; beat: number; variant?: TeachingVariantId }) => void;
}
```

## Example

```tsx
const telemetry = useTeachingTelemetry();

function onGuidedPick(correct: boolean, picksSoFar: number, hintsShown: number) {
  telemetry.guidedAttempt({
    segmentId: segment.segmentId,
    taskId: task.id,
    pickedCount: picksSoFar,
    correct,
    hintIndex: hintsShown,
  });
}
```
