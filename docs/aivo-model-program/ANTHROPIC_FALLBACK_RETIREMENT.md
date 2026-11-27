---
status: current
owner: model-program
last_verified: 2026-11-27
---

# Anthropic Fallback Retirement Plan (WS3)

## 1. Policy Summary

The Anthropic fallback in `services/ai-svc` is a **temporary, operator-controlled tutoring bridge** while AIVO's owned open-weight pools (`aivo-tutor`, `aivo-reasoner`, and acquired `omniedu-*` challengers) complete serving qualification.

Hard structural invariants enforced in code (`services/ai-svc/src/ai_svc/services/anthropic_fallback.py` and `services/ai-svc/src/ai_svc/services/llm_gateway.py`):

1. **Explicit tenant allow-list required (`AIVO_ANTHROPIC_FALLBACK_TENANTS`):**
   - An unset or empty `AIVO_ANTHROPIC_FALLBACK_TENANTS` means **NO tenant is eligible** (`AnthropicFallbackConfig.allows()` returns `False`).
   - Wildcards are never supported.
   - **Boot-time release blocker guard (PR1 / B1):** `assert_anthropic_fallback_boot_viable()` refuses to boot `ai-svc` whenever `AIVO_ANTHROPIC_FALLBACK_ENABLED=true`, `AIVO_ANTHROPIC_FALLBACK_TENANTS` is empty, and `activeTrafficBindings == 0` (no owned model binding exists). Before deploying `release/completeness`, operators **must** either inject explicit pilot/demo tenant IDs via the cluster secret store into `AIVO_ANTHROPIC_FALLBACK_TENANTS`, OR activate an owned model traffic binding and set `AIVO_ANTHROPIC_FALLBACK_ENABLED=false`.
2. **Per-tenant cutover (`AIVO_ANTHROPIC_FALLBACK_CUTOVER_TENANTS`):**
   - Any tenant listed in `AIVO_ANTHROPIC_FALLBACK_CUTOVER_TENANTS` is **immediately excluded** from Anthropic fallback even if it still appears in `AIVO_ANTHROPIC_FALLBACK_TENANTS`.
   - Allows safe, atomic, reversible per-tenant retirement as each tenant moves onto an owned canary role.
3. **Lesson generation is ALWAYS excluded:**
   - `EXCLUDED_FALLBACK_PURPOSES` (`lesson_generation`, `lesson_script`, `lesson_studio`, `lesson_studio_v1`, `content_generation`, `generated_lesson`, `lesson_shell`) and matching prompt-version families are **unconditionally blocked** from Anthropic fallback regardless of tenant allow-list or operator flags.
   - Lesson generation chains (`AIVO_LESSON_GENERATION_MODEL_CHAIN`) may contain only owned roles from `ml/model-registry/owned-role-split.json` (enforced at boot by `main.assert_lesson_generation_chain_self_hosted` and verified in CI).
4. **Mandatory learner consent on every remaining hosted call:**
   - Any non-synthetic request without `routing.learner_ref` is refused (`third_party_ai_learner_ref_missing`).
   - `hosted_allowed=True` cannot bypass `has_third_party_ai_permission` unless `routing.caller_service` is explicitly allow-listed in `AIVO_HOSTED_BYPASS_SERVICE_IDENTITIES` (default empty), with a structured audit event emitted on every authorized bypass.
5. **No wasted 5 s latency on ceiling-capped models:**
   - `serving_ceiling_preflight.chain_refused_by_ceiling` short-circuits real-learner requests before `asyncio.timeout(config.owned_timeout)` whenever every target owned model is capped at `synthetic` / `shadow`.

---

## 2. Phased Retirement Ladder

### Phase 0 — Current Posture (Shadow Only / Pre-Canary)
- `AIVO_ANTHROPIC_FALLBACK_ENABLED` remains operator-controlled in Helm values (do not flip production flags without operator approval).
- Only explicitly named pilot/demo tenants may be placed in `AIVO_ANTHROPIC_FALLBACK_TENANTS`.
- All lesson-generation requests stay 100% owned (Anthropic fallback excluded).

### Phase 1 — First Owned Tutoring Role Reaches Canary (`aivo-tutor` or `omniedu-9b-routine-tutor`)
- Prerequisites: `docs/aivo-model-program/OWNER_EVAL_CHECKLIST.md` complete; canary binding registered in `model-serving-svc`; signed ceiling lifted for canary `real_learner` traffic.
- Select canary cohort tenants (`AIVO_DUAL_MODEL_PILOT_TENANTS`).
- Add each canary cohort tenant to `AIVO_ANTHROPIC_FALLBACK_CUTOVER_TENANTS` so that:
  - Its tutoring turns route exclusively to the owned canary pool.
  - Any owned outage surfaces honestly (or takes deterministic fallback) instead of silently regressing to Anthropic.
- **Rollback lever:** removing a single tenant ID from `AIVO_ANTHROPIC_FALLBACK_CUTOVER_TENANTS` restores the temporary bridge for that tenant only without touching other cutover tenants.

### Phase 2 — Progressive Tenant Cutover (10% → 25% → 50% → 100%)
- Expand `AIVO_ANTHROPIC_FALLBACK_CUTOVER_TENANTS` wave by wave after each cohort satisfies SLOs (fallback rate below `AIVO_CANARY_MAX_FALLBACK_RATE`, zero safety/PII regressions, latency within target budget).
- In parallel, shrink `AIVO_ANTHROPIC_FALLBACK_TENANTS` as tenants complete soak windows.

### Phase 3 — Global Retirement
- Once every active tenant is cut over and 14-day soak completes with zero rollbacks:
  1. Empty `AIVO_ANTHROPIC_FALLBACK_TENANTS` and `AIVO_ANTHROPIC_FALLBACK_CUTOVER_TENANTS`.
  2. Set `AIVO_ANTHROPIC_FALLBACK_ENABLED: "false"` in `values-staging-ai-svc.yaml`, verify staging soak, then flip in `values-production-ai-svc.yaml`.
  3. Remove `ANTHROPIC_API_KEY` from runtime pod secrets (keep only in isolated offline eval CI if still used for agent-eval comparison).

---

## 3. Verification Commands

```bash
PYTHONPATH=services/ai-svc/src /home/antigravity/.venv-ai-svc/bin/pytest \
  services/ai-svc/tests/test_anthropic_fallback.py \
  services/ai-svc/tests/test_ws3_model_serving_path.py -v
```
