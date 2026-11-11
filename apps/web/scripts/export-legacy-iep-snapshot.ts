/**
 * Operator export of one tenant's Living IEP store for the canonical IEP
 * migration (docs/iep-platform/runbooks/cutover-rehearsal.md).
 *
 * Read-only. Writes the snapshot JSON to the path given with `--out` (never
 * to stdout: it is learner data) and prints only counts.
 *
 * Usage (from apps/web, with DATABASE_URL pointing at the web BFF database):
 *   pnpm tsx scripts/export-legacy-iep-snapshot.ts \
 *     --tenant <web tenant id> --platform-tenant <platform tenant uuid> \
 *     --out /secure/path/snapshot.json [--learner-map /secure/path/map.json]
 *
 * `--learner-map` is a JSON object of web learner id → platform learner uuid.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { getDb } from "@/server/db/client";
import { exportLegacyIepSnapshot } from "@/server/services/iep/legacyExport";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main(): Promise<void> {
  const tenant = arg("tenant");
  const platformTenantId = arg("platform-tenant");
  const out = arg("out");
  if (!tenant || !platformTenantId || !out) {
    console.error("usage: --tenant <web tenant id> --platform-tenant <platform tenant uuid> --out <file> [--learner-map <file>]");
    process.exit(2);
  }
  const mapPath = arg("learner-map");
  const learnerIdMap = mapPath ? (JSON.parse(readFileSync(mapPath, "utf8")) as Record<string, string>) : undefined;
  const snapshot = await exportLegacyIepSnapshot(await getDb(), tenant, { platformTenantId, learnerIdMap });
  writeFileSync(out, JSON.stringify(snapshot), { mode: 0o600 });
  console.log(JSON.stringify({ records: snapshot.records.length, inForce: snapshot.records.filter((r) => r.inForce).length, orphans: snapshot.orphans.length, out }));
}

const invokedDirectly = process.argv[1]?.endsWith("export-legacy-iep-snapshot.ts");
if (invokedDirectly) {
  main().then(() => process.exit(0), (err) => {
    console.error(err instanceof Error ? err.message : "export failed");
    process.exit(1);
  });
}
