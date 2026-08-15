# GPU-Capacity Specification

Three separate planes — training, evaluation, inference — never merged into one utilization number.

Training metrics: available pools (name, GPU type/count) · queued campaigns · GPU hours MTD · utilization · idle time · checkpoint storage % · estimated vs actual cost · failed-job cost (named to its campaign) · tokens processed · tokens/sec.

Inference metrics: replicas · GPU memory · KV-cache utilization · queue depth p95 · time to first token · inter-token latency · tokens/sec · concurrent requests · autoscaling state · fallback rate · cost per 1,000 tokens (self-hosted vs hosted, side by side) · cost by tutor · cost by tenant · capacity risk.

Conservative warning states (chips + banner list, warn/danger tone): capacity constrained · no failover capacity · GPU unavailable · storage nearing limit · autoscaling blocked · model cannot fit · cost guard exceeded. A warning renders even while all SLOs are green (e.g. zero failover replicas on a healthy pool).

Honesty rules: estimates carry their basis ("measured from suite history", n runs) or are absent; a telemetry read failure renders Unavailable + retry, never zero; cost by tenant is aggregate-only at platform scope (no learner-level data).
