#!/usr/bin/env node
/**
 * Comms-svc audit (production-readiness sweep, W1-followup).
 *
 * W1 flagged comms-svc as the top suspect service (24 endpoints across email,
 * push, in-app, and message routes). This script enforces the contract that
 * each send/notification endpoint either:
 *   - actually invokes a provider client (Postmark/Resend/SES/SendGrid/Twilio/
 *     FCM/APNs/Expo push), OR
 *   - writes to a durable outbox/queue (email-outbox / messages table / etc.),
 *   - returns a typed "channel_disabled" / "dev_mode" / "no_devices" status
 *     when the provider is unavailable (NOT a synthetic { status: "sent" }).
 *
 * It also walks the parent/teacher/therapist/caregiver web surfaces for the
 * messaging + notifications UI and verifies:
 *   - send-message buttons call a real lib/api method (not bare fetch with
 *     wrong URLs, and not setState-only).
 *   - mark-as-read calls hit the same store the reads come from.
 *   - notification preference editors fetch initial state (not hardcoded
 *     literals that mask backend disagreement).
 *
 * Also asserts: email templates referenced by routes exist in templates.ts,
 * push-token registration is backed by a real DB table (device_tokens), and
 * no route hardcodes a delivery-status enum that always says "delivered".
 *
 * Severity:
 *   P0  send endpoint returns fake success without provider/outbox call
 *   P0  read store ≠ write store (UI reads from /threads but writes to /msgs)
 *   P0  UI hardcodes the initial state of a preference editor (W1 evidence)
 *   P1  send endpoint missing an emitCommsAudit / outbound audit event
 *   P1  send endpoint references a template id that templates.ts doesn't know
 *   P2  reply.send shape uses always-"delivered" literal without provider check
 */
import { readFileSync, readdirSync, statSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, relative, dirname, sep } from "node:path";
import { fileURLToPath } from "node:url";

// ── CLI -----------------------------------------------------------------
const argv = process.argv.slice(2);
const JSON_OUT = argv.includes("--json");
const QUIET = argv.includes("--quiet");
const SCRIPT_NAME = "check-comms-audit";
const FINDINGS_FILE = ".sweep/findings-comms-audit.json";

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, "..");

// ── shared file walker (memoized) --------------------------------------
const _walkCache = new Map();
const EXCLUDED_DIRS = new Set([
  "node_modules", ".next", ".turbo", "dist", "build", ".git",
  "coverage", "__tests__", "__mocks__", ".storybook", ".sweep",
  "tests", "test", "e2e",
]);
const EXCLUDED_PATH_FRAGMENTS = [
  // path-substring exclusions (after normalising to forward slashes)
  "/e2e/", "/docs/", "/design_handoff_aivo_lms/",
  "/infra/k8s/", "/ops/", "/.github/",
];
const EXCLUDED_FILENAME_PATTERNS = [
  /\.test\.tsx?$/, /\.spec\.tsx?$/, /\.stories\.tsx?$/, /\.d\.ts$/,
];

function walkFiles(dir, predicate) {
  const cacheKey = `${dir}::${predicate?.toString() ?? "all"}`;
  if (_walkCache.has(cacheKey)) return _walkCache.get(cacheKey);
  const out = [];
  if (!existsSync(dir)) {
    _walkCache.set(cacheKey, out);
    return out;
  }
  const stack = [dir];
  while (stack.length) {
    const cur = stack.pop();
    let entries;
    try {
      entries = readdirSync(cur, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      const full = join(cur, e.name);
      const norm = full.split(sep).join("/");
      if (e.isDirectory()) {
        if (EXCLUDED_DIRS.has(e.name)) continue;
        if (EXCLUDED_PATH_FRAGMENTS.some((f) => (norm + "/").includes(f))) continue;
        stack.push(full);
      } else if (e.isFile()) {
        if (EXCLUDED_FILENAME_PATTERNS.some((p) => p.test(e.name))) continue;
        if (EXCLUDED_PATH_FRAGMENTS.some((f) => norm.includes(f))) continue;
        // also skip per-script directories the convention exempts
        if (norm.includes("/scripts/check-")) continue;
        if (norm.match(/\/(apps|packages)\/[^/]+\/scripts\//)) continue;
        if (!predicate || predicate(full, e.name)) out.push(full);
      }
    }
  }
  _walkCache.set(cacheKey, out);
  return out;
}

const isTs = (_full, name) => /\.(ts|tsx)$/.test(name);

// ── allowlist ----------------------------------------------------------
// Files/paths intentionally exempt from the per-endpoint provider check.
// Each entry must include a justification comment.
const ALLOW_FILES = new Set([
  // health check route has no send semantics
  "services/comms-svc/src/routes/health.ts",
  // schemas-only module: declares zod/JSON shapes, never sends
  "services/comms-svc/src/routes/schemas.ts",
  // webhook *inbound* receiver — it reconciles provider events, doesn't send
  "services/comms-svc/src/routes/webhook-email-events.ts",
  // SSE inbox stream — multiplexes already-persisted notifications, not a send
  "services/comms-svc/src/routes/inbox-stream.ts",
]);

// Endpoint paths where a "queued" / "dev_mode" / "channel_disabled" /
// "no_devices" terminal status is allowed because the route does enforce
// a real fallback contract (provider unavailable in dev or no devices).
// These are still required to invoke a provider OR an outbox helper.
const PROVIDER_HELPERS = [
  // email path
  "sendEmail", "sendBatchEmails", "sendTemplateEmail",
  // sms / push
  "sendSms", "isSmsConfigured",
  "defaultPushRouter", "sendApns", "sendFcm", "sendPush", "sendExpoPush",
  // in-app / outbox / db write fallback
  "enqueueRawEmail", "enqueueTemplateEmail",
  "insert(", ".insert(", "drizzle", "drainOutbox",
  "registerDeviceToken", "deleteDeviceToken",
  "renderTemplate", // template rendering implies email composition path
  // realtime publishing
  "getRealtimeBus", "publish",
];
const PROVIDER_RE = new RegExp(
  "\\b(" + PROVIDER_HELPERS.map((s) => s.replace(/[.()]/g, "\\$&")).join("|") + ")",
);

// ── findings collector --------------------------------------------------
const findings = [];
function record(severity, file, line, message, evidence) {
  findings.push({
    severity,
    file: relative(ROOT, file).split(sep).join("/"),
    line: line || 0,
    message,
    evidence: (evidence || "").slice(0, 200),
  });
}

function readSafe(p) {
  try {
    return readFileSync(p, "utf8");
  } catch {
    return null;
  }
}

// ── 1. Walk comms-svc routes -------------------------------------------
const ROUTES_DIR = join(ROOT, "services", "comms-svc", "src", "routes");
const routeFiles = walkFiles(ROUTES_DIR, isTs);

// Match Fastify route declarations: app.<method>("/path"… for send/notify
// endpoints. We split each file into per-handler chunks so a missing
// provider call in one handler doesn't get masked by another handler's
// sendEmail call elsewhere in the file.
const ROUTE_DECL_RE =
  /\bapp\.(get|post|put|patch|delete)\s*\(\s*["'`]([^"'`]+)["'`]/g;

function getEndpointKind(method, path) {
  // Only POST/PUT endpoints that look like a *send* path get the strict
  // provider check. GETs are reads; preference PUTs we treat separately.
  const m = method.toUpperCase();
  if (m === "GET") return "read";
  if (m === "DELETE") return "delete";
  if (/\/(preferences|prefs)\b/i.test(path)) return "preferences";
  if (
    /\/(send|email|sms|push|notify|invite|alert|reminder|reset|verify|nudge|mfa|in-app)/i.test(
      path,
    )
  ) {
    return "send";
  }
  if (/\/devices\b/i.test(path)) return "device";
  if (/\/internal\//i.test(path)) return "send";
  // /threads, /messages, /notifications listing
  if (/\/(threads|messages|notifications)\b/i.test(path) && m !== "GET") {
    return "write";
  }
  return "other";
}

function sliceHandlers(text) {
  // crude but adequate: every match of app.<verb>("/…" starts a handler;
  // the handler body extends until the next app.<verb>( call or EOF.
  const matches = [...text.matchAll(ROUTE_DECL_RE)];
  const out = [];
  for (let i = 0; i < matches.length; i++) {
    const m = matches[i];
    const start = m.index;
    const end = i + 1 < matches.length ? matches[i + 1].index : text.length;
    out.push({
      method: m[1],
      path: m[2],
      start,
      end,
      body: text.slice(start, end),
      line: text.slice(0, start).split("\n").length,
    });
  }
  return out;
}

// Read templates.ts once to validate template-id references
const TEMPLATES_PATH = join(ROOT, "services", "comms-svc", "src", "lib", "templates.ts");
const templatesSrc = readSafe(TEMPLATES_PATH);
const KNOWN_TEMPLATES = new Set();
if (templatesSrc) {
  // case "foo": → "foo" is a recognised template id
  for (const m of templatesSrc.matchAll(/case\s+["'`]([A-Za-z0-9_-]+)["'`]\s*:/g)) {
    KNOWN_TEMPLATES.add(m[1]);
  }
}

// Stub-status literals that suggest a synthetic delivery state
const STUB_STATUS_RE = /\bstatus\s*:\s*["'`](delivered|sent)["'`]/;
const FAKE_QUEUED_RE = /return\s*\{\s*queued\s*:\s*true\s*\}/;

for (const file of routeFiles) {
  const relPath = relative(ROOT, file).split(sep).join("/");
  if (ALLOW_FILES.has(relPath)) continue;
  const text = readSafe(file);
  if (!text) continue;
  const handlers = sliceHandlers(text);
  for (const h of handlers) {
    const kind = getEndpointKind(h.method, h.path);
    const body = h.body;

    if (kind === "send") {
      // P0: no provider call AND no DB write AND no recognised fallback
      const hasProvider = PROVIDER_RE.test(body);
      // Recognised "honest fallback" returns — we still want a provider helper
      // imported, but if a handler short-circuits with dev_mode/disabled it's
      // not a stub. We only fail when NEITHER provider NOR honest fallback
      // exists.
      const hasHonestFallback =
        /\bstatus\s*:\s*["'`](dev_mode|channel_disabled|no_devices|failed|skipped)["'`]/.test(body);
      if (!hasProvider && !hasHonestFallback) {
        const firstReturn = body.match(/return\s*(reply\.[\w]+\([^)]*\))?\s*\{[^}]*\}/);
        record(
          "P0",
          file,
          h.line,
          `${h.method.toUpperCase()} ${h.path}: send endpoint has no provider call or outbox write`,
          firstReturn ? firstReturn[0] : body.slice(0, 200),
        );
      }
      // P0: fake { queued: true } literal with no DB write context
      if (FAKE_QUEUED_RE.test(body) && !hasProvider) {
        record(
          "P0",
          file,
          h.line + body.slice(0, body.search(FAKE_QUEUED_RE)).split("\n").length - 1,
          `${h.method.toUpperCase()} ${h.path}: returns bare { queued: true } without queue/provider`,
          body.match(FAKE_QUEUED_RE)?.[0],
        );
      }
      // P2: stub status literal "delivered" without provider gate
      if (STUB_STATUS_RE.test(body) && !hasProvider) {
        const m = body.match(STUB_STATUS_RE);
        record(
          "P2",
          file,
          h.line + body.slice(0, body.indexOf(m[0])).split("\n").length - 1,
          `${h.method.toUpperCase()} ${h.path}: hardcoded delivery status without provider check`,
          m[0],
        );
      }
      // P1: missing audit emission on outbound message
      const isInternal = /\/internal\//.test(h.path);
      const hasAudit =
        /\bemitCommsAudit\b/.test(body) ||
        /\baudit(Log|Event)?\s*\(/.test(body) ||
        /\binsertAudit\b/.test(body);
      // internal routes that *only* render+send an email get a softer rule:
      // we still want SOME audit. If the route is one of the public sends,
      // we require it strictly.
      if (!hasAudit && (h.path.startsWith("/api/comms/send") || h.path.startsWith("/api/comms/push") || h.path.startsWith("/api/comms/email"))) {
        record(
          "P1",
          file,
          h.line,
          `${h.method.toUpperCase()} ${h.path}: outbound send missing emitCommsAudit() call`,
          h.path,
        );
      }
      if (!hasAudit && isInternal) {
        // Most internal/* sends should still emit an audit but we don't fail
        // P0 here — track as P1 only if the route also has a renderTemplate
        // call (i.e. it's a real email path, not a stub-rejecting branch).
        if (/renderTemplate\s*\(/.test(body)) {
          record(
            "P1",
            file,
            h.line,
            `${h.method.toUpperCase()} ${h.path}: internal send path has no audit event`,
            h.path,
          );
        }
      }

      // P1: template-id references that templates.ts doesn't know
      if (templatesSrc) {
        for (const m of body.matchAll(/renderTemplate\s*\(\s*["'`]([A-Za-z0-9_-]+)["'`]/g)) {
          if (!KNOWN_TEMPLATES.has(m[1])) {
            const offset = body.indexOf(m[0]);
            record(
              "P1",
              file,
              h.line + body.slice(0, offset).split("\n").length - 1,
              `${h.method.toUpperCase()} ${h.path}: renderTemplate("${m[1]}") not declared in templates.ts`,
              m[0],
            );
          }
        }
      }
    }

    if (kind === "preferences" && (h.method.toUpperCase() === "PUT" || h.method.toUpperCase() === "POST")) {
      // PUT preferences must actually persist (look for an update/insert/upsert call)
      const persists = /\b(update|insert|upsert)\s*\(/.test(body) ||
        /\.set\s*\(/.test(body) ||
        /enqueueRaw|enqueueTemplate/.test(body);
      const fakeUpdate = /return\s*\{[^}]*status\s*:\s*["'`]updated["'`]/.test(body) && !persists;
      if (fakeUpdate) {
        record(
          "P0",
          file,
          h.line,
          `${h.method.toUpperCase()} ${h.path}: returns "updated" without persisting prefs`,
          body.match(/return\s*\{[^}]*status[^}]*\}/)?.[0]?.slice(0, 160),
        );
      }
    }
  }
}

// ── 2. Web UI checks ---------------------------------------------------
// For each role: parent/teacher/therapist/caregiver/learner — walk
// messages/* and notifications/* surfaces. Verify the page resolves to a
// component that calls a lib/api method (or fetch hitting comms-svc), and
// that mark-as-read goes through the same path the reads do.
const WEB_ROOT = join(ROOT, "apps", "web", "src");
const APP_ROOT = join(WEB_ROOT, "app");
const COMPONENTS_ROOT = join(WEB_ROOT, "components");
const PERSONAS = ["parent", "teacher", "therapist", "caregiver", "learner"];

function resolvePageSource(pageFile) {
  // Follow the first imported component back to its definition (1-hop only,
  // which is enough for the role/messages/page.tsx → MessagesView pattern).
  const src = readSafe(pageFile);
  if (!src) return { file: pageFile, src: "" };
  const importMatch = src.match(/import\s*\{?\s*([A-Z][\w]+)\s*\}?\s*from\s*["']([^"']+)["']/);
  if (!importMatch) return { file: pageFile, src };
  const importPath = importMatch[2];
  if (!importPath.startsWith("@/") && !importPath.startsWith(".")) return { file: pageFile, src };
  const resolved = importPath.startsWith("@/")
    ? join(WEB_ROOT, importPath.slice(2))
    : join(dirname(pageFile), importPath);
  for (const ext of [".tsx", ".ts", "/index.tsx", "/index.ts"]) {
    const candidate = resolved + ext;
    if (existsSync(candidate)) {
      const txt = readSafe(candidate);
      if (txt) return { file: candidate, src: txt };
    }
  }
  return { file: pageFile, src };
}

const KNOWN_WRONG_URLS = [
  // Discovered in W1: caregiver notifications UI PUTs the wrong path
  /\/api\/bff\/comms-svc\/api\/notifications\/preferences/,
  /\/api\/comms\/notifications\/preferences\b/,
];

const HARDCODED_PREFS_RE =
  /React\.useState\s*<[^>]*>\s*\(\s*\{\s*[a-zA-Z]+\s*:\s*(true|false)\s*,/;

for (const persona of PERSONAS) {
  for (const surface of ["messages", "notifications"]) {
    const pageFile = join(APP_ROOT, persona, surface, "page.tsx");
    if (!existsSync(pageFile)) continue;
    const { file, src } = resolvePageSource(pageFile);

    // P0: hardcoded preferences initial state (no fetch on mount)
    if (surface === "notifications") {
      const m = src.match(HARDCODED_PREFS_RE);
      if (m) {
        const line = src.slice(0, m.index).split("\n").length;
        // also check that there is no useResult(...prefs...) or fetch
        const fetchesOnMount =
          /useResult\s*\(\s*\(\)\s*=>\s*[\w.]*[Pp]ref/.test(src) ||
          /useEffect\s*\(\s*\(\)\s*=>\s*\{[\s\S]{0,500}fetch\([^)]*pref/i.test(src);
        if (!fetchesOnMount) {
          record(
            "P0",
            file,
            line,
            `${persona} notifications editor initial state hardcoded (does not fetch current prefs on mount)`,
            m[0].slice(0, 160),
          );
        }
      }
      // P0: known wrong PUT URL still wired into the UI
      for (const wrong of KNOWN_WRONG_URLS) {
        const wm = src.match(wrong);
        if (wm) {
          const line = src.slice(0, wm.index).split("\n").length;
          record(
            "P0",
            file,
            line,
            `${persona} notifications save uses wrong endpoint URL`,
            wm[0],
          );
        }
      }
    }

    if (surface === "messages") {
      // P0: send-message handler must call api.* (not bare fetch that bypasses
      // the lib/api adapter — that's how W1 found wrong URLs)
      const hasApiSend =
        /\bapi\.(sendMessage|sendThreadMessage|postMessage|createMessage)\b/.test(src) ||
        /\bapi\.(listMessages|listConversations|listThreads)\b/.test(src);
      const looksLikeMessenger = /sendMessage|composer|draft|onSend/i.test(src);
      if (looksLikeMessenger && !hasApiSend) {
        // Also accept a direct fetch to /api/comms/threads/.../messages
        const directFetch = /fetch\(\s*[`'"][^"'`]*\/api\/comms\/threads\/[^"'`]*\/messages/.test(src);
        if (!directFetch) {
          record(
            "P0",
            file,
            1,
            `${persona} messages UI has composer but does not call api.sendMessage (or POST /api/comms/threads/:id/messages)`,
            src.match(/onSend|composer|sendMessage/)?.[0] || "",
          );
        }
      }

      // P0: mark-as-read store ≠ message-read store. If the file calls
      // api.listMessages (reads from /api/comms/threads) but the
      // mark-as-read handler does something like setState only or a
      // different POST path, that's the read≠write defect from W1.
      const readsFromThreads =
        /api\.listMessages|\/api\/comms\/threads\/[^"'`]*\/messages/.test(src);
      const markReadCall = src.match(
        /(api\.\w*[Mm]ark[Rr]ead\w*|fetch\([^)]*\/(?:read|mark-read|seen))/,
      );
      if (readsFromThreads && markReadCall) {
        // Must hit /api/comms/threads/:id/read; otherwise read≠write
        if (
          !/\/api\/comms\/threads\/[^"'`]*\/read/.test(src) &&
          !/api\.(markThreadRead|markConversationRead|markRead)\b/.test(src)
        ) {
          const line = src.slice(0, markReadCall.index).split("\n").length;
          record(
            "P0",
            file,
            line,
            `${persona} messages: mark-as-read does not POST /api/comms/threads/:id/read (read store ≠ write store)`,
            markReadCall[0],
          );
        }
      }

      // P1: client-only "mark read" via setState (no network call)
      // If we see setUnread(0) or local state mutation without any api.* /
      // fetch nearby, that's an in-memory-only mark-read.
      const localMarkRead = src.match(
        /\b(set[A-Z]\w*Unread|setRead|setSeen|setNotifications)\s*\(/,
      );
      if (
        localMarkRead &&
        !/api\.\w*[Mm]ark\w*|api\.markRead|\/api\/comms\/threads\/[^"'`]*\/read|\/notifications\/[^"'`]*\/read/.test(
          src,
        )
      ) {
        const line = src.slice(0, localMarkRead.index).split("\n").length;
        record(
          "P1",
          file,
          line,
          `${persona} messages/notifications: mark-as-read is client-only (no api.* persistence)`,
          localMarkRead[0],
        );
      }
    }
  }
}

// ── 3. Push token store check ------------------------------------------
// device_tokens table must exist in @aivo/db schema and the registration
// helper must actually insert into it.
const SCHEMA_INDEX = join(ROOT, "packages", "db", "src", "schema", "index.ts");
const schemaIndex = readSafe(SCHEMA_INDEX);
if (schemaIndex && !/device_tokens/.test(schemaIndex)) {
  record(
    "P0",
    SCHEMA_INDEX,
    1,
    "packages/db schema/index.ts does not export device_tokens table (push tokens have no real store)",
    "",
  );
}
const DEVICE_TOKENS_LIB = join(
  ROOT, "services", "comms-svc", "src", "lib", "device-tokens.ts",
);
const deviceTokensSrc = readSafe(DEVICE_TOKENS_LIB);
if (deviceTokensSrc && !/\.insert\(\s*deviceTokens\b/.test(deviceTokensSrc)) {
  record(
    "P0",
    DEVICE_TOKENS_LIB,
    1,
    "device-tokens lib does not insert into deviceTokens table — push registration is in-memory",
    "",
  );
}

// ── 4. Read-vs-write store consistency check (server side) -------------
// The messages route file must read AND write through the same `messages`
// drizzle table. If the GET handlers query a different table from the
// POST handlers, that's the W1 read≠write defect at the API layer.
const MESSAGES_ROUTE = join(ROUTES_DIR, "messages.ts");
const messagesRouteSrc = readSafe(MESSAGES_ROUTE);
if (messagesRouteSrc) {
  const tablesRead = new Set(
    [...messagesRouteSrc.matchAll(/\.from\s*\(\s*([A-Za-z_][\w]*)\s*\)/g)].map((m) => m[1]),
  );
  const tablesWritten = new Set(
    [
      ...messagesRouteSrc.matchAll(/\.insert\s*\(\s*([A-Za-z_][\w]*)\s*\)/g),
      ...messagesRouteSrc.matchAll(/\.update\s*\(\s*([A-Za-z_][\w]*)\s*\)/g),
    ].map((m) => m[1]),
  );
  // The main `messages` table must appear in BOTH sets.
  if (tablesRead.size > 0 && tablesWritten.size > 0) {
    if (tablesRead.has("messages") && !tablesWritten.has("messages")) {
      record(
        "P0",
        MESSAGES_ROUTE,
        1,
        "messages route reads from `messages` table but never writes to it (read store ≠ write store)",
        `read: ${[...tablesRead].join(",")} | write: ${[...tablesWritten].join(",")}`,
      );
    }
    if (tablesWritten.has("messages") && !tablesRead.has("messages")) {
      record(
        "P0",
        MESSAGES_ROUTE,
        1,
        "messages route writes to `messages` table but never reads from it (read store ≠ write store)",
        `read: ${[...tablesRead].join(",")} | write: ${[...tablesWritten].join(",")}`,
      );
    }
  }
}

// ── output -------------------------------------------------------------
const summary = {
  total: findings.length,
  p0: findings.filter((f) => f.severity === "P0").length,
  p1: findings.filter((f) => f.severity === "P1").length,
  p2: findings.filter((f) => f.severity === "P2").length,
  p3: findings.filter((f) => f.severity === "P3").length,
};

const payload = {
  script: SCRIPT_NAME,
  ran_at: null,
  findings,
  summary,
};

// always write findings file
const findingsPath = join(ROOT, FINDINGS_FILE);
mkdirSync(dirname(findingsPath), { recursive: true });
writeFileSync(findingsPath, JSON.stringify(payload, null, 2) + "\n");

const failed = summary.p0 > 0 || summary.p1 > 0;
const banner = failed ? "FAIL" : "PASS";
const statusLine = `[${banner}] comms-svc audit: ${summary.total} findings (P0=${summary.p0} P1=${summary.p1} P2=${summary.p2} P3=${summary.p3})`;

if (JSON_OUT) {
  process.stdout.write(JSON.stringify(payload, null, 2) + "\n");
} else {
  if (!QUIET) process.stdout.write("comms-svc production-readiness audit\n");
  for (const f of findings) {
    process.stdout.write(`[${f.severity}] ${f.file}:${f.line}  ${f.message}\n`);
    if (f.evidence) process.stdout.write(`    > ${f.evidence}\n`);
  }
  process.stdout.write(statusLine + "\n");
}

process.exit(failed ? 1 : 0);
