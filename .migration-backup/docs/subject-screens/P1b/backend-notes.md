# P1b backend notes

- The client continues to submit `{ schema, value }`; no answer shape changed.
- Scoring, correctness, dimension evidence, and receipts remain server-owned.
  The presentation variant is not an answer/scoring signal.
- No generation prompt, model configuration, scoring registry or runtime
  dependency was changed intentionally.
- Current domain schemas and task-support validators remain the source of
  payload truth. Synthetic fixtures are checked with those validators.
- `AUDIO_FIRST_SCHEMAS` is a presentation allowlist, not a claim that audio is
  authored or available. The control only renders when `readAloud` exists.
- LING-R is excluded from audio-first to avoid reading content that is
  explicitly a reading task aloud by default.
- NOVA-WP/LANG-SENT/LANG-TENSE continue to use task-support@v1 payload,
  response and server scoring contracts. No new `value` keys were added.
