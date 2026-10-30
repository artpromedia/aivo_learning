DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY[
    'homework_artifacts',
    'learner_theme_uses',
    'lesson_preparation_requests',
    'lesson_readiness_subscriptions',
    'lesson_representation_requests',
    'speech_eval_attempts',
    'tutor_surface_operations'
  ] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS aivo_privacy_erasure_fence ON public.%I', t);
  END LOOP;
END $$;
