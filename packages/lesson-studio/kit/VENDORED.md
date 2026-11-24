# Vendored: AIVO model lesson authoring kit

This directory is a verbatim copy of the stand-alone authoring kit
(`AIVO_Model_Lesson_Authoring_Kit.zip`, directory `aivo-model-authoring/`). It
is the canonical source of the `aivo.lesson.v1` contract for the services in
this repository:

- `schema/lesson-v1.json`: the response schema (JSON Schema Draft 7).
- `docs/system-prompt.txt`: the canonical authoring instructions.
- `docs/user-invocation.txt`: the user-message template.
- `examples/`: paired reference requests and responses. They are authored
  fixtures, not model output.
- `python/`: the gateway response validator.
- `aivo-lesson.cjs`: the portable CLI, kept as the reference implementation of
  message construction and validation.

Do not edit these files in place. To take a new kit version, replace the whole
directory and update the digests that the tests pin.

Not included: the two demo audio clips under `public/aivo-studios/`
(`rhythm-a.wav`, `rhythm-b.wav`). They are host assets for the reviewer
preview; `examples/rhythm-listen.host-assets.json` names them.

Not available when this copy was taken: the full React source bundle, which
contains the kit's own `generate.ts` (`createLessonGenerator`), its server
compiler (`compileLesson`), the sequence players and
`integrations/repository/MODEL_RUNTIME.md`.
