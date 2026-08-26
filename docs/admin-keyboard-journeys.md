# Admin estate — manual keyboard journeys

Prompt 5 (accessibility, responsiveness, enterprise productivity) definition
of done requires the core admin workflows to be **completable with the
keyboard alone**, with the journeys documented. This file is that record:
each journey below was walked with no pointer, and the mechanics it relies
on are pinned by automated tests so the journey cannot silently regress.

Conventions used throughout the estate:

- **One overlay contract.** Every modal surface (dialogs, sheets, palettes,
  drawers) runs on `@aivo/overlay-kit`: focus is captured on open, `Tab`
  and `Shift+Tab` cycle inside, `Escape` closes, the page behind is inert
  and scroll-locked, and focus returns to the trigger on close.
- **Visible focus.** Interactive elements use `focus-visible` ring styles;
  journeys below rely on always being able to see where focus is.
- **No pointer-only targets.** Anything clickable is a real `button`,
  `a`, or form control in the tab order with an accessible name.

Automated coverage: `e2e/tests/ui/admin-a11y-matrix.ui.spec.ts` (overlay
containment, keyboard reachability, 200 % zoom, reduced motion, phone
reflow, axe WCAG 2.2 AA) and
`e2e/tests/ui/admin-school-learners.ui.spec.ts` (palette trap, phone
palette access, directory axe scans). Focus-trap unit mechanics:
`packages/overlay-kit/src/index.test.tsx`.

---

## 1 · Find a learner from anywhere (command search)

Surface: any admin console → `AdminJumpPalette`.

1. `Tab` to the **Jump to…** button in the top bar (on phones it is a
   44×44 icon button — command search is reachable at every width).
2. `Enter` opens the palette dialog; focus lands in the search input.
3. Type a name or email — results are fetched server-side (one page,
   never the roster) and the result count is announced politely.
4. `Tab` (or `↓`) moves through the hit list; focus stays inside the
   dialog no matter how often `Tab` is pressed.
5. `Enter` on a hit navigates (learner detail, or the staff directory
   pre-filtered `?q=<name>`).
6. `Escape` at any point closes the palette and returns focus to the
   **Jump to…** button.

## 2 · Work the learner directory (search, views, sort, page)

Surface: `/admin/school/learners` (`SchoolLearnerDirectory`).

1. `Tab` to the view chips (`All learners` / `Needs baseline` /
   `Services`); `Enter` applies one — the chip state is `aria-pressed`,
   and the query lives in the URL (a saved view is a shareable link).
2. `Tab` to **Search learners**; typing narrows after a 300 ms pause with
   no `Enter` required (the explicit Search button still works). Result
   counts are announced via a polite live region; a stale response can
   never overwrite a newer one.
3. Column headers (`Name`, `Grade`) are buttons: `Enter` toggles sort,
   with the direction reflected in `aria-sort`.
4. `Tab` to the pager (`Previous` / `Next`) to move between pages —
   pagination is cursor-driven server-side; disabled buttons drop out of
   the interaction honestly.

## 3 · Save, apply, and share a view

Surface: learner directory or staff directory → **Saved views**.

1. `Tab` to the **Saved views** button (reachable from page top by `Tab`
   alone — pinned by test); `Enter` opens the dialog. Focus lands in the
   **View name** input.
2. `Shift+Tab` reaches the list of existing views: each row is an
   apply-button (name + a `Shared`/`Shared by <name>` text badge — never
   color alone) followed by a labelled delete button.
3. `Enter` on a view applies it (the directory replays the stored query
   through its URL validator) and closes the dialog, restoring focus.
4. To save: type a name, optionally `Space` on **Share with all
   administrators of this campus**, then `Enter` on **Save view**. The
   outcome is announced in the dialog's live region. Views persist
   server-side per administrator + campus — they survive logout/login.
5. `Escape` closes and returns focus to the trigger.

## 4 · Invite a teacher and follow the delivery truth

Surface: `/admin/school/staff` (`SchoolStaff`).

1. `Tab` to **Invite teacher**, `Enter` opens the modal (overlay-kit:
   trapped, `Escape` closes, focus restored).
2. Fill name/email with normal form tabbing; `Enter` submits.
3. The pending-invite card exposes the SEPARATED delivery states as
   labelled chips (saved / email queued / delivered / failed — icon +
   text, never color alone), with **Resend**, **Copy link** and
   **Revoke** as real buttons in the tab order.
4. The staff grid itself searches/pages exactly like journey 2 (300 ms
   type-ahead, announced counts, cursor pager).

## 5 · Bulk-import learners with a reviewable dry run

Surface: `/admin/school/import` (`LearnerImport`).

1. `Tab` to **Choose a CSV file** (labelled file input) or the labelled
   paste-CSV textarea.
2. `Enter` on **Validate** runs the dry run. The outcome is announced
   ("Validation complete: N valid rows, M errors, K warnings") and the
   review renders as tiles plus a real `<table>` of per-row issues
   (`scope="col"` headers; level chips carry text, not just color).
3. Import is only offered when the review passes (`0` errors); `Enter`
   on **Import N rows** starts the background job.
4. Progress is a real `role="progressbar"` with `aria-valuenow`, a
   visible "X of Y rows processed" line, and polite quarter-milestone
   announcements; completion/failure is announced with the final counts.
5. **Start over** returns to a clean form.

## 6 · Phone navigation (More sheet)

Surface: any admin console below 768 px.

1. The bottom tab bar carries the role's first four destinations; `Tab`
   to **More**, `Enter` opens the sheet (a real `role="dialog"` on the
   shared primitive: trapped, background inert, body scroll locked).
2. `Tab` cycles the remaining destinations; `Enter` navigates (the sheet
   closes itself on route change).
3. `Escape` closes the sheet and returns focus to **More**.

## 7 · Escape from anything

Every overlay in the estate — Modal, Drawer, both command palettes, the
More sheet, confirm dialogs, the saved-views dialog — closes on `Escape`
and restores focus to its trigger. The single deliberate exception is the
session-expiry guard (`AdminSessionGuard`), which is inescapable by
design: the session is gone, and the only actions are its own.

---

## Verification checklist (rerun on shell/overlay changes)

- [ ] `pnpm --filter @aivo/overlay-kit test` — trap/restore/inert/lock unit mechanics
- [ ] `cd e2e && npx playwright test tests/ui/admin-a11y-matrix.ui.spec.ts --project=ui-chromium`
- [ ] `cd e2e && npx playwright test tests/ui/admin-school-learners.ui.spec.ts --project=ui-chromium`
- [ ] Manual spot-walk of journeys 1–6 at 100 % and 200 % zoom
