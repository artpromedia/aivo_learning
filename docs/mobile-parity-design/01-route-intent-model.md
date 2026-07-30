# 01 · Canonical route-intent model

```ts
interface RouteIntent {
  v: 1;
  screen: string;                 // parity-table mobileScreen
  canonicalPath: string;          // web-shaped path, always kept
  role: NavRole;                  // mismatch → wrong-role recovery, never null-drop
  params: Record<string,string>;  // EVERY [param] capture
  query: Record<string,string>;
  fragment: string | null;
  subview: string | null;         // requested tab/pane (deterministic entry)
  mode: "view"|"edit"|"create" | null;
  learnerContext: string | null;  // context-safety anchor
  parentDestination: string;      // Back target when the stack is cold
  source: "nav"|"internal_link"|"email"|"push"|"universal_link"|"custom_scheme";
  receivedAt: number;
}
```

Integration (all EXTENSIONS of existing code):
- routeParity rows gain optional `subview`/`mode` derivation (e.g. "learners/[learnerId]/curriculum" → screen:"learner-detail", subview:"curriculum"; ".../edit" → mode:"edit"). resolveDeepRoute returns RouteIntent instead of the 3-field result; its role-mismatch branch returns a WRONG_ROLE intent (recovery) instead of null.
- GLOBAL_ROUTES table (role-spanning): "/quiz/[id]" → learner: quiz-take · teacher: quiz detail (ownership-checked) · else wrong-role. Audited by the same runtime parity test.
- NavEntry.detail widens to carry the intent (navState v2; deserialize discards v1 payload fields it can't validate — existing versioning pattern).
- Screens receive intent via context; a screen that cannot honor subview/mode renders the recovery card — silence is a CI-testable failure.
- Consumed-intent rule: after the destination renders the requested record, the intent is marked consumed so refresh/back doesn't re-apply a stale command.
Every route parameter's consumer: learnerId→detail/context · assignmentId→homework session · id(quiz)→take/detail · slug→resource article · tutorId→stage · draftId(query)→syllabus editor · planId(query)→billing plan preselect · window/range/topic(query)→filters · fragment→scroll/highlight target.
