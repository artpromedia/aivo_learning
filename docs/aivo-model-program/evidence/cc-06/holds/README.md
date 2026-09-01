# CC-06 holds — files the orchestrator must land outside CC-06's area

## Resolved (review-fix pass 1 → landed by the orchestrator, commit `a1eb19f`)

`iep-governed-callers.test.ts.txt` was the P1 regression test for `services/iep/service.ts:generatePwn`
(tenant-less `generate()` call → deterministic PWN template). The orchestrator landed the fix
(`tenantId: actor.tenantId, learnerId, purpose: "iep_notice"`), stamped `purpose: "iep_draft"` in
`drafter.ts`, switched `snapshot.ts:iepModelConfig` to the governed family label, and moved the
test to `apps/web/src/server/__tests__/iep-governed-callers.test.ts`, where it now PASSES (1/1 in the
review-fix pass 2 run). The `.txt` copy stays here as the record of the detection.

## OPEN — P1 (outside CC-06's area): the self-hosted branch drops the system prompt

`self-hosted-system-prompt.test.py.txt` proves that `llm_gateway.generate_completion` forwards only
`{"prompt": user_prompt}` to the model-serving plane on the SELF-HOSTED route, so the composed
system prompt — governed learner context + tutor persona + language directive, which `brain_generate.py`
places first for hosted providers — never reaches a self-hosted deployment. That contradicts
"personalization comes from governed learner state at inference time" the moment a self-hosted
deployment is promoted. `services/ai-svc/src/ai_svc/services/llm_gateway.py` is outside CC-06's area,
so the fix is a HOLD for the orchestrator. **Until it lands, `route: "self-hosted"` must not be
promoted to learner traffic** (it is `BLOCKED_REAL_ENV` today anyway — no trained deployment exists).

Executed ONCE on the current tree (copied to `services/ai-svc/tests/hold_self_hosted_system_prompt_check.py`
— a name pytest does not auto-collect — run explicitly, then removed), 2026-09-01T22:11:36Z:

```
>       assert payload.get("messages", [None])[0] == {
E       AssertionError: self-hosted invoke payload drops the system prompt: {'prompt': 'what is a quarter?'}
E       assert None == {'content': 'LEARNER CONTEXT\n\nPERSONA', 'role': 'system'}
FAILED tests/hold_self_hosted_system_prompt_check.py::test_self_hosted_invoke_carries_the_composed_system_prompt
1 failed in 3.38s
```

That failure is the gap being detected. Steps for the orchestrator:

1. In `services/ai-svc/src/ai_svc/services/llm_gateway.py`, `generate_completion()`, self-hosted branch
   (`if should_try_self_hosted(model, tenant_id):`, ~line 274), replace
   `await try_self_hosted(model, {"prompt": user_prompt}, tenant_id=tenant_id)` with:

   ```python
           if should_try_self_hosted(model, tenant_id):
               # The composed system prompt (governed learner context + persona +
               # language directive) must reach a self-hosted deployment exactly as
               # it reaches a hosted provider. The runtime adapter accepts `messages`
               # and routes them to /v1/chat/completions (ml/runtime/adapter.py).
               self_hosted = await try_self_hosted(
                   model,
                   {
                       "messages": [
                           {"role": "system", "content": system_prompt},
                           {"role": "user", "content": user_prompt},
                       ]
                   },
                   tenant_id=tenant_id,
               )
   ```

   (`generate_chat_completion` already sends `{"messages": messages}` — its caller-supplied messages
   include the system message — so only the completion variant is affected.)
2. Copy the test body from `self-hosted-system-prompt.test.py.txt` into
   `services/ai-svc/tests/test_default_first_routing.py` (it reuses that file's `_clean` fixture and
   `_enable_default` helper verbatim — drop the duplicated copies) and run
   `cd services/ai-svc && python -m pytest -q tests/test_default_first_routing.py`.
3. Re-run `tests/test_brain_generate_route.py` (unchanged contract: the route still passes
   `system_prompt=` / `user_prompt=` to the gateway).

Inside CC-06's area the limitation is recorded where an engineer will see it: the module docstring of
`services/ai-svc/src/ai_svc/routes/brain_generate.py` ("KNOWN LIMITATION outside this module") and
`verification.md` §5.
