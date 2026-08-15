"""AIVO EduCore vLLM runtime (EduCore production program, Phase 12).

The GPU serving process behind the model-serving-svc gateway. It replaces
the CPU pipeline-proof runtime (ml/src/aivo_ml/runtime.py) as the process,
not the contract: the same verified-bundle discipline (every file hash
checked before anything serves) and the same attribution stamp on every
response.

Layout:
- verify.py  — offline bundle fetch + digest verification (the init
  container; also usable standalone for offline re-verification).
- server.py  — the serving app. vLLM is imported lazily so the contract
  tests (attribution, ready-gate, drain) run on CPU with a fake engine;
  the real engine path requires a CUDA host and the vllm wheel — that
  execution evidence comes from the gpu-runtime-qualification workflow,
  never from PR CI.

HONESTY: nothing in this package has served production traffic. Applying
infra/k8s/inference/ requires externals recorded in
docs/aivo-educore-production/GAP_LEDGER.md (EP-X5, EP-X9).
"""

__all__ = ["__version__"]
__version__ = "0.1.0"
