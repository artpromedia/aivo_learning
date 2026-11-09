-- Reverses 0236_admin_saved_views exactly: the table (with its indexes and
-- FKs) is dropped. Saved views are administrator UI state — reversible with
-- data loss limited to those saved queries, never to directory data itself.

DROP TABLE IF EXISTS "admin_saved_views";
