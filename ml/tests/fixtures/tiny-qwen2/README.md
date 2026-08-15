# tiny-qwen2 (repo-owned CI fixture)

A COMPLETE loadable causal LM in Qwen2 architecture at toy scale
(hidden 32, 2 layers, 2 heads, vocab 512, tied embeddings),
standing in for contract architecture family `qwen2_5_dense`
(twin of `ARCHITECTURE_FAMILIES` in educore-production.ts).

* Weights: RANDOM, `torch.manual_seed(20260815)`, saved as safetensors
  (contract weight format `safetensors`). Never trained; outputs are noise.
* Tokenizer: constructed GPT-2-style byte-level BPE, 512 entries,
  merges ordered by a sha256 stream keyed on seed 20260815; loads via
  `AutoTokenizer` / `PreTrainedTokenizerFast`, with an im_start/im_end
  chat template.
* Purpose: PR CI loads THIS instead of downloading any production
  candidate ("never download production candidates in PR CI").
* Regenerate: `python3 scripts/generate_tiny_fixture.py` from ml/
  (byte-identical; pinned by tests/fixtures/fixtures_manifest.json).
