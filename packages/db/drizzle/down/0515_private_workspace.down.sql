-- Forward-only. Disable AIVO_PLATFORM_CONTROL_PLANE_V2 and drain transactions.
-- Preserve private views, preferences, scoped references and operation evidence.
-- Leave forced RLS enabled. Any deletion needs a separate retention decision.
SELECT 1;
