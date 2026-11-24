# Packet contents

| File or directory | Use |
|---|---|
| `docs/system-prompt.txt` | Canonical authoring instructions for a lesson model. The CLI appends the complete JSON Schema when constructing messages. |
| `docs/user-invocation.txt` | Serialization template for the approved instructional context. The paired example request files are ready to use. |
| `schema/lesson-v1.json` | Machine-readable response contract, with the option cardinality for each work surface and the bounds for tables and media references. |
| `docs/acceptance.md` | Educator and engineering acceptance checks before promoting an output for learners. |
| `examples/*.request.json` and `examples/*.lesson.json` | Paired reference requests and example responses. These are practice fixtures written for evaluation. |
| `python/aivo_lesson_protocol.py` | Python gateway response validator using the same schema. Run `python python/aivo_lesson_protocol.py --help` for its command-line entry point. |
| `GET_STARTED.md` | Generate a prompt, validate a reply, then try it on web and native. |
| `AIVO_SERVICE_ADOPTION.md` | The inspected AIVO services, the existing lesson-shell format, and how to add this studio format to the governed generation path. |
| `aivo-lesson.cjs` | Portable CLI in the stand-alone model kit. In the full source package it is at `model-tools/aivo-lesson.cjs`. |

The full React source download also contains the server compiler and generator, front-end sequence players, source for the CLI and tests. Production routing must resolve an approved assignment and its current supports before showing content.
