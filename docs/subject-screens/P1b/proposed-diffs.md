# P1b proposed integration diffs

## Native TutorStage presentation plumbing

The direct `DomainTaskPanel` call in `apps/mobile/src/screens/TutorStage.tsx`
was intentionally not edited. After owner review, pass the presentation
context already latched by the lesson shell:

```diff
 <DomainTaskPanel
   step={step}
   t={t}
+  register={presentationHandle.ageBand}
+  presentationMode={shellPresentation.mode}
   onRespond={onRespond}
 />
```

Names and exact JSX context must be reconciled against the current TutorStage
implementation before applying. Until then, `lessonShellDomain.tsx` uses the
`k5` register fallback and `safe_unknown` → SUPPORTED.

## Schema additions

See `schema-proposals.md`; no schema changes or response-value additions are
proposed as implemented work.
