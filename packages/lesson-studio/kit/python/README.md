# Python model-gateway adoption

The Python bridge uses the shared Draft 7 schema and canonical system text in the parent `model-kit` directory. It requires Python 3.10+ and `jsonschema>=4.20`. Keep `python/`, `schema/`, and `docs/system-prompt.txt` together when distributing the kit. If you vendor the Python module elsewhere, pass `kit_root` pointing to the directory containing the resources.

Use the gateway's existing authentication, provider client, and trusted context projection. The portable CLI builds the canonical messages. Its source in the full React package is `model-kit/generate.ts`. Pass that already-redacted message to the Python provider client. The Python bridge does not accept a raw profile, IEP, credentials, or a private rubric as input for creating a prompt.

```python
from aivo_lesson_protocol import load_system_prompt, load_schema, parse_lesson

system_text = load_system_prompt()
output_schema = load_schema()
# The caller invokes its provider with canonical system_text, an already-redacted
# user message, and output_schema where supported. Validate the raw JSON reply:
def accept_model_reply(reply_text: str) -> dict:
    return parse_lesson(reply_text)
```

`parse_lesson` bounds the raw UTF-8 response at 1 MiB by default, rejects duplicate object names even when escaped differently, and validates learner-facing content. If the driver has already decoded strict JSON, call `validate_lesson(decoded)`. Duplicate names discarded by that driver cannot be recovered. Both functions raise `LessonProtocolError` with schema paths and rule names, without echoing submitted text. Bound the provider stream before accumulating its full response.

A schema-valid response still needs host authorization, an asset allowlist, educational review and evaluation, and binding to a scored assignment. The compiler and trusted release decisions stay with the host. This module makes no provider calls.

From the package root:

```sh
python model-kit/python/aivo_lesson_protocol.py < model-kit/examples/hat-retell.lesson.json
python -m unittest discover -s model-kit/python -p 'test_*.py'
```

The CLI prints a validity result and step count. It never emits generated learner content or sends a message to a provider.

From the extracted stand-alone authoring kit, the corresponding commands are `python python/aivo_lesson_protocol.py < examples/hat-retell.lesson.json` and `python -m unittest discover -s python`.
