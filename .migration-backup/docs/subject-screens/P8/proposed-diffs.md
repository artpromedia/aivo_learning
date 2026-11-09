# P8 proposed integration diffs

The authoritative server-scoring proposal, result-vocabulary/retained-work
changes, safety-screening gap and consent-delivery requirements are now in
[backend-notes.md](backend-notes.md). Server and pedagogy sources remain
unmodified. No generation-prompt/model change is authorized.

## Native host binding — implemented within the approved small region

TutorStage's DomainTaskPanel call now passes three existing values:

```tsx
register={resolution.ageBand ?? registerFallbackForContentBand("k5")}
presentationMode={shellPresentation.mode}
reducedMotion={Boolean(session.renderProfile?.reducedMotion)}
```

shellPresentation.mode is the existing active-step latch. Missing age uses
the existing g35 content fallback; missing profile motion defaults false, with
OS reduced motion checked independently for haptics. Runtime host tests cover
normal/unknown register, latched mode, motion true/false and non-domain tasks.

RenderProfile currently has no lowStimulation field. The panel/context supports
that explicit prop, but mapping a new sensory preference or storage contract
would exceed this three-line region and remains a host/profile owner proposal.
Do not infer a preference from unrelated density, diagnosis or contrast flags.
The bespoke pre-symbolic route is not redesigned by this binding.

## Other proposals

### Fixture and import compatibility — implemented in owned code

The legacy DOMAIN_TASK_GALLERY_FIXTURES and DOMAIN_TASK_SCHEMAS retain their
26 original entries. WHOLE_LEARNER_GALLERY_FIXTURES is exported separately;
the web gallery merges both fixture arrays explicitly. ALL_DOMAIN_TASK_SCHEMAS
registers all 49 schema families in the task union and DomainTaskSchema type.

The resize failure was an import-time WHOLE_LEARNER_SCHEMAS.map dereference
under the existing test's partial lesson-shell mock, not missing profile data.
Native P8 dispatch now resolves its renderer only when a domain task is rendered;
ordinary TutorStage imports do not build the P8 registry eagerly. The approved
three-line host wiring stays. Neither existing mobile test file is modified.

The existing Sequencer kit test also needs an owner decision: its two-tap
expectation conflicts with the established initiallySelected=true default.
Prefer explicitly selecting the intended initiallySelected mode in the test
or agreeing a kit-wide default change; do not change this shared default
silently for P8. Base reproduction is in ~/p8/checks/base-mobile-components.log.

None for runtime dependencies. See dependency-proposals.md and skill-gaps.md.
No platform-exception row is needed: beat/pitch buttons and expressive art grids
retain the same capability; neither platform promises freehand ink or playback.
