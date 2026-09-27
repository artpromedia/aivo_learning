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

async function runController(args: string[], env: NodeJS.ProcessEnv, tokens: readonly string[] = []): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const child = spawn(process.execPath, ["--experimental-strip-types", "scripts/ops/staging-fixture-controller.mts", ...args], {
      cwd: path.resolve(__dirname, "../.."),
      env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stderr = "";
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    child.stdout.resume();
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) return resolve();
      reject(new Error(redactTokens(`fixture controller exited ${String(code)}: ${stderr}`, tokens)));
    });
  });
}

export async function leaseInvitation(
  kind: InvitationKind,
  opts: { consumer: string; attempt: number; runId: string },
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
  let token: string;
  try {
    await runController(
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
  const lease: LeasedInvitation = {
    token: () => token,
    fingerprint,
    expiresAt,
    kind,
    alias,
    recipientEmail,
    masked: maskToken(token),
    async release() {
      if (released) return;
      released = true;
      await runController(
        ["cleanup", "--base", base, "--only", alias, "--platform", "web", "--namespace", namespace],
        controllerEnv,
        [token],
      );
    },
    async revoke() {
      if (released) return;
      released = true;
      await runController(
        ["cleanup", "--base", base, "--only", alias, "--platform", "web", "--namespace", namespace],
        controllerEnv,
        [token],
      );
    },
    toJSON() {
      return { alias, fingerprint, masked: maskToken(token), expiresAt };
    },
  };
  return lease;
}
