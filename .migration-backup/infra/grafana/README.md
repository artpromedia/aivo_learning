# AIVO Grafana dashboards

Three dashboards land in this directory:

| File                           | What it covers                                                                                                                                                                                                                          |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `baseline-ops.json`            | Baseline / AI pipeline — latency p50/p95/p99, fallback share, RA block rate, prompt-cache hit rate, LLM spend per tenant, top violation codes, IEP draft validation failures, PRE_SYMBOLIC count.                                        |
| `role-dashboards.json`         | BFF request rate by surface, therapist write rate, caregiver observation submissions, IEP draft lifecycle transitions, school-dashboard p95, active sessions by role.                                                                    |
| `model-plane-egress.json`      | CC-09/CC-10 model-plane egress & NetworkPolicy — gateway egress denials (application half), Hubble policy drops and forwarded world egress from plane/gateway pods (network half), NetworkPolicy presence, live conformance job results. Alerts: `infra/prometheus/model-plane-egress-alerts.yaml`; runbook: `docs/aivo-model-program/INFERENCE_SECURITY_RUNBOOK.md` §9. |
| `baseline-readiness-ops.json`  | ADR 0014 readiness + content-delivery domain — readiness evaluations/blocks by reason, requirement status heatmap, adult submission sync + canonical lag, item/lesson source-mode mix, fallback rates, clone park reasons, waivers, relationship outbox health. Alerts: `infra/prometheus/baseline-readiness-alerts.yaml`; runbook: `docs/runbooks/baseline-readiness-operations.md`. |
| `dual-model-routing.json`      | ADR 0024 dual-model tutoring routing — decisions by pool/mode/reason, default-pool share vs the 70–85 % band, escalations by cause, the 13-stage educational validation pipeline, latency by pool, reasoning-token counts, human review queue, fallbacks, gateway-derived pool readiness. Alerts: `infra/prometheus/dual-model-routing-alerts.yaml`; runbook: `docs/aivo-model-program/DUAL_MODEL_ROUTING_RUNBOOK.md`. |

## Import

```bash
# Via grafana-cli (per-instance)
grafana-cli admin import-dashboard infra/grafana/baseline-ops.json
grafana-cli admin import-dashboard infra/grafana/role-dashboards.json

# Via terraform-grafana (preferred for prod — pinned to a folder + version)
resource "grafana_dashboard" "baseline_ops" {
  config_json = file("${path.module}/../grafana/baseline-ops.json")
  folder      = grafana_folder.aivo.id
}
```

## Required Prometheus metrics

The dashboards depend on the following metric names. The
`packages/observability` module exposes helpers to record them; verify
each service emits them with the labels listed.

| Metric                                      | Source                  | Labels                                                     |
| ------------------------------------------- | ----------------------- | ---------------------------------------------------------- |
| `aivo_baseline_generated_total`             | assessment-svc          | `tenant_id`, `functioning_level`, `source`                 |
| `aivo_baseline_shipped_total`               | assessment-svc          | `tenant_id`, `source` (`ai` / `ai+fallback` / `fallback`)  |
| `aivo_baseline_fallback_total`              | assessment-svc          | `tenant_id`, `reason`                                      |
| `aivo_baseline_latency_seconds` (histogram) | assessment-svc          | `tenant_id`                                                |
| `aivo_responsible_ai_verdicts_total`        | assessment-svc / ai-svc | `action` (`allow`/`block`/`revise`/`escalate`), `severity` |
| `aivo_responsible_ai_violation_total`       | responsible-ai-svc      | `code`                                                     |
| `aivo_llm_completion_total`                 | ai-svc                  | `model`, `tenant_id`                                       |
| `aivo_llm_cache_hit_total`                  | ai-svc                  | `model`, `tenant_id`                                       |
| `aivo_llm_cost_cents_total`                 | ai-svc                  | `model`, `tenant_id`                                       |
| `aivo_tenant_llm_daily_cap_cents` (gauge)   | admin-svc               | `tenant_id`                                                |
| `aivo_iep_draft_attempt_total`              | ai-svc                  | `tenant_id`                                                |
| `aivo_iep_draft_validation_failure_total`   | ai-svc                  | `tenant_id`                                                |
| `aivo_iep_draft_transitions_total`          | web-v2 BFF              | `from`, `to`                                               |
| `aivo_bff_request_total`                    | web-v2 BFF              | `surface`, `method`, `status`                              |
| `aivo_bff_latency_seconds` (histogram)      | web-v2 BFF              | `surface`                                                  |
| `aivo_auth_session_active_total`            | identity-svc            | `role`                                                     |

### baseline-readiness-ops.json (ADR 0014 Phase 12)

| Metric                                            | Source         | Labels                          |
| ------------------------------------------------- | -------------- | ------------------------------- |
| `baseline_readiness_evaluations_total`            | assessment-svc | —                               |
| `baseline_readiness_blocked_total`                | assessment-svc | `reason`                        |
| `baseline_requirement_status_total`               | assessment-svc | `role`, `status`                |
| `requirement_expired_total`                       | assessment-svc | `role`                          |
| `assessment_submission_sync_total`                | assessment-svc | `role`, `status`                |
| `canonical_submission_lag_seconds` (histogram)    | assessment-svc | `role`                          |
| `policy_waiver_total`                             | assessment-svc | `source`, `role`                |
| `assessment_generation_total`                     | assessment-svc | `source_mode`, `model`          |
| `assessment_generation_failure_total`             | assessment-svc | `gate`                          |
| `assessment_generation_latency_seconds` (histogram) | assessment-svc | —                             |
| `lesson_generation_total`                         | learning-svc   | `source_mode`, `model`, `tutor` |
| `lesson_generation_failure_total`                 | learning-svc   | `gate`                          |
| `lesson_authored_fallback_total`                  | learning-svc   | `reason`                        |
| `lesson_generation_latency_seconds` (histogram)   | learning-svc   | —                               |
| `clone_waiting_required_inputs_total`             | brain-svc      | `reason`                        |
| `clone_readiness_recheck_duration_seconds` (histogram) | brain-svc | —                               |
| `relationship_event_outbox_total`                 | family-svc     | `kind`, `status`                |

### model-plane-egress.json (CC-09 / CC-10)

| Metric                                  | Source                         | Labels                                   |
| --------------------------------------- | ------------------------------ | ---------------------------------------- |
| `aivo_egress_denials_total`             | model-serving-svc — **HOLD: declared in observability.py METRIC_FAMILIES, NOT yet incremented or exported (no /metrics endpoint in the service)**; owner action in `docs/aivo-model-program/evidence/cc-10/verification-infra-egress.md` | closed vocabulary: `model_id`, `outcome`, … (no tenant/learner labels by contract) |
| `hubble_drop_total`                     | Cilium Hubble (`--hubble-metrics drop:sourceContext=pod;destinationContext=identity`) | `reason`, `source` (`<ns>/<pod>`), `destination` |
| `hubble_flows_processed_total`          | Cilium Hubble (`flow:sourceContext=pod;destinationContext=identity`) | `verdict`, `type`, `source`, `destination` (`reserved:world` = outside the cluster) |
| `kube_networkpolicy_created`, `kube_networkpolicy_spec_{ingress,egress}_rules` | kube-state-metrics (networkpolicies collector) | `namespace`, `networkpolicy` |
| `kube_deployment_created`, `kube_job_status_{succeeded,failed}` | kube-state-metrics | `namespace`, `deployment` / `job_name` |

The Hubble panels are empty on a CNI without per-drop metrics (k3s default
kube-router policy controller) — an empty panel is a documented gap, never a
green signal; the application-half and policy-presence panels work on any CNI.

When the metric isn't emitted yet, the panel renders empty rather than
breaking the dashboard — register the missing recorder in the relevant
service before relying on the alert. Today that is the case for
`aivo_egress_denials_total`: the two application-half panels are empty by
construction and `ModelServingHostedProviderEgressDenied` is an inert
contract (annotated `aivo_status: HOLD`); `ModelServingEgressDenialMetricAbsent`
is the rule that actually fires until model-serving-svc ships the exporter.

## Alert routing

`infra/prometheus/aivo-slo-alerts.yaml` references three severity
labels:

- `severity=page` → PagerDuty primary on-call (immediate ack)
- `severity=ops` → Slack `#aivo-ops` (working hours)
- `severity=triage` → Slack `#aivo-ai-safety` (next business day)

Wire the corresponding Alertmanager routes in your
`alertmanager.yaml` — example block:

```yaml
route:
  receiver: "ops-default"
  group_by: ["alertname", "tenant_id"]
  routes:
    - matchers: [severity="page"]
      receiver: "pagerduty-primary"
      continue: false
    - matchers: [severity="triage"]
      receiver: "slack-ai-safety"
      continue: false
```
