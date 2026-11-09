import { createHash } from "node:crypto";
import { chmodSync, mkdirSync, readFileSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fixtureManifest } from "./fixture-manifest.ts";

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
async function runController(args: string[], env: NodeJS.ProcessEnv, tokens: readonly string[] = []): Promise<string> {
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
    const hardStop = setTimeout(() => child.kill("SIGKILL"), CONTROLLER_TIMEOUT_MS + CONTROLLER_KILL_GRACE_MS);
    const softStop = setTimeout(() => {
      timedOut = true;
      child.kill("SIGTERM");
    }, CONTROLLER_TIMEOUT_MS);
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
            `fixture controller ${verb} did not finish within ${CONTROLLER_TIMEOUT_MS / 1000}s (stopped after ${elapsed}s` +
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
 * The lease scope a web invitation cleanup reconciles. The web lease never
 * ACQUIRES a mutable lease (rotation is lane-exclusive by scheduling — see
 * scripts/ops/staging-fixture-controller.md, invite.collaboration_existing_account),
 * so the release pass is idempotent whatever its scope; left unscoped it
 * reconciled every resource in required-state.yaml — twelve unauthenticated
 * fixture-lease reads per test teardown, all drawn from the one web-pod bucket
 * family-svc counts unauthenticated requests against (120/min). Scoped to the
 * invitations domain the mobile invitations shard holds, it is one read.
 */
export const WEB_INVITATION_LEASE_SCOPE = "invite.collaboration";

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
): Promise<LeasedInvitation> {
  if (!process.env.JOURNEY_FIXTURE_MANIFEST) {
    throw new Error("JOURNEY_FIXTURE_MANIFEST is required to lease an invitation");
  }
  const manifest = fixtureManifest();
  if (!manifest) throw new Error("JOURNEY_FIXTURE_MANIFEST did not resolve a manifest");
  const base = requireEnvironment(manifest);
  const alias = aliasFor(kind);
  const envName = kind === "identity" ? "MAESTRO_INVITE_TOKEN" : "MAESTRO_COLLAB_INVITE_TOKEN";
  const consumer = opts.consumer.replace(/[^a-zA-Z0-9_-]/g, "-");
  const namespace = invitationNamespace(manifest.lease.namespace, consumer, opts.attempt);
  const directory = path.join(tmpdir(), `aivo-e2e-${opts.runId.replace(/[^a-zA-Z0-9_-]/g, "-")}`);
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const secretFile = path.join(directory, `${alias.replaceAll(".", "-")}-${Date.now()}-${process.pid}.env`);
  const manifestFile = path.join(directory, `${alias.replaceAll(".", "-")}-${Date.now()}-${process.pid}.json`);
  const controllerEnv = { ...process.env, E2E_BASE_URL: base };
  const report = async (name: string, body: string) => {
    if (body.trim()) await opts.diagnostics?.(name, body);
  };
  let token: string;
  try {
    let renewLog = "";
    try {
      renewLog = await runController(
        [
          "renew",
          "--base",
          base,
          "--only",
          alias,
          "--platform",
          "web",
          "--namespace",
          namespace,
          "--secrets-out",
          secretFile,
          "--manifest-out",
          manifestFile,
        ],
        controllerEnv,
      );
    } catch (err) {
      await report(`fixture-controller-renew-${kind}`, err instanceof Error ? err.message : String(err));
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
  let leasedManifest: { lease?: { expiresAt?: string }; entries?: Array<{ alias: string; resolvedIds?: Record<string, string> }> } = {};
  try {
    leasedManifest = JSON.parse(readFileSync(manifestFile, "utf8")) as typeof leasedManifest;
  } finally {
    try {
      unlinkSync(manifestFile);
    } catch {
      // The controller may fail before creating the file.
    }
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
  validateInvitationExpiry(expiresAt);
  const fingerprint = tokenFingerprint(token);
  let released = false;
  // release() and revoke() are the same controller verb: cleanup revokes the
  // pending per-run invitation and releases the grant its acceptance produced.
  const cleanup = async () => {
    if (released) return;
    released = true;
    let log = "";
    try {
      log = await runController(
        [
          "cleanup",
          "--base",
          base,
          "--only",
          alias,
          "--platform",
          "web",
          "--namespace",
          namespace,
          "--lease-resources",
          WEB_INVITATION_LEASE_SCOPE,
        ],
        controllerEnv,
        [token],
      );
    } catch (err) {
      await report(`fixture-controller-cleanup-${kind}`, err instanceof Error ? err.message : String(err));
      throw err;
    }
    await report(`fixture-controller-cleanup-${kind}`, log);
  };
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
