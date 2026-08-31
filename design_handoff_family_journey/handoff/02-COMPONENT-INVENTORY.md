# 02 · Component inventory — variants, states, recipes

Recipes use the Tailwind bindings from `apps/web/tailwind.config.ts`. Icons: inline Heroicons-style stroke SVGs (stroke-2, round caps). All interactive elements: `focus-visible:ring-2 ring-offset-2 ring-primary`.

## Identity & status primitives
1. **RoleBadge** — pill, glyph + label (⬤ ◆ ✦ ✚ ★ ▣). Variants per role (see token map). Recipe: `inline-flex items-center gap-1.5 rounded-pill px-2.5 py-0.5 text-xs font-extrabold border`. Never color-only; glyph is `aria-hidden`, label is the text.
2. **StatusChip** — the 10-state grammar (complete / in-progress / waiting / needs-decision / required / optional / blocked / failure / waived / expired). `rounded-lg px-2.5 py-0.5 text-xs font-extrabold border` + state tokens. Waived = dashed border, "—" prefix.
3. **RequirementChip** — Required: solid `toastNavy` bg, white text. Optional: white bg, dashed `slate.300`. Always adjacent to the plain-language definition on first use per screen.
4. **TaskSizeChip** — "Short task" / "Longer task"; `slate.100` bg. Never minutes, never countdowns.
5. **ConfidenceChip** — words only: "High confidence" / "Early signal" / "Needs more evidence" / "Check the wording" (maps `deriveConfidence`).

## Setup home (Station 1)
6. **StageStepper** — 7 stages; done = `success` filled ✓, current = primary filled + `#EDE9FE` halo, todo = outlined. One tab stop, arrow-key traversal, `nav[aria-label="Setup stages"]`.
7. **ProgressBar** — single source (readiness endpoint). `role="progressbar"` + valuenow/max, gradient `bg-gradient-primary` fill on `#EFECF8` track.
8. **ChecklistGroup / ChecklistRow** — group card with header (title + count chip + definition line); rows: 36px icon tile, title + badges, status line, ≤2 actions + overflow ⋯. Phone: full-row tap ≥44px, chevron.
9. **GateCard** — replaces every disabled Continue. 🔒 tile + "waiting on N required items" + named blockers (linked) + unlock rule + one secondary action. Never a bare disabled button (single allowed exception: Finalize with reason text beside it).
10. **PrivacyCard** — "Why AIVO asks for this," 3 commitments verbatim across screens.
11. **CoachNote** — cloud-coach avatar + short reassurance; `#F6F4FD` bg. One per screen max.
12. **SavedToast** — `toastNavy` bg, ✓ + "Saved. Pick up anytime…" `role="status"`.

## Add learner & assessment (Stations 1B, 2C)
13. **GradePicker** — segmented K–12 chips, ≥44px, `radiogroup`; selected = primary fill + halo. Helper: goal vs start explanation.
14. **ChoiceCards** (IEP yes/no/not-sure; retention) — radio cards, selected = 2px primary border + `#F5F3FF`.
15. **PrefChips / RecencyChips / DisciplineChips** — toggle chips, selected = wash bg + 1.5px accent border + ✓ prefix.
16. **SectionNav** — assessment left rail; done/current/todo rows + one progressbar; re-entry lands on first unanswered.
17. **QuestionCard** — eyebrow (section · n of m), H1 question (Fredoka 24/20), ReadAloudToggle (`aria-pressed`), example expander, options `radiogroup`, footer Back/Next. Autosave ≤800ms debounce → "Saved" `role="status"`.
18. **NotObservedOption** — dashed `#C9BFEA` border, `#FBFAFE` bg, two-line (label + meaning). Same target size as real options; selecting skips recency.
19. **ReviewAccordionRow** — per section: ✓/◈ + counts ("6 answered · 1 not observed"); unanswered rows amber with Finish action.
20. **AttestationCheck** — checkbox card with observed-only + placement-boundary copy; submit disabled until checked (reason visible).
21. **ReceiptCard** — receipt id, timestamp, counts; canonical-copy statement. Used for parent (PA-), contributor (TA-), finalize.
22. **SyncBanner** — amber `role="status"`: answers safe on device, auto-retry + Retry now. Never blocks reading.

## Care team (Stations 2D–E)
23. **ContributorCard** — 4px role accent left border; RoleBadge + RequirementChip, name/email, access-boundary line, state chip + date, "why it helps," actions (Invite / Remind / Resend / Make required / Remove requirement / ⋯: Replace · Revoke · Remove). Destructive = confirm with consequence copy.
24. **InviteDrawer** — name, email, role/discipline chips, RequiredSwitch (`role="switch"` + definition), due date (optional), SeatMeter ("3 of 5 used · this uses 1"), visibility note, Send. Focus-trapped; Esc keeps draft.
25. **InviteStateChip** — 15 states (see 03-API-MAPPING for status/overlay source). Every failure names recovery inline.
26. **InviteLanding** — dark hero (`surface-dark` + glow) with RoleBadge, inviter, learner first name; see/never-see twin cards (`success` wash vs `slate.50`); CTA pair; decline link reachable before CTA.
27. **InstrumentIntro** — role chip + inviter, expectation bullets (saves-as-you-go, supports-not-placement, completion-visibility), Begin.

## Records (Station 3)
28. **UploadDoor** — 3 primary doors (PDF/photo/paste) + 2 dashed defer doors (later / don't have). Selected door = 2px primary border + purple shadow.
29. **PipelineStateCard** — 12 states; stage-named progress ("reading accommodations 2 of 5"), `role="status"`; failures `role="alert"` with recovery focus-first.
30. **DocViewer** — labeled region, zoom ±, extracted text exposed to AT; claim-anchored highlight `#F3E8FF` + 2px `#A78BFA` outline.
31. **ClaimCard** — CategoryChip (7 categories), ConfidenceChip, source link (page + section, bidirectional), claim text, "Why AIVO found this," Accept (success) / Edit wording / Reject. Decided → one-line collapsed + Undo. Edit sheet pins original above editable field; marks "edited by {name}".
32. **BulkReviewCard** — only high-confidence accommodations; itemized list, individually undoable.
33. **FinalizeReceipt** — accepted/rejected/edited counts, reviewer + timestamp, RetentionRadio, "Imported support record" badge, not-a-legal-IEP statement, single CTA.

Composition rule: pages assemble from these ~33 pieces only; new UI = new inventory entry + token-map rows, or it doesn't ship.
