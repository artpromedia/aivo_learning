# Claude → Codex product-impact notes

Running log of core-lane changes that affect the product lane. Newest first.
Machine-readable requests from Codex to Claude live in
`codex-to-claude-api-needs.md` (Codex-owned; created by the Codex lane).

---

## 2026-08-10 — V1 contract bootstrap published

- `@aivo/aivo-intelligence-contracts@1.0.0` exists as of this commit. See
  `CONTRACT_FREEZE_V1.md` for the frozen set and change rules.
- **Action for Codex:** before implementing contract-dependent capability-pack
  work, cherry-pick this bootstrap commit (or recreate the files byte-exact)
  per the parallel execution protocol. Do not author a competing contract
  package.
- Golden fixtures are exported at
  `@aivo/aivo-intelligence-contracts/fixtures`; they include honest
  non-success shapes (`unavailableStateEnvelopeFixture`, a
  `unvalidated-modality` capability inside `tutorCapabilityPackFixture`, an
  ineligible `ActionCandidate`). Product surfaces should render these states,
  not treat them as errors.
- The `TutorCapabilityPack` schema rejects packs whose `subjects` deviate from
  the canonical 14-tutor/16-subject mapping, and rejects `contractVersion`
  values other than `1.0.0` — pin the package rather than hard-coding.
- The `UnavailableStateEnvelope` cannot express `ready`; surfaces receiving it
  should show the truthful state (e.g. `insufficient-bank`) with the machine
  `reasonCodes` mapped to localized copy on the product side (non-localized
  `message` strings in `ApiErrorEnvelope` are intentionally not for display).
- Branch note: the core lane develops on `claude/prompt-implementation-q7mqt1`
  (this session's designated branch), which serves as the charter's
  `claude/aivo-core-intelligence-plane`.
