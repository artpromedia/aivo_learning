# Model card: tiny-qwen2 test fixture

**This is not a model.** It is an AIVO repo-owned test fixture: a
Qwen2-architecture skeleton with randomly initialized weights
(seed 20260815) and a constructed 512-token byte-level tokenizer.

| Field | Value |
| --- | --- |
| Architecture family (contract) | `qwen2_5_dense` |
| Model type (contract) | `dense_causal_lm` |
| Weight format (contract) | `safetensors` |
| GPU profile it serves | `cpu-proof` |
| Trained on | nothing |
| Intended use | CI plumbing tests only |
| License | Apache-2.0 (see LICENSE.txt) |

Honest capability statement: forward passes and greedy decoding run on
CPU and are deterministic for fixed bytes, but every output token is
noise. No evaluation applies; no verdict other than "loads" is claimed.
