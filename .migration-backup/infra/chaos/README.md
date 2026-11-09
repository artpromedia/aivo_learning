# Chaos experiments (P3 resilience)

Chaos Mesh experiments that continuously prove three resilience properties of the
AIVO platform. **Staging only** — every manifest targets the `aivo-staging`
namespace on purpose. Do **not** apply against `aivo-prod`.

| Experiment | Property proven | Ties to |
|---|---|---|
| `podchaos-pod-kill.yaml` | **High availability** — killing a pod is absorbed by the surviving replica; the Rollout/Deployment reschedules. | `replicas: 2` on web + enterprise svcs |
| `networkchaos-llm-provider-outage.yaml` | **Graceful degradation** — when the LLM providers are unreachable the baseline falls back to the Sprint-3 bank instead of erroring. | `BaselineFallbackRateHigh` alert |
| `networkchaos-db-partition.yaml` | **Fail-closed isolation** — when the BFF loses Postgres it returns 5xx/denies rather than serving stale or cross-tenant data (deny-by-default holds). | tenant isolation + audit chain |

Prerequisites: Chaos Mesh installed (`chaos-mesh.org/v1alpha1`), an `aivo-staging`
namespace mirroring prod workloads, and the DB host reachable as configured in the
overlay (Postgres runs on Server 1, `10.0.0.1`, not in-cluster).

Run one ad-hoc:

```
kubectl apply -f infra/chaos/networkchaos-llm-provider-outage.yaml
# watch the app degrade + recover, then:
kubectl delete -f infra/chaos/networkchaos-llm-provider-outage.yaml
```

`podchaos-pod-kill.yaml` is a `Schedule` (recurring); the two `NetworkChaos`
experiments are one-shot with a bounded `duration` and auto-recover.
