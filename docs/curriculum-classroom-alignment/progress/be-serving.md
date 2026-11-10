# be-serving progress (contract §6 — SG08, SG11, SG12, SG13)

Branch: `devin/1794335004-sca-be-serving`

## Done

- SG08 (prompt): `services/ai-svc` `_build_curriculum_grounding_block` renders the
  instruction contract's lesson role (`bound` / `bridge` / `unbound`), target skill,
  prerequisite bridge, teacher constraints, source anchor and the source-required
  flag. School/teacher text is quoted, single-line, bounded data. Evidence:
  component (prompt rendering, `tests/test_curriculum_grounded_generation.py`).

## In progress

- SG08 (propagation): resolver → learning-svc contract → generator grounding key.

## Next

- SG13: semantic objective-alignment gate + wrong-concept negative test.
- SG11: migration 0395 pacing receipts, brain-svc receipts/replay, family-svc
  `application-status` route.
- SG12: tutor session open reports achieved rung / `degradedReason`.

## Not run (never claimed as passing)

- Real model output, real parser, browser, native, deployed.
