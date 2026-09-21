#!/usr/bin/env node
// =============================================================================
// render-backup-dr-cronjob.mjs
// -----------------------------------------------------------------------------
// Binds the backup-restore-verify CronJob template
// (infra/backup/restore-verify-cronjob.yaml) to the release manifest: the
// image pin, RECOVERY_IMAGE_DIGEST and AIVO_RELEASE_COMMIT are ALL rendered
// from manifest.opsImages.<component> (built by scripts/ci/
// build-release-manifest.mjs from the digest build-artifacts.yml produced).
//
// Fail-closed (exit 1) on:
//   - manifest without opsImages.<component> (absent pin)
//   - digest not /^sha256:[0-9a-f]{64}$/ or the all-zero placeholder
//   - manifest repository != <imagePrefix>/<component.image> from
//     ci/components.json, or the template's image repository != that
//     repository (mismatched pin)
//   - any __RELEASE_MANIFEST_*__ token surviving the render
//   - the rendered image digest, RECOVERY_IMAGE_DIGEST env value and the
//     manifest digest not being byte-identical (the drill records that env
//     value in every receipt; the gate binds it back to this manifest)
//
// Usage:
//   node scripts/deploy/render-backup-dr-cronjob.mjs --manifest <path> \
//     --out <path> [--components-json ci/components.json] \
//     [--template infra/backup/restore-verify-cronjob.yaml] \
//     [--component backup-dr] [--apply] [--namespace aivo-system]
//
// --apply runs `kubectl apply -f <out>` (namespace from components.json or
// --namespace). Never applies an unrendered template.
// =============================================================================

import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const REPO_ROOT = resolve(__dirname, "..", "..");

export const DIGEST_RE = /^sha256:[0-9a-f]{64}$/;
export const ZERO_DIGEST = `sha256:${"0".repeat(64)}`;
export const DIGEST_TOKEN = "__RELEASE_MANIFEST_BACKUP_DR_DIGEST__";
export const COMMIT_TOKEN = "__RELEASE_MANIFEST_COMMIT__";
const TOKEN_RE = /__RELEASE_MANIFEST_[A-Z0-9_]+__/g;

class RenderError extends Error {}

/**
 * Pure render: returns { yaml, digest, repository, commit } or throws RenderError.
 */
export function renderBackupDrCronJob({ manifest, components, template, component = "backup-dr" }) {
  if (!manifest || typeof manifest !== "object") throw new RenderError("manifest is not an object");
  if (typeof manifest.commit !== "string" || !/^[0-9a-f]{40}$|^[0-9a-f]{64}$/.test(manifest.commit)) {
    throw new RenderError(`manifest.commit is not a full git sha: ${JSON.stringify(manifest.commit)}`);
  }
  const comp = (Array.isArray(components?.components) ? components.components : []).find((c) => c?.name === component);
  if (!comp) throw new RenderError(`component "${component}" is not declared in components.json`);
  if (comp.kind !== "ops-image") throw new RenderError(`component "${component}" has kind ${JSON.stringify(comp.kind)}, expected "ops-image"`);
  if (typeof comp.image !== "string" || comp.image === "") throw new RenderError(`component "${component}" has no image`);
  const imagePrefix = components.imagePrefix;
  if (typeof imagePrefix !== "string" || imagePrefix === "") throw new RenderError("components.json has no imagePrefix");
  const expectedRepo = `${imagePrefix}/${comp.image}`;

  const ops = manifest.opsImages && typeof manifest.opsImages === "object" ? manifest.opsImages[component] : undefined;
  if (!ops || typeof ops !== "object") {
    throw new RenderError(`release manifest has no opsImages.${component} pin — the ${component} image was not built/pinned for this release (absent pin)`);
  }
  const digest = ops.digest;
  if (typeof digest !== "string" || !DIGEST_RE.test(digest)) throw new RenderError(`opsImages.${component}.digest is not a sha256 digest: ${JSON.stringify(digest)}`);
  if (digest === ZERO_DIGEST) throw new RenderError(`opsImages.${component}.digest is the all-zero placeholder, not a built image (zero pin)`);
  if (ops.repository !== expectedRepo) {
    throw new RenderError(`opsImages.${component}.repository ${JSON.stringify(ops.repository)} != ${expectedRepo} (components.json) — mismatched pin`);
  }
  if (typeof ops.tag !== "string" || ops.tag !== `sha-${manifest.commit}`) {
    throw new RenderError(`opsImages.${component}.tag ${JSON.stringify(ops.tag)} != sha-${manifest.commit}`);
  }

  if (typeof template !== "string" || template === "") throw new RenderError("template is empty");
  const imageLines = template.split("\n").filter((l) => /^\s*image:\s*\S/.test(l));
  if (imageLines.length !== 1) throw new RenderError(`template must contain exactly one image: line, found ${imageLines.length}`);
  const imageRef = imageLines[0].replace(/^\s*image:\s*/, "").replace(/\s+#.*$/, "").trim();
  if (imageRef !== `${expectedRepo}@${DIGEST_TOKEN}`) {
    throw new RenderError(`template image ${JSON.stringify(imageRef)} must be ${expectedRepo}@${DIGEST_TOKEN} — the template repository does not match the manifest component (mismatched pin)`);
  }
  if (!template.includes(`value: "${DIGEST_TOKEN}"`)) {
    throw new RenderError(`template does not carry RECOVERY_IMAGE_DIGEST value "${DIGEST_TOKEN}" — the drill would not record the pinned digest`);
  }
  if (!template.includes(COMMIT_TOKEN)) throw new RenderError(`template does not carry ${COMMIT_TOKEN}`);

  const yaml = template.split(DIGEST_TOKEN).join(digest).split(COMMIT_TOKEN).join(manifest.commit);
  const leftover = yaml.match(TOKEN_RE);
  if (leftover) throw new RenderError(`unrendered token(s) remain: ${[...new Set(leftover)].join(", ")}`);

  // Post-render proof: image digest == RECOVERY_IMAGE_DIGEST == manifest digest.
  const renderedImage = yaml.split("\n").find((l) => /^\s*image:\s*\S/.test(l)).replace(/^\s*image:\s*/, "").replace(/\s+#.*$/, "").trim();
  const renderedDigest = renderedImage.split("@")[1];
  const envMatch = yaml.match(/name:\s*RECOVERY_IMAGE_DIGEST,\s*value:\s*"([^"]*)"/);
  const envDigest = envMatch?.[1];
  if (renderedDigest !== digest || envDigest !== digest) {
    throw new RenderError(`rendered pins disagree: image=${renderedDigest} RECOVERY_IMAGE_DIGEST=${envDigest} manifest=${digest}`);
  }
  return { yaml, digest, repository: expectedRepo, commit: manifest.commit, namespace: comp.namespace ?? null };
}

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (!a.startsWith("--")) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith("--")) out[key] = true;
    else {
      out[key] = next;
      i += 1;
    }
  }
  return out;
}

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const die = (m) => {
    process.stderr.write(`ERROR: ${m}\n`);
    process.exit(1);
  };
  if (typeof args.manifest !== "string") die("--manifest <path> is required");
  if (typeof args.out !== "string") die("--out <path> is required");
  const componentsPath = typeof args["components-json"] === "string" ? args["components-json"] : join(REPO_ROOT, "ci", "components.json");
  const templatePath = typeof args.template === "string" ? args.template : join(REPO_ROOT, "infra", "backup", "restore-verify-cronjob.yaml");
  const component = typeof args.component === "string" ? args.component : "backup-dr";

  let manifest, components, template;
  try {
    manifest = readJson(args.manifest);
  } catch (e) {
    die(`cannot read manifest ${args.manifest}: ${e.message}`);
  }
  try {
    components = readJson(componentsPath);
  } catch (e) {
    die(`cannot read components.json ${componentsPath}: ${e.message}`);
  }
  try {
    template = readFileSync(templatePath, "utf8");
  } catch (e) {
    die(`cannot read template ${templatePath}: ${e.message}`);
  }

  let rendered;
  try {
    rendered = renderBackupDrCronJob({ manifest, components, template, component });
  } catch (e) {
    if (e instanceof RenderError) die(e.message);
    throw e;
  }
  const outAbs = resolve(args.out);
  mkdirSync(dirname(outAbs), { recursive: true });
  writeFileSync(outAbs, rendered.yaml, "utf8");
  process.stdout.write(`Rendered ${component} CronJob → ${outAbs}\n  image=${rendered.repository}@${rendered.digest}\n  commit=${rendered.commit}\n`);

  if (args.apply) {
    const namespace = typeof args.namespace === "string" ? args.namespace : rendered.namespace;
    if (!namespace) die("--apply needs a namespace (components.json component.namespace or --namespace)");
    const res = spawnSync("kubectl", ["apply", "-n", namespace, "-f", outAbs], { stdio: "inherit" });
    if (res.error) die(`kubectl apply failed to start: ${res.error.message}`);
    if (res.status !== 0) die(`kubectl apply of ${outAbs} failed (exit ${res.status})`);
    process.stdout.write(`Applied ${component} CronJob to namespace ${namespace} (digest ${rendered.digest}).\n`);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main();
}
