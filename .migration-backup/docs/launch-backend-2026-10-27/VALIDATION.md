# Executed validation and limits

Execution date: 27 October 2026 UTC. Backend parent: `a0b6361965466a6e4d14117b26610d99b3e52990`. These results describe the implementation patch built on that parent; rerun on the combined candidate after review/rebase. No signed release evidence or model registry entry was generated.

Runtime here: Node 24.22.1, Python 3.12.14, isolated PostgreSQL 18.3. Repeat in the repository's supported CI runtime. Source was materialized through the GitHub connector into a sparse workspace; installed/generated dependencies are excluded from the commit.

## Passing checks

| Check | Actual result | Scope |
| --- | --- | --- |
| AI selected regression suite | **672 passed, 2 skipped** | 23 files listed below; owned routing, safety failure, generated lessons, prompt context, answer withholding, readability, media/cache authorization, redaction |
| Real PostgreSQL/HTTP selected suite | **39 passed, 0 skipped** | Full migration chain; create/replay/conflict/rollback, non-owner tenant RLS, deactivated actor, final-seat race, support input persistence, no implicit consent, PIN/Clerk separation, org provisioning, billing linked rows and ambiguous scope |
| Authorization/event-boundary suite | **29 passed, 0 skipped** | Existing impersonation tests plus hard expiry/production hold, subscription role and enforced step-up negatives, injected JetStream PubAck/error/identity tests |
| TypeScript | Passed | `@aivo/db`, `@aivo/security`, identity-svc and billing-svc; targeted durable-event module and provisioning script |
| Down migration registry | Passed | All **370** migration entries had down files |
| Migration 0352 down/reapply | Passed | Tables removed/recreated on the disposable migrated database; no customer storage |
| Python lint/format | Passed | Ruff 0.15.8 on all 18 changed Python files |
| Diff whitespace check | Passed | `git diff --check` |

The two AI skips are the existing live-infra cases in `test_baseline_discovery_self_hosted.py`. They are not live-model pass evidence. Test doubles stand in for provider cancellation, safety services and model outputs. No Stripe/Apple/Google account was mutated. The JetStream unit test uses an injected connection, not a running broker.

AI command (from services/ai-svc, with its requirements and dev requirements installed):

```sh
PYTHONPATH=src python -m pytest -q --override-ini addopts='' \
  tests/test_launch_runtime_policy.py tests/test_answer_withholding.py \
  tests/test_bx03_self_hosted_lesson_chain.py tests/test_tutor_chat_answer_withholding.py \
  tests/test_homework_answer_withholding.py tests/test_homework_chat_context.py \
  tests/test_chat_safety_gate.py \
  tests/test_tutor_chat_multiturn.py tests/test_dual_model_gateway.py \
  tests/test_self_hosted_terminal_refusal.py tests/test_baseline_discovery_self_hosted.py \
  tests/test_term_syllabus_self_hosted.py tests/test_media_gateway.py \
  tests/test_llm_key_guard.py tests/test_tenant_media_authorization.py \
  tests/test_media_cache_scoping.py tests/test_log_redaction.py \
  tests/test_readability_fk.py tests/test_prompt_builder.py \
  tests/test_baseline_presentation.py tests/test_generate_homework_auth.py \
  tests/test_generate_request_schemas.py tests/test_prompt_builder_interests.py
```

PostgreSQL suite files: identity-svc `launch-identity-operations`, `learner-provisioning`, `learner-pin`, `curriculum-override`, `clerk-lifecycle`; billing-svc `launch-subscription-recovery` (all `.test.ts`). Run via each service's tsx against **disposable** PostgreSQL after the normal complete migration chain. Set `AIVO_REQUIRE_DB_CERTIFICATION=1` for the new DB tests so an absent URL cannot silently skip them. Database RLS-role tests require role-management permission in that disposable database.

Boundary suite files: identity-svc `impersonation` and `launch-impersonation-boundary`; learning-svc `launch-durable-events`; billing-svc `launch-recovery-authorization`. Run with the workspace tsx test runner.

## Wider attempt and unverified checks

A wider earlier PostgreSQL run included `affiliation.test.ts` and `bx10-affiliation-zip.test.ts`: **60 passed, 13 failed, 0 skipped**. The failures involved empty NCES ZIP candidates and the initially absent alias JSON. The compressed `packages/db/data/nces/nces-directory.json.gz` could not be retrieved: GitHub fetch/file/blob tools reject its non-UTF-8 content. The text alias/crosswalk files were subsequently materialized unchanged. This wider lane has **not** been certified; rerun it in a complete checkout with the original binary fixture. No substitute dataset was manufactured and no assertions were relaxed to hide these failures.

Full learning-svc compilation was not established in this sparse workspace because workspace packages such as lesson-shell were missing build outputs. The changed durable-event source/script were separately typechecked. Web/platform-admin BFF full builds, full monorepo CI, OpenAPI coverage, full AI suite, deployed services, real provider sandboxes, broker crash/replay, effective-access recovery across every consumer, mobile devices and browser journeys remain unverified.

There are deprecation warnings in the selected Python run. No Python model qualification suite digest was regenerated on this different runtime. Existing model ceilings, human approvals and source-rights controls remain authoritative.

PR #291's earlier 123-test result belongs to that separate dashboard patch; it was not added to this patch's totals or represented as a rerun here.
