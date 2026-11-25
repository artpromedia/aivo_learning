import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { appendStaffAuditEvent } from "@aivo/db";
import { first, rows, type Tx } from "../lib/workforce-lifecycle.js";
import { suspendWorkforceSubject } from "./workforce-suspensions.js";

const root = "/internal/workforce/scim/v2";
const core = "urn:ietf:params:scim:schemas:core:2.0:";
const message = "urn:ietf:params:scim:api:messages:2.0:";
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
type Db = { transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> };
type Row = Record<string, any>;
class ScimError extends Error {
  constructor(
    readonly status: number,
    readonly kind: string,
  ) {
    super(kind);
  }
}
function fail(status: number, kind: string): never {
  throw new ScimError(status, kind);
}
function label(v: unknown) {
  if (
    typeof v !== "string" ||
    !v.trim() ||
    v.length > 255 ||
    /[\x00-\x1f\x7f]/.test(v)
  )
    fail(400, "invalidValue");
  return v;
}
function memberIds(v: unknown): string[] {
  if (
    !Array.isArray(v) ||
    v.length > 1000 ||
    v.some((m) => !m || !uuid.test(m.value))
  )
    fail(400, "invalidValue");
  return [...new Set(v.map((m) => m.value.toLowerCase()))];
}
function version(n: number) {
  return 'W/"' + n + '"';
}
function render(group: boolean, r: Row) {
  const kind = group ? "Group" : "User";
  return {
    schemas: [core + kind],
    id: r.id,
    externalId: r.external_id,
    ...(group
      ? {
          displayName: r.display_name,
          members: (r.members ?? []).map((value: string) => ({ value })),
        }
      : { userName: r.user_name, active: r.active }),
    meta: {
      resourceType: kind,
      version: version(r.revision),
      location: root + "/" + kind + "s/" + r.id,
    },
  };
}
function authorized(header: string | undefined) {
  const digest = process.env.WORKFORCE_SCIM_TOKEN_SHA256;
  if (
    !digest ||
    !/^[a-f0-9]{64}$/.test(digest) ||
    !header?.startsWith("Bearer ") ||
    header.length < 39 ||
    header.length > 512
  )
    return false;
  return timingSafeEqual(
    Buffer.from(digest, "hex"),
    createHash("sha256").update(header.slice(7)).digest(),
  );
}

export function registerWorkforceScim(app: FastifyInstance, db: Db) {
  app.register(async (scope) => {
    scope.addContentTypeParser(
      "application/scim+json",
      { parseAs: "string", bodyLimit: 131072 },
      scope.getDefaultJsonParser("error", "error"),
    );
    scope.addHook("onRequest", async (req, reply) => {
      reply.header("cache-control", "no-store").type("application/scim+json");
      if (
        process.env.WORKFORCE_SCIM_ENABLED !== "true" ||
        !process.env.PLATFORM_SSO_ISSUER ||
        !process.env.WORKFORCE_SCIM_TOKEN_SHA256
      )
        return reply
          .code(503)
          .send({ schemas: [message + "Error"], status: "503" });
      if (!authorized(req.headers.authorization))
        return reply
          .code(401)
          .header("www-authenticate", "Bearer")
          .send({ schemas: [message + "Error"], status: "401" });
    });
    scope.get(root + "/ServiceProviderConfig", async () => ({
      schemas: [core + "ServiceProviderConfig"],
      patch: { supported: true },
      bulk: { supported: false, maxOperations: 0, maxPayloadSize: 0 },
      filter: { supported: true, maxResults: 100 },
      changePassword: { supported: false },
      sort: { supported: false },
      etag: { supported: true },
      authenticationSchemes: [
        {
          type: "oauthbearertoken",
          name: "Workforce provisioning bearer",
          description: "Dedicated workforce directory credential",
          primary: true,
        },
      ],
    }));
    for (const group of [false, true]) {
      const kind = group ? "Group" : "User",
        resource = kind + "s",
        path = root + "/" + resource;
      const table = group
        ? sql`workforce_directory_groups`
        : sql`workforce_directory_users`;
      const columns = group
        ? sql`r.*,ARRAY(SELECT user_id::text FROM workforce_directory_members WHERE group_id=r.id ORDER BY user_id) AS members`
        : sql`r.*`;
      for (const [method, one] of [
        ["GET", false],
        ["POST", false],
        ["GET", true],
        ["PUT", true],
        ["PATCH", true],
        ["DELETE", true],
      ] as const) {
        scope.route({
          method,
          url: path + (one ? "/:id" : ""),
          bodyLimit: 131072,
          handler: async (req, reply) => {
            const issuer = process.env.PLATFORM_SSO_ISSUER!,
              id = (req.params as Row).id,
              body = (req.body ?? {}) as Row;
            try {
              if (one && !uuid.test(id)) fail(404, "notFound");
              const result = await db.transaction(async (tx) => {
                if (!one && method === "GET") {
                  const q = req.query as Row,
                    start = Number(q.startIndex ?? 1),
                    count = Math.min(100, Number(q.count ?? 100));
                  if (
                    !Number.isSafeInteger(start) ||
                    start < 1 ||
                    !Number.isSafeInteger(count) ||
                    count < 0 ||
                    Object.keys(q).some(
                      (k) => !["startIndex", "count", "filter"].includes(k),
                    )
                  )
                    fail(400, "invalidValue");
                  let predicate = sql`true`;
                  if (q.filter !== undefined) {
                    const m =
                      /^(userName|displayName|externalId|id) eq "([^"\\]{1,255})"$/i.exec(
                        q.filter,
                      );
                    if (!m) fail(400, "invalidFilter");
                    const attr = m[1].toLowerCase(),
                      value = m[2];
                    if (attr === "externalid")
                      predicate = sql`r.external_id=${value}`;
                    else if (attr === "id")
                      predicate = sql`r.id::text=${value}`;
                    else if (group && attr === "displayname")
                      predicate = sql`lower(r.display_name)=lower(${value})`;
                    else if (!group && attr === "username")
                      predicate = sql`lower(r.user_name)=lower(${value})`;
                    else fail(400, "invalidFilter");
                  }
                  const [page] = await rows(
                    tx,
                    sql`WITH all_rows AS MATERIALIZED(SELECT ${columns} FROM ${table} r WHERE r.issuer=${issuer} AND ${predicate})
          SELECT (SELECT count(*)::int FROM all_rows) AS total,coalesce(jsonb_agg(to_jsonb(p) ORDER BY p.id),'[]') AS items
          FROM (SELECT * FROM all_rows ORDER BY id OFFSET ${start - 1} LIMIT ${count}) p`,
                  );
                  return {
                    schemas: [message + "ListResponse"],
                    totalResults: page.total,
                    startIndex: start,
                    itemsPerPage: page.items.length,
                    Resources: page.items.map((r: Row) => render(group, r)),
                  };
                }
                const stored = one
                  ? await first(
                      tx,
                      sql`SELECT ${columns} FROM ${table} r WHERE r.id=${id} AND r.issuer=${issuer} FOR UPDATE OF r`,
                    )
                  : null;
                if (one && !stored) fail(404, "notFound");
                if (method === "GET") return render(group, stored!);
                if (
                  stored &&
                  req.headers["if-match"] &&
                  req.headers["if-match"] !== "*" &&
                  req.headers["if-match"] !== version(stored.revision)
                )
                  fail(412, "versionMismatch");
                let state = stored
                  ? ({ ...render(group, stored) } as Row)
                  : ({} as Row);
                if (method === "PATCH") {
                  if (
                    !Array.isArray(body.schemas) ||
                    !body.schemas.includes(message + "PatchOp") ||
                    !Array.isArray(body.Operations) ||
                    !body.Operations.length ||
                    body.Operations.length > 50
                  )
                    fail(400, "invalidSyntax");
                  for (const op of body.Operations) {
                    if (!op || typeof op.op !== "string")
                      fail(400, "invalidSyntax");
                    const verb = op.op.toLowerCase();
                    if (!["add", "replace", "remove"].includes(verb))
                      fail(400, "invalidSyntax");
                    const attrs =
                      op.path === undefined &&
                      verb !== "remove" &&
                      op.value &&
                      typeof op.value === "object"
                        ? Object.entries(op.value)
                        : [[op.path, op.value]];
                    for (const [key, value] of attrs) {
                      const name =
                        typeof key === "string" ? key.toLowerCase() : "";
                      if (group && name === "members") {
                        const prior = memberIds(state.members),
                          next =
                            verb === "remove" && value === undefined
                              ? prior
                              : memberIds(value);
                        const values =
                          verb === "add"
                            ? [...new Set([...prior, ...next])]
                            : verb === "replace"
                              ? next
                              : prior.filter((x) => !next.includes(x));
                        state.members = values.map((value) => ({ value }));
                      } else if (
                        group &&
                        verb === "remove" &&
                        /^members\[value eq "[0-9a-f-]{36}"\]$/.test(name)
                      ) {
                        const value = name.slice(18, -2);
                        if (!uuid.test(value)) fail(400, "invalidPath");
                        state.members = state.members.filter(
                          (m: Row) => m.value !== value,
                        );
                      } else if (
                        !group &&
                        name === "active" &&
                        verb !== "remove"
                      )
                        state.active = value;
                      else if (
                        !group &&
                        name === "username" &&
                        verb !== "remove"
                      )
                        state.userName = value;
                      else if (
                        group &&
                        name === "displayname" &&
                        verb !== "remove"
                      )
                        state.displayName = value;
                      else fail(400, "invalidPath");
                    }
                  }
                } else if (method !== "DELETE") {
                  if (
                    !Array.isArray(body.schemas) ||
                    !body.schemas.includes(core + kind)
                  )
                    fail(400, "invalidSyntax");
                  state = {
                    ...body,
                    externalId: body.externalId ?? stored?.external_id,
                  };
                }
                const externalId = label(state.externalId);
                if (stored && externalId !== stored.external_id)
                  fail(400, "mutability");
                let ref = id,
                  recovery = false;
                if (method === "DELETE") {
                  if (!group) {
                    const s = await suspendWorkforceSubject(
                      tx,
                      issuer,
                      externalId,
                      Math.floor(Date.now() / 1000),
                    );
                    recovery = s.recovery;
                  }
                  if (!group)
                    await tx.execute(sql`UPDATE workforce_directory_groups SET revision=revision+1
          WHERE issuer=${issuer} AND id IN(SELECT group_id FROM workforce_directory_members WHERE user_id=${id})`);
                  await tx.execute(
                    sql`DELETE FROM ${table} WHERE id=${id} AND issuer=${issuer}`,
                  );
                } else if (group) {
                  const name = label(state.displayName),
                    members = memberIds(state.members ?? []);
                  const r = stored
                    ? await first(
                        tx,
                        sql`UPDATE workforce_directory_groups SET display_name=${name},revision=revision+1 WHERE id=${id} RETURNING id`,
                      )
                    : await first(
                        tx,
                        sql`INSERT INTO workforce_directory_groups(issuer,external_id,display_name) VALUES(${issuer},${externalId},${name}) RETURNING id`,
                      );
                  ref = r.id;
                  await tx.execute(
                    sql`DELETE FROM workforce_directory_members WHERE group_id=${ref}`,
                  );
                  for (const userId of members) {
                    const u = await first(
                      tx,
                      sql`INSERT INTO workforce_directory_members(group_id,user_id) SELECT ${ref},id FROM workforce_directory_users WHERE id=${userId} AND issuer=${issuer} RETURNING user_id`,
                    );
                    if (!u) fail(400, "invalidValue");
                  }
                } else {
                  const name = label(state.userName),
                    active = state.active ?? true;
                  if (typeof active !== "boolean") fail(400, "invalidValue");
                  const r = stored
                    ? await first(
                        tx,
                        sql`UPDATE workforce_directory_users SET user_name=${name},active=${active},revision=revision+1 WHERE id=${id} RETURNING id`,
                      )
                    : await first(
                        tx,
                        sql`INSERT INTO workforce_directory_users(issuer,external_id,user_name,active) VALUES(${issuer},${externalId},${name},${active}) RETURNING id`,
                      );
                  ref = r.id;
                  if (!active) {
                    const s = await suspendWorkforceSubject(
                      tx,
                      issuer,
                      externalId,
                      Math.floor(Date.now() / 1000),
                    );
                    recovery = s.recovery;
                  }
                }
                await appendStaffAuditEvent(tx, {
                  producerId: "identity-svc",
                  eventId: randomUUID(),
                  requestId: randomUUID(),
                  occurredAt: new Date().toISOString(),
                  actorRef: "workforce-scim",
                  activeRole: "machine",
                  resourceType: "directory-" + kind.toLowerCase(),
                  resourceRef: ref,
                  scopeRef: "workforce",
                  action: "directory." + method.toLowerCase(),
                  outcome: "allowed",
                  reasonCode: recovery
                    ? "custodian-recovery-required"
                    : "provisioned",
                  sourceContext: "workforce-scim",
                  policyVersion: "workforce.v1",
                  retentionClass: "workforce",
                });
                if (method === "DELETE") return;
                const row = await first(
                  tx,
                  sql`SELECT ${columns} FROM ${table} r WHERE r.id=${ref}`,
                );
                return render(group, row);
              });
              if (result && "meta" in result)
                reply
                  .header("etag", result.meta.version)
                  .header("location", result.meta.location);
              return reply
                .code(method === "DELETE" ? 204 : method === "POST" ? 201 : 200)
                .send(result);
            } catch (e: any) {
              const code = e?.cause?.code ?? e?.code;
              const x =
                e instanceof ScimError
                  ? e
                  : code === "23505"
                    ? new ScimError(409, "uniqueness")
                    : new ScimError(503, "directoryUnavailable");
              return reply
                .code(x.status)
                .send({
                  schemas: [message + "Error"],
                  status: String(x.status),
                  detail: x.kind,
                  ...(x.status === 400 || x.status === 409
                    ? { scimType: x.kind }
                    : {}),
                });
            }
          },
        });
      }
    }
  });
}
