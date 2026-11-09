-- Down migration for 0273_dsar_erasure_fences.
-- DESTROYS the durable erasure-fence rows (exported first via
-- destructive-exports.json): with the table gone, the export-publish CAS
-- loses its NOT EXISTS fence predicate, so rolling back re-opens the B14
-- window this table closed. Roll back only with DSAR intake paused.
DROP INDEX IF EXISTS "idx_dsar_erasure_fences_active";
DROP TABLE IF EXISTS "dsar_erasure_fences";
