# District overview benchmark — 2026-08-24T22:45:45.097Z

## Environment (measure before you believe)
- Dataset: 500 schools, 260000 learners, 365d trend, 39k IEP profiles,
  26k goals (active subset 22750), 8k caseload, 6k interventions, 600 activity rows.
- Runner: this repository's dev container (shared-CPU sandbox, local
  PostgreSQL 16.13 (Ubuntu 16.13-0ubuntu0.24.04.1), default config, same-host client).
  This is NOT a production-equivalent database profile — treat the numbers
  as an upper-bound sanity check of the architecture (index-only scans,
  bounded rows, ≤8 statements), not as a production SLO claim.
- Requests: 60 sequential app.inject() calls through the REAL route
  (auth + eight aggregates + serializer), coalescing disabled, then 60
  with the production 15s fresh window.

## Latency — full read every request (fresh window disabled)
| percentile | ms |
| --- | --- |
| p50 | 201.4 |
| p95 | 210.6 |
| p99 | 307.2 |
| max | 307.2 |

## Latency — coalesced steady state (15s fresh window)
| percentile | ms |
| --- | --- |
| p50 | 1.7 |
| p95 | 5.1 |
| p99 | 6.2 |

## Statement budget
- SQL statements per uncoalesced request: **8.00** (target ≤ 8)

## Reconciliation vs direct SQL controls
- ALL COUNTS RECONCILE (learners total, schools total, active IEP goals, by-school slice sum).

## Query plan — learners aggregate (R2 core)
```
Result  (cost=30693.69..30693.70 rows=1 width=12) (actual time=35.924..37.711 rows=1 loops=1)
  Buffers: shared hit=12965
  CTE per_school
    ->  Finalize GroupAggregate  (cost=1000.45..30386.36 rows=2012 width=24) (actual time=34.993..37.074 rows=501 loops=1)
          Group Key: learners.school_id
          Buffers: shared hit=12962
          ->  Gather Merge  (cost=1000.45..30326.00 rows=4024 width=32) (actual time=34.882..36.947 rows=594 loops=1)
                Workers Planned: 2
                Workers Launched: 2
                Buffers: shared hit=12962
                ->  Partial GroupAggregate  (cost=0.42..28861.50 rows=2012 width=32) (actual time=0.073..21.173 rows=198 loops=3)
                      Group Key: learners.school_id
                      Buffers: shared hit=12962
                      ->  Parallel Index Only Scan using idx_learners_tenant_school_created on learners  (cost=0.42..27744.30 rows=109708 width=24) (actual time=0.028..14.358 rows=86667 loops=3)
                            Index Cond: (tenant_id = 'b457087a-36d4-4180-944e-35965457cc96'::uuid)
                            Heap Fetches: 260000
                            Buffers: shared hit=12962
  InitPlan 2 (returns $2)
    ->  Aggregate  (cost=45.27..45.28 rows=1 width=4) (actual time=35.429..35.430 rows=1 loops=1)
          Buffers: shared hit=44
          ->  CTE Scan on per_school  (cost=0.00..40.24 rows=2012 width=4) (actual time=34.995..35.395 rows=501 loops=1)
                Buffers: shared hit=44
  InitPlan 3 (returns $3)
    ->  Aggregate  (cost=45.27..45.28 rows=1 width=4) (actual time=0.065..0.066 rows=1 loops=1)
          ->  CTE Scan on per_school per_school_1  (cost=0.00..40.24 rows=2012 width=4) (actual time=0.000..0.033 rows=501 loops=1)
  InitPlan 4 (returns $4)
    ->  Aggregate  (cost=216.75..216.77 rows=1 width=4) (actual time=0.426..0.427 rows=1 loops=1)
          Buffers: shared hit=3
          ->  Subquery Scan on ranked  (cost=150.02..215.09 rows=667 width=0) (actual time=0.218..0.397 rows=495 loops=1)
                Filter: (ranked.rn > 5)
                Rows Removed by Filter: 5
                Buffers: shared hit=3
                ->  WindowAgg  (cost=150.02..190.06 rows=2002 width=28) (actual time=0.214..0.350 rows=500 loops=1)
                      Buffers: shared hit=3
                      ->  Sort  (cost=150.02..155.03 rows=2002 width=20) (actual time=0.209..0.233 rows=500 loops=1)
                            Sort Key: per_school_2.learners DESC, per_school_2.school_id
                            Sort Method: quicksort  Memory: 48kB
                            Buffers: shared hit=3
                            ->  CTE Scan on per_school per_school_2  (cost=0.00..40.24 rows=2002 width=20) (actual time=0.001..0.046 rows=500 loops=1)
                                  Filter: (school_id IS NOT NULL)
                                  Rows Removed by Filter: 1
Planning:
  Buffers: shared hit=139
Planning Time: 0.406 ms
Execution Time: 37.769 ms
```

## Query plan — SPED goals GROUPING SETS (R7 core)
```
MixedAggregate  (cost=5319.07..32112.34 rows=2013 width=24) (actual time=50.637..53.929 rows=501 loops=1)
  Hash Key: learners.school_id
  Group Key: ()
  Batches: 1  Memory Usage: 145kB
  Buffers: shared hit=7565
  ->  Gather  (cost=5319.07..32039.02 rows=5751 width=16) (actual time=13.972..50.423 rows=22750 loops=1)
        Workers Planned: 2
        Workers Launched: 2
        Buffers: shared hit=7565
        ->  Hash Join  (cost=4319.07..30463.92 rows=2396 width=16) (actual time=11.904..45.252 rows=7583 loops=3)
              Hash Cond: (learners.id = g.learner_id)
              Buffers: shared hit=7565
              ->  Parallel Bitmap Heap Scan on learners  (cost=3336.99..28909.34 rows=109708 width=32) (actual time=5.083..25.162 rows=86667 loops=3)
                    Recheck Cond: (tenant_id = 'b457087a-36d4-4180-944e-35965457cc96'::uuid)
                    Heap Blocks: exact=1574
                    Buffers: shared hit=6351
                    ->  Bitmap Index Scan on idx_learners_tenant_school_created  (cost=0.00..3271.17 rows=263299 width=0) (actual time=5.900..5.901 rows=260000 loops=1)
                          Index Cond: (tenant_id = 'b457087a-36d4-4180-944e-35965457cc96'::uuid)
                          Buffers: shared hit=315
              ->  Hash  (cost=697.44..697.44 rows=22771 width=16) (actual time=6.649..6.649 rows=22771 loops=3)
                    Buckets: 32768  Batches: 1  Memory Usage: 1324kB
                    Buffers: shared hit=1116
                    ->  Seq Scan on iep_goals g  (cost=0.00..697.44 rows=22771 width=16) (actual time=0.009..3.620 rows=22771 loops=3)
                          Filter: ((status)::text = 'active'::text)
                          Rows Removed by Filter: 3264
                          Buffers: shared hit=1116
Planning:
  Buffers: shared hit=151
Planning Time: 0.553 ms
Execution Time: 54.222 ms
```
