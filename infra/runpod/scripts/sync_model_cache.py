"""Thin CLI shim for the model-cache synchronizer (the ONLY cache writer).

  python3 infra/runpod/scripts/sync_model_cache.py sync \
      --snapshot models/huggingface/Qwen/Qwen3.5-9B-Base/<40-hex> \
      --cache-volume /models --expected-digest sha256:… --region us
  python3 infra/runpod/scripts/sync_model_cache.py verify \
      --cache-dir /models/<entry> --expected-digest sha256:…
"""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from aivo_runpod.cache_sync import main

if __name__ == "__main__":
    raise SystemExit(main())
