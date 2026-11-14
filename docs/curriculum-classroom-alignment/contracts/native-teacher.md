# native-teacher: differences from CONTRACT.md

Client-side only. No wire name was changed; every item is either stricter than the contract or a place where the
contract was silent and a conservative choice was made.

1. **Web handoff route (§3).** The contract says native opens the deep link through `POST /api/family/handoffs`.
   The native app's existing handoff client (`api.createWebHandoff`, used by `screens/WebHandoff.tsx`) posts to the
   web route `POST /api/handoffs`, whose allowlist is `apps/web/src/lib/handoff-destination.ts`. The review uses that
   existing client and the allowlist gained exactly `/teacher/syllabus?versionId=<id>`. The family-svc policy
   (`services/family-svc/src/lib/web-handoff-policy.ts`) has no curriculum purpose and was not touched. If the
   receipt cannot be created the exact link still opens without one (same as the existing WebHandoff screen); the
   web session authenticates the teacher either way.
2. **Publish gate (§1 client rule).** Stricter, per the native handoff 5a: besides dirty / saving / validating /
   unresolved conflict, Publish stays off until the base revision was checked. "Checked" is
   `validatedRevision === revision.number` from the server, or a 200 from `validate-standards` sent with
   `{ expectedRevision }` when that response carries no `validatedRevision`. The existing "publish without
   verified-standards claims" acknowledgement is unchanged.
3. **`PUT …/content` body.** Each unit may carry `termLabel`; each objective may carry `id`, `sourceAnchor` and
   `teacherConstraints` (values read from the detail, passed back unchanged) so a wholesale save cannot drop what
   the source stated. The server may ignore any of them.
4. **Keep mine.** The whole local draft is kept and re-keyed by position onto the newer revision's units and
   objectives (a save re-creates their ids). It is not a three-way merge: the comparison list is exactly what the
   next save will overwrite.
5. **409 without stored content.** The client reads the version once, holds it in memory for the comparison and
   applies it only on "Take rev n". A 409 on the revision path that is not `revision_conflict` and whose re-read
   shows the same revision keeps the existing StateKit `ConflictPanel` (immutable status / concurrent publish).
6. **Source excerpt 404.** Read directly (not through `viaService`) so `{ code: "no_source_anchor" }` stays
   distinguishable from an outage.
7. **Local draft.** Key is the contract's `curriculum-draft:${versionId}:${revision.id}` in AsyncStorage (not
   encrypted). The stored value also names the user; another user's copy is never offered. A copy typed on an
   older revision is restored into the same comparison as a 409.
8. **5c layout.** The shell owns the screen's scroll view and exposes no scroll API, so: phone = the source view is
   a modal over the review (the review keeps its scroll position); tablet = the excerpt card is placed in the side
   column beside the goal it belongs to, highlighted, instead of scrolling the page.
