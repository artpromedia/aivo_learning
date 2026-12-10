import { createHash } from "node:crypto";
import { chmodSync, mkdirSync, readFileSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { test as playwrightTest } from "@playwright/test";
import { aliasFailure, fixtureManifest, type FixtureManifestEntry } from "./fixture-manifest.ts";

export type InvitationKind = "identity" | "collaboration";
export type InvitationAlias =
  | "invite.identity_new_account"
  | "invite.collaboration_existing_account";

export interface LeasedInvitation {
  token: () => string;
  fingerprint: string;
  expiresAt: string;
  kind: InvitationKind;
  alias: InvitationAlias;
  recipientEmail: string;
  masked: string;
  release(): Promise<void>;
  revoke(): Promise<void>;
  toJSON(): { alias: string; fingerprint: string; masked: string; expiresAt: string };
}

export function maskToken(token: string): string {
  return `${token.slice(0, 4)}…${token.length}`;
}

export function redactTokens(text: string, tokens: readonly string[]): string {
  return tokens.reduce((value, token) => (token ? value.split(token).join("[REDACTED]") : value), text);
}

const UUID_SEGMENT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Path segments longer than this that are not UUIDs are treated as secrets (tokens, hashes). */
const OPAQUE_SEGMENT_LENGTH = 24;

/**
 * A request URL reduced to what a diagnostic may carry: the API pathname only.
 * The query string is dropped whole (invitation tokens travel there), every
 * registered token is redacted, and any long non-UUID segment is collapsed to
 * `[opaque]` so a token embedded in a path never reaches an attachment either.
 * Returns null for anything that is not an `/api/` request on any origin.
 */
export function safeApiPathname(rawUrl: string, tokens: readonly string[]): string | null {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return null;
  }
  if (!url.pathname.startsWith("/api/")) return null;
  return redactTokens(url.pathname, tokens)
    .split("/")
    .map((segment) => (segment.length > OPAQUE_SEGMENT_LENGTH && !UUID_SEGMENT.test(segment) ? "[opaque]" : segment))
    .join("/");
}

/**
 * The same reduction for a page navigation: pathname only, query dropped,
 * registered tokens redacted, long opaque segments collapsed. Invitation links
 * carry their token in the query or in a path segment, so nothing else of a
 * document URL may reach an attachment.
 */
export function safeDocumentPathname(rawUrl: string, tokens: readonly string[]): string | null {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  return redactTokens(url.pathname, tokens)
    .split("/")
    .map((segment) => (segment.length > OPAQUE_SEGMENT_LENGTH && !UUID_SEGMENT.test(segment) ? "[opaque]" : segment))
    .join("/");
}

function formatBytes(bytes: number): string {
  if (bytes < 1000) return `${bytes}B`;
  if (bytes < 1_000_000) return `${(bytes / 1000).toFixed(1)}kB`;
  return `${(bytes / 1_000_000).toFixed(1)}MB`;
}

/**
 * What a journey's requests did, one line each, without a trace.
 *
 * Tracing is off for the invitation journeys (a trace keeps token-bearing URLs
 * and bodies verbatim), and the summary they attached instead listed only
 * `<status> <method> <path>` for requests that had answered. On Deploy —
 * Staging #1266 the page waited more than 15 s on one request, and the summary
 * could not say which: an unanswered request was absent from it, and an
 * answered one carried neither its duration nor its size (the slow ones were
 * 0.5 to 1.2 MB invitation lists).
 *
 * Lines keep the `<status> <method> <path>` prefix and add the time from
 * request start to the end of the body and the encoded body size. A request
 * that never finished is listed last, with how long it had been outstanding.
 * Callers pass paths already reduced by `safeApiPathname` /
 * `safeDocumentPathname`; this ledger never sees a URL.
 */
export interface NetworkLedger {
  started(key: object, method: string, pathname: string): void;
  answered(key: object, status: number): void;
  finished(key: object): void;
  sized(key: object, bodyBytes: number): void;
  failed(key: object, errorText: string): void;
  lines(): string[];
}

export function createNetworkLedger(now: () => number = Date.now): NetworkLedger {
  interface Entry {
    method: string;
    pathname: string;
    startedAt: number;
    status: number | null;
    answeredAt: number | null;
    endedAt: number | null;
    bodyBytes: number | null;
    error: string | null;
  }
  const entries = new Map<object, Entry>();
  const ended: Entry[] = [];
  const end = (entry: Entry) => {
    if (entry.endedAt !== null) return;
    entry.endedAt = now();
    ended.push(entry);
  };
  return {
    started(key, method, pathname) {
      entries.set(key, { method, pathname, startedAt: now(), status: null, answeredAt: null, endedAt: null, bodyBytes: null, error: null });
    },
    answered(key, status) {
      const entry = entries.get(key);
      if (!entry || entry.answeredAt !== null) return;
      entry.status = status;
      entry.answeredAt = now();
    },
    finished(key) {
      const entry = entries.get(key);
      if (entry) end(entry);
    },
    sized(key, bodyBytes) {
      const entry = entries.get(key);
      if (entry && Number.isFinite(bodyBytes) && bodyBytes >= 0) entry.bodyBytes = bodyBytes;
    },
    failed(key, errorText) {
      const entry = entries.get(key);
      if (!entry) return;
      entry.error = errorText || "request failed";
      end(entry);
    },
    lines() {
      const at = now();
      const done = ended.map((entry) => {
        const elapsed = `${entry.endedAt! - entry.startedAt}ms`;
        if (entry.error) return `ERR ${entry.method} ${entry.pathname} (${entry.error}) after ${elapsed}`;
        const size = entry.bodyBytes === null ? "" : ` ${formatBytes(entry.bodyBytes)}`;
        return `${entry.status ?? "???"} ${entry.method} ${entry.pathname} ${elapsed}${size}`;
      });
      const open = [...entries.values()]
        .filter((entry) => entry.endedAt === null)
        .map((entry) =>
          entry.answeredAt === null
            ? `PENDING ${entry.method} ${entry.pathname} unanswered after ${at - entry.startedAt}ms`
            : `${entry.status} ${entry.method} ${entry.pathname} headers after ${entry.answeredAt - entry.startedAt}ms, body unfinished after ${at - entry.startedAt}ms`,
        );
      return [...done, ...open];
    },
  };
}

function tokenFingerprint(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex").slice(0, 16);
}

export function validateInvitationExpiry(expiresAt: string, now = Date.now()): void {
  const expiry = Date.parse(expiresAt);
  if (!Number.isFinite(expiry) || expiry < now + 2 * 60_000) {
    throw new Error(`fixture controller returned an invitation expiry that is not at least two minutes ahead (${expiresAt})`);
  }
}

export function invitationNamespace(base: string, consumer: string, attempt: number): string {
  return `${base}-web-${consumer.replace(/[^a-zA-Z0-9_-]/g, "-")}-a${attempt}`;
}

function aliasFor(kind: InvitationKind): InvitationAlias {
  return kind === "identity" ? "invite.identity_new_account" : "invite.collaboration_existing_account";
}

function requireEnvironment(manifest: NonNullable<ReturnType<typeof fixtureManifest>>): string {
  const base = process.env.E2E_BASE_URL;
  if (!base) throw new Error("E2E_BASE_URL is required to lease an invitation");
  if (!process.env.FIXTURE_AUTH_TOKEN) throw new Error("FIXTURE_AUTH_TOKEN is required to lease an invitation");
  if (!process.env.E2E_STAGING_PARENT_EMAIL && !process.env.MAESTRO_PARENT_EMAIL) {
    throw new Error("E2E_STAGING_PARENT_EMAIL is required to lease an invitation");
  }
  if (!process.env.E2E_STAGING_PARENT_PASSWORD && !process.env.MAESTRO_PARENT_PASSWORD) {
    throw new Error("E2E_STAGING_PARENT_PASSWORD is required to lease an invitation");
  }
  if (!manifest.lease.namespace) throw new Error("journey fixture manifest has no lease namespace");
  return base.replace(/\/+$/, "");
}

function readSecretFile(file: string, envName: string): string {
  const lines = readFileSync(file, "utf8").split(/\r?\n/);
  const line = lines.find((entry) => entry.startsWith(`${envName}=`));
  if (!line) throw new Error(`fixture controller did not return ${envName}`);
  return line.slice(envName.length + 1);
}

/**
 * Upper bound for ONE controller invocation (renew or cleanup). The
 * controller's HTTP retry policy waits out a 429's Retry-After (≤ 60 s against
 * family-svc's one-minute window) inside a 180 s per-request budget, so a
 * healthy run that hits one rate-limit window still finishes well inside
 * this; a run that needs more is a saturated environment and must fail HERE,
 * with the controller's own diagnostics, rather than as a bare Playwright
 * timeout. Setup + journey + teardown fit the invitation test timeout
 * (utils/invitation-fixtures.ts) with this bound applied twice.
 */
export const CONTROLLER_TIMEOUT_MS = 90_000;
/** After SIGTERM (the controller cancels in-flight waits and exits), the hard stop. */
const CONTROLLER_KILL_GRACE_MS = 15_000;
/** Tail of the controller's stderr kept for diagnostics (templates, counts, retry lines — never values). */
const CONTROLLER_LOG_TAIL_CHARS = 16_000;

/**
 * Run one controller verb and return its (token-redacted) stderr.
 *
 * Bounded and lifetime-tied: Playwright restarts the worker after a failed
 * test, and a controller still running at that point used to survive as an
 * ORPHAN — still logging in, still reading leases, still drawing on the same
 * staging rate-limit buckets as the next test's renew. Deploy — Staging #1069
 * cascaded exactly that way: one renew crossed the test timeout and every
 * later invitation setup was rate-limited into its own. The child is killed
 * when the worker exits and when the bound elapses (SIGTERM first: the
 * controller releases what it holds on that signal; SIGKILL after the grace).
 */
async function runController(
  args: string[],
  env: NodeJS.ProcessEnv,
  tokens: readonly string[] = [],
  timeoutMs: number = CONTROLLER_TIMEOUT_MS,
): Promise<string> {
  const verb = args[0] ?? "controller";
  const startedAt = Date.now();
  return new Promise<string>((resolve, reject) => {
    const child = spawn(process.execPath, ["--experimental-strip-types", "scripts/ops/staging-fixture-controller.mts", ...args], {
      cwd: path.resolve(__dirname, "../.."),
      env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stderr = "";
    let timedOut = false;
    const killOnWorkerExit = () => {
      child.kill("SIGTERM");
    };
    process.once("exit", killOnWorkerExit);
    const hardStop = setTimeout(() => child.kill("SIGKILL"), timeoutMs + CONTROLLER_KILL_GRACE_MS);
    const softStop = setTimeout(() => {
      timedOut = true;
      child.kill("SIGTERM");
    }, timeoutMs);
    const settle = () => {
      clearTimeout(softStop);
      clearTimeout(hardStop);
      process.off("exit", killOnWorkerExit);
    };
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
      if (stderr.length > CONTROLLER_LOG_TAIL_CHARS * 2) stderr = stderr.slice(-CONTROLLER_LOG_TAIL_CHARS);
    });
    child.stdout.resume();
    child.on("error", (err) => {
      settle();
      reject(err);
    });
    child.on("close", (code, signal) => {
      settle();
      const log = redactTokens(stderr.slice(-CONTROLLER_LOG_TAIL_CHARS), tokens);
      if (code === 0) return resolve(log);
      const elapsed = Math.round((Date.now() - startedAt) / 1000);
      if (timedOut) {
        return reject(
          new Error(
            `fixture controller ${verb} did not finish within ${timeoutMs / 1000}s (stopped after ${elapsed}s` +
              `${signal ? ` by ${signal}` : `, exit ${String(code)}`}) — the staging fixture routes or rate-limit budget are not keeping up; ` +
              `controller output follows:\n${log}`,
          ),
        );
      }
      reject(new Error(`fixture controller ${verb} exited ${signal ?? String(code)} after ${elapsed}s: ${log}`));
    });
  });
}

/**
 * The lease a web COLLABORATION invitation holds. A mobile invitations shard
 * holds `invite.collaboration` exclusively across its device flow (its
 * preflight takes it), and a run that rotates the invitation while another
 * owner holds it would revoke the invitation that flow is about to accept.
 * The web lease used to take no lease at all, so a web run that overlapped a
 * shard was REFUSED (`blocked: renew without a lane …`). It now takes the
 * lease the same way, under its own lane: `renew --lane <web lane>
 * --lease-resources invite.collaboration --lease-wait-seconds N` WAITS (bounded)
 * for a holder to finish, rotates, and keeps the lease after it returns; the
 * journey accepts the invitation under it; `cleanup` with the same lane
 * revokes what is left and releases it. Cleanup stays scoped to this one
 * resource (one lease read, not twelve: every read draws on the web pod's
 * unauthenticated family-svc bucket, 120/min).
 *
 * The identity invitation goes to a fresh derived address each time, so no
 * other lane can consume it; it takes no lease, and its cleanup's release pass
 * over this scope is an idempotent no-op.
 */
export const WEB_INVITATION_LEASE_SCOPE = "invite.collaboration";

/** Default bounded wait for a live holder of the collaboration lease. */
export const DEFAULT_INVITATION_LEASE_WAIT_SECONDS = 180;
/** Upper bound an override may ask for (a mobile shard can hold the lease far longer; past this, fail and say so). */
export const MAX_INVITATION_LEASE_WAIT_SECONDS = 900;

/**
 * Seconds a collaboration renew waits for the lease (E2E_INVITATION_LEASE_WAIT_SECONDS,
 * default 180). A value that is not a whole number in [0, 900] fails the lease
 * with that reason instead of being guessed at.
 */
export function invitationLeaseWaitSeconds(env: NodeJS.ProcessEnv = process.env): number {
  const raw = env.E2E_INVITATION_LEASE_WAIT_SECONDS;
  if (raw === undefined || raw.trim() === "") return DEFAULT_INVITATION_LEASE_WAIT_SECONDS;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0 || n > MAX_INVITATION_LEASE_WAIT_SECONDS) {
    throw new Error(
      `E2E_INVITATION_LEASE_WAIT_SECONDS=${raw} is not a whole number of seconds between 0 and ${MAX_INVITATION_LEASE_WAIT_SECONDS}`,
    );
  }
  return n;
}

/**
 * The controller lane a web collaboration lease holds `invite.collaboration`
 * under: one per namespace (run, consumer, attempt), hashed so two long test
 * titles can never collapse onto the same lane, and stable so the renew and
 * the cleanup (two processes) are recognised as the same owner.
 */
export function invitationLane(namespace: string): string {
  return `web-inv-${createHash("sha256").update(namespace, "utf8").digest("hex").slice(0, 16)}`;
}

/** The controller arguments for one web invitation verb. */
export function invitationControllerArgs(
  verb: "renew" | "cleanup",
  kind: InvitationKind,
  opts: { base: string; namespace: string; secretFile?: string; manifestFile?: string; leaseWaitSeconds?: number },
): string[] {
  const args = [verb, "--base", opts.base, "--only", aliasFor(kind), "--platform", "web", "--namespace", opts.namespace];
  if (kind === "collaboration") args.push("--lane", invitationLane(opts.namespace));
  if (verb === "renew") {
    if (kind === "collaboration") {
      args.push("--lease-resources", WEB_INVITATION_LEASE_SCOPE, "--lease-wait-seconds", String(opts.leaseWaitSeconds ?? 0));
    }
    if (opts.secretFile) args.push("--secrets-out", opts.secretFile);
    if (opts.manifestFile) args.push("--manifest-out", opts.manifestFile);
  } else {
    args.push("--lease-resources", WEB_INVITATION_LEASE_SCOPE);
  }
  return args;
}

/** Give the running Playwright test the lease wait on top of its budget (no-op outside a test). */
function extendCurrentTestTimeout(ms: number): void {
  if (ms <= 0) return;
  try {
    const info = playwrightTest.info();
    if (info.timeout > 0) info.setTimeout(info.timeout + ms);
  } catch {
    // Not inside a Playwright test (unit tests, scripts): nothing to extend.
  }
}

export type InvitationControllerRunner = (
  args: string[],
  env: NodeJS.ProcessEnv,
  tokens?: readonly string[],
  timeoutMs?: number,
) => Promise<string>;

export interface LeaseInvitationOptions {
  consumer: string;
  attempt: number;
  runId: string;
  /** Receives each controller invocation's redacted output (e.g. as a test attachment). */
  diagnostics?: (name: string, body: string) => void | Promise<void>;
}

export async function leaseInvitation(
  kind: InvitationKind,
  opts: LeaseInvitationOptions,
  deps: { run?: InvitationControllerRunner } = {},
): Promise<LeasedInvitation> {
  const run = deps.run ?? runController;
  if (!process.env.JOURNEY_FIXTURE_MANIFEST) {
    throw new Error("JOURNEY_FIXTURE_MANIFEST is required to lease an invitation");
  }
  const manifest = fixtureManifest();
  if (!manifest) throw new Error("JOURNEY_FIXTURE_MANIFEST did not resolve a manifest");
  const base = requireEnvironment(manifest);
  const alias = aliasFor(kind);
  // A manifest can now load with named failed aliases (the journeys that do
  // not need them still run). An invitation whose own alias failed to
  // converge is never leased: the fixture set it rotates was not established.
  const notConverged = aliasFailure(manifest, alias);
  if (notConverged !== null) {
    throw new Error(`fixture alias "${alias}" is not verified (${notConverged}) — refusing to lease an invitation against it`);
  }
  const envName = kind === "identity" ? "MAESTRO_INVITE_TOKEN" : "MAESTRO_COLLAB_INVITE_TOKEN";
  const consumer = opts.consumer.replace(/[^a-zA-Z0-9_-]/g, "-");
  const namespace = invitationNamespace(manifest.lease.namespace, consumer, opts.attempt);
  const directory = path.join(tmpdir(), `aivo-e2e-${opts.runId.replace(/[^a-zA-Z0-9_-]/g, "-")}`);
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const secretFile = path.join(directory, `${alias.replaceAll(".", "-")}-${Date.now()}-${process.pid}.env`);
  const manifestFile = path.join(directory, `${alias.replaceAll(".", "-")}-${Date.now()}-${process.pid}.json`);
  const controllerEnv: NodeJS.ProcessEnv = { ...process.env, E2E_BASE_URL: base };
  const report = async (name: string, body: string) => {
    if (body.trim()) await opts.diagnostics?.(name, body);
  };
  const holdsLease = kind === "collaboration";
  const leaseWaitSeconds = holdsLease ? invitationLeaseWaitSeconds() : 0;
  let released = false;
  // release() and revoke() are the same controller verb: cleanup revokes the
  // pending per-run invitation, releases the grant its acceptance produced
  // and, for a collaboration lease, gives invite.collaboration back.
  let token = "";
  const cleanup = async () => {
    if (released) return;
    released = true;
    let log = "";
    try {
      log = await run(invitationControllerArgs("cleanup", kind, { base, namespace }), controllerEnv, token ? [token] : []);
    } catch (err) {
      await report(`fixture-controller-cleanup-${kind}`, err instanceof Error ? err.message : String(err));
      throw err;
    }
    await report(`fixture-controller-cleanup-${kind}`, log);
  };
  /**
   * A collaboration renew may have taken invite.collaboration before it
   * failed (a rotation error, a bad secrets file, an expiry too close): the
   * lease would otherwise stand until its TTL and refuse every mobile
   * invitations shard. Release it on every failed setup, then report the
   * setup's own error.
   */
  const releaseAfterFailedSetup = async (err: unknown): Promise<never> => {
    if (holdsLease) {
      try {
        await cleanup();
      } catch {
        // Reported as a diagnostic by cleanup(); the setup error is the one to surface.
      }
    }
    throw err;
  };
  // The bounded lease wait is extra time this test may spend before its journey.
  extendCurrentTestTimeout(leaseWaitSeconds * 1000);
  let leasedManifest: {
    lease?: { expiresAt?: string; namespace?: string; platform?: string };
    entries?: FixtureManifestEntry[];
  } = {};
  try {
    try {
      let renewLog = "";
      try {
        renewLog = await run(
          invitationControllerArgs("renew", kind, { base, namespace, secretFile, manifestFile, leaseWaitSeconds }),
          controllerEnv,
          [],
          CONTROLLER_TIMEOUT_MS + leaseWaitSeconds * 1000,
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        await report(`fixture-controller-renew-${kind}`, message);
        if (holdsLease && /invite\.collaboration/.test(message) && /lease-held|could not take/.test(message)) {
          throw new Error(
            `the web collaboration invitation waited ${leaseWaitSeconds}s for the ${WEB_INVITATION_LEASE_SCOPE} lease and another lane ` +
              `(a mobile invitations shard or another web worker) still holds it — raise E2E_INVITATION_LEASE_WAIT_SECONDS ` +
              `(max ${MAX_INVITATION_LEASE_WAIT_SECONDS}) or schedule the runs apart; controller output follows:\n${message}`,
          );
        }
        throw err;
      }
      await report(`fixture-controller-renew-${kind}`, renewLog);
      chmodSync(secretFile, 0o600);
      token = readSecretFile(secretFile, envName);
    } finally {
      try {
        unlinkSync(secretFile);
      } catch {
        // The controller may fail before creating the file.
      }
    }
    try {
      leasedManifest = JSON.parse(readFileSync(manifestFile, "utf8")) as typeof leasedManifest;
    } finally {
      try {
        unlinkSync(manifestFile);
      } catch {
        // The controller may fail before creating the file.
      }
    }
  } catch (err) {
    return releaseAfterFailedSetup(err);
  }
  const entry = manifest.entries.find((candidate) => candidate.alias === alias);
  const leasedEntry = leasedManifest.entries?.find((candidate) => candidate.alias === alias);
  const recipientEmail =
    leasedEntry?.resolvedIds?.recipientEmail ??
    (kind === "identity"
      ? `${process.env.E2E_STAGING_PARENT_EMAIL ?? process.env.MAESTRO_PARENT_EMAIL}+new`
      : (process.env.E2E_STAGING_COLLAB_EMAIL ??
        (() => {
          const parent = process.env.E2E_STAGING_PARENT_EMAIL ?? process.env.MAESTRO_PARENT_EMAIL ?? "";
          const at = parent.indexOf("@");
          return at < 0
            ? `${parent}+e2e-collab`
            : `${parent.slice(0, at)}+e2e-collab@${parent.slice(at + 1)}`;
        })()));
  const expiresAt = leasedManifest.lease?.expiresAt ?? String(entry?.expectedState?.expiresAt ?? "");
  try {
    validateInvitationExpiry(expiresAt);
    // The UI signs in as the converged recipient. Renew rotates the token
    // and invitation ID, never the learner or account. Refuse a mixed lease
    // before the browser or Clerk API sees it, then release our own lane.
    const original = entry?.resolvedIds;
    const renewed = leasedEntry?.resolvedIds;
    if (kind === "collaboration" && (controllerEnv.E2E_STAGING_COLLAB_CLERK_TEST === "1" ||
        original?.recipientClerkTestAddress === "true" || renewed?.recipientClerkTestAddress === "true")) {
      const stable = ["recipientEmail", "recipientUserId", "learnerId", "recipientTenantDoor"];
      if (entry?.verification.status !== "verified" || leasedEntry?.verification?.status !== "verified" ||
          original?.recipientClerkTestAddress !== "true" || renewed?.recipientClerkTestAddress !== "true" ||
          !["dual", "clerk"].includes(renewed.recipientTenantDoor) ||
          stable.some((key) => !original[key] || original[key] !== renewed[key]) ||
          leasedManifest.lease?.namespace !== namespace || leasedManifest.lease.platform !== "web" ||
          !token || leasedEntry.fingerprints?.[envName] !== `sha256:${tokenFingerprint(token).slice(0, 12)}`) {
        throw new Error("collab-lease-mismatch: the renewed invitation does not match the verified web fixture");
      }
    }
  } catch (err) {
    return releaseAfterFailedSetup(err);
  }
  const fingerprint = tokenFingerprint(token);
  const lease: LeasedInvitation = {
    token: () => token,
    fingerprint,
    expiresAt,
    kind,
    alias,
    recipientEmail,
    masked: maskToken(token),
    release: cleanup,
    revoke: cleanup,
    toJSON() {
      return { alias, fingerprint, masked: maskToken(token), expiresAt };
    },
  };
  return lease;
}
