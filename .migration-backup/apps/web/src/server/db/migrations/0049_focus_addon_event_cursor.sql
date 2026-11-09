-- AIVO Focus (Phase 19) — billing→web projector cursor. One row per upstream
-- source holding the monotone focus_addon_events `seq` high-water mark for
-- the internal poll API ingestion (see services/billing/focusAddonProjector.ts).
CREATE TABLE IF NOT EXISTS "focus_addon_event_cursor" (
  "id" text PRIMARY KEY NOT NULL,
  "last_seq" bigint DEFAULT 0 NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
