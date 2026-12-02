#!/usr/bin/env node
/**
 * Guard (STU-08): environment-specific NEXT_PUBLIC_* flags of the web image
 * must stay RUNTIME values, never build arguments.
 *
 * Why: staging and production run the SAME web image digest. deploy-staging
 * stamps `staging-certified-<sha>` on the digest it deployed, and
 * deploy-production promotes exactly that digest. Next.js inlines a
 * `process.env.NEXT_PUBLIC_*` read at BUILD time when the variable is set
 * during `next build`; when it is unset there, a server component reads it
 * from the pod at request time. Verified with next 15.5.28 (the version
 * apps/web pins): a server page built without the variable followed the
 * runtime value (true -> on, false -> off); built with it set to "false", it
 * stayed off with "true" at runtime. So a build argument would either make
 * the staging value inert (built false) or ship it to production inside the
 * promoted digest (built true).
 *
 * The staging overlay therefore sets these flags in the aivo-web-flags
 * ConfigMap, and the pages read them server-side and pass them down. This
 * guard holds that:
 *   1. apps/web/Dockerfile declares no ARG or ENV for the flag;
 *   2. no workflow sets the flag (build-args, env) on a non-comment line;
 *   3. every apps/web reader is a server file, or a client file that only
 *      falls back to it after a server-passed override (allow-listed);
 *   4. staging sets the flag "true", base and production never do.
 *
 * Usage: node scripts/ci/check-web-runtime-public-flags.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readListedDir, readListedFile } from "./listed-files.mjs";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

/** Flag -> client files allowed to read it as a fallback behind a server override. */
export const RUNTIME_PUBLIC_FLAGS = {
  NEXT_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO: {
    clientFallbackReaders: ["apps/web/src/components/learner/studio/LearningStudioHost.tsx"],
    staging: "true",
  },
};

const DOCKERFILE = "apps/web/Dockerfile";
const WORKFLOWS = ".github/workflows";
const WEB_SRC = "apps/web/src";
const OVERLAYS = {
  base: "infra/k8s/web/base/feature-flags-configmap.yaml",
  staging: "infra/k8s/web/overlays/staging/kustomization.yaml",
  production: "infra/k8s/web/overlays/production/kustomization.yaml",
};

const read = (root, rel) => fs.readFileSync(path.join(root, rel), "utf8");

export function dockerfileProblems(text, flag) {
  const hit = text
    .split("\n")
    .find((line) => new RegExp(`^\\s*(ARG|ENV)\\s+[^#]*\\b${flag}\\b`).test(line));
  return hit ? [`${DOCKERFILE} bakes ${flag} at build time: "${hit.trim()}"`] : [];
}

export function workflowProblems(files, flag) {
  const problems = [];
  for (const [file, text] of files) {
    text.split("\n").forEach((line, index) => {
      if (line.includes(flag) && !/^\s*#/.test(line)) {
        problems.push(`${file}:${index + 1} sets ${flag} in a workflow; it must stay a runtime value`);
      }
    });
  }
  return problems;
}

export function readerProblems(files, flag, allowedClientReaders) {
  const problems = [];
  let serverReaders = 0;
  for (const [file, text] of files) {
    if (!text.includes(`process.env.${flag}`)) continue;
    const client = /^\s*["']use client["']/.test(text);
    if (!client) serverReaders += 1;
    else if (!allowedClientReaders.includes(file)) {
      problems.push(
        `${file} is a client file reading process.env.${flag}; the browser never sees the ` +
          "runtime value. Read it in the server page and pass it down.",
      );
    }
  }
  if (serverReaders === 0) problems.push(`no server file in ${WEB_SRC} reads ${flag}`);
  return problems;
}

/** The value an overlay or ConfigMap sets the flag to, or null when it does not. */
export function overlayValue(text, flag) {
  const patch = new RegExp(`path:\\s*/data/${flag}\\s*,\\s*value:\\s*"?([^"}\\s]+)"?`).exec(text);
  if (patch) return patch[1];
  const data = new RegExp(`^\\s+${flag}:\\s*"?([^"\\s#]+)"?`, "m").exec(text);
  return data ? data[1] : null;
}

// The web source root must exist. A directory below it came from a listing
// and may have been removed since (listed-files.mjs).
function walk(root, rel, out = [], list = fs.readdirSync) {
  for (const entry of list(path.join(root, rel), { withFileTypes: true })) {
    const child = `${rel}/${entry.name}`;
    if (entry.isDirectory()) {
      if (entry.name !== "node_modules" && entry.name !== "__tests__") walk(root, child, out, readListedDir);
    } else if (/\.(tsx?|jsx?|mjs)$/.test(entry.name) && !/\.test\./.test(entry.name)) {
      out.push(child);
    }
  }
  return out;
}

export function checkRepo(root = ROOT) {
  const problems = [];
  const workflows = fs
    .readdirSync(path.join(root, WORKFLOWS))
    .filter((name) => /\.ya?ml$/.test(name))
    .map((name) => [`${WORKFLOWS}/${name}`, read(root, `${WORKFLOWS}/${name}`)]);
  const sources = walk(root, WEB_SRC)
    .map((file) => [file, readListedFile(path.join(root, file))])
    .filter(([, text]) => text !== null); // listed, then removed: nothing to scan
  for (const [flag, spec] of Object.entries(RUNTIME_PUBLIC_FLAGS)) {
    problems.push(...dockerfileProblems(read(root, DOCKERFILE), flag));
    problems.push(...workflowProblems(workflows, flag));
    problems.push(...readerProblems(sources, flag, spec.clientFallbackReaders));
    const staging = overlayValue(read(root, OVERLAYS.staging), flag);
    if (staging !== spec.staging) {
      problems.push(`${OVERLAYS.staging} sets ${flag}=${staging ?? "<unset>"}, expected "${spec.staging}"`);
    }
    for (const env of ["base", "production"]) {
      const value = overlayValue(read(root, OVERLAYS[env]), flag);
      if (value === "true" || value === "1") {
        problems.push(`${OVERLAYS[env]} turns ${flag} on; production values stay unchanged`);
      }
    }
  }
  return problems;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const problems = checkRepo();
  if (problems.length > 0) {
    console.error("FAIL: a runtime NEXT_PUBLIC_* flag would be baked into the promoted web image\n");
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exit(1);
  }
  console.log(
    `OK: ${Object.keys(RUNTIME_PUBLIC_FLAGS).join(", ")} stay runtime values ` +
      "(no build ARG, no workflow build-arg, server readers, staging on, production unchanged).",
  );
}
