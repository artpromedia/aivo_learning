# Tutor-Readiness Specification

Integrates the existing Tutor Operations matrix (tutor-svc readiness API, TutorOpsRow) — this console adds model-plane columns; pause/kill controls stay in /platform/tutor-ops (deep link per row).

Columns: tutor (emoji + name + subject) · profile version · domain-tool readiness · dataset readiness (from 14-tutor coverage matrix) · AIVO EduCore scorecard state · specialist scorecard (only where a specialist exists) · current serving route · route mix stacked bar (self-hosted % / hosted fallback % / deterministic %) with text equivalent · invalid-action rate (em-dash when no traffic — "not a zero") · tool-failure rate · p95 latency · safety incidents · rollout stage · kill switch state.

Rules: readiness differs BY TUTOR — the same artifact renders production for Nova and blocked for Cadence. Aggregate banners state exact counts ("12 of 14 production-ready"); an "all 14" claim renders only when all 14 rows satisfy the exact state. A blocked tutor row tints red and names the blocking evidence (EVAL_NOT_RUN_CADENCE).

IEP Agent renders as a separate section, never a 15th row: stricter certification, certified-artifact pinning, human-review requirement, and no canary semantics.

States: loading skeleton rows (14), unavailable (matrix 503 → explicit unavailable, never all-clear), per-row degraded/disabled, stale.
