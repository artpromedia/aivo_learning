-- Subject-bearing tables introduced after 0353 use the same leased erasure fence.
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
    IF NOT EXISTS (
      SELECT 1 FROM pg_trigger
      WHERE tgrelid = format('public.%I', t)::regclass
        AND tgname = 'aivo_privacy_erasure_fence'
    ) THEN
      EXECUTE format('CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence()', t);
    END IF;
  END LOOP;
END $$;
