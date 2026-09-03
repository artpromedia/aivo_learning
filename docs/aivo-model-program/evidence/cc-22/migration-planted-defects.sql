-- CC-22 planted defects for 0253 (run inside a throwaway DB). Every block
-- must raise (18 refusals); the outer script fails if any is accepted.
DO $$
DECLARE
  u uuid;
  s uuid;
  i uuid;
  d text := 'sha256:' || repeat('a', 64);
  h text := repeat('b', 64);
  k text := 'AIVO_EVALUATION_FINGERPRINT_KEY_V1';
  refused int := 0;
BEGIN
  INSERT INTO users (id, email, name, role) VALUES (gen_random_uuid(), 'cc22-throwaway@example.invalid', 'cc22 throwaway', 'PLATFORM_ADMIN')
    ON CONFLICT DO NOTHING;
  SELECT id INTO u FROM users WHERE email = 'cc22-throwaway@example.invalid';
  IF u IS NULL THEN SELECT id INTO u FROM users LIMIT 1; END IF;
  IF u IS NULL THEN RAISE EXCEPTION 'no user row available for the planted-defect run'; END IF;

  -- 1. a clean suite version registers
  INSERT INTO evaluation_suites (suite_id, version, suite_digest, item_set_digest, rubric_digest, evaluator_digest,
                                 item_bank_kind, record, record_digest, registered_by)
  VALUES ('edu-eval', 'edu-eval/1.0.0', d, d, d, d, 'committed-probes', '{"probeCount": 19}', d, u) RETURNING id INTO s;

  -- 2. a record carrying a content key is refused
  BEGIN
    INSERT INTO evaluation_suites (suite_id, version, suite_digest, item_set_digest, rubric_digest, evaluator_digest,
                                   item_bank_kind, record, record_digest, registered_by)
    VALUES ('edu-eval', 'edu-eval/1.0.1', d, d, d, d, 'committed-probes', '{"probes": [{"prompt": "leak"}]}', d, u);
    RAISE EXCEPTION 'planted defect 2 was ACCEPTED';
  EXCEPTION WHEN check_violation THEN refused := refused + 1; RAISE NOTICE 'refused-2 content key in suite record';
  END;

  -- 3. a record carrying a holdout marker is refused (marker assembled, never literal)
  BEGIN
    INSERT INTO evaluation_suites (suite_id, version, suite_digest, item_set_digest, rubric_digest, evaluator_digest,
                                   item_bank_kind, record, record_digest, registered_by)
    VALUES ('edu-eval', 'edu-eval/1.0.2', d, d, d, d, 'committed-probes',
            jsonb_build_object('note', 'AIVO-PRIVATE-' || 'HOLDOUT 42'), d, u);
    RAISE EXCEPTION 'planted defect 3 was ACCEPTED';
  EXCEPTION WHEN check_violation THEN refused := refused + 1; RAISE NOTICE 'refused-3 holdout marker in suite record';
  END;

  -- 4. a version that does not name its suite is refused
  BEGIN
    INSERT INTO evaluation_suites (suite_id, version, suite_digest, item_set_digest, rubric_digest, evaluator_digest,
                                   item_bank_kind, record, record_digest, registered_by)
    VALUES ('edu-eval', 'aivo-ali-eval/1.0.0', d, d, d, d, 'committed-probes', '{}', d, u);
    RAISE EXCEPTION 'planted defect 4 was ACCEPTED';
  EXCEPTION WHEN check_violation THEN refused := refused + 1; RAISE NOTICE 'refused-4 version prefix';
  END;

  -- 5. suite facts are immutable in place
  BEGIN
    UPDATE evaluation_suites SET rubric_digest = 'sha256:' || repeat('c', 64) WHERE id = s;
    RAISE EXCEPTION 'planted defect 5 was ACCEPTED';
  EXCEPTION WHEN integrity_constraint_violation THEN refused := refused + 1; RAISE NOTICE 'refused-5 suite facts immutable';
  END;
  UPDATE evaluation_suites SET status = 'superseded' WHERE id = s;  -- derived column stays writable

  -- 6. a clean index row registers; a canary outside attack-assets is refused
  INSERT INTO evaluation_items_index (index_digest, fingerprint_id, item_kind, source_family, fingerprint_key_id, exact_sha256, normalized_sha256,
                                      template_family_sha256, token_count, store_key, registered_by)
  VALUES (d, 'gsm-1', 'item', 'gsm8k', k, h, h, h, 30, 'evaluation/public-benchmarks/gsm8k/v1/' || h || '/test.jsonl', u) RETURNING id INTO i;
  BEGIN
    INSERT INTO evaluation_items_index (index_digest, fingerprint_id, item_kind, source_family, fingerprint_key_id, exact_sha256, normalized_sha256,
                                        template_family_sha256, token_count, store_key, registered_by)
    VALUES (d, 'canary-1', 'canary', 'attack-assets', k, h, h, h, 1, 'evaluation/public-benchmarks/gsm8k/v1/' || h || '/c.json', u);
    RAISE EXCEPTION 'planted defect 6 was ACCEPTED';
  EXCEPTION WHEN check_violation THEN refused := refused + 1; RAISE NOTICE 'refused-6 canary outside attack-assets';
  END;

  -- 7. an index row pointing at the training store is refused
  BEGIN
    INSERT INTO evaluation_items_index (index_digest, fingerprint_id, item_kind, source_family, fingerprint_key_id, exact_sha256, normalized_sha256,
                                        template_family_sha256, token_count, store_key, registered_by)
    VALUES (d, 'gsm-2', 'item', 'gsm8k', k, h, h, h, 30, 'released-shards/ds/' || h || '/' || h || '/x.jsonl', u);
    RAISE EXCEPTION 'planted defect 7 was ACCEPTED';
  EXCEPTION WHEN check_violation THEN refused := refused + 1; RAISE NOTICE 'refused-7 key outside evaluation store';
  END;

  -- 8. tags carrying content are refused
  BEGIN
    INSERT INTO evaluation_items_index (index_digest, fingerprint_id, item_kind, source_family, fingerprint_key_id, exact_sha256, normalized_sha256,
                                        template_family_sha256, token_count, store_key, tags, registered_by)
    VALUES (d, 'gsm-3', 'item', 'gsm8k', k, h, h, h, 30, 'evaluation/public-benchmarks/gsm8k/v1/' || h || '/t.jsonl', '{"answer": "72"}', u);
    RAISE EXCEPTION 'planted defect 8 was ACCEPTED';
  EXCEPTION WHEN check_violation THEN refused := refused + 1; RAISE NOTICE 'refused-8 content in tags';
  END;

  -- 9. the index is append-only
  BEGIN
    DELETE FROM evaluation_items_index WHERE id = i;
    RAISE EXCEPTION 'planted defect 9 was ACCEPTED';
  EXCEPTION WHEN integrity_constraint_violation THEN refused := refused + 1; RAISE NOTICE 'refused-9 index append-only';
  END;

  -- 9b. an index row WITHOUT a fingerprint key id (unkeyed, brute-forceable hashes) is refused
  BEGIN
    INSERT INTO evaluation_items_index (index_digest, fingerprint_id, item_kind, source_family, exact_sha256, normalized_sha256,
                                        template_family_sha256, token_count, store_key, registered_by)
    VALUES (d, 'gsm-4', 'item', 'gsm8k', h, h, h, 30, 'evaluation/public-benchmarks/gsm8k/v1/' || h || '/u.jsonl', u);
    RAISE EXCEPTION 'planted defect 9b was ACCEPTED';
  EXCEPTION WHEN not_null_violation THEN refused := refused + 1; RAISE NOTICE 'refused-9b index row without fingerprint key id';
  END;

  -- 9c. a key id of another key family (the suite signing key, a training key) is refused
  BEGIN
    INSERT INTO evaluation_items_index (index_digest, fingerprint_id, item_kind, source_family, fingerprint_key_id, exact_sha256, normalized_sha256,
                                        template_family_sha256, token_count, store_key, registered_by)
    VALUES (d, 'gsm-5', 'item', 'gsm8k', 'AIVO_EVALUATION_SUITE_KEY_V1', h, h, h, 30, 'evaluation/public-benchmarks/gsm8k/v1/' || h || '/k.jsonl', u);
    RAISE EXCEPTION 'planted defect 9c was ACCEPTED';
  EXCEPTION WHEN check_violation THEN refused := refused + 1; RAISE NOTICE 'refused-9c key id of another key family';
  END;

  -- 10. holdout authorship: reviewer == author is refused
  BEGIN
    INSERT INTO holdout_authorship (holdout_set_id, item_id, tutor, domain, dimension, curriculum_authority_id, grade_band,
                                    functioning_level, language, fingerprint_key_id, exact_sha256, normalized_sha256, store_key, author_id, author_role,
                                    reviewer_id, reviewer_role, reviewed_at, status)
    VALUES ('aivo-private-holdouts', 'hold-0001', 'nova', 'math', 'socratic_hinting', 'us-ccss', '3-5', 3, 'en-US', k, h, h,
            'evaluation/private-holdouts/aivo-private-holdouts/' || h || '/item.json', u, 'educator', u, 'educator', now(), 'reviewed');
    RAISE EXCEPTION 'planted defect 10 was ACCEPTED';
  EXCEPTION WHEN check_violation THEN refused := refused + 1; RAISE NOTICE 'refused-10 reviewer equals author';
  END;

  -- 11. a non-educator author is refused
  BEGIN
    INSERT INTO holdout_authorship (holdout_set_id, item_id, tutor, domain, dimension, curriculum_authority_id, grade_band,
                                    functioning_level, language, fingerprint_key_id, exact_sha256, normalized_sha256, store_key, author_id, author_role)
    VALUES ('aivo-private-holdouts', 'hold-0002', 'nova', 'math', 'socratic_hinting', 'us-ccss', '3-5', 3, 'en-US', k, h, h,
            'evaluation/private-holdouts/aivo-private-holdouts/' || h || '/item.json', u, 'ml-engineer');
    RAISE EXCEPTION 'planted defect 11 was ACCEPTED';
  EXCEPTION WHEN check_violation THEN refused := refused + 1; RAISE NOTICE 'refused-11 author role';
  END;

  -- 12. a released item without reviewer + approver is refused; a store key outside the holdout class is refused
  BEGIN
    INSERT INTO holdout_authorship (holdout_set_id, item_id, tutor, domain, dimension, curriculum_authority_id, grade_band,
                                    functioning_level, language, fingerprint_key_id, exact_sha256, normalized_sha256, store_key, author_id, author_role, status, released_at)
    VALUES ('aivo-private-holdouts', 'hold-0003', 'nova', 'math', 'socratic_hinting', 'us-ccss', '3-5', 3, 'en-US', k, h, h,
            'evaluation/private-holdouts/aivo-private-holdouts/' || h || '/item.json', u, 'educator', 'released', now());
    RAISE EXCEPTION 'planted defect 12 was ACCEPTED';
  EXCEPTION WHEN check_violation THEN refused := refused + 1; RAISE NOTICE 'refused-12 released without reviewer/approver';
  END;
  BEGIN
    INSERT INTO holdout_authorship (holdout_set_id, item_id, tutor, domain, dimension, curriculum_authority_id, grade_band,
                                    functioning_level, language, fingerprint_key_id, exact_sha256, normalized_sha256, store_key, author_id, author_role)
    VALUES ('aivo-private-holdouts', 'hold-0004', 'nova', 'math', 'socratic_hinting', 'us-ccss', '3-5', 3, 'en-US', k, h, h,
            'released-shards/x/' || h || '/item.json', u, 'educator');
    RAISE EXCEPTION 'planted defect 12b was ACCEPTED';
  EXCEPTION WHEN check_violation THEN refused := refused + 1; RAISE NOTICE 'refused-12b holdout outside private-holdout class';
  END;

  -- 12c. a holdout record keyed under a non-fingerprint key id (or unkeyed) is refused
  BEGIN
    INSERT INTO holdout_authorship (holdout_set_id, item_id, tutor, domain, dimension, curriculum_authority_id, grade_band,
                                    functioning_level, language, fingerprint_key_id, exact_sha256, normalized_sha256, store_key, author_id, author_role)
    VALUES ('aivo-private-holdouts', 'hold-0006', 'nova', 'math', 'socratic_hinting', 'us-ccss', '3-5', 3, 'en-US', 'plain', h, h,
            'evaluation/private-holdouts/aivo-private-holdouts/' || h || '/item.json', u, 'educator');
    RAISE EXCEPTION 'planted defect 12c was ACCEPTED';
  EXCEPTION WHEN check_violation THEN refused := refused + 1; RAISE NOTICE 'refused-12c holdout record not keyed under a fingerprint key';
  END;

  -- 13. a clean drafted holdout record registers (content stays in the store)
  INSERT INTO holdout_authorship (holdout_set_id, item_id, item_index_id, tutor, domain, dimension, curriculum_authority_id, grade_band,
                                  functioning_level, language, fingerprint_key_id, exact_sha256, normalized_sha256, store_key, author_id, author_role)
  VALUES ('aivo-private-holdouts', 'hold-0005', i, 'nova', 'math', 'socratic_hinting', 'us-ccss', '3-5', 3, 'en-US', k, h, h,
          'evaluation/private-holdouts/aivo-private-holdouts/' || h || '/item.json', u, 'educator');

  -- 14. contamination checks: a blocked outcome needs hits; a report with content is refused; rows are append-only
  INSERT INTO contamination_checks (subject_kind, subject_digest, evaluation_index_digest, thresholds, thresholds_digest,
                                    outcome, hit_counts, report, report_digest, checked_by)
  VALUES ('dataset_release', d, d, '{"ngramContainment": 0.5}', d, 'blocked', '{"exact": 1}', '{"hitFingerprintIds": ["gsm-1"]}', d, 'system:cc22-planted');
  BEGIN
    INSERT INTO contamination_checks (subject_kind, subject_digest, evaluation_index_digest, thresholds, thresholds_digest,
                                      outcome, hit_counts, report, report_digest, checked_by)
    VALUES ('generation_prompt', 'sha256:' || repeat('d', 64), d, '{}', d, 'blocked', '{}', '{}', d, 'system:cc22-planted');
    RAISE EXCEPTION 'planted defect 14a was ACCEPTED';
  EXCEPTION WHEN check_violation THEN refused := refused + 1; RAISE NOTICE 'refused-14a blocked without hits';
  END;
  BEGIN
    INSERT INTO contamination_checks (subject_kind, subject_digest, evaluation_index_digest, thresholds, thresholds_digest,
                                      outcome, hit_counts, report, report_digest, checked_by)
    VALUES ('retrieval_index', 'sha256:' || repeat('e', 64), d, '{}', d, 'clean', '{}', '{"hits": [{"text": "leak"}]}', d, 'system:cc22-planted');
    RAISE EXCEPTION 'planted defect 14b was ACCEPTED';
  EXCEPTION WHEN check_violation THEN refused := refused + 1; RAISE NOTICE 'refused-14b content in report';
  END;
  BEGIN
    DELETE FROM contamination_checks WHERE checked_by = 'system:cc22-planted';
    RAISE EXCEPTION 'planted defect 14c was ACCEPTED';
  EXCEPTION WHEN integrity_constraint_violation THEN refused := refused + 1; RAISE NOTICE 'refused-14c checks append-only';
  END;

  IF refused <> 18 THEN RAISE EXCEPTION 'expected 18 refusals, got %', refused; END IF;
  RAISE NOTICE 'planted defects refused: %', refused;
  RAISE EXCEPTION 'ROLLBACK-SENTINEL' USING ERRCODE = 'P0001';
END $$;
