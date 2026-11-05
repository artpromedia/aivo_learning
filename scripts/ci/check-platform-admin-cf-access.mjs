#!/usr/bin/env node
/**
 * Release gate (red team 4 Nov 2026, S5): the production platform admin
 * console must run behind Cloudflare Access.
 *
 * Fails when the production platform-admin overlay does not set
 * CF_ACCESS_ENFORCE to "true" (the base ships "false" until Access exists)
 * or does not mark the deployment as production (AIVO_DEPLOY_ENV), and when
 * the staging overlay does not mark itself as staging (otherwise /api/ready,
 * which treats an unset deploy env as production, would refuse staging).
 *
 * Reads the kustomize files directly: the values live in the overlays'
 * ConfigMap strategic-merge patches, and kustomize is not on every runner.
 *
 *   node scripts/ci/check-platform-admin-cf-access.mjs [--root <repo>]
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const OVERLAYS = "infra/k8s/web/platform-admin/overlays";

/**
 * The data entries of every ConfigMap patch on web-platform-admin-config in
 * one overlay file. Intentionally small: finds `name: web-platform-admin-config`
 * inside a patch block and collects the `KEY: "value"` lines under `data:`.
 */
export function configMapPatchData(overlayYaml) {
  const out = {};
  const lines = overlayYaml.split(/\r?\n/);
  let inConfigMap = false;
  let inData = false;
  let dataIndent = -1;
  for (const line of lines) {
    if (/^\s*#/.test(line) || line.trim() === "") continue;
    if (/^\s*-\s*target:/.test(line)) {
      inConfigMap = /kind:\s*ConfigMap/.test(line) && /web-platform-admin-config/.test(line);
      inData = false;
      continue;
    }
    if (!inConfigMap) continue;
    const dataMatch = line.match(/^(\s*)data:\s*$/);
    if (dataMatch) {
      inData = true;
      dataIndent = dataMatch[1].length;
      continue;
    }
    if (!inData) continue;
    const indent = line.match(/^(\s*)/)[1].length;
    if (indent <= dataIndent) {
      inData = false;
      continue;
    }
    const kv = line.match(/^\s*([A-Z0-9_]+):\s*"?([^"#]*)"?\s*(?:#.*)?$/);
    if (kv) out[kv[1]] = kv[2].trim();
  }
  return out;
}

export function checkOverlays(root) {
  const problems = [];
  const read = (env) => readFileSync(path.join(root, OVERLAYS, env, "kustomization.yaml"), "utf8");
  const prod = configMapPatchData(read("production"));
  if (prod.CF_ACCESS_ENFORCE !== "true") {
    problems.push(`production overlay must set CF_ACCESS_ENFORCE: "true" (found ${JSON.stringify(prod.CF_ACCESS_ENFORCE ?? null)})`);
  }
  if (!prod.CF_ACCESS_TEAM_DOMAIN) problems.push("production overlay must set CF_ACCESS_TEAM_DOMAIN");
  if ((prod.AIVO_DEPLOY_ENV ?? "production") !== "production") {
    problems.push(`production overlay sets AIVO_DEPLOY_ENV=${prod.AIVO_DEPLOY_ENV}; it must be "production" or unset`);
  }
  const staging = configMapPatchData(read("staging"));
  if (staging.AIVO_DEPLOY_ENV !== "staging") {
    problems.push(`staging overlay must set AIVO_DEPLOY_ENV: "staging" (found ${JSON.stringify(staging.AIVO_DEPLOY_ENV ?? null)})`);
  }
  return problems;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const rootIdx = process.argv.indexOf("--root");
  const root = rootIdx > 0 ? process.argv[rootIdx + 1] : path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  const problems = checkOverlays(root);
  if (problems.length) {
    for (const p of problems) console.error(`FAIL platform-admin Cloudflare Access gate: ${p}`);
    process.exit(1);
  }
  console.log("OK platform-admin: production enforces Cloudflare Access; staging is labelled staging");
}
