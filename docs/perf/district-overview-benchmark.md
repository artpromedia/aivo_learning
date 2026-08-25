# District overview benchmark — 2026-08-25T01:13:34.541Z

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
| p50 | 198.8 |
| p95 | 233.3 |
| p99 | 240.5 |
| max | 240.5 |

## Latency — coalesced steady state (15s fresh window)
| percentile | ms |
| --- | --- |
| p50 | 2.4 |
| p95 | 5.6 |
| p99 | 7.6 |

## Statement budget
- SQL statements per uncoalesced request: **8.00** (target ≤ 8)

## Gate extras
- Heap growth across 60 additional full reads: **13.1 MB** (threshold 150 MB, no --expose-gc: upper bound)
- 12 concurrent requests over a 4-connection pool: **0 errors**, 196ms wall (16ms/request amortized — queueing, not saturation errors)
- Aborted request then immediate full read: **clean (200)**

## Reconciliation vs direct SQL controls
- ALL COUNTS RECONCILE (learners total, schools total, active IEP goals, by-school slice sum).

## Query plan — learners aggregate (R2 core)
```
Result  (cost=7439.06..7439.07 rows=1 width=12) (actual time=21.036..22.235 rows=1 loops=1)
  Buffers: shared hit=322
  CTE per_school
    ->  Finalize GroupAggregate  (cost=1000.45..7131.73 rows=2012 width=24) (actual time=20.032..21.662 rows=501 loops=1)
          Group Key: learners.school_id
          Buffers: shared hit=319
          ->  Gather Merge  (cost=1000.45..7071.37 rows=4024 width=32) (actual time=19.978..21.544 rows=593 loops=1)
                Workers Planned: 2
                Workers Launched: 2
                Buffers: shared hit=319
                ->  Partial GroupAggregate  (cost=0.42..5606.88 rows=2012 width=32) (actual time=0.072..11.252 rows=198 loops=3)
                      Group Key: learners.school_id
                      Buffers: shared hit=319
                      ->  Parallel Index Only Scan using idx_learners_tenant_school_created on learners  (cost=0.42..4488.33 rows=109843 width=24) (actual time=0.028..5.423 rows=86667 loops=3)
                            Index Cond: (tenant_id = 'b457087a-36d4-4180-944e-35965457cc96'::uuid)
                            Heap Fetches: 35
                            Buffers: shared hit=319
  InitPlan 2 (returns $2)
    ->  Aggregate  (cost=45.27..45.28 rows=1 width=4) (actual time=20.630..20.631 rows=1 loops=1)
          Buffers: shared hit=5
          ->  CTE Scan on per_school  (cost=0.00..40.24 rows=2012 width=4) (actual time=20.036..20.581 rows=501 loops=1)
                Buffers: shared hit=5
  InitPlan 3 (returns $3)
    ->  Aggregate  (cost=45.27..45.28 rows=1 width=4) (actual time=0.058..0.058 rows=1 loops=1)
          ->  CTE Scan on per_school per_school_1  (cost=0.00..40.24 rows=2012 width=4) (actual time=0.000..0.029 rows=501 loops=1)
  InitPlan 4 (returns $4)
    ->  Aggregate  (cost=216.75..216.77 rows=1 width=4) (actual time=0.343..0.344 rows=1 loops=1)
          Buffers: shared hit=3
          ->  Subquery Scan on ranked  (cost=150.02..215.09 rows=667 width=0) (actual time=0.189..0.318 rows=495 loops=1)
                Filter: (ranked.rn > 5)
                Rows Removed by Filter: 5
                Buffers: shared hit=3
                ->  WindowAgg  (cost=150.02..190.06 rows=2002 width=28) (actual time=0.185..0.278 rows=500 loops=1)
                      Buffers: shared hit=3
                      ->  Sort  (cost=150.02..155.03 rows=2002 width=20) (actual time=0.179..0.200 rows=500 loops=1)
                            Sort Key: per_school_2.learners DESC, per_school_2.school_id
                            Sort Method: quicksort  Memory: 48kB
                            Buffers: shared hit=3
                            ->  CTE Scan on per_school per_school_2  (cost=0.00..40.24 rows=2002 width=20) (actual time=0.002..0.043 rows=500 loops=1)
                                  Filter: (school_id IS NOT NULL)
                                  Rows Removed by Filter: 1
Planning:
  Buffers: shared hit=91
Planning Time: 0.425 ms
Execution Time: 22.324 ms
```

## Query plan — SPED goals GROUPING SETS (R7 core)
```
MixedAggregate  (cost=5324.22..32151.64 rows=2013 width=24) (actual time=48.068..50.710 rows=501 loops=1)
  Hash Key: learners.school_id
  Group Key: ()
  Batches: 1  Memory Usage: 145kB
  Buffers: shared hit=7568
  ->  Gather  (cost=5324.22..32078.20 rows=5767 width=16) (actual time=11.816..47.736 rows=22750 loops=1)
        Workers Planned: 2
        Workers Launched: 2
        Buffers: shared hit=7568
        ->  Hash Join  (cost=4324.22..30501.50 rows=2403 width=16) (actual time=9.497..43.068 rows=7583 loops=3)
              Hash Cond: (learners.id = g.learner_id)
              Buffers: shared hit=7568
              ->  Parallel Bitmap Heap Scan on learners  (cost=3339.50..28943.54 rows=109843 width=32) (actual time=3.667..23.259 rows=86667 loops=3)
                    Recheck Cond: (tenant_id = 'b457087a-36d4-4180-944e-35965457cc96'::uuid)
                    Heap Blocks: exact=1843
                    Buffers: shared hit=6351
                    ->  Bitmap Index Scan on idx_learners_tenant_school_created  (cost=0.00..3273.60 rows=263623 width=0) (actual time=4.785..4.786 rows=260000 loops=1)
                          Index Cond: (tenant_id = 'b457087a-36d4-4180-944e-35965457cc96'::uuid)
                          Buffers: shared hit=315
              ->  Hash  (cost=699.31..699.31 rows=22832 width=16) (actual time=5.651..5.652 rows=22792 loops=3)
                    Buckets: 32768  Batches: 1  Memory Usage: 1325kB
                    Buffers: shared hit=1119
                    ->  Seq Scan on iep_goals g  (cost=0.00..699.31 rows=22832 width=16) (actual time=0.011..2.806 rows=22792 loops=3)
                          Filter: ((status)::text = 'active'::text)
                          Rows Removed by Filter: 3278
                          Buffers: shared hit=1119
Planning:
  Buffers: shared hit=199
Planning Time: 0.552 ms
Execution Time: 51.076 ms
```
