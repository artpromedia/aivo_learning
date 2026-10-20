import { createDb } from "@aivo/db";
import { selectExportArtifactStore } from "../src/services/export-artifact-store.js";
const db = createDb(process.env.DATABASE_URL!);
try {
  const store = selectExportArtifactStore(db);
  const row = await store.claimDownload(
    process.argv[2],
    process.argv[3],
    new Date(),
  );
  process.stdout.write(row ? "claimed" : "denied");
} catch (error) {
  process.stderr.write(error instanceof Error ? error.name : "claim_failed");
  process.exitCode = 1;
} finally {
  await (db as any).$client?.end?.();
}
