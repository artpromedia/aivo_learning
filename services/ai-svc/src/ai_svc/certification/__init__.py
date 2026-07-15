"""Live-agent certification — scorecard schema v2 + boot verification.

This package is intentionally stdlib-only (no pydantic / litellm / fastapi)
so it can be imported by:

  - the live eval suite (services/ai-svc/tests/agent_quality_eval/) to BUILD
    the sealed scorecard,
  - the CI evidence uploader (scripts/ci/upload_agent_evidence.py) to SEAL it,
  - the corpus-hash CLI (tests/agent_quality_eval/corpus.py) spawned by the
    zero-dep Node verifier (scripts/ci/verify-agent-scorecard.mjs), and
  - ai-svc boot (ai_svc/main.py -> certification.verify) to REFUSE to start
    when agentic mode is enabled without a valid certification.

See docs/quality/agent-certification.md for the end-to-end flow.
"""
