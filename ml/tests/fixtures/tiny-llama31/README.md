# tiny-llama31 (repo-owned CI fixture, CONFIG-ONLY)

`config.json` (architectures ["LlamaForCausalLM"]) with realistic-shaped but tiny
dimensions, standing in for contract architecture family `llama_3_1`.
**No weights on purpose** — this fixture exists for adapter validation
and architecture-mismatch tests, where loading must FAIL closed or be
rejected before any weight I/O. PR CI never downloads production
candidates; it uses this instead.

Regenerate: `python3 scripts/generate_tiny_fixture.py` from ml/.
