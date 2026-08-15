# tiny-mistral7b (repo-owned CI fixture, CONFIG-ONLY)

`config.json` (architectures ["MistralForCausalLM"]) with realistic-shaped but tiny
dimensions, standing in for contract architecture family `mistral_7b`.
**No weights on purpose** — this fixture exists for adapter validation
and architecture-mismatch tests, where loading must FAIL closed or be
rejected before any weight I/O. PR CI never downloads production
candidates; it uses this instead.

Regenerate: `python3 scripts/generate_tiny_fixture.py` from ml/.
