/** Import older self-service web requests from the BFF database into the
 * governance queue. Run with tsx. Defaults to reporting; --apply performs the
 * transfer. Concurrent source cancellation and repeated imports are serialized. */
import { createDb } from "@aivo/db";
import { pathToFileURL } from "node:url";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Client = ReturnType<typeof createDb>["$client"];

export async function importLegacyRequests(source: Client, target: Client, apply = false) {
  const findings: Array<{ requestId: string; status: string }> = [];
  const candidates = await source`SELECT id FROM account_deletion_requests
    WHERE scope='account' AND status IN ('pending','processing') ORDER BY id`;
  for (const { id } of candidates) {
    const result = await source.begin(async (legacy) => {
      const [row] =
        await legacy`SELECT id,tenant_id,user_id,requested_at,status FROM account_deletion_requests
        WHERE id=${id} AND scope='account' AND status IN ('pending','processing') FOR UPDATE`;
      if (!row) return "already_handled";
      if (row.status !== "pending") return "operator_in_progress";
      if (![row.id, row.user_id, row.tenant_id].every((k) => uuid.test(k)))
        return "identity_mapping_required";
      const status = await target.begin(async (platform) => {
        const [existing] =
          await platform`SELECT id,tenant_id,user_id,scope,requested_at FROM account_deletion_requests
          WHERE id=${row.id}::uuid OR (tenant_id=${row.tenant_id}::uuid AND user_id=${row.user_id}::uuid AND scope='account'
            AND status IN ('pending','held','processing')) ORDER BY id LIMIT 1`;
        if (existing) {
          return existing.id === row.id &&
            existing.user_id === row.user_id &&
            existing.tenant_id === row.tenant_id &&
            existing.scope === "account" &&
            +new Date(existing.requested_at) === +new Date(row.requested_at)
            ? "already_imported"
            : "conflict_requires_review";
        }
        const [owner] =
          await platform`SELECT role,email,email_verified FROM users WHERE id=${row.user_id}::uuid
          AND tenant_id=${row.tenant_id}::uuid FOR SHARE`;
        if (!owner?.email_verified || owner.role === "LEARNER") return "identity_mapping_required";
        if (!apply) return "ready";
        const saved =
          await platform`INSERT INTO account_deletion_requests(id,tenant_id,user_id,scope,requested_at,confirmation_email)
          VALUES(${row.id}::uuid,${row.tenant_id}::uuid,${row.user_id}::uuid,'account',${row.requested_at},${owner.email})
          ON CONFLICT DO NOTHING RETURNING id`;
        return saved.length ? "imported" : "conflict_requires_review";
      });
      if (apply && (status === "imported" || status === "already_imported")) {
        await legacy`UPDATE account_deletion_requests SET status='forwarded',reason=NULL,notes=NULL WHERE id=${id}`;
      }
      return status;
    });
    findings.push({ requestId: id, status: result });
  }
  return findings;
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const sourceUrl = process.env.WEB_DATABASE_URL,
    targetUrl = process.env.GOVERNANCE_DATABASE_URL;
  if (!sourceUrl || !targetUrl || sourceUrl === targetUrl)
    throw new Error("Separate WEB_DATABASE_URL and GOVERNANCE_DATABASE_URL are required");
  const source = createDb(sourceUrl, { max: 1 }).$client,
    target = createDb(targetUrl, { max: 1 }).$client;
  try {
    const results = await importLegacyRequests(source, target, process.argv.includes("--apply"));
    process.stdout.write(JSON.stringify(results) + "\n");
    if (
      results.some((r) =>
        ["identity_mapping_required", "operator_in_progress", "conflict_requires_review"].includes(
          r.status,
        ),
      )
    )
      process.exitCode = 2;
  } finally {
    await Promise.all([source.end(), target.end()]);
  }
}
