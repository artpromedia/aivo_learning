import { createHash, X509Certificate } from "node:crypto";
import { mkdtemp, open, readFile, rename, rm, stat, writeFile, type FileHandle } from "node:fs/promises";
import { dirname, isAbsolute, join, resolve } from "node:path";

import { runProcess } from "./process.js";

export const C2PA_TOOL_VERSION = "0.29.0";
const C2PA_UUID = Buffer.from("d8fec3d61b0e483c92975828877ec481", "hex");
const SOURCE_TYPE = "http://cv.iptc.org/newscodes/digitalsourcetype/compositeSynthetic";
const MAX_MANIFEST_BYTES = 4 * 1024 * 1024;
const MAX_BOXES = 8192;
const MAX_CERT_BYTES = 192_000;
const PEM_CERTIFICATES = /-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g;

export interface C2paSigningOptions {
  toolPath?: string;
  certificatePath: string;
  privateKeyPath: string;
  trustAnchorsPath: string;
}

async function readAt(file: FileHandle, size: number, offset: number): Promise<Buffer> {
  const buffer = Buffer.alloc(size);
  const { bytesRead } = await file.read(buffer, 0, size, offset);
  if (bytesRead !== size) throw new Error("incomplete C2PA container");
  return buffer;
}

/** Hash the exact JUMBF manifest store bytes in a verified BMFF `manifest` box. */
export async function embeddedC2paManifestDigest(path: string): Promise<string> {
  const file = await open(path, "r");
  try {
    const info = await file.stat();
    let offset = 0;
    let boxes = 0;
    let digest: string | undefined;
    while (offset < info.size && boxes++ < MAX_BOXES) {
      const header = await readAt(file, 8, offset);
      const size32 = header.readUInt32BE(0);
      const headerSize = size32 === 1 ? 16 : 8;
      const size = size32 === 1
        ? Number((await readAt(file, 8, offset + 8)).readBigUInt64BE(0))
        : size32 === 0 ? info.size - offset : size32;
      if (!Number.isSafeInteger(size) || size < headerSize || size > info.size - offset) {
        throw new Error("invalid C2PA container box");
      }
      if (header.toString("ascii", 4) === "uuid" && size >= headerSize + 37) {
        const prefix = await readAt(file, 37, offset + headerSize);
        // ISO BMFF UUID + flags/version + NUL-terminated purpose + Merkle offset.
        if (prefix.subarray(0, 16).equals(C2PA_UUID) && prefix.toString("ascii", 20, 29) === "manifest\0") {
          const manifestSize = size - headerSize - prefix.length;
          if (digest || manifestSize < 8 || manifestSize > MAX_MANIFEST_BYTES) throw new Error("invalid C2PA manifest size or count");
          const manifest = await readAt(file, manifestSize, offset + headerSize + prefix.length);
          if (manifest.toString("ascii", 4, 8) !== "jumb") throw new Error("missing JUMBF manifest store");
          digest = `sha256:${createHash("sha256").update(manifest).digest("hex")}`;
        }
      }
      offset += size;
    }
    if (offset !== info.size || !digest) throw new Error("missing unique embedded C2PA manifest");
    return digest;
  } finally {
    await file.close();
  }
}

interface ValidationCode {
  code?: string;
}

function trustedBmffClaim(raw: string): boolean {
  const report = JSON.parse(raw) as {
    active_manifest?: string;
    validation_state?: string;
    validation_status?: ValidationCode[];
    validation_results?: { activeManifest?: { success?: ValidationCode[]; failure?: ValidationCode[] } };
  };
  if (report.validation_state !== "Trusted" || !report.active_manifest || (report.validation_status?.length ?? 0) !== 0) return false;
  const active = report.validation_results?.activeManifest;
  if (!active || (active.failure?.length ?? 0) !== 0 || !Array.isArray(active.success)) return false;
  const codes = new Set(active.success.map((item) => item.code));
  return codes.has("claimSignature.validated") && codes.has("assertion.bmffHash.match") && codes.has("signingCredential.trusted");
}

export async function signGeneratedRendition(
  videoPath: string,
  options: C2paSigningOptions,
  limits: { timeoutMs?: number; signal?: AbortSignal } = {},
): Promise<string> {
  const source = resolve(videoPath);
  const credentials = [options.certificatePath, options.privateKeyPath, options.trustAnchorsPath];
  for (const path of credentials) {
    if (!path || !isAbsolute(path)) throw new Error("c2pa_signing_unconfigured");
    const info = await stat(path).catch(() => null);
    if (!info?.isFile() || info.size === 0 || info.size > MAX_CERT_BYTES) throw new Error("c2pa_signing_unconfigured");
  }

  const tool = options.toolPath ?? "c2patool";
  const processOptions = {
    timeoutMs: limits.timeoutMs ?? 60_000,
    signal: limits.signal,
    // Keep the trust/signing inputs explicit and local. Never inherit tool
    // settings, remote trust lists, signer or proxy variables from the worker.
    env: { PATH: process.env.PATH, LANG: "C.UTF-8" },
    maxStdoutBytes: 1_000_000,
  };
  const work = await mkdtemp(join(dirname(source), ".c2pa-sign-"));
  try {
    const expectedLeaf = new X509Certificate(await readFile(options.certificatePath));
    const anchors = (await readFile(options.trustAnchorsPath, "utf8")).match(PEM_CERTIFICATES) ?? [];
    if (expectedLeaf.ca || anchors.length === 0 || anchors.some((pem) => !new X509Certificate(pem).ca)) {
      throw new Error("invalid C2PA signing certificate or trust anchors");
    }
    const version = await runProcess(tool, ["--version"], processOptions);
    if (version.stdout.trim() !== `c2patool ${C2PA_TOOL_VERSION}`) throw new Error("unexpected c2patool version");

    const settings = join(work, "settings.json");
    const manifest = join(work, "manifest.json");
    const signed = join(work, "signed.mp4");
    await writeFile(settings, JSON.stringify({
      verify: { verify_after_sign: true, verify_trust: true, remote_manifest_fetch: false, ocsp_fetch: false },
    }), { mode: 0o600 });
    await writeFile(manifest, JSON.stringify({
      title: "Lesson explanation",
      claim_generator_info: [{ name: "AIVO Lesson Explainer", version: "1" }],
      alg: "es256",
      sign_cert: options.certificatePath,
      private_key: options.privateKeyPath,
      assertions: [{
        label: "c2pa.actions.v2",
        data: { actions: [{ action: "c2pa.created", digitalSourceType: SOURCE_TYPE }], allActionsIncluded: true },
      }],
    }), { mode: 0o600 });

    await runProcess(tool, ["--settings", settings, source, "--manifest", manifest, "--output", signed], processOptions);
    const verified = await runProcess(tool, [
      "--settings", settings, signed, "trust", "--trust_anchors", options.trustAnchorsPath,
    ], processOptions);
    if (!trustedBmffClaim(verified.stdout)) throw new Error("C2PA claim not trusted");
    const signer = await runProcess(tool, ["--settings", settings, signed, "--certs"], processOptions);
    if (new X509Certificate(signer.stdout.trim()).fingerprint256 !== expectedLeaf.fingerprint256) {
      throw new Error("unexpected C2PA signer");
    }

    const digest = await embeddedC2paManifestDigest(signed);
    await rename(signed, source);
    return digest;
  } catch {
    throw new Error("c2pa_signing_failed");
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}
