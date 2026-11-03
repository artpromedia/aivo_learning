# P6 proposed diffs outside ownership

The following learner-wire validators / e2e helpers are outside this handoff's
edit ownership. The additions are required before sequence/assignment scenes
can be accepted by those paths; they are deliberately recorded here instead
of modifying those files.

## `apps/web/src/lib/lesson-shell/clientStepSchema.ts`

`clientAnswer` currently enumerates every projected answer kind and
`clientBandActivity` only includes the six existing activity schemas. Add the
two keyless projected answer shapes and all nine literacy activity schemas
(the coordinate-plot schema must remain the client-safe shape without
`missing`):

```diff
   z.object({ kind: z.literal("values") }).strict(),
+  z.object({ kind: z.literal("sequence") }).strict(),
+  z.object({ kind: z.literal("assignments") }).strict(),
   z.object({ kind: z.literal("goal") }).strict(),
   z.object({ kind: z.literal("none") }).strict(),
 ]);
 const coordplot = z.object({ kind: z.literal("coordplot"), given: z.array(z.tuple([z.number(), z.number()])).min(3) }).strict();
-const clientBandActivity = z.union([coordplot, sceneBandActivitySchema.options[0], sceneBandActivitySchema.options[1], sceneBandActivitySchema.options[2], sceneBandActivitySchema.options[4], sceneBandActivitySchema.options[5]]);
+const clientBandActivity = z.union([
+  coordplot,
+  sceneBandActivitySchema.options[0], // fracline
+  sceneBandActivitySchema.options[1], // angle
+  sceneBandActivitySchema.options[2], // balance
+  sceneBandActivitySchema.options[4], // evidence
+  sceneBandActivitySchema.options[5], // funcgraph
+  sceneBandActivitySchema.options[6], // compose
+  sceneBandActivitySchema.options[7], // organizer
+  sceneBandActivitySchema.options[8], // trace
+  sceneBandActivitySchema.options[9], // soundbox
+  sceneBandActivitySchema.options[10], // reader
+  sceneBandActivitySchema.options[11], // annotate
+  sceneBandActivitySchema.options[12], // listen
+  sceneBandActivitySchema.options[13], // rehearse
+  sceneBandActivitySchema.options[14], // converse
+]);
```

## `e2e/utils/steps.ts`

The black-box wire checker owns a deliberate duplicate of the projected
answer-kind union, the held-key table, and its honest fallback response. Add
these entries so the independent wire check continues to reject key leaks
while recognizing the new projected shapes:

```diff
   | { kind: "values"; expected?: Record<string, number | string> }
+  | { kind: "sequence" }
+  | { kind: "assignments" }
   | { kind: "goal" }
   | { kind: "none" };

 const SCENE_SERVER_HELD_ANSWER_FIELDS = {
   ...
+  sequence: ["accept"],
+  assignments: ["accept", "allowExtra"],
 };

   switch (answer.kind) {
     ...
+    case "sequence":
+      return { sequence: [] };
+    case "assignments":
+      return { assignments: {} };
```

## `services/learning-svc/tests/lesson-shell-answer-keys.test.ts`

The `wireGuess` switch is exhaustive over `SceneAnswer["kind"]`; add honest
empty snapshots for the two projected kinds. Both are incorrect because
sequence answers need a non-empty accepted order and assignment answers need
every accepted dimension:

```diff
     case "placement":
       return { placements: [] };
+    case "sequence":
+      return { sequence: [] };
+    case "assignments":
+      return { assignments: {} };
     case "none":
       return {};
```
