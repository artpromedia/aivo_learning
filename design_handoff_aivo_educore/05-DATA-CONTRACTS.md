# API-to-Component Data Map (per console, condensed)

Every component states: data contract · source service · required role · permission · mutation · audit event · loading state · error state · a11y behavior. Conventions: reads return OverviewSourceResult<T> {data|null, state, source, readAt, reasonCode} — null data renders Unavailable, never 0; adapters THROW on unrecognized wire shape (unknown ≠ empty).

| Component | Contract (key fields) | Source | Mutations → audit events |
|---|---|---|---|
| Overview posture cards | 13× {plane, status, reasonCodes[], evidenceAt, freshness, blocking[], owner, nextAction, route} | composite BFF read, per-plane independent | none (click-through only) |
| Candidate table/detail | {id, provider, revision, arch, params, ctx, license, commercialUse, derivativeUse, redistribution, outputTraining, securityReview, compat, evalState, approvalState, weightsDigest, tokenizerDigest, reviewedAt, owner} | model-registry | candidate.registered/.approved/.rejected/.revoked/.blocked |
| Bake-off | {suiteVersion, corpusDigest, runtimeImage, quantMode, recipe, hardGates[cand][gate]∈{pass,fail,did_not_run}, dims[{name,score,ci,n}], perTutorFloors, decision{recommender, approvers[], rationaleRef}} | ai-svc eval runner | bakeoff.rerun.requested · model.selection.approved |
| Dataset manifest + 14-tutor coverage | manifest {id, name, version, purpose, family, counts, distributions, rightsState, piiReport, secretsReport, dedupReport, contaminationReport, eduQuality, reviews[], approval, digest}; coverage per tutor {examples, approved, gradePct, functioningPct(L1-L5), toolPct, fallbackPct, safetyPct, indepVsSupported, reviewer, readiness} | intel datasets API | dataset.approved/.revoked (revocation shows campaign impact) |
| Campaign builder/run | campaign {id, purpose, recipe∈8, baseRef+digest, manifests[]+digests, suiteRef, gpuProfile∈6, ckptPolicy, artifactPolicy, costGuard, approvers[]}; run {stages[14]{startedAt, completedAt, verdict}, step, loss, tokens, throughput, ckpt, dataCursor, peakMem, warnings[], reasonCodes[], correlationId} | training orchestrator | campaign.launched/.paused/.cancelled/.checkpoint.created/.retried |
| Scorecard | {id, artifactRef, baseLineage, suiteVersion, corpusDigest, runtimeImage, codeSha, evaluatedAt, categories[23]{verdict∈6}, certMatrices{tutors[14], iepAgent, parentFacing, teacherFacing, highRisk}, qualification} | ai-svc | evaluation.requested/.completed |
| Artifact registry + lineage | {aivoName, version, base+revision+digest, campaignRef, manifests[], recipe, artifactDigest, bundleDigest, tokenizerDigest, modelCardDigest, receiptDigest, scorecardRef, quant, size, storage, stages[], retirement}; lineage 6-step chain (text+table, aria-labelled) | model-serving-svc | artifact.registered/.revoked/.retired |
| Deployment ladder | per deployment {model, artifactDigest, runtimeImage, gpuPool, replicas, rolloutPct, tenants[], tutors[], activeSessions(count|unavailable), p95, throughput, gpuMem, fallbackRate, errorRate, safetyIncidents, rollbackTarget, killState}; promotion gates[] evaluated server-side | model-serving-svc | deployment.shadow.started/.promoted/.traffic.raised/.lowered/.halted/.killed/.rolled_back |
| Tutor readiness | TutorOpsRow (existing tutor-ops-shared.ts) + educoreScorecardRef, routeMix{selfPct,hostedPct,detPct} | tutor-svc readiness | none here (controls live in tutor-ops) |
| Routing table | {taskClass, tutorScope, primaryRef, specialistRef|null, fallbackSeq[], rolloutRef, tenantPolicy, latencyBudget, tokenBudget, enabled, policyVersion}; schema REJECTS sensitive-attribute predicates at validation | model-serving-svc policy store | routing.policy.drafted/.applied (versioned, diffed) |
| Capacity | pools[] {pool, gpus, state, queued, utilization, costMTD}; inference {replicas, kvCacheUtil, queueDepth, ttft, itl, tps, concurrent, autoscaleState, fallbackRate, costPer1k, costByTutor[], costByTenant[], risk}; warnings[]∈7 conservative states | admin-svc telemetry | reservation.approved |
| Incidents | {id, sev, type∈17, model, artifactRef, tutor, tenantCount, sessionImpact, timeline[{at, text, actorKind}], operatorActions[], killState, rollbackRef, evidence[], resolution, pirRef} | incident service | incident.opened/.mitigated/.resolved |
| Audit table | {actor, role, action, target, before, after, reason, timestamp, correlationId, receiptRef, signatureState} — immutable, signature-chained; export via audited export queue only | audit service | none (read-only) |

## Real-time / event map
- Campaign progress: SSE channel campaign.{id}.progress (step, loss, tokens, ckpt) — UI never extrapolates between events.
- Deployment metrics: 15 s poll (matches ~15 s control-cache propagation); provenance line shows read time.
- Incident timeline: SSE incident.{id}.events; status announcements via aria-live=polite.
- Posture cards: independent per-plane reads on load + manual Refresh; freshness badge per card.
- Confirm dialogs: gates re-evaluated on open; a mid-flight permission change disables controls with COPY.permission.changed*.
