#!/usr/bin/env node
/**
 * check-mobile-store-identity.mjs
 *
 * Release-blocking store-identity drift audit (Workstreams 3 & 8).
 *
 * The ONE source of truth for mobile store identity is
 * packages/mobile-store-contract/src/index.ts (iOS bundle id, Android
 * package, EAS project/owner, Apple/Google product ids, app-links host).
 * This auditor parses that file (the dist build is gitignored, so the
 * SOURCE is the canonical artifact available in every checkout) and fails
 * when any consuming surface disagrees:
 *
 *   [P0] apps/mobile/app.json — ios.bundleIdentifier, android.package,
 *        extra.eas.projectId, owner, updates.url, associatedDomains host,
 *        every intentFilters data host
 *   [P0] apps/web/src/app/.well-known/app-links.ts — IOS_BUNDLE_ID /
 *        ANDROID_PACKAGE constants
 *   [P0] services/billing-svc/src/lib/apple.ts — APPLE_PRODUCT_TO_PLAN keys
 *   [P1] services/billing-svc/src/lib/apple.ts — any doc/comment claim that
 *        the Apple bundle is com.aivo.mobile (the ANDROID package)
 *   [P0] services/billing-svc/src/lib/google.ts — Google product registry
 *        (skipped with a console note while the file does not exist; P0 if
 *        billing routes already reference it but the file is missing)
 *   [P0] infra/helm values — APPLE_BUNDLE_ID / APPLE_PRODUCT_* lines; the
 *        production APNS externalSecrets block must document the required
 *        vault value (the iOS bundle id)
 *   [P1] .env examples (root production, comms-svc, billing-svc) and
 *        docs/devops/kubernetes-secrets-template.yaml — APNS_BUNDLE_ID /
 *        APPLE_BUNDLE_ID values
 *   [P1] scripts/ci/secret-preflight-live.mjs — probeApns topic fallback
 *   [P0] every apps/mobile/.maestro yaml flow — appId must be the Android
 *        package
 *   [P1] apps/mobile/eas.json — submit config shape (env-substituted
 *        ascAppId/appleTeamId, no ASC API key paths — credentials are
 *        EAS-managed), EXPO_PUBLIC_DISTRIBUTION per build profile, no stale
 *        iOS image pin
 *   [P1] docs/devops/environment-credential-matrix.{json,md} — identity
 *        fields (EAS project id, BILL-007 / COMM-005 bundle + product text)
 *   [P0] the contract's own structural invariants (validateStoreContract
 *        equivalent: regex validity, iOS != Android, distinct product ids)
 *
 * Findings-file style matches the sibling auditors: always writes
 * .sweep/findings-check-mobile-store-identity.json, exits 1 on any P0/P1.
 * Registered as pnpm mobile:store-identity + a GATES entry in
 * scripts/run-all-audits.mjs (zero-tolerance release gate).
 *
 * Test seams (used ONLY by scripts/__tests__/mobile-store-identity.test.mjs):
 * every target file can be re-pointed via AIVO_STORE_IDENTITY_<KEY> env vars
 * so mutation tests copy a target to a temp file, flip one value and prove
 * the audit fails — without touching the working tree. Findings always name
 * the canonical repo path, never the override path.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(__filename), "..");

const SCRIPT_NAME = "check-mobile-store-identity";
const FINDINGS_FILE = path.join(ROOT, ".sweep", `findings-${SCRIPT_NAME}.json`);

/* ---------------------------------------------------------------------------
 * Contract parsing — the shared, canonical reader.
 * ------------------------------------------------------------------------- */

export const CONTRACT_SRC = "packages/mobile-store-contract/src/index.ts";

const BUNDLE_ID_RE = /^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;
const ANDROID_PACKAGE_RE = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const GOOGLE_PRODUCT_RE = /^[a-z0-9][a-z0-9._]*$/;
const APPLE_PRODUCT_RE = /^[A-Za-z0-9._]+$/;

function extractConst(src, name) {
  const m = src.match(new RegExp(`export const ${name} = "([^"]+)" as const`));
  return m ? m[1] : null;
}

function extractProductMap(src, name) {
  const block = src.match(new RegExp(`export const ${name}[^=]*=\\s*\\{([\\s\\S]*?)\\}`));
  if (!block) return null;
  const pro = block[1].match(/pro:\s*"([^"]+)"/);
  const premium = block[1].match(/premium:\s*"([^"]+)"/);
  if (!pro || !premium) return null;
  return { pro: pro[1], premium: premium[1] };
}

/**
 * Parse packages/mobile-store-contract/src/index.ts into a plain object.
 * Throws (fail closed) when the contract file is missing or any canonical
 * value cannot be extracted — an unreadable contract can never "pass".
 * Shared by scripts/ci/assert-eas-release.mjs, build-release-manifest.mjs
 * and verify-release-manifest.mjs so no script restates contract values.
 */
export function loadStoreContract(rootDir = ROOT) {
  const abs = path.join(rootDir, CONTRACT_SRC);
  const src = fs.readFileSync(abs, "utf8");
  const contract = {
    iosBundleId: extractConst(src, "IOS_BUNDLE_IDENTIFIER"),
    androidPackage: extractConst(src, "ANDROID_PACKAGE_NAME"),
    easProjectId: extractConst(src, "EAS_PROJECT_ID"),
    easOwner: extractConst(src, "EAS_OWNER"),
    appLinksHost: extractConst(src, "APP_LINKS_HOST"),
    googleBasePlanId: extractConst(src, "GOOGLE_BASE_PLAN_ID"),
    appleProducts: extractProductMap(src, "APPLE_PRODUCT_IDS"),
    googleProducts: extractProductMap(src, "GOOGLE_PRODUCT_IDS"),
  };
  for (const [key, value] of Object.entries(contract)) {
    if (value === null || value === undefined) {
      throw new Error(`cannot extract ${key} from ${CONTRACT_SRC} — contract unreadable, refusing to continue`);
    }
  }
  contract.easUpdatesUrl = `https://u.expo.dev/${contract.easProjectId}`;
  return contract;
}

/* ---------------------------------------------------------------------------
 * Audit targets (canonical repo paths; env overrides are test seams only).
 * ------------------------------------------------------------------------- */

const TARGETS = {
  APP_JSON: "apps/mobile/app.json",
  EAS_JSON: "apps/mobile/eas.json",
  APP_LINKS: "apps/web/src/app/.well-known/app-links.ts",
  APPLE_TS: "services/billing-svc/src/lib/apple.ts",
  GOOGLE_TS: "services/billing-svc/src/lib/google.ts",
  HELM_STAGING: "infra/helm/aivo-service/values-staging.yaml",
  HELM_PRODUCTION: "infra/helm/aivo-service/values-production.yaml",
  ENV_PRODUCTION: ".env.production.example",
  ENV_COMMS: "services/comms-svc/.env.example",
  ENV_BILLING: "services/billing-svc/.env.example",
  K8S_TEMPLATE: "docs/devops/kubernetes-secrets-template.yaml",
  PREFLIGHT: "scripts/ci/secret-preflight-live.mjs",
  MATRIX_JSON: "docs/devops/environment-credential-matrix.json",
  MATRIX_MD: "docs/devops/environment-credential-matrix.md",
  MAESTRO_DIR: "apps/mobile/.maestro",
  BILLING_ROUTES_DIR: "services/billing-svc/src/routes",
};

function targetPath(key) {
  const override = process.env[`AIVO_STORE_IDENTITY_${key}`];
  return override && override.trim() !== "" ? override : path.join(ROOT, TARGETS[key]);
}

function readTarget(key) {
  const p = targetPath(key);
  try {
    return fs.readFileSync(p, "utf8");
  } catch {
    return null;
  }
}

function lineOf(text, needle) {
  const idx = text.indexOf(needle);
  if (idx === -1) return 1;
  return text.slice(0, idx).split("\n").length;
}

/**
 * Find a bare (non-product-prefixed) mention of the Android package inside an
 * Apple-facing text, IGNORING explicit negative clarifications of the form
 * "com.aivo.mobile is the Android package" (docs are allowed — encouraged —
 * to say what the value must NOT be).
 */
function bareAndroidMisuse(text, androidPackage) {
  const esc = androidPackage.replace(/\./g, "\\.");
  // A clarification names the package NEXT TO the words "Android package" in
  // either order: "com.aivo.mobile … Android package" or
  // "Android package com.aivo.mobile" (allowing whitespace/em-dashes/NOT).
  const clarification = new RegExp(
    `(?:${esc}(?![.\\w-])[^\\n]{0,60}?Android\\s+package|Android\\s+package[^\\n]{0,20}?${esc}(?![.\\w-]))`,
    "gi",
  );
  const cleaned = text.replace(clarification, "<android-clarification>");
  const m = cleaned.match(new RegExp(`${esc}(?![.\\w-])`));
  return m ? m[0] : null;
}

/* ---------------------------------------------------------------------------
 * Findings plumbing (same shape as check-billing-audit.mjs).
 * ------------------------------------------------------------------------- */

const findings = [];
const notes = [];
const seen = new Set();

function add(severity, file, line, message, evidence = "") {
  const key = `${severity}|${file}|${line}|${message}`;
  if (seen.has(key)) return;
  seen.add(key);
  findings.push({
    severity,
    file,
    line,
    message,
    evidence: String(evidence).replace(/\s+/g, " ").trim().slice(0, 240),
  });
}

/* ---------------------------------------------------------------------------
 * Checks.
 * ------------------------------------------------------------------------- */

function checkContractInvariants(contract) {
  const file = CONTRACT_SRC;
  if (!BUNDLE_ID_RE.test(contract.iosBundleId))
    add("P0", file, 1, "IOS_BUNDLE_IDENTIFIER is not a valid reverse-DNS bundle id", contract.iosBundleId);
  if (!ANDROID_PACKAGE_RE.test(contract.androidPackage))
    add("P0", file, 1, "ANDROID_PACKAGE_NAME is not a valid Android applicationId", contract.androidPackage);
  if (contract.iosBundleId === contract.androidPackage)
    add("P0", file, 1, "iOS and Android identities are deliberately split — they must not be equal", contract.iosBundleId);
  if (!UUID_RE.test(contract.easProjectId))
    add("P0", file, 1, "EAS_PROJECT_ID is not a UUID", contract.easProjectId);
  for (const plan of ["pro", "premium"]) {
    if (!APPLE_PRODUCT_RE.test(contract.appleProducts[plan]))
      add("P0", file, 1, `APPLE_PRODUCT_IDS.${plan} is not a valid Apple product id`, contract.appleProducts[plan]);
    if (!GOOGLE_PRODUCT_RE.test(contract.googleProducts[plan]))
      add("P0", file, 1, `GOOGLE_PRODUCT_IDS.${plan} is not a valid Play product id`, contract.googleProducts[plan]);
  }
  if (contract.appleProducts.pro === contract.appleProducts.premium)
    add("P0", file, 1, "duplicate Apple product ids", contract.appleProducts.pro);
  if (contract.googleProducts.pro === contract.googleProducts.premium)
    add("P0", file, 1, "duplicate Google product ids", contract.googleProducts.pro);
}

function checkAppJson(contract) {
  const file = TARGETS.APP_JSON;
  const raw = readTarget("APP_JSON");
  if (raw === null) return add("P0", file, 1, "apps/mobile/app.json is missing/unreadable");
  let expo;
  try {
    expo = JSON.parse(raw).expo;
  } catch (err) {
    return add("P0", file, 1, `app.json is not valid JSON: ${err.message}`);
  }
  if (!expo || typeof expo !== "object") return add("P0", file, 1, "app.json has no expo object");

  if (expo.ios?.bundleIdentifier !== contract.iosBundleId)
    add("P0", file, lineOf(raw, "bundleIdentifier"),
      `ios.bundleIdentifier must be ${contract.iosBundleId}`, String(expo.ios?.bundleIdentifier));
  if (expo.android?.package !== contract.androidPackage)
    add("P0", file, lineOf(raw, '"package"'),
      `android.package must be ${contract.androidPackage}`, String(expo.android?.package));
  if (expo.extra?.eas?.projectId !== contract.easProjectId)
    add("P0", file, lineOf(raw, "projectId"),
      `extra.eas.projectId must be ${contract.easProjectId}`, String(expo.extra?.eas?.projectId));
  if (expo.owner !== contract.easOwner)
    add("P0", file, lineOf(raw, '"owner"'), `owner must be ${contract.easOwner}`, String(expo.owner));
  if (expo.updates?.url !== contract.easUpdatesUrl)
    add("P0", file, lineOf(raw, '"updates"'),
      `updates.url must be ${contract.easUpdatesUrl}`, String(expo.updates?.url));

  const domains = Array.isArray(expo.ios?.associatedDomains) ? expo.ios.associatedDomains : [];
  if (!domains.includes(`applinks:${contract.appLinksHost}`))
    add("P0", file, lineOf(raw, "associatedDomains"),
      `ios.associatedDomains must include applinks:${contract.appLinksHost}`, JSON.stringify(domains));

  const filters = Array.isArray(expo.android?.intentFilters) ? expo.android.intentFilters : [];
  if (filters.length === 0) {
    add("P0", file, lineOf(raw, "intentFilters"), "android.intentFilters missing — App Links host cannot be verified");
  }
  for (const f of filters) {
    for (const d of Array.isArray(f?.data) ? f.data : []) {
      if (d?.host !== contract.appLinksHost) {
        add("P0", file, lineOf(raw, "intentFilters"),
          `every intentFilters data host must be ${contract.appLinksHost}`, String(d?.host));
      }
    }
  }
}

function checkEasJson(contract) {
  const file = TARGETS.EAS_JSON;
  const raw = readTarget("EAS_JSON");
  if (raw === null) return add("P0", file, 1, "apps/mobile/eas.json is missing/unreadable");
  let eas;
  try {
    eas = JSON.parse(raw);
  } catch (err) {
    return add("P0", file, 1, `eas.json is not valid JSON: ${err.message}`);
  }

  const ios = eas.submit?.production?.ios;
  if (!ios || typeof ios !== "object") {
    add("P1", file, lineOf(raw, '"submit"'),
      "submit.production.ios missing — production iOS store submission is unconfigured");
  } else {
    if (ios.ascAppId !== "$ASC_APP_ID")
      add("P1", file, lineOf(raw, "ascAppId"),
        'submit.production.ios.ascAppId must be the env indirection "$ASC_APP_ID" (exported from GitHub vars in mobile-release.yml)',
        String(ios.ascAppId));
    if (ios.appleTeamId !== "$APPLE_TEAM_ID")
      add("P1", file, lineOf(raw, "appleTeamId"),
        'submit.production.ios.appleTeamId must be the env indirection "$APPLE_TEAM_ID"', String(ios.appleTeamId));
    for (const forbidden of ["ascApiKeyPath", "ascApiKeyId", "ascApiKeyIssuerId", "appleId"]) {
      if (forbidden in ios)
        add("P1", file, lineOf(raw, forbidden),
          `submit.production.ios.${forbidden} must not be set — ASC API key credentials are EAS-managed (uploaded via eas credentials), never file paths/ids in eas.json`,
          String(ios[forbidden]));
    }
    if ("bundleIdentifier" in ios && ios.bundleIdentifier !== contract.iosBundleId)
      add("P0", file, lineOf(raw, "bundleIdentifier"),
        `submit.production.ios.bundleIdentifier must be ${contract.iosBundleId}`, String(ios.bundleIdentifier));
  }

  const androidProd = eas.submit?.production?.android;
  if (!androidProd || androidProd.track !== "production")
    add("P1", file, lineOf(raw, '"submit"'),
      'submit.production.android.track must be "production"', String(androidProd?.track));
  if (androidProd && androidProd.serviceAccountKeyPath !== "$GOOGLE_PLAY_SERVICE_ACCOUNT_KEY_PATH")
    add("P1", file, lineOf(raw, "serviceAccountKeyPath"),
      'submit.production.android.serviceAccountKeyPath must be "$GOOGLE_PLAY_SERVICE_ACCOUNT_KEY_PATH" (materialized at submit time from the GOOGLE_PLAY_SERVICE_ACCOUNT_JSON secret)',
      String(androidProd?.serviceAccountKeyPath));

  const expected = { development: "direct", preview: "play", production: "play" };
  for (const [profile, want] of Object.entries(expected)) {
    const got = eas.build?.[profile]?.env?.EXPO_PUBLIC_DISTRIBUTION;
    if (got !== want)
      add("P1", file, lineOf(raw, `"${profile}"`),
        `build.${profile}.env.EXPO_PUBLIC_DISTRIBUTION must be "${want}"`, String(got));
  }

  if (eas.build?.production?.ios?.image)
    add("P1", file, lineOf(raw, '"image"'),
      "build.production.ios.image pin must be removed — SDK 54 uses the EAS default (Xcode 26) image; a stale pin breaks store builds",
      String(eas.build.production.ios.image));
}

function checkAppLinks(contract) {
  const file = TARGETS.APP_LINKS;
  const raw = readTarget("APP_LINKS");
  if (raw === null) return add("P0", file, 1, "app-links.ts is missing/unreadable");
  const ios = raw.match(/export const IOS_BUNDLE_ID = "([^"]+)"/);
  const android = raw.match(/export const ANDROID_PACKAGE = "([^"]+)"/);
  if (!ios || ios[1] !== contract.iosBundleId)
    add("P0", file, ios ? lineOf(raw, ios[0]) : 1,
      `IOS_BUNDLE_ID must be ${contract.iosBundleId}`, ios ? ios[1] : "<missing>");
  if (!android || android[1] !== contract.androidPackage)
    add("P0", file, android ? lineOf(raw, android[0]) : 1,
      `ANDROID_PACKAGE must be ${contract.androidPackage}`, android ? android[1] : "<missing>");
}

function checkAppleTs(contract) {
  const file = TARGETS.APPLE_TS;
  const raw = readTarget("APPLE_TS");
  if (raw === null) return add("P0", file, 1, "billing-svc lib/apple.ts is missing/unreadable");

  const block = raw.match(/APPLE_PRODUCT_TO_PLAN[^=]*=\s*\{([\s\S]*?)\}/);
  if (!block) {
    add("P0", file, 1, "APPLE_PRODUCT_TO_PLAN registry not found in apple.ts");
  } else {
    const entries = [...block[1].matchAll(/"([^"]+)":\s*"(pro|premium)"/g)].map((m) => [m[1], m[2]]);
    const byPlan = Object.fromEntries(entries.map(([id, plan]) => [plan, id]));
    for (const plan of ["pro", "premium"]) {
      if (byPlan[plan] !== contract.appleProducts[plan]) {
        add("P0", file, lineOf(raw, "APPLE_PRODUCT_TO_PLAN"),
          `APPLE_PRODUCT_TO_PLAN must map "${contract.appleProducts[plan]}" -> "${plan}"`,
          `got ${plan}=${byPlan[plan] ?? "<missing>"}`);
      }
    }
    for (const [id] of entries) {
      if (![contract.appleProducts.pro, contract.appleProducts.premium].includes(id))
        add("P0", file, lineOf(raw, id), "APPLE_PRODUCT_TO_PLAN contains a non-contract product id", id);
    }
  }

  // Apple-facing docs in this file must never claim the ANDROID package as
  // the bundle id (the drift that would reject every real transaction).
  // Negative clarifications ("… com.aivo.mobile is the Android package") are
  // fine; a bare mention presented as an Apple identity is not.
  const misuse = bareAndroidMisuse(raw, contract.androidPackage);
  if (misuse) {
    add("P1", file, lineOf(raw, misuse),
      `apple.ts references ${contract.androidPackage} as an Apple identity — the Apple bundle id is ${contract.iosBundleId} (com.aivo.mobile is the ANDROID package)`,
      raw.split("\n")[lineOf(raw, misuse) - 1]);
  }
}

function checkGoogleTs(contract) {
  const file = TARGETS.GOOGLE_TS;
  const raw = readTarget("GOOGLE_TS");
  if (raw === null) {
    // The Google Play verifier is being introduced in a parallel workstream.
    // Absence is only a defect once billing routes reference it.
    const routesDir = targetPath("BILLING_ROUTES_DIR");
    let referenced = false;
    try {
      for (const f of fs.readdirSync(routesDir)) {
        if (!f.endsWith(".ts")) continue;
        const src = fs.readFileSync(path.join(routesDir, f), "utf8");
        if (/from\s+["']\.\.\/lib\/google["']/.test(src)) {
          referenced = true;
          break;
        }
      }
    } catch {
      /* routes dir unreadable -> treat as unreferenced */
    }
    if (referenced) {
      add("P0", file, 1,
        "billing routes import ../lib/google but services/billing-svc/src/lib/google.ts does not exist — Google Play verification is unwired");
    } else {
      notes.push(`note: ${file} not present yet — Google Play registry check skipped (it runs automatically once the verifier lands)`);
    }
    return;
  }
  // The registry may be DERIVED from the contract package (preferred — no
  // value duplication) or carry the literal contract ids. Anything else is
  // drift.
  const derivesFromContract =
    /from\s+["']@aivo\/mobile-store-contract["']/.test(raw) &&
    (raw.includes("GOOGLE_PRODUCT_IDS") || raw.includes("googleProductIdFor"));
  if (!derivesFromContract) {
    for (const plan of ["pro", "premium"]) {
      if (!raw.includes(contract.googleProducts[plan]))
        add("P0", file, 1,
          `google.ts must carry the contract Google product id "${contract.googleProducts[plan]}" (${plan}) — or derive its registry from @aivo/mobile-store-contract`);
    }
  }
  const drift = raw.match(new RegExp(`${contract.androidPackage.replace(/\./g, "\\.")}\\.(pro|premium)\\.[a-z]+`));
  if (drift)
    add("P0", file, lineOf(raw, drift[0]),
      "google.ts contains a package-prefixed product id — Play products are aivo.pro.monthly / aivo.premium.monthly", drift[0]);
}

function checkHelmValues(contract) {
  for (const key of ["HELM_STAGING", "HELM_PRODUCTION"]) {
    const file = TARGETS[key];
    const raw = readTarget(key);
    if (raw === null) {
      add("P0", file, 1, "helm values file is missing/unreadable");
      continue;
    }
    const checkLine = (name, want, severity) => {
      const m = raw.match(new RegExp(`^\\s*${name}:\\s*"([^"]*)"`, "m"));
      if (!m) return; // key absent from this env's values — nothing to drift
      if (m[1] !== want)
        add(severity, file, lineOf(raw, m[0].trim()), `${name} must be "${want}"`, m[1]);
    };
    checkLine("APPLE_BUNDLE_ID", contract.iosBundleId, "P0");
    checkLine("APPLE_PRODUCT_PRO", contract.appleProducts.pro, "P0");
    checkLine("APPLE_PRODUCT_PREMIUM", contract.appleProducts.premium, "P0");
    checkLine("APNS_BUNDLE_ID", contract.iosBundleId, "P0"); // only matches an inline literal value

    if (key === "HELM_PRODUCTION" && raw.includes("APNS_BUNDLE_ID") && !raw.includes(contract.iosBundleId)) {
      add("P1", file, lineOf(raw, "APNS_BUNDLE_ID"),
        `the APNS_BUNDLE_ID externalSecrets entry must document the required vault value ${contract.iosBundleId} (the secret value lives in Vault; the file must state what it has to be)`);
    }
  }
}

function checkEnvExamples(contract) {
  const cases = [
    { key: "ENV_PRODUCTION", name: "APNS_BUNDLE_ID", want: contract.iosBundleId },
    { key: "ENV_COMMS", name: "APNS_BUNDLE_ID", want: contract.iosBundleId },
    { key: "ENV_BILLING", name: "APPLE_BUNDLE_ID", want: contract.iosBundleId },
  ];
  for (const { key, name, want } of cases) {
    const file = TARGETS[key];
    const raw = readTarget(key);
    if (raw === null) {
      add("P1", file, 1, `${file} is missing/unreadable`);
      continue;
    }
    const m = raw.match(new RegExp(`^\\s*#?\\s*${name}=(\\S+)`, "m"));
    if (!m) {
      add("P1", file, 1, `${name} entry not found in ${file}`);
    } else if (m[1] !== want) {
      add("P1", file, lineOf(raw, m[0].trim()), `${name} example value must be ${want}`, m[1]);
    }
  }

  const k8s = readTarget("K8S_TEMPLATE");
  const k8sFile = TARGETS.K8S_TEMPLATE;
  if (k8s === null) {
    add("P1", k8sFile, 1, "kubernetes-secrets-template.yaml is missing/unreadable");
  } else {
    const m = k8s.match(/^\s*APNS_BUNDLE_ID:\s*"([^"]*)"/m);
    if (!m) add("P1", k8sFile, 1, "APNS_BUNDLE_ID entry not found in kubernetes-secrets-template.yaml");
    else if (m[1] !== contract.iosBundleId)
      add("P1", k8sFile, lineOf(k8s, m[0].trim()), `APNS_BUNDLE_ID template value must be ${contract.iosBundleId}`, m[1]);
  }
}

function checkPreflightFallback(contract) {
  const file = TARGETS.PREFLIGHT;
  const raw = readTarget("PREFLIGHT");
  if (raw === null) return add("P1", file, 1, "secret-preflight-live.mjs is missing/unreadable");
  const m = raw.match(/APNS_BUNDLE_ID\s*\|\|\s*"([^"]+)"/);
  if (!m) {
    add("P1", file, 1, "probeApns APNS_BUNDLE_ID fallback not found in secret-preflight-live.mjs");
  } else if (m[1] !== contract.iosBundleId) {
    add("P1", file, lineOf(raw, m[0]),
      `probeApns fallback topic must be the iOS bundle id ${contract.iosBundleId}`, m[1]);
  }
}

function checkMaestro(contract) {
  const dir = targetPath("MAESTRO_DIR");
  let entries;
  try {
    entries = fs.readdirSync(dir, { recursive: true });
  } catch {
    return add("P1", TARGETS.MAESTRO_DIR, 1, "Maestro directory is missing/unreadable");
  }
  for (const rel of entries) {
    const relStr = String(rel);
    if (!relStr.endsWith(".yaml") && !relStr.endsWith(".yml")) continue;
    const abs = path.join(dir, relStr);
    let raw;
    try {
      raw = fs.readFileSync(abs, "utf8");
    } catch {
      continue;
    }
    for (const m of raw.matchAll(/^appId:\s*(\S+)\s*$/gm)) {
      if (m[1] !== contract.androidPackage) {
        add("P0", path.join(TARGETS.MAESTRO_DIR, relStr), lineOf(raw, m[0]),
          `Maestro appId must be the Android package ${contract.androidPackage}`, m[1]);
      }
    }
  }
}

function checkMatrix(contract) {
  const jsonFile = TARGETS.MATRIX_JSON;
  const raw = readTarget("MATRIX_JSON");
  if (raw === null) {
    add("P1", jsonFile, 1, "environment-credential-matrix.json is missing/unreadable");
  } else {
    let matrix;
    try {
      matrix = JSON.parse(raw);
    } catch (err) {
      matrix = null;
      add("P1", jsonFile, 1, `environment-credential-matrix.json is not valid JSON: ${err.message}`);
    }
    if (raw.includes("6e49f707-4aec-471a-ad49-9039f277963f"))
      add("P1", jsonFile, lineOf(raw, "6e49f707"),
        `stale EAS project id 6e49f707-… in credential matrix — the project is ${contract.easProjectId}`);
    const rows = Array.isArray(matrix?.credentials) ? matrix.credentials
      : Array.isArray(matrix?.rows) ? matrix.rows
      : Array.isArray(matrix) ? matrix
      : Object.values(matrix ?? {}).find(Array.isArray) ?? [];
    const rowById = (id) => rows.find((r) => r && r.id === id);

    const ci004 = rowById("CI-004");
    if (ci004 && ci004.exampleRedacted !== contract.easProjectId)
      add("P1", jsonFile, lineOf(raw, '"CI-004"'),
        `CI-004 exampleRedacted must be the real EAS project id ${contract.easProjectId}`, String(ci004.exampleRedacted));

    for (const id of ["BILL-007", "COMM-005"]) {
      const row = rowById(id);
      if (!row) continue;
      const text = JSON.stringify(row);
      if (bareAndroidMisuse(text, contract.androidPackage))
        add("P1", jsonFile, lineOf(raw, `"${id}"`),
          `${id} (Apple-facing) names the ANDROID package as a bundle — Apple identities use ${contract.iosBundleId}`);
      if (/com\.aivo\.mobile\.(pro|premium)\./.test(text))
        add("P1", jsonFile, lineOf(raw, `"${id}"`),
          `${id} carries package-prefixed store product ids — contract products are ${contract.appleProducts.pro} / ${contract.appleProducts.premium}`);
    }
  }

  const mdFile = TARGETS.MATRIX_MD;
  const md = readTarget("MATRIX_MD");
  if (md === null) {
    add("P1", mdFile, 1, "environment-credential-matrix.md is missing/unreadable");
  } else {
    if (md.includes("6e49f707-4aec-471a-ad49-9039f277963f"))
      add("P1", mdFile, lineOf(md, "6e49f707"),
        `stale EAS project id in credential matrix doc — the project is ${contract.easProjectId}`);
    const row = md.split("\n").find((l) => l.includes("EAS_PROJECT_ID"));
    if (row && !row.includes(contract.easProjectId))
      add("P1", mdFile, lineOf(md, row), `EAS_PROJECT_ID row must state ${contract.easProjectId}`, row);
  }
}

/* ---------------------------------------------------------------------------
 * Main.
 * ------------------------------------------------------------------------- */

function main() {
  const t0 = Date.now();
  const args = new Set(process.argv.slice(2));
  const JSON_OUT = args.has("--json");
  const QUIET = args.has("--quiet");

  let contract = null;
  try {
    contract = loadStoreContract();
  } catch (err) {
    add("P0", CONTRACT_SRC, 1, `store contract unreadable: ${err.message}`);
  }

  if (contract) {
    checkContractInvariants(contract);
    checkAppJson(contract);
    checkEasJson(contract);
    checkAppLinks(contract);
    checkAppleTs(contract);
    checkGoogleTs(contract);
    checkHelmValues(contract);
    checkEnvExamples(contract);
    checkPreflightFallback(contract);
    checkMaestro(contract);
    checkMatrix(contract);
  }

  const order = { P0: 0, P1: 1, P2: 2, P3: 3 };
  findings.sort((a, b) => {
    if (order[a.severity] !== order[b.severity]) return order[a.severity] - order[b.severity];
    if (a.file !== b.file) return a.file.localeCompare(b.file);
    return a.line - b.line;
  });

  const summary = {
    total: findings.length,
    p0: findings.filter((f) => f.severity === "P0").length,
    p1: findings.filter((f) => f.severity === "P1").length,
    p2: findings.filter((f) => f.severity === "P2").length,
    p3: findings.filter((f) => f.severity === "P3").length,
  };

  const payload = { script: SCRIPT_NAME, ran_at: null, findings, summary };
  try {
    fs.mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true });
    fs.writeFileSync(FINDINGS_FILE, JSON.stringify(payload, null, 2) + "\n");
  } catch (err) {
    process.stderr.write(`[${SCRIPT_NAME}] failed to write findings file: ${err.message}\n`);
  }

  if (JSON_OUT) {
    process.stdout.write(JSON.stringify(payload, null, 2) + "\n");
  } else {
    if (!QUIET) {
      process.stdout.write(`[${SCRIPT_NAME}] contract: ${CONTRACT_SRC}\n`);
      for (const n of notes) process.stdout.write(`[${SCRIPT_NAME}] ${n}\n`);
    }
    for (const f of findings) {
      process.stdout.write(`[${f.severity}] ${f.file}:${f.line}  ${f.message}\n`);
      if (f.evidence) process.stdout.write(`    > ${f.evidence}\n`);
    }
    const fail = summary.p0 + summary.p1 > 0;
    process.stdout.write(
      `\n${fail ? "FAIL" : "PASS"} — ${summary.total} finding(s) [${summary.p0} P0, ${summary.p1} P1, ${summary.p2} P2, ${summary.p3} P3] in ${Date.now() - t0}ms\n`,
    );
  }

  process.exit(summary.p0 + summary.p1 > 0 ? 1 : 0);
}

// Import-safe: scripts/ci/* import loadStoreContract without running the audit.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
