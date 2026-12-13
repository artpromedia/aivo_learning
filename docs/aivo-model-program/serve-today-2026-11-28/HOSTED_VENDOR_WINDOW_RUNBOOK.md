# Hosted-vendor window: deploy, check, alert, roll back (DV-1, E2E-01)

Production allows hosted vendors (the Anthropic test bridge, the legacy Anthropic
fallback under D1, OpenAI speech and Whisper) only until
`AIVO_HOSTED_VENDORS_PRODUCTION_UNTIL` in
`infra/helm/aivo-service/values-production-ai-svc.yaml`. The date is an
inclusive UTC day, at most `MAX_WINDOW_DAYS` (14) ahead.

What happens after the date if nobody acts:

| Surface | Running pod | Pod that restarts |
| --- | --- | --- |
| Test bridge text | No egress. Callers get the owned-plane `self_hosted_unavailable` 503. | ai-svc refuses to boot while `AIVO_TEST_BRIDGE_ENABLED=true`. |
| Legacy Anthropic fallback (D1 commit) | Config is inert. Same 503. | Boots. The fallback stays inert. |
| Speech Buddy, typed turn | Answers as text. `buddyAudioBase64` is empty and `audioUnavailableReason` is set. | ai-svc refuses to boot while `SPEECH_BUDDY_TTS_PROVIDER=openai`. |
| Speech Buddy, spoken turn | Typed 503 `speech_transcription_unavailable` with `textInput: true`. | Same as above. |
| Lessons (`llm_test_bridge`) | Serving a stored reserve lesson needs no model call, so stored lessons keep serving. With `AIVO_TEST_BRIDGE_AUTHORED_FALLBACK=true` (production today), bridge tenants get a stored lesson after the fresh call fails or passes its 8 s deadline, then `authored_fallback` with `fallbackReason=ai_unreachable` once the store is empty. With the flag `false`, they get a stored lesson first, then the typed "preparing" state. Tenants outside the bridge get authored lessons. No new lessons are stored until the window reopens. | No date logic in learning-svc. |

CI gates this: `node scripts/ci/check-hosted-vendor-window.mjs` fails 3 days
before the date while hosted settings remain. `hosted-vendor-window-reminder.yml`
opens an issue 5 days before.

## 1. Choose: roll back or extend

Owner decision (2026-11-29): if self-hosted models are not ready for learner
serving by the current deadline, extend hosted testing rather than cut over
prematurely. An extension is not automatic: choose an end date and release a
new reviewed commit before expiry, respecting the 14-day limit and existing
consent and serving gates.

Owner decision (2026-12-02): extend. The last day moved from 2026-12-05 to
2026-12-16, the latest date the 14-day limit allowed on the day of the change.
The reminder workflow reports the window again from 2026-12-11 and the CI gate
fails again from 2026-12-13, unless the settings are rolled back first.
Production serves the new date only after the commit is deployed (section 2);
until then the running pods still stop hosted egress after 2026-12-05.

Owner decision (2026-12-03): roll over. Until the owned models are qualified
for learner serving, every expiry is met with an extension (DV-1b), released
and deployed before the last day passes. Lessons stay generated for every
tenant, pilot sign-ups included, under the same guardian consent; they are not
reverted to `authored_only` when the date comes. The next extension is due
before the end of 2026-12-16 UTC: merge it once the reminder issue opens
(2026-12-11) and before the CI gate fails (2026-12-13), with a last day of at
most 14 days after its production deploy day. Repeat for each window until the
owned models serve.

Rollover (2026-12-13, under the 2026-12-03 decision): the last day moved from
2026-12-16 to 2026-12-27, the latest date the 14-day limit allows on the day
of the change. The reminder issue opens again from 2026-12-22 and the CI gate
fails again from 2026-12-24. The next extension is due before the end of
2026-12-27 UTC. Production keeps stopping hosted egress after 2026-12-16
until this commit is deployed.

- **Roll back (DV-1a):** remove the time-boxed keys from
  `values-production-ai-svc.yaml`, set `AIVO_LESSON_SCRIPT_MODE: "authored_only"`
  and remove the bridge lines from `values-production-learning-svc.yaml`. Under
  D1, also set `AIVO_ANTHROPIC_FALLBACK_ENABLED: "false"`, because without a
  window the fallback is inert in production. Since 2026-12-03 this is not the
  answer to the date. Use it only for an incident that requires hosted calls to
  stop, and get the owner's decision on the learning-svc step at that time,
  because `authored_only` conflicts with the direction that lessons are always
  generated.
- **Extend (DV-1b):** move `AIVO_HOSTED_VENDORS_PRODUCTION_UNTIL` forward by
  at most 14 days from the deploy day. Update the revert-date comment next to it.

Before merging either one, run these locally:

```bash
node scripts/ci/check-hosted-vendor-window.mjs
node scripts/ci/check-learning-svc-lesson-mode.mjs
cd services/ai-svc && .venv/bin/python -m pytest -q tests/test_hosted_vendor_deadline.py tests/test_anthropic_fallback.py
```

## 2. Deploy the exact SHA

Only the release lead (Antigravity) does this.

1. Take the merge commit SHA from `main`. It must already be staging-certified.
2. Run `deploy-production.yml` with `git_sha=<that SHA>`. Do not deploy a branch
   name or `latest`.
3. Confirm every ai-svc and learning-svc pod runs that SHA:

```bash
kubectl -n aivo-prod get deploy ai-svc learning-svc \
  -o jsonpath='{range .items[*]}{.metadata.name}{"\t"}{.spec.template.spec.containers[0].image}{"\n"}{end}'
```

## 3. Post-deploy checks (within 15 minutes)

Use a fictional review tenant and learner only. Get credentials from the secret
store (`AIVO_REVIEW_PASSWORD`, `AIVO_REVIEW_PIN`). Never paste them into tickets.

1. **ai-svc readiness.** No pod is in CrashLoopBackOff, and each returns 200:

   ```bash
   kubectl -n aivo-prod rollout status deploy/ai-svc --timeout=5m
   # service port from infra/helm/aivo-service/values.yaml (3000 unless overridden)
   kubectl -n aivo-prod port-forward svc/ai-svc 18080:3000 &
   curl -fsS localhost:18080/health
   curl -fsS localhost:18080/health/llm
   ```

2. **One consented tutoring call.** As the review learner, with guardian
   `third_party_ai` consent on file, send one tutor message from the web app.
   - Inside the window: a reply arrives. The routing receipt says `served_by`
     `test_bridge` or `anthropic_fallback` (or owned).
   - Rolled back, or after the date: the typed "tutor unavailable" state, not a
     spinner or a raw error.
3. **One lesson open.** `POST /api/learning/lesson-shell/prepare` through the
   web app. It returns `status: "ready"`. The session row's `contentSource` is
   `generated`, `authored`, or `authored_fallback` with a `fallbackReason`.
4. **One Speech Buddy call.** Start a session and send one typed turn.
   - Inside the window: `buddyAudioBase64` is non-empty.
   - Rolled back: `audioUnavailableReason` is set and `buddyText` is present.

Record the SHA, the time, and the four results in the release receipt.

## 4. Alert thresholds (first 24 hours)

| Signal | Source | Page when |
| --- | --- | --- |
| ai-svc boot failure | `AiSvcBootFailure` (`kube_pod_container_status_waiting_reason{container=~"ai-svc.*",reason="CrashLoopBackOff"}`) | any pod for 2 minutes |
| ai-svc 5xx share | `sum(rate(http_requests_total{status=~"5..",service="ai-svc"}[5m])) / sum(rate(http_requests_total{service="ai-svc"}[5m]))` | above 1% for 5 minutes (the existing production rule). Above 5% means roll back. |
| learning-svc lesson refusals | `sum(rate(lesson_serving_refusal_total[5m]))` | above 0 for 5 minutes while the mode is not `llm_required` |
| Lesson authored-fallback share | `sum(rate(lesson_authored_fallback_total[15m]))` by `reason` | `ai_unreachable` above 20% of lesson opens for 15 minutes inside the window (the bridge is failing) |
| Hosted-egress refusals | ai-svc logs `owned_tts_refused`, `speech_buddy.tts_unavailable`, `speech_buddy.stt_unavailable` with `reason=owned_media_unavailable`. There is no metric yet. | inside the window: any. After rollback: expected, so watch the volume only. |
| Test bridge refusals and errors | `TestBridgeRefusalSpike`, `TestBridgeErrorRateHigh` | the existing thresholds (0.1/s and 0.2/s per tenant) |

## 5. Roll back

If a check in section 3 fails, or any page in section 4 fires and does not clear
in 15 minutes:

1. Run `deploy-production.yml` again with the previous certified SHA. This is in
   the last release receipt.
2. If the problem is the hosted window itself (for example, a boot refusal after
   the date), deploy a DV-1b extension commit instead, with a last day at most
   14 days after the deploy day. Extending past 14 days is not allowed. The
   runtime refuses it. Deploy the DV-1a rollback commit only when hosted calls
   must stop (section 1).
3. Repeat section 3 against the SHA you deployed.
4. Do not hot-edit ConfigMaps or Vault to re-open hosted egress. The date check
   reads the deployed values. An out-of-band change is not a release.
