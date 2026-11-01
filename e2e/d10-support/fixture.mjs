/**
 * SYNTHETIC family-service double, loopback only. Not live-service evidence.
 * The browser still uses shipping routes, signed sessions and the real BFF.
 * Control and event ledger live outside the application, never in production.
 */
import http from "node:http";

const roster = [
  { id: "d10-learner-a", name: "Alex Example" },
  { id: "d10-learner-b", name: "Blair Example" },
];
const allowed = new Set(roster.map((learner) => learner.id));
export const share = (id) => ({
  id: `share-${id}`, subjectKind: "support_card", subjectId: `card-${id}`,
  audience: "guardians", status: "active", ackStatus: "pending",
  preview: {
    strengths: [{ expression: { value: `${id === "d10-learner-a" ? "Alex" : "Blair"} enjoys creative problem solving.` } }],
    requests: [{ expression: { value: "Please allow quiet thinking time before answering." } }],
  },
  acknowledgedAt: null, createdByKind: "learner",
  createdAt: "2026-10-31T12:00:00Z", revokedAt: null,
});
const defaults = () => ({ roster: { mode: "ready" }, reads: {}, ack: { mode: "ready" } });
let state = defaults();
let events = [];
let held = [];
let receipts = {};
let nextId = 0;
const send = (res, status, body) => {
  if (res.destroyed) return;
  res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
  res.end(JSON.stringify(body));
};

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  let raw = "";
  for await (const chunk of req) raw += chunk;
  const body = raw ? JSON.parse(raw) : null;
  if (url.pathname === "/__control") {
    if (req.method === "POST") {
      if (body.reset) {
        held.forEach((item) => send(item.res, 503, { error: { code: "fixture_reset" } }));
        held = []; state = defaults(); events = []; receipts = {}; nextId = 0;
      }
      for (const key of ["roster", "reads", "ack"]) if (body[key] !== undefined) state[key] = body[key];
      if (body.release) {
        const selected = held.filter((item) => body.release === "all" || item.kind === body.release);
        held = held.filter((item) => !selected.includes(item));
        selected.forEach((item) => item.run());
      }
    }
    return send(res, 200, { state, events, held: held.map(({ event }) => event.id) });
  }
  const event = {
    id: ++nextId, method: req.method, path: url.pathname, body,
    actor: req.headers["x-aivo-user"] ?? null,
    role: req.headers["x-aivo-active-role"] ?? null,
    receivedAt: Date.now(), completedAt: null, responseStatus: null,
  };
  events.push(event);
  const reply = (status, data) => {
    event.completedAt = Date.now(); event.responseStatus = status;
    send(res, status, data);
  };
  // A single explicitly permitted fake parent and two fake learners. Unknown
  // actors/roles/relationships fail closed; tokens are never logged.
  if (event.actor !== "d10-parent-a" || event.role !== "parent") {
    return reply(403, { error: { code: "relationship_required" } });
  }
  let kind, setting, learnerId;
  if (url.pathname === "/api/family/activity-feed/d10-parent-a" && req.method === "GET") {
    kind = "roster"; setting = state.roster;
  } else {
    const match = url.pathname.match(/^\/api\/family\/learners\/([^/]+)\/voice\/(shared|shares\/([^/]+)\/acknowledge)$/);
    if (!match || !allowed.has(match[1])) return reply(404, { error: { code: "learner_not_permitted" } });
    learnerId = match[1];
    if (req.method === "GET" && match[2] === "shared") {
      kind = "read"; setting = state.reads[learnerId] ?? { mode: "ready" };
    } else if (req.method === "POST" && match[3] === `share-${learnerId}` && body?.status === "acknowledged") {
      kind = "ack"; setting = state.ack;
    } else return reply(400, { error: { code: "fixture_contract_mismatch" } });
  }
  const mode = setting.mode;
  const run = () => {
    if (mode === "error") return reply(500, { error: { code: "fixture_operational_failure" } });
    if (mode === "denied") return reply(403, { error: { code: "access_revoked" } });
    if (mode === "authorization_unavailable") return reply(403, { error: { code: "authorization_unavailable" } });
    if (kind === "roster") return reply(200, {
      learners: mode === "empty" ? [] : mode === "malformed" ? null : roster, activities: [],
    });
    if (kind === "read") return reply(200, { shares: mode === "empty" ? [] : [receipts[learnerId] ?? share(learnerId)] });
    const receipt = {
      ...share(learnerId), ackStatus: "acknowledged",
      acknowledgedAt: "2026-10-31T12:05:00Z",
      preview: { ...share(learnerId).preview, requests: [
        { expression: { value: "Canonical receipt: quiet thinking time acknowledged." } },
      ] },
    };
    receipts[learnerId] = receipt;
    return reply(200, { share: receipt });
  };
  if (setting.hold) held.push({ kind, event, run, res });
  else run();
}).listen(Number(process.env.D10_FIXTURE_PORT ?? 4311), "127.0.0.1", () => {
  console.log("D10 SYNTHETIC family fixture ready (loopback; fake permitted parent/learners)");
});
