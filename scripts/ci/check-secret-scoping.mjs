#!/usr/bin/env node
/**
 * check-secret-scoping.mjs  (pnpm ci:secret-scoping)
 *
 * SEC-2 (red team 2026-11-04): every Helm-deployed service must receive
 * EXACTLY the Vault secrets its code reads — no fleet-wide credential list,
 * and the access-token signing key only where tokens are signed.
 *
 * What is compared, per environment (production, staging):
 *
 *   REFERENCES  what each service's code reads. Collected from source, never
 *               declared by hand:
 *                 - the service's own non-test source (services/<svc>/src):
 *                   process.env.X / process.env["X"] / env.X / destructured
 *                   process.env, os.environ["X"] / os.environ.get("X") /
 *                   os.getenv("X"), and every string literal that is exactly
 *                   an env-var name (boot-env.ts contracts, `const KEY = "X"`
 *                   helpers, `_env("X")` wrappers);
 *                 - workspace packages, traced SYMBOL BY SYMBOL: a named
 *                   import from @aivo/<pkg> resolves (through re-exports) to
 *                   the file that defines it, and only that file and the files
 *                   it imports count. Importing `verifyJWT` from
 *                   @aivo/security does not make a service a reader of
 *                   MFA_ENCRYPTION_KEY just because mfa-crypto.ts sits in the
 *                   same package. A namespace/dynamic import, or a name that
 *                   cannot be resolved, counts the whole package surface
 *                   (conservative: it only ever ALLOWS more);
 *                 - Python local path dependencies (requirements.txt `./ml`),
 *                   whole package;
 *                 - SDK default-credential readers (IMPLICIT_ENV_READERS):
 *                   a file importing @aws-sdk/* or boto3 reads
 *                   AWS_ACCESS_KEY_ID without naming it, litellm reads the
 *                   provider keys, Sentry reads SENTRY_DSN.
 *   DELIVERIES  what each service's pod would receive, from the RENDERED
 *               chart (`helm template` with values-<env>.yaml +
 *               values-<env>-<svc>.yaml, the exact shape of
 *               scripts/deploy/deploy-from-manifest.sh): every envFrom
 *               secretRef and env secretKeyRef, resolved through the rendered
 *               ExternalSecret, the namespace ExternalSecrets in
 *               infra/k8s/external-secrets/<env>/externalsecrets.yaml, and
 *               the Vault layout (infra/vault/README.md +
 *               scripts/ops/vault-seed-paths.sh) for `dataFrom: extract`.
 *
 * Rules (each a finding code; the gate fails on any):
 *
 *   SCOPE-UNREFERENCED        a service would receive a secret its code never
 *                             references (and that is not a PENDING_REFERENCES
 *                             entry for it).
 *   SCOPE-SIGNING-KEY         JWT_PRIVATE_KEY reaches any workload other than
 *                             identity-svc — Helm services AND the kustomize
 *                             web workloads — except the commented, temporary
 *                             TEMPORARY_SIGNING_KEY_EXCEPTIONS below.
 *   SCOPE-NOT-DELIVERED       a secret the service's code references is not
 *                             delivered and no WITHHELD entry says why
 *                             (catches a split that silently drops a key a
 *                             service still reads).
 *   SCOPE-STALE-EXCEPTION     a WITHHELD / temporary exception entry that no
 *                             longer matches anything (exceptions must not rot).
 *   SCOPE-UNMODELLED-SOURCE   a pod mounts a Secret this gate cannot resolve to
 *                             its keys (fail closed: an unknown source could
 *                             carry anything).
 *   SCOPE-UNKNOWN-VAULT-DOC   a `dataFrom: extract` of a Vault document that
 *                             is not in the documented layout.
 *   SCOPE-ENV-PREFIX          a remoteRef in <env> points at the other
 *                             environment's Vault prefix.
 *   SCOPE-RENDER-FAILED       helm/kustomize render or parse failed.
 *   RENDER-TOOL-MISSING       helm or kustomize is not installed (fail closed).
 *
 * Usage:
 *   node scripts/ci/check-secret-scoping.mjs [--env production|staging]
 *        [--chart <chart dir>] [--report] [--self-test]
 *   --chart     render another copy of the chart (e.g. the pre-split values,
 *               to show the gate fails on them)
 *   --report    print the per-service delivered-secret table
 *   --self-test plant violations through the REAL render and prove each one
 *               is detected (house pattern), then exit
 *
 * Output: .sweep/findings-secret-scoping.json. Exit: 1 on any finding.
 * Unit tests: scripts/ci/__tests__/check-secret-scoping.test.mjs.
 */
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { parseYamlDocuments } from "./check-network-policy-render.mjs";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const SCRIPT_NAME = "check-secret-scoping";
const DEFAULT_CHART = path.join(ROOT, "infra", "helm", "aivo-service");
const FINDINGS_FILE = path.join(ROOT, ".sweep", `findings-${SCRIPT_NAME}.json`);
const DUMMY_DIGEST = "sha256:" + "0".repeat(64);

export const ENVIRONMENTS = Object.freeze({
  production: { vaultPrefix: "aivo-prod" },
  staging: { vaultPrefix: "aivo-staging" },
});
const ALL_VAULT_PREFIXES = Object.values(ENVIRONMENTS).map((e) => e.vaultPrefix);

/* ------------------------------------------------------------------------ */
/* Policy (reviewed decisions — every entry says why)                        */
/* ------------------------------------------------------------------------ */

/** The access-token signing key, and the only workloads that sign tokens. */
export const SIGNING_KEY = "JWT_PRIVATE_KEY";
export const SIGNING_KEY_OWNERS = Object.freeze(["identity-svc"]);

/**
 * TEMPORARY. Workloads outside the Helm fleet that still receive the signing
 * key. Each one is a known, bounded exposure that a later change removes; the
 * gate fails if one disappears without its entry being deleted here
 * (SCOPE-STALE-EXCEPTION), and fails on any workload NOT listed.
 */
export const TEMPORARY_SIGNING_KEY_EXCEPTIONS = Object.freeze([
  {
    // TEMPORARY: the web BFF still mints identity access tokens itself
    // (apps/web mintServiceToken). It receives JWT_PRIVATE_KEY through the
    // whole-document extract of <env>/identity in the aivo-common-env Secret
    // (infra/k8s/web/base/web-learner.yaml envFrom). Remove this entry, and
    // the key from the web pod, once the web asks identity-svc for tokens
    // instead of minting them (SEC-1 follow-up).
    workload: "web-learner",
    reason: "web BFF still mints access tokens (temporary, SEC-1 follow-up)",
  },
  {
    // TEMPORARY: the platform-admin BFF re-mints expired identity access
    // tokens (apps/platform-admin lib/auth/mint.ts). It receives the key as
    // an explicit secretKeyRef from web-platform-admin-secrets
    // (infra/k8s/web/platform-admin/base/web-platform-admin.yaml). Remove
    // with the web change above.
    workload: "web-platform-admin",
    reason: "platform-admin BFF re-mints access tokens (temporary, SEC-1 follow-up)",
  },
]);

/**
 * Secrets the code is about to read: delivered ahead of the code so the keys
 * are in place before the reader ships. Counted as a reference for the
 * services `appliesTo` selects, in BOTH directions (may be delivered, must be
 * delivered). Remove an entry once the reader is in the package — the symbol
 * trace then finds it on its own.
 */
export const PENDING_REFERENCES = Object.freeze([
  {
    secret: "SERVICE_SIGNING_KEY",
    // SEC-2 signed service tokens: @aivo/security signs each internal call
    // with the CALLER's own Ed25519 key (service-token.ts, landing with the
    // same change set). Every service that depends on @aivo/security calls
    // or answers internal services through it.
    appliesTo: (svc) => svc.workspaceDeps.has("@aivo/security"),
    reason: "SEC-2 signed service tokens (@aivo/security service-token.ts)",
  },
]);

/**
 * Secrets a service's code references but deliberately does NOT receive.
 * Keyed by environment, then service ("*" = every service), then secret.
 * The signing key needs no entry: SCOPE-SIGNING-KEY owns it.
 */
const APNS_LITERAL_ONLY =
  "named only as a config-key string in @aivo/mobile-store-contract (index.ts maps contract fields to " +
  "env names); billing-svc never reads it — the APNs topic is comms-svc's";
/** SEC-2: these receivers now go through @aivo/security's legacy-secret helper, which reads both names. */
const INTERNAL_SERVICE_KEY_ALIAS = "same secret as INTERNAL_SERVICE_TOKEN (delivered from sharedData): the shared @aivo/security helper reads " +
  "either name, so a second copy of the value adds exposure and nothing else";
const ALIAS_ONLY = Object.freeze({ INTERNAL_SERVICE_KEY: INTERNAL_SERVICE_KEY_ALIAS });

export const WITHHELD = Object.freeze({
  production: {
    "*": {
      FIXTURE_AUTH_TOKEN:
        "staging-only fixture-control secret: production never registers the /api/__test__ routes " +
        "(values-production.yaml *_TEST_MODE=0) and Vault aivo-prod/internal-auth has no such field",
    },
    "billing-svc": { APNS_BUNDLE_ID: APNS_LITERAL_ONLY },
    "alerts-proxy-svc": ALIAS_ONLY,
    "math-recognizer-svc": ALIAS_ONLY,
    "responsible-ai-svc": ALIAS_ONLY,
    "science-solver-svc": ALIAS_ONLY,
  },
  staging: {
    "billing-svc": { APNS_BUNDLE_ID: APNS_LITERAL_ONLY },
    "alerts-proxy-svc": ALIAS_ONLY,
    "math-recognizer-svc": ALIAS_ONLY,
    "responsible-ai-svc": ALIAS_ONLY,
    "science-solver-svc": ALIAS_ONLY,
    "identity-svc": {
      SCIM_TOKEN:
        "production-only field (vault-seed-paths.sh seeds it prod-only, so aivo-staging/identity may not " +
        "carry it and a remoteRef would stall the sync); staging SCIM provisioning is not exercised",
    },
  },
});

/**
 * SDK default-credential chains: the SDK reads these without the code naming
 * them. Matched against the import specifiers of each file in the trace.
 */
export const IMPLICIT_ENV_READERS = Object.freeze({
  ts: [
    {
      match: /^@aws-sdk\//,
      env: ["AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "AWS_SESSION_TOKEN"],
      why: "AWS SDK v3 default credential provider chain",
    },
    { match: /^@sentry\//, env: ["SENTRY_DSN"], why: "Sentry SDK reads SENTRY_DSN when init() is given no dsn" },
    { match: /^openai$/, env: ["OPENAI_API_KEY"], why: "OpenAI SDK default apiKey" },
    { match: /^@anthropic-ai\/sdk$/, env: ["ANTHROPIC_API_KEY"], why: "Anthropic SDK default apiKey" },
  ],
  py: [
    {
      match: /^(boto3|botocore)(\.|$)/,
      env: ["AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "AWS_SESSION_TOKEN"],
      why: "boto3 default credential chain",
    },
    {
      match: /^litellm(\.|$)/,
      env: ["ANTHROPIC_API_KEY", "OPENAI_API_KEY", "GEMINI_API_KEY", "AZURE_API_KEY"],
      why: "litellm reads provider keys from the environment",
    },
    { match: /^sentry_sdk(\.|$)/, env: ["SENTRY_DSN"], why: "sentry_sdk reads SENTRY_DSN" },
    { match: /^openai(\.|$)/, env: ["OPENAI_API_KEY"], why: "OpenAI SDK default api_key" },
    { match: /^anthropic(\.|$)/, env: ["ANTHROPIC_API_KEY"], why: "Anthropic SDK default api_key" },
  ],
});

/* ------------------------------------------------------------------------ */
/* Lexing: blank comments, keep code, collect string literals                */
/* ------------------------------------------------------------------------ */

const REGEX_AFTER_CHAR = new Set(["", "(", ",", "=", ":", "[", "!", "&", "|", "?", "{", "}", ";", "+", "-", "*", "%", "<", ">", "~", "^"]);
const REGEX_AFTER_WORD = new Set(["return", "typeof", "case", "in", "of", "delete", "void", "throw", "new", "else", "do", "yield", "await", "instanceof"]);

/**
 * Lex TS/JS: returns { code, literals }. `code` keeps strings and code and
 * blanks comments (same length, newlines kept); `literals` are the contents
 * of string literals and of template literals without `${}`.
 */
export function lexTs(text) {
  const out = [];
  const literals = [];
  const templates = [];
  const n = text.length;
  let i = 0;
  let lastChar = "";
  let lastWord = "";
  let prevRaw = "";
  const emit = (s) => {
    out.push(s);
  };
  const noteSig = (c) => {
    if (/\s/.test(c)) {
      prevRaw = c;
      return;
    }
    if (/[\w$]/.test(c)) lastWord = /[\w$]/.test(prevRaw) ? lastWord + c : c;
    lastChar = c;
    prevRaw = c;
  };
  const readString = (q) => {
    let j = i + 1;
    let val = "";
    while (j < n && text[j] !== q && text[j] !== "\n") {
      if (text[j] === "\\") {
        val += text.slice(j, j + 2);
        j += 2;
        continue;
      }
      val += text[j];
      j++;
    }
    literals.push(val);
    emit(text.slice(i, Math.min(j + 1, n)));
    i = j + 1;
    lastChar = q;
    lastWord = "";
    prevRaw = q;
  };
  const readRegex = () => {
    let j = i + 1;
    let inClass = false;
    while (j < n && text[j] !== "\n") {
      const ch = text[j];
      if (ch === "\\") {
        j += 2;
        continue;
      }
      if (inClass) {
        if (ch === "]") inClass = false;
      } else if (ch === "[") inClass = true;
      else if (ch === "/") {
        j++;
        break;
      }
      j++;
    }
    while (j < n && /[a-z]/i.test(text[j])) j++;
    emit(text.slice(i, j));
    i = j;
    lastChar = "/";
    lastWord = "";
    prevRaw = "/";
  };
  // eslint-disable-next-line prefer-const
  let lexCode;
  const readTemplate = () => {
    emit("`");
    let j = i + 1;
    let val = "";
    let hasExpr = false;
    while (j < n && text[j] !== "`") {
      if (text[j] === "\\") {
        emit(text.slice(j, j + 2));
        val += text.slice(j, j + 2);
        j += 2;
        continue;
      }
      if (text[j] === "$" && text[j + 1] === "{") {
        hasExpr = true;
        emit("${");
        i = j + 2;
        lexCode(true);
        j = i;
        val += "\u0000";
        continue;
      }
      emit(text[j]);
      val += text[j];
      j++;
    }
    emit("`");
    i = j + 1;
    if (!hasExpr) literals.push(val);
    else templates.push(val);
    lastChar = "`";
    lastWord = "";
    prevRaw = "`";
  };
  lexCode = (stopAtBrace) => {
    let depth = 0;
    while (i < n) {
      const c = text[i];
      const d = text[i + 1];
      if (c === "/" && d === "/") {
        const e = text.indexOf("\n", i);
        const end = e === -1 ? n : e;
        emit(" ".repeat(end - i));
        i = end;
        continue;
      }
      if (c === "/" && d === "*") {
        const e = text.indexOf("*/", i + 2);
        const end = e === -1 ? n : e + 2;
        emit(text.slice(i, end).replace(/[^\n]/g, " "));
        i = end;
        prevRaw = " ";
        continue;
      }
      if (c === '"' || c === "'") {
        readString(c);
        continue;
      }
      if (c === "`") {
        readTemplate();
        continue;
      }
      if (c === "/") {
        const prevIsWord = /[\w$]/.test(lastChar);
        if ((prevIsWord && REGEX_AFTER_WORD.has(lastWord)) || (!prevIsWord && REGEX_AFTER_CHAR.has(lastChar))) {
          readRegex();
          continue;
        }
      }
      if (stopAtBrace) {
        if (c === "{") depth++;
        else if (c === "}") {
          if (depth === 0) {
            emit("}");
            i++;
            lastChar = "}";
            prevRaw = "}";
            return;
          }
          depth--;
        }
      }
      emit(c);
      noteSig(c);
      i++;
    }
  };
  lexCode(false);
  return { code: out.join(""), literals, templates };
}

/** Lex Python: returns { code, literals } (comments blanked). */
export function lexPy(text) {
  const out = [];
  const literals = [];
  const n = text.length;
  let i = 0;
  while (i < n) {
    const c = text[i];
    if (c === "#") {
      const e = text.indexOf("\n", i);
      const end = e === -1 ? n : e;
      out.push(" ".repeat(end - i));
      i = end;
      continue;
    }
    let prefixLen = -1;
    if (c === '"' || c === "'") prefixLen = 0;
    else if (/[rRbBuUfF]/.test(c) && (i === 0 || !/\w/.test(text[i - 1]))) {
      const m = /^[rRbBuUfF]{1,2}(?=["'])/.exec(text.slice(i, i + 3));
      if (m) prefixLen = m[0].length;
    }
    if (prefixLen >= 0) {
      const prefix = text.slice(i, i + prefixLen);
      const q3 = text.slice(i + prefixLen, i + prefixLen + 3);
      const triple = q3 === '"""' || q3 === "'''";
      const q = triple ? q3 : text[i + prefixLen];
      const start = i + prefixLen + q.length;
      let j = start;
      let val = "";
      if (triple) {
        const e = text.indexOf(q, start);
        const end = e === -1 ? n : e;
        val = text.slice(start, end);
        j = end + 3;
      } else {
        const raw = /r/i.test(prefix);
        while (j < n && text[j] !== q && text[j] !== "\n") {
          if (text[j] === "\\" && !raw) {
            val += text.slice(j, j + 2);
            j += 2;
            continue;
          }
          val += text[j];
          j++;
        }
        j++;
      }
      literals.push(val);
      out.push(text.slice(i, Math.min(j, n)));
      i = Math.min(j, n);
      continue;
    }
    out.push(c);
    i++;
  }
  return { code: out.join(""), literals };
}

/* ------------------------------------------------------------------------ */
/* Per-file analysis                                                         */
/* ------------------------------------------------------------------------ */

const ENV_NAME_RE = /^[A-Z][A-Z0-9_]{2,}$/;

/** Env-var names a file references (lexed `code` + `literals`). */
export function envRefsOf({ code, literals }, lang) {
  const refs = new Set();
  for (const l of literals) if (ENV_NAME_RE.test(l)) refs.add(l);
  if (lang === "ts") {
    for (const m of code.matchAll(/\bprocess\s*\.\s*env\s*\??\.\s*([A-Z_][A-Z0-9_]*)/g)) refs.add(m[1]);
    for (const m of code.matchAll(/\b[\w$]*(?:env|Env|ENV)\s*\??\.\s*([A-Z][A-Z0-9_]+)\b/g)) refs.add(m[1]);
    for (const m of code.matchAll(/\{([^{}]*)\}\s*=\s*(?:process\s*\.\s*env|[\w$]*(?:env|Env))\b/g)) {
      for (const part of m[1].split(",")) {
        const name = part.trim().split(/[\s:=]/)[0];
        if (ENV_NAME_RE.test(name)) refs.add(name);
      }
    }
  }
  return refs;
}

const HOLE = "\u0000";
const ENV_SHAPE_WITH_HOLES = /^[A-Z][A-Z0-9_]*(?:\u0000[A-Z0-9_]*)+$/;

function patternFromHoles(shape) {
  if (!ENV_SHAPE_WITH_HOLES.test(shape)) return null;
  const parts = shape.split(HOLE);
  const head = parts[0];
  const tail = parts[parts.length - 1];
  // Too broad to be evidence (e.g. "AIVO_" + x): need a specific head AND a tail.
  if (head.length < 6 || !head.endsWith("_") || tail.length < 2 || !tail.startsWith("_")) return null;
  return "^" + parts.map((p) => escapeRe(p)).join("[A-Z0-9_]+") + "$";
}

/**
 * Env-var NAME PATTERNS a file builds at runtime: `"AIVO_X_" + id + "_TOKEN"`,
 * f"AIVO_X_{id}_TOKEN", `AIVO_X_${id}_TOKEN`. A pattern can justify a
 * delivered key (SCOPE-UNREFERENCED) but never demands one.
 */
export function envPatternsOf({ code, literals, templates = [] }, lang) {
  const out = new Set();
  for (const t of templates) {
    const p = patternFromHoles(t);
    if (p) out.add(p);
  }
  if (lang === "py") {
    for (const l of literals) {
      if (!l.includes("{")) continue;
      const p = patternFromHoles(l.replace(/\{[^{}]*\}/g, HOLE));
      if (p) out.add(p);
    }
  }
  for (const m of code.matchAll(/(["'])([A-Z][A-Z0-9_]*_)\1\s*\+\s*[^"'\n;]+?\+\s*(["'])(_[A-Z0-9_]*)\3/g)) {
    const p = patternFromHoles(`${m[2]}${HOLE}${m[4]}`);
    if (p) out.add(p);
  }
  return out;
}

/** Python imports with relative level and imported names. */
export function parsePyImportsDetailed(code) {
  const out = [];
  for (const m of code.matchAll(/^[ \t]*from\s+(\.*)([\w.]*)\s+import\s+(\([^)]*\)|[^\n]+)/gm)) {
    const names = m[3]
      .replace(/[()]/g, "")
      .split(",")
      .map((s) => s.trim().split(/\s+/)[0])
      .filter((s) => /^[\w*]+$/.test(s));
    out.push({ level: m[1].length, module: m[2], names });
  }
  for (const m of code.matchAll(/^[ \t]*import\s+([\w., \t]+)/gm)) {
    for (const part of m[1].split(",")) {
      const name = part.trim().split(/\s+/)[0];
      if (name) out.push({ level: 0, module: name, names: [] });
    }
  }
  return out;
}

function parseNamedList(braced) {
  const names = new Map(); // exported/local name -> imported name
  const inner = braced.replace(/^\s*\{/, "").replace(/\}\s*$/, "");
  for (const raw of inner.split(",")) {
    const part = raw.trim();
    if (!part || /^type\s+/.test(part)) continue;
    const m = /^([\w$]+)(?:\s+as\s+([\w$]+))?$/.exec(part);
    if (m) names.set(m[2] ?? m[1], m[1]);
  }
  return names;
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Members used through a namespace binding (`ns.member`). Returns null when
 * the binding escapes (passed or spread as a whole), so the caller counts the
 * whole surface.
 */
function membersOf(rawCode, binding, declIndex) {
  // Blank string contents (same length, so declIndex stays valid): the
  // specifier "@aivo/security" must not count as a use of `security`.
  const code = rawCode.replace(/(["'`])(?:\\.|(?!\1)[^\\\n])*\1/g, (s) => s[0] + " ".repeat(s.length - 2) + s[s.length - 1]);
  const names = new Set();
  const b = escapeRe(binding);
  for (const m of code.matchAll(new RegExp(`(?<![\\w$.])${b}\\s*\\??\\.\\s*([\\w$]+)`, "g"))) names.add(m[1]);
  let bare = 0;
  for (const m of code.matchAll(new RegExp(`(?<![\\w$.])${b}(?![\\w$])(?!\\s*\\??\\.)`, "g"))) {
    if (m.index !== declIndex) bare++;
  }
  return bare > 0 || names.size === 0 ? null : [...names];
}

/** Imports, re-exports and locally declared exports of a lexed TS module. */
export function parseTsModule(code) {
  const imports = [];
  const reExports = [];
  const localExports = new Set();
  for (const m of code.matchAll(/^[ \t]*import\s+(type\s+)?([\w$*{}\s,]+?)\s+from\s*["']([^"'\n]+)["']/gm)) {
    if (m[1]) continue;
    const clause = m[2].trim();
    const imp = { spec: m[3], names: [], star: false, sideEffect: false };
    const ns = /\*\s+as\s+([\w$]+)/.exec(clause);
    if (ns) {
      const declIndex = m.index + m[0].indexOf(ns[1], m[0].indexOf("*"));
      const used = membersOf(code, ns[1], declIndex);
      if (used) imp.names.push(...used);
      else imp.star = true;
    }
    const braced = /\{[^}]*\}/.exec(clause);
    if (braced) for (const [, imported] of parseNamedList(braced[0])) imp.names.push(imported);
    const head = clause.replace(/\{[^}]*\}/, "").replace(/\*\s+as\s+[\w$]+/, "").replace(/,/g, " ").trim();
    if (head && /^[\w$]+$/.test(head)) imp.names.push("default");
    if (!imp.star && imp.names.length === 0 && !braced && !ns) imp.star = true;
    imports.push(imp);
  }
  for (const m of code.matchAll(/^[ \t]*import\s*["']([^"'\n]+)["']/gm)) {
    imports.push({ spec: m[1], names: [], star: false, sideEffect: true });
  }
  // Dynamic imports: `const { a } = await import("x")`, `(await import("x")).a`
  // and `const mod = (await import("x")) as …; mod.a` resolve to the members
  // used; anything else counts the whole surface.
  const dynamicHandled = new Set();
  for (const m of code.matchAll(/\{([^{}]*)\}\s*=\s*\(?\s*await\s+import\s*\(\s*["']([^"'\n]+)["']\s*\)/g)) {
    const names = [];
    for (const part of m[1].split(",")) {
      const name = part.trim().split(/[\s:=]/)[0];
      if (/^[\w$]+$/.test(name)) names.push(name);
    }
    imports.push({ spec: m[2], names, star: names.length === 0, sideEffect: false });
    dynamicHandled.add(m.index + m[0].lastIndexOf("import"));
  }
  for (const m of code.matchAll(/\(\s*await\s+import\s*\(\s*["']([^"'\n]+)["']\s*\)\s*\)\s*\.\s*([\w$]+)/g)) {
    imports.push({ spec: m[1], names: [m[2]], star: false, sideEffect: false });
    dynamicHandled.add(m.index + m[0].indexOf("import"));
  }
  for (const m of code.matchAll(/(?:const|let|var)\s+([\w$]+)\s*=\s*\(?\s*await\s+import\s*\(\s*["']([^"'\n]+)["']\s*\)/g)) {
    const used = membersOf(code, m[1], m.index + m[0].indexOf(m[1]));
    imports.push({ spec: m[2], names: used ?? [], star: !used, sideEffect: false });
    dynamicHandled.add(m.index + m[0].lastIndexOf("import"));
  }
  for (const m of code.matchAll(/(\btypeof\s+)?\bimport\s*\(\s*["']([^"'\n]+)["']\s*\)/g)) {
    // `typeof import("x")` is a type position: nothing runs.
    if (m[1]) continue;
    if (dynamicHandled.has(m.index)) continue;
    imports.push({ spec: m[2], names: [], star: true, sideEffect: false });
  }
  for (const m of code.matchAll(/\brequire\s*\(\s*["']([^"'\n]+)["']\s*\)/g)) {
    imports.push({ spec: m[1], names: [], star: true, sideEffect: false });
  }
  const typeReExports = new Set();
  for (const m of code.matchAll(
    /^[ \t]*export\s+(type\s+)?(\*(?:\s+as\s+([\w$]+))?|\{[^}]*\})\s*from\s*["']([^"'\n]+)["']/gm,
  )) {
    if (m[2].startsWith("{")) {
      for (const raw of m[2].slice(1, -1).split(",")) {
        const t = /^\s*type\s+([\w$]+)(?:\s+as\s+([\w$]+))?\s*$/.exec(raw);
        if (m[1] || t) {
          const mm = t ?? /^\s*([\w$]+)(?:\s+as\s+([\w$]+))?\s*$/.exec(raw);
          if (mm) typeReExports.add(mm[2] ?? mm[1]);
        }
      }
    }
    if (m[1]) continue;
    if (m[2].startsWith("*")) {
      if (m[3]) {
        localExports.add(m[3]);
        reExports.push({ spec: m[4], nsAs: m[3] });
      } else reExports.push({ spec: m[4], star: true });
    } else reExports.push({ spec: m[4], names: parseNamedList(m[2]) });
  }
  for (const m of code.matchAll(/^[ \t]*export\s+(type\s+)?\{([^}]*)\}(?!\s*from)/gm)) {
    if (m[1]) continue;
    for (const [exported] of parseNamedList(`{${m[2]}}`)) localExports.add(exported);
  }
  for (const m of code.matchAll(
    /^[ \t]*export\s+(?:declare\s+)?(?:default\s+)?(?:async\s+)?(?:function\s*\*?|const\s+enum|const|let|var|abstract\s+class|class|enum)\s+([\w$]+)/gm,
  )) {
    localExports.add(m[1]);
  }
  for (const m of code.matchAll(/^[ \t]*export\s+(?:const|let|var)\s*\{([^}]*)\}\s*=/gm)) {
    for (const part of m[1].split(",")) {
      const name = part.trim().split(/[\s:=]/)[0];
      if (name) localExports.add(name);
    }
  }
  if (/^[ \t]*export\s+default\b/m.test(code)) localExports.add("default");
  // Type-only declarations: an import of one runs nothing (resolved, no file).
  const localTypes = new Set(typeReExports);
  for (const m of code.matchAll(/^[ \t]*export\s+(?:declare\s+)?(?:interface|type)\s+([\w$]+)/gm)) {
    if (!localExports.has(m[1])) localTypes.add(m[1]);
  }
  for (const m of code.matchAll(/^[ \t]*export\s+type\s+\{([^}]*)\}/gm)) {
    for (const [exported] of parseNamedList(`{${m[1]}}`.replace(/\btype\s+/g, ""))) localTypes.add(exported);
  }
  return { imports, reExports, localExports, localTypes };
}

/** Top-level module names a lexed Python file imports. */
export function parsePyImports(code) {
  const mods = [];
  for (const m of code.matchAll(/^[ \t]*from\s+([\w.]+)\s+import\b/gm)) mods.push(m[1]);
  for (const m of code.matchAll(/^[ \t]*import\s+([\w., \t]+)/gm)) {
    for (const part of m[1].split(",")) {
      const name = part.trim().split(/\s+/)[0];
      if (name) mods.push(name);
    }
  }
  return mods;
}

/* ------------------------------------------------------------------------ */
/* Workspace + reference trace                                               */
/* ------------------------------------------------------------------------ */

const TS_EXT = [".ts", ".tsx", ".mts", ".cts", ".js", ".mjs", ".cjs", ".jsx"];
const SKIP_DIRS = new Set(["node_modules", "dist", "build", "coverage", "__tests__", "__mocks__", "__pycache__", ".turbo", "dist-test"]);
const TEST_FILE_RE = /\.(test|spec)\.[cm]?[jt]sx?$|\.d\.ts$|(^|\/)test_[^/]*\.py$|_test\.py$/;

function* walkFiles(dir, exts) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name) || entry.name === "tests" || entry.name === "test") continue;
      yield* walkFiles(path.join(dir, entry.name), exts);
    } else if (exts.some((e) => entry.name.endsWith(e)) && !TEST_FILE_RE.test(entry.name)) {
      yield path.join(dir, entry.name);
    }
  }
}

/** Every workspace package (packages/*, services/*) by npm name. */
export function loadWorkspace(root = ROOT) {
  const pkgs = new Map();
  for (const base of ["packages", "services"]) {
    const dir = path.join(root, base);
    if (!fs.existsSync(dir)) continue;
    for (const d of fs.readdirSync(dir)) {
      const pj = path.join(dir, d, "package.json");
      if (!fs.existsSync(pj)) continue;
      const json = JSON.parse(fs.readFileSync(pj, "utf8"));
      if (json.name) pkgs.set(json.name, { name: json.name, dir: path.join(dir, d), json });
    }
  }
  return pkgs;
}

function firstTarget(value) {
  if (typeof value === "string") return value;
  if (value && typeof value === "object") {
    for (const k of ["import", "default", "node", "require"]) {
      const t = firstTarget(value[k]);
      if (t) return t;
    }
  }
  return null;
}

function srcFileFor(pkgDir, rel) {
  const r = rel.replace(/^\.\//, "");
  const tries = [];
  const swapExt = (p) => [p.replace(/\.(m|c)?js$/, ".ts"), p.replace(/\.(m|c)?js$/, ".tsx"), p];
  if (r.startsWith("dist/")) tries.push(...swapExt(`src/${r.slice(5)}`));
  tries.push(...swapExt(r));
  for (const t of tries) {
    const f = path.join(pkgDir, t);
    if (fs.existsSync(f) && fs.statSync(f).isFile() && !f.endsWith(".d.ts")) return f;
  }
  return null;
}

/** The source file a workspace specifier (`@aivo/x` or `@aivo/x/sub`) resolves to, or null. */
export function workspaceEntry(pkg, subpath) {
  const exp = pkg.json.exports;
  const key = subpath ? `./${subpath}` : ".";
  let target = null;
  if (typeof exp === "string" && key === ".") target = exp;
  else if (exp && typeof exp === "object") {
    if (exp[key] !== undefined) target = firstTarget(exp[key]);
    else {
      for (const [k, v] of Object.entries(exp)) {
        if (!k.includes("*")) continue;
        const [pre, post] = k.split("*");
        if (key.startsWith(pre) && key.endsWith(post)) {
          const star = key.slice(pre.length, key.length - post.length);
          const t = firstTarget(v);
          if (t) target = t.replace("*", star);
          break;
        }
      }
    }
  }
  if (!target && !subpath) target = pkg.json.main ?? null;
  if (target) {
    const f = srcFileFor(pkg.dir, target);
    if (f) return f;
  }
  if (!subpath) return srcFileFor(pkg.dir, "src/index.ts") ?? srcFileFor(pkg.dir, "index.ts");
  return srcFileFor(pkg.dir, `src/${subpath}.ts`);
}

function resolveRelative(fromFile, spec) {
  const base = path.resolve(path.dirname(fromFile), spec);
  const tries = [];
  if (/\.(m|c)?jsx?$/.test(base)) tries.push(base.replace(/\.(m|c)?jsx?$/, ".ts"), base.replace(/\.(m|c)?jsx?$/, ".tsx"), base);
  tries.push(...TS_EXT.map((e) => base + e), ...TS_EXT.map((e) => path.join(base, "index" + e)), base);
  for (const t of tries) if (fs.existsSync(t) && fs.statSync(t).isFile()) return t;
  return null;
}

/**
 * Reference tracer over a workspace. One instance caches per-file analysis
 * across services.
 */
export class ReferenceTracer {
  constructor(root = ROOT) {
    this.root = root;
    this.workspace = loadWorkspace(root);
    this.modules = new Map();
    this.notes = [];
  }

  packageOf(spec) {
    let best = null;
    for (const name of this.workspace.keys()) {
      if ((spec === name || spec.startsWith(name + "/")) && (!best || name.length > best.length)) best = name;
    }
    return best;
  }

  module(file) {
    if (this.modules.has(file)) return this.modules.get(file);
    let info = null;
    try {
      const text = fs.readFileSync(file, "utf8");
      const lexed = lexTs(text);
      const parsed = parseTsModule(lexed.code);
      const refs = envRefsOf(lexed, "ts");
      const patterns = envPatternsOf(lexed, "ts");
      const implicit = new Map();
      for (const imp of parsed.imports) {
        for (const reader of IMPLICIT_ENV_READERS.ts) {
          if (reader.match.test(imp.spec)) for (const e of reader.env) implicit.set(e, `${imp.spec} (${reader.why})`);
        }
      }
      info = { file, refs, patterns, implicit, ...parsed };
    } catch (err) {
      this.notes.push(`unreadable module ${path.relative(this.root, file)}: ${err.message}`);
    }
    this.modules.set(file, info);
    return info;
  }

  /** { kind: "file", file } | { kind: "external", spec } | { kind: "unresolved", spec, pkg } */
  resolve(fromFile, spec) {
    if (spec.startsWith(".")) {
      const f = resolveRelative(fromFile, spec);
      return f ? { kind: "file", file: f } : { kind: "unresolved", spec };
    }
    const name = this.packageOf(spec);
    if (!name) return { kind: "external", spec };
    const pkg = this.workspace.get(name);
    const sub = spec === name ? "" : spec.slice(name.length + 1);
    const f = workspaceEntry(pkg, sub);
    return f ? { kind: "file", file: f, pkg: name } : { kind: "unresolved", spec, pkg: name };
  }

  /** Files reachable through the export surface of `file` (barrel + re-exports). */
  surface(file, seen = new Set()) {
    if (seen.has(file)) return seen;
    seen.add(file);
    const info = this.module(file);
    if (!info) return seen;
    for (const r of info.reExports) {
      const t = this.resolve(file, r.spec);
      if (t.kind === "file") this.surface(t.file, seen);
    }
    return seen;
  }

  /** Defining file(s) of an exported symbol, following re-exports. Null when unresolved. */
  defining(file, name, seen = new Set()) {
    const key = `${file}#${name}`;
    if (seen.has(key)) return null;
    seen.add(key);
    const info = this.module(file);
    if (!info) return null;
    const ns = info.reExports.find((r) => r.nsAs === name);
    if (ns) {
      const t = this.resolve(file, ns.spec);
      return t.kind === "file" ? this.surface(t.file) : null;
    }
    if (info.localExports.has(name)) return new Set([file]);
    if (info.localTypes.has(name)) return new Set();
    for (const r of info.reExports) {
      if (r.names && r.names.has(name)) {
        const t = this.resolve(file, r.spec);
        return t.kind === "file" ? this.defining(t.file, r.names.get(name), seen) : null;
      }
    }
    for (const r of info.reExports) {
      if (!r.star) continue;
      const t = this.resolve(file, r.spec);
      if (t.kind !== "file") continue;
      const hit = this.defining(t.file, name, seen);
      if (hit) return hit;
    }
    return null;
  }

  /** Files an import statement makes the importer depend on. */
  filesForImport(fromFile, imp) {
    const t = this.resolve(fromFile, imp.spec);
    if (t.kind === "external") return { files: [], external: imp.spec };
    if (t.kind === "unresolved") {
      if (t.pkg) {
        const pkg = this.workspace.get(t.pkg);
        this.notes.push(`unresolved workspace import ${imp.spec} — counting all of ${t.pkg}`);
        return { files: [...walkFiles(path.join(pkg.dir, "src"), TS_EXT)] };
      }
      return { files: [] };
    }
    if (imp.sideEffect) return { files: [t.file] };
    if (imp.star) return { files: [...this.surface(t.file)] };
    const files = new Set();
    for (const name of imp.names) {
      const hit = this.defining(t.file, name);
      if (hit) for (const f of hit) files.add(f);
      else for (const f of this.surface(t.file)) files.add(f);
    }
    return { files: [...files] };
  }

  /**
   * References of a TS service: its own files (all of them) plus the
   * symbol-level closure through workspace packages.
   * Returns Map<envName, Set<origin>> plus the closure's workspace deps.
   */
  traceTsService(serviceDir) {
    const refs = new Map();
    const patterns = new Map();
    const workspaceDeps = new Set();
    const add = (name, origin) => {
      if (!refs.has(name)) refs.set(name, new Set());
      refs.get(name).add(origin);
    };
    const own = [...walkFiles(path.join(serviceDir, "src"), TS_EXT)];
    const visited = new Set();
    const queue = [...own];
    while (queue.length) {
      const f = queue.shift();
      if (visited.has(f)) continue;
      visited.add(f);
      const info = this.module(f);
      if (!info) continue;
      const origin = path.relative(this.root, f);
      for (const r of info.refs) add(r, origin);
      for (const p of info.patterns) {
        if (!patterns.has(p)) patterns.set(p, new Set());
        patterns.get(p).add(origin);
      }
      for (const [e, why] of info.implicit) add(e, `${origin} imports ${why}`);
      for (const imp of info.imports) {
        const pkg = imp.spec.startsWith(".") ? null : this.packageOf(imp.spec);
        if (pkg) workspaceDeps.add(pkg);
        const { files } = this.filesForImport(f, imp);
        for (const g of files) if (!visited.has(g)) queue.push(g);
      }
    }
    // Declared workspace deps count too (a dependency used only for types
    // still marks the service as a consumer of that package's conventions).
    const pj = path.join(serviceDir, "package.json");
    if (fs.existsSync(pj)) {
      const json = JSON.parse(fs.readFileSync(pj, "utf8"));
      for (const d of Object.keys(json.dependencies ?? {})) if (this.workspace.has(d)) workspaceDeps.add(d);
    }
    return { refs, patterns, workspaceDeps, files: visited.size };
  }

  /**
   * References of a Python service: every file of its own src, plus the
   * modules it imports from local path dependencies (requirements.txt
   * `./ml`), followed module by module (parent package __init__.py files
   * included, since importing a submodule runs them).
   */
  tracePyService(serviceDir) {
    const refs = new Map();
    const patterns = new Map();
    const add = (name, origin) => {
      if (!refs.has(name)) refs.set(name, new Set());
      refs.get(name).add(origin);
    };
    const localPkgs = new Map(); // top-level module name -> src root
    const req = path.join(serviceDir, "requirements.txt");
    if (fs.existsSync(req)) {
      for (const line of fs.readFileSync(req, "utf8").split("\n")) {
        const m = /^\s*(?:-e\s+)?(\.\.?\/[^\s#;]+)/.exec(line);
        if (!m) continue;
        // Paths are relative to the image build context (repo root):
        // docker/Dockerfile.python-service copies ml/ beside requirements.txt.
        const dep = path.resolve(this.root, m[1]);
        const src = fs.existsSync(path.join(dep, "src")) ? path.join(dep, "src") : dep;
        if (!fs.existsSync(src)) continue;
        for (const d of fs.readdirSync(src, { withFileTypes: true })) {
          if (d.isDirectory() && fs.existsSync(path.join(src, d.name, "__init__.py"))) localPkgs.set(d.name, src);
        }
      }
    }
    const moduleFiles = (srcRoot, dotted) => {
      const parts = dotted.split(".");
      const files = [];
      for (let k = 1; k <= parts.length; k++) {
        const init = path.join(srcRoot, ...parts.slice(0, k), "__init__.py");
        if (fs.existsSync(init)) files.push(init);
      }
      const asFile = path.join(srcRoot, ...parts) + ".py";
      if (fs.existsSync(asFile)) files.push(asFile);
      return files;
    };
    const queue = [...walkFiles(path.join(serviceDir, "src"), [".py"])];
    const visited = new Set();
    while (queue.length) {
      const f = queue.shift();
      if (visited.has(f)) continue;
      visited.add(f);
      const lexed = lexPy(fs.readFileSync(f, "utf8"));
      const origin = path.relative(this.root, f);
      for (const e of envRefsOf(lexed, "py")) add(e, origin);
      for (const p of envPatternsOf(lexed, "py")) {
        if (!patterns.has(p)) patterns.set(p, new Set());
        patterns.get(p).add(origin);
      }
      for (const imp of parsePyImportsDetailed(lexed.code)) {
        let dotted = imp.module;
        if (imp.level > 0) {
          // Relative import inside a local package: resolve against the file's package.
          const owner = [...localPkgs].find(([, src]) => f.startsWith(src + path.sep));
          if (!owner) continue;
          const rel = path.relative(owner[1], path.dirname(f)).split(path.sep);
          const base = rel.slice(0, rel.length - (imp.level - 1));
          dotted = [...base, ...(imp.module ? imp.module.split(".") : [])].join(".");
        }
        for (const reader of IMPLICIT_ENV_READERS.py) {
          if (reader.match.test(dotted)) for (const e of reader.env) add(e, `${origin} imports ${dotted} (${reader.why})`);
        }
        const top = dotted.split(".")[0];
        if (!localPkgs.has(top)) continue;
        const srcRoot = localPkgs.get(top);
        const targets = moduleFiles(srcRoot, dotted);
        for (const n of imp.names) {
          if (n === "*") continue;
          targets.push(...moduleFiles(srcRoot, `${dotted}.${n}`)); // `from pkg import submodule`
        }
        for (const t of targets) if (!visited.has(t)) queue.push(t);
      }
    }
    return { refs, patterns, workspaceDeps: new Set(), files: visited.size };
  }

  traceService(serviceDir) {
    if (fs.existsSync(path.join(serviceDir, "package.json"))) return { lang: "ts", ...this.traceTsService(serviceDir) };
    return { lang: "py", ...this.tracePyService(serviceDir) };
  }
}

/* ------------------------------------------------------------------------ */
/* Vault layout + namespace ExternalSecrets                                  */
/* ------------------------------------------------------------------------ */

/**
 * Vault document -> fields, from the authoritative table in
 * infra/vault/README.md and the seeding script. Wildcard docs (e.g.
 * `service-keys/<service>`) are stored with a `*` segment.
 */
export function loadVaultLayout(root = ROOT) {
  const layout = new Map();
  const add = (doc, field) => {
    if (!layout.has(doc)) layout.set(doc, new Set());
    layout.get(doc).add(field);
  };
  const readme = path.join(root, "infra", "vault", "README.md");
  if (fs.existsSync(readme)) {
    for (const line of fs.readFileSync(readme, "utf8").split("\n")) {
      const m = /^\|\s*`([^`]+)`\s*\|([^|]*)\|/.exec(line);
      if (!m) continue;
      const doc = m[1].replace(/<[^>]+>/g, "*");
      for (const f of m[2].matchAll(/`([A-Z][A-Z0-9_]*)`/g)) add(doc, f[1]);
    }
  }
  const seed = path.join(root, "scripts", "ops", "vault-seed-paths.sh");
  if (fs.existsSync(seed)) {
    const text = fs.readFileSync(seed, "utf8");
    for (const m of text.matchAll(/^\s*seed_field\s+([\w/*-]+)\s+([A-Z][A-Z0-9_]*)\b/gm)) add(m[1], m[2]);
    for (const m of text.matchAll(/\bwrite_field\s+([\w/*-]+)\s+([A-Z][A-Z0-9_]*)\b/g)) add(m[1], m[2]);
  }
  return layout;
}

/** Services whose service-keys/<service> document the seeding script creates. */
export function loadSeededServiceKeys(root = ROOT) {
  const seed = path.join(root, "scripts", "ops", "vault-seed-paths.sh");
  if (!fs.existsSync(seed)) return new Set();
  const m = /^SERVICE_KEY_SERVICES=\(([^)]*)\)/m.exec(fs.readFileSync(seed, "utf8"));
  return new Set(m ? m[1].split(/\s+/).map((s) => s.trim()).filter(Boolean) : []);
}

/**
 * SCOPE-UNSEEDED-FIELD: an explicit remoteRef must name a field the
 * documented layout has (a missing property stalls the release's whole sync),
 * and a service-keys/<service> reference must be in the seeding script's
 * SERVICE_KEY_SERVICES list. Documents outside the documented layout (e.g.
 * the model plane's balancer tokens) are not judged here.
 */
export function unseededFindings(targets, { layout, seededServiceKeys, env, subject }) {
  const out = [];
  for (const t of targets.values()) {
    for (const e of t.explicit) {
      if (!e.remoteKey || !e.property) continue;
      const { doc } = splitVaultKey(e.remoteKey);
      const fields = layoutFields(layout, doc);
      if (!fields) continue;
      if (!fields.has(e.property)) {
        out.push(
          finding(env, subject, "SCOPE-UNSEEDED-FIELD",
            `${t.target}: ${e.secretKey} reads ${e.remoteKey}#${e.property}, a field the Vault layout ` +
              `(infra/vault/README.md, scripts/ops/vault-seed-paths.sh) does not document — the sync would stall`),
        );
      }
      if (doc.startsWith("service-keys/") && !seededServiceKeys.has(doc.slice("service-keys/".length))) {
        out.push(
          finding(env, subject, "SCOPE-UNSEEDED-FIELD",
            `${t.target}: ${e.remoteKey} is not created by scripts/ops/vault-seed-paths.sh — add ` +
              `${doc.slice("service-keys/".length)} to SERVICE_KEY_SERVICES`),
        );
      }
    }
  }
  return out;
}

function layoutFields(layout, doc) {
  if (layout.has(doc)) return layout.get(doc);
  for (const [k, v] of layout) {
    if (!k.includes("*")) continue;
    const re = new RegExp("^" + k.split("*").map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[^/]+") + "$");
    if (re.test(doc)) return v;
  }
  return null;
}

function splitVaultKey(key) {
  for (const p of ALL_VAULT_PREFIXES) if (key.startsWith(p + "/")) return { prefix: p, doc: key.slice(p.length + 1) };
  return { prefix: null, doc: key };
}

/** ExternalSecret objects (parsed docs) -> Map<target Secret name, {explicit, extract}>. */
export function externalSecretTargets(docs, origin) {
  const out = new Map();
  for (const d of docs) {
    if (d?.kind !== "ExternalSecret") continue;
    const target = d.spec?.target?.name ?? d.metadata?.name;
    const explicit = (d.spec?.data ?? []).map((e) => ({
      secretKey: e.secretKey,
      remoteKey: e.remoteRef?.key ?? null,
      property: e.remoteRef?.property ?? null,
    }));
    const extract = (d.spec?.dataFrom ?? []).filter((e) => e?.extract?.key).map((e) => e.extract.key);
    const unsupported = (d.spec?.dataFrom ?? []).filter((e) => !e?.extract?.key).length;
    out.set(target, { name: d.metadata?.name, target, explicit, extract, unsupported, origin });
  }
  return out;
}

export function loadNamespaceExternalSecrets(env, root = ROOT) {
  const file = path.join(root, "infra", "k8s", "external-secrets", env, "externalsecrets.yaml");
  if (!fs.existsSync(file)) return new Map();
  return externalSecretTargets(parseYamlDocuments(fs.readFileSync(file, "utf8")), path.relative(root, file));
}

/* ------------------------------------------------------------------------ */
/* Delivery model                                                            */
/* ------------------------------------------------------------------------ */

function podTemplatesOf(docs) {
  const out = [];
  for (const d of docs) {
    if (!d || typeof d !== "object") continue;
    let spec = null;
    if (["Deployment", "StatefulSet", "DaemonSet", "Job", "ReplicaSet"].includes(d.kind)) spec = d.spec?.template?.spec;
    else if (d.kind === "CronJob") spec = d.spec?.jobTemplate?.spec?.template?.spec;
    else if (d.kind === "Pod") spec = d.spec;
    if (spec) out.push({ kind: d.kind, name: d.metadata?.name ?? "?", spec });
  }
  return out;
}

/**
 * The secrets each pod template in `docs` receives as environment variables.
 * Returns [{ kind, name, keys: Map<envName, string[] sources>, findings }].
 */
export function deliveriesOf(docs, { namespaceTargets, layout, env, origin }) {
  const rendered = externalSecretTargets(docs, origin);
  const expectedPrefix = ENVIRONMENTS[env]?.vaultPrefix ?? null;
  const out = [];
  for (const pod of podTemplatesOf(docs)) {
    const keys = new Map();
    const findings = [];
    const add = (k, src) => {
      if (!keys.has(k)) keys.set(k, []);
      keys.get(k).push(src);
    };
    const resolveSecret = (secretName) => {
      const t = rendered.get(secretName) ?? namespaceTargets.get(secretName);
      if (!t) {
        findings.push({
          rule: "SCOPE-UNMODELLED-SOURCE",
          message:
            `${pod.kind}/${pod.name} mounts Secret "${secretName}", which no rendered or namespace ExternalSecret ` +
            `(infra/k8s/external-secrets/${env}) materialises — its keys cannot be proven`,
        });
        return null;
      }
      const where = `${secretName} (${t.origin})`;
      const keysOf = [];
      for (const e of t.explicit) {
        keysOf.push([e.secretKey, `${where} data`]);
        if (e.remoteKey && expectedPrefix) {
          const { prefix } = splitVaultKey(e.remoteKey);
          if (prefix && prefix !== expectedPrefix) {
            findings.push({
              rule: "SCOPE-ENV-PREFIX",
              message: `${secretName}: ${e.secretKey} reads ${e.remoteKey} in ${env} (expected ${expectedPrefix}/…)`,
            });
          }
        }
      }
      for (const key of t.extract) {
        const { prefix, doc } = splitVaultKey(key);
        if (prefix && expectedPrefix && prefix !== expectedPrefix) {
          findings.push({ rule: "SCOPE-ENV-PREFIX", message: `${secretName}: dataFrom extract ${key} in ${env}` });
        }
        const fields = layoutFields(layout, doc);
        if (!fields) {
          findings.push({
            rule: "SCOPE-UNKNOWN-VAULT-DOC",
            message: `${secretName}: dataFrom extract ${key} — "${doc}" is not in the Vault layout (infra/vault/README.md)`,
          });
          continue;
        }
        for (const f of fields) keysOf.push([f, `${where} extract ${key}`]);
      }
      if (t.unsupported) {
        findings.push({
          rule: "SCOPE-UNMODELLED-SOURCE",
          message: `${secretName}: ${t.unsupported} dataFrom entr(y/ies) other than extract cannot be modelled`,
        });
      }
      return keysOf;
    };
    const containers = [...(pod.spec.initContainers ?? []), ...(pod.spec.containers ?? [])];
    for (const c of containers) {
      for (const ef of c.envFrom ?? []) {
        if (!ef?.secretRef?.name) continue;
        const prefix = ef.prefix ?? "";
        const ks = resolveSecret(ef.secretRef.name);
        if (ks) for (const [k, src] of ks) add(prefix + k, `envFrom ${src}`);
      }
      for (const e of c.env ?? []) {
        const ref = e?.valueFrom?.secretKeyRef;
        if (ref?.name) add(e.name, `env secretKeyRef ${ref.name}/${ref.key}`);
      }
    }
    out.push({ kind: pod.kind, name: pod.name, keys, findings });
  }
  return out;
}

/* ------------------------------------------------------------------------ */
/* Rendering                                                                 */
/* ------------------------------------------------------------------------ */

export function toolAvailable(tool) {
  const r = spawnSync(tool, ["version"], { stdio: "pipe" });
  return r.status === 0;
}

export function loadComponents(root = ROOT) {
  return JSON.parse(fs.readFileSync(path.join(root, "ci", "components.json"), "utf8"));
}

/** helm template for one service, the deploy-from-manifest.sh invocation shape. */
export function renderHelmService({ chart = DEFAULT_CHART, env, service, namespace, extraValues = [] }) {
  const args = ["template", service, chart, "-f", path.join(chart, `values-${env}.yaml`)];
  const svcValues = path.join(chart, `values-${env}-${service}.yaml`);
  if (fs.existsSync(svcValues)) args.push("-f", svcValues);
  for (const f of extraValues) args.push("-f", f);
  args.push(
    "--set", `serviceName=${service}`,
    "--set", `image.repository=ghcr.io/artpromedia/aivo-${service}`,
    "--set", `image.digest=${DUMMY_DIGEST}`,
    "-n", namespace,
  );
  return execFileSync("helm", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 << 20 });
}

export function renderKustomize(dir) {
  return execFileSync("kustomize", ["build", dir], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 << 20 });
}

/* ------------------------------------------------------------------------ */
/* Evaluation                                                                */
/* ------------------------------------------------------------------------ */

const finding = (env, subject, rule, message) => ({ severity: "P0", env, subject, rule, message });

/** Every name that is a secret in this model (Vault fields + any delivered secretKey). */
export function secretUniverse(layout, extraNames = []) {
  const s = new Set(extraNames);
  for (const fields of layout.values()) for (const f of fields) s.add(f);
  for (const p of PENDING_REFERENCES) s.add(p.secret);
  return s;
}

/**
 * Judge one environment.
 *   services: [{ name, refs: Map<name, Set<origin>>, workspaceDeps: Set, delivered: Map<name, string[]> }]
 *   workloads: other pod templates [{ name, delivered }] (R2 only)
 */
export function evaluate({ env, services, workloads = [], universe, policy = {} }) {
  const owners = policy.signingKeyOwners ?? SIGNING_KEY_OWNERS;
  const exceptions = policy.temporaryExceptions ?? TEMPORARY_SIGNING_KEY_EXCEPTIONS;
  const pendingRefs = policy.pendingReferences ?? PENDING_REFERENCES;
  const withheld = (policy.withheld ?? WITHHELD)[env] ?? {};
  const findings = [];
  const usedWithheld = new Set();
  const usedExceptions = new Set();

  const pendingFor = (svc) => new Set(pendingRefs.filter((p) => p.appliesTo(svc)).map((p) => p.secret));
  const withheldReason = (svc, key) => {
    for (const scope of [svc, "*"]) {
      const r = withheld[scope]?.[key];
      if (r) return { scope, reason: r };
    }
    return null;
  };

  for (const svc of services) {
    const pending = pendingFor(svc);
    const patterns = [...(svc.patterns?.keys() ?? [])].map((p) => new RegExp(p));
    const referenced = (k) => svc.refs.has(k) || pending.has(k) || patterns.some((re) => re.test(k));
    for (const [key, sources] of svc.delivered) {
      if (key === SIGNING_KEY && !owners.includes(svc.name)) {
        findings.push(
          finding(env, svc.name, "SCOPE-SIGNING-KEY",
            `${svc.name} would receive ${SIGNING_KEY} (via ${sources.join("; ")}) — only ${owners.join(", ")} signs ` +
              `access tokens; verifiers need JWT_PUBLIC_KEY alone`),
        );
        continue;
      }
      if (!referenced(key)) {
        findings.push(
          finding(env, svc.name, "SCOPE-UNREFERENCED",
            `${svc.name} would receive ${key} (via ${sources.join("; ")}) but no code it runs references it`),
        );
      }
    }
    const wanted = new Set([...svc.refs.keys()].filter((k) => universe.has(k)));
    for (const p of pending) wanted.add(p);
    for (const key of wanted) {
      if (svc.delivered.has(key)) continue;
      if (key === SIGNING_KEY && !owners.includes(svc.name)) continue;
      const w = withheldReason(svc.name, key);
      if (w) {
        usedWithheld.add(`${w.scope}#${key}`);
        continue;
      }
      const origins = svc.refs.get(key) ? [...svc.refs.get(key)].slice(0, 3).join(", ") : "pending reference";
      findings.push(
        finding(env, svc.name, "SCOPE-NOT-DELIVERED",
          `${svc.name} references ${key} (${origins}) but its pod would not receive it — deliver it from its own ` +
            `values-${env}-${svc.name}.yaml, or record why in WITHHELD`),
      );
    }
  }
  for (const [scope, entries] of Object.entries(withheld)) {
    for (const key of Object.keys(entries)) {
      if (!usedWithheld.has(`${scope}#${key}`)) {
        findings.push(
          finding(env, scope, "SCOPE-STALE-EXCEPTION",
            `WITHHELD[${env}][${scope}][${key}] no longer matches a referenced-but-undelivered secret — delete it`),
        );
      }
    }
  }
  for (const w of workloads) {
    if (!w.delivered.has(SIGNING_KEY)) continue;
    if (owners.includes(w.name)) continue;
    const ex = exceptions.find((e) => e.workload === w.name);
    if (ex) {
      usedExceptions.add(ex.workload);
      continue;
    }
    findings.push(
      finding(env, w.name, "SCOPE-SIGNING-KEY",
        `${w.kind ?? "workload"}/${w.name} would receive ${SIGNING_KEY} (via ${w.delivered.get(SIGNING_KEY).join("; ")}) ` +
          `and is not a signer nor a TEMPORARY_SIGNING_KEY_EXCEPTIONS entry`),
    );
  }
  if (workloads.length) {
    for (const ex of exceptions) {
      if (!usedExceptions.has(ex.workload)) {
        findings.push(
          finding(env, ex.workload, "SCOPE-STALE-EXCEPTION",
            `TEMPORARY_SIGNING_KEY_EXCEPTIONS lists ${ex.workload}, which no longer receives ${SIGNING_KEY} in ${env} — delete the entry`),
        );
      }
    }
  }
  return findings;
}

/* ------------------------------------------------------------------------ */
/* Gate                                                                      */
/* ------------------------------------------------------------------------ */

/**
 * Trace references for every Helm component. Cached per root so the
 * self-test's planted renders reuse one trace.
 */
export function traceHelmServices(root = ROOT, tracer = new ReferenceTracer(root)) {
  const components = loadComponents(root).components.filter((c) => c.deploy === "helm");
  const out = new Map();
  for (const c of components) {
    const dir = path.join(root, c.source ?? path.join("services", c.name));
    out.set(c.name, { name: c.name, ...tracer.traceService(dir) });
  }
  return { traces: out, notes: tracer.notes };
}

/**
 * Whether @aivo/security's initKeys() can boot a verifier on JWT_PUBLIC_KEY
 * alone (true), still demands the private key in production (false), or
 * cannot be told (null). Informational: the values change depends on it.
 */
export function verifyOnlyKeyModeSupported(root = ROOT) {
  const file = path.join(root, "packages", "security", "src", "index.ts");
  if (!fs.existsSync(file)) return null;
  const { code } = lexTs(fs.readFileSync(file, "utf8"));
  const start = code.search(/export\s+async\s+function\s+initKeys\s*\(/);
  if (start < 0) return null;
  const body = code.slice(start, start + 4000);
  const pairOnly = /if\s*\(\s*privPem\s*&&\s*pubPem\s*\)/.test(body);
  const publicOnlyPath = /if\s*\(\s*pubPem\s*\)|!\s*privPem\b|verify[-_ ]?only/i.test(body);
  if (pairOnly && !publicOnlyPath) return false;
  return true;
}

/** Render + model + judge. Returns { findings, table, notes }. */
export function runGate({
  root = ROOT,
  chart = DEFAULT_CHART,
  envs = Object.keys(ENVIRONMENTS),
  traces = null,
  extraValuesFor = () => [],
  includeWeb = true,
  log = () => {},
} = {}) {
  const findings = [];
  const notes = [];
  for (const tool of includeWeb ? ["helm", "kustomize"] : ["helm"]) {
    if (!toolAvailable(tool)) {
      return {
        findings: [finding("*", tool, "RENDER-TOOL-MISSING", `${tool} is not installed — the gate cannot prove scoping and fails closed`)],
        table: new Map(),
        notes,
      };
    }
  }
  const comp = loadComponents(root);
  const layout = loadVaultLayout(root);
  const seededServiceKeys = loadSeededServiceKeys(root);
  const traced = traces ?? traceHelmServices(root).traces;
  const table = new Map();
  const verifyOnly = verifyOnlyKeyModeSupported(root);
  if (verifyOnly === false) {
    notes.push(
      `DEPLOY ORDER: verifier services no longer receive ${SIGNING_KEY}, but packages/security initKeys() ` +
        `still needs it in production — ship this values change only together with (or after) the verify-only ` +
        `key mode (JWT_PUBLIC_KEY alone), or every verifier refuses to boot`,
    );
  }
  for (const env of envs) {
    const namespace = comp.environments[env].namespace;
    const namespaceTargets = loadNamespaceExternalSecrets(env, root);
    const extraNames = new Set();
    for (const t of namespaceTargets.values()) for (const e of t.explicit) extraNames.add(e.secretKey);
    const services = [];
    const workloads = [];
    for (const [name, trace] of traced) {
      let docs;
      try {
        const text = renderHelmService({ chart, env, service: name, namespace, extraValues: extraValuesFor(env, name) });
        docs = parseYamlDocuments(text);
      } catch (err) {
        findings.push(finding(env, name, "SCOPE-RENDER-FAILED", `helm template failed: ${String(err.stderr || err.message).slice(0, 500)}`));
        continue;
      }
      const renderedTargets = externalSecretTargets(docs, "render");
      for (const t of renderedTargets.values()) for (const e of t.explicit) extraNames.add(e.secretKey);
      findings.push(...unseededFindings(renderedTargets, { layout, seededServiceKeys, env, subject: name }));
      const pods = deliveriesOf(docs, { namespaceTargets, layout, env, origin: `helm ${name}` });
      for (const p of pods) for (const f of p.findings) findings.push(finding(env, name, f.rule, f.message));
      const main = pods.find((p) => p.kind === "Deployment" && p.name === name) ?? pods.find((p) => p.kind === "Deployment");
      if (!main) {
        findings.push(finding(env, name, "SCOPE-RENDER-FAILED", "render carries no Deployment"));
        continue;
      }
      services.push({ name, refs: trace.refs, patterns: trace.patterns, workspaceDeps: trace.workspaceDeps, delivered: main.keys });
      for (const p of pods) if (p !== main) workloads.push({ kind: p.kind, name: `${name}:${p.name}`, delivered: p.keys });
      if (!table.has(name)) table.set(name, {});
      table.get(name)[env] = [...main.keys.keys()].sort();
    }
    if (includeWeb) {
      const overlays = new Set(
        comp.components.filter((c) => c.deploy === "kustomize-web" && c.overlayBase).map((c) => path.join(c.overlayBase, env)),
      );
      for (const rel of overlays) {
        let docs;
        try {
          docs = parseYamlDocuments(renderKustomize(path.join(root, rel)));
        } catch (err) {
          findings.push(finding(env, rel, "SCOPE-RENDER-FAILED", `kustomize build failed: ${String(err.stderr || err.message).slice(0, 500)}`));
          continue;
        }
        for (const p of deliveriesOf(docs, { namespaceTargets, layout, env, origin: rel })) {
          // Web pods are judged on the signing key only; their other
          // secrets are owned by scripts/ci/check-eso-secret-delivery.mjs.
          for (const f of p.findings) if (f.rule !== "SCOPE-UNMODELLED-SOURCE") findings.push(finding(env, p.name, f.rule, f.message));
          workloads.push({ kind: p.kind, name: p.name, delivered: p.keys });
        }
      }
    }
    const universe = secretUniverse(layout, extraNames);
    findings.push(...evaluate({ env, services, workloads, universe }));
    log(`  ${env}: ${services.length} helm services, ${workloads.length} other workloads judged`);
  }
  return { findings, table, notes };
}

/** secretKeys listed under externalSecrets.sharedData in values-<env>.yaml. */
export function sharedDataKeys(chart, env) {
  const text = fs.readFileSync(path.join(chart, `values-${env}.yaml`), "utf8");
  const m = /^ {2}sharedData:\s*\n((?:(?: {4,}.*)?\n)*)/m.exec(text);
  return new Set(m ? [...m[1].matchAll(/-\s*secretKey:\s*([A-Z0-9_]+)/g)].map((x) => x[1]) : []);
}

/**
 * The externalSecrets.data block `service` needs in values-<env>-<service>.yaml:
 * every referenced secret (plus pending ones), minus sharedData, the signing
 * key for non-signers and WITHHELD entries. Owned-document extracts are a
 * reviewer's choice and are not suggested.
 */
export function suggestBlock({ root = ROOT, chart = DEFAULT_CHART, env, service, trace }) {
  const layout = loadVaultLayout(root);
  const prefix = ENVIRONMENTS[env].vaultPrefix;
  const shared = sharedDataKeys(chart, env);
  const withheld = { ...(WITHHELD[env]?.["*"] ?? {}), ...(WITHHELD[env]?.[service] ?? {}) };
  const svc = { name: service, ...trace };
  const wanted = new Set([...trace.refs.keys()].filter((k) => [...layout.values()].some((f) => f.has(k))));
  for (const p of PENDING_REFERENCES) if (p.appliesTo(svc)) wanted.add(p.secret);
  const lines = ["externalSecrets:", "  data:"];
  for (const key of [...wanted].sort()) {
    if (shared.has(key) || withheld[key] || (key === SIGNING_KEY && !SIGNING_KEY_OWNERS.includes(service))) continue;
    let doc = null;
    if (key === "SERVICE_SIGNING_KEY") doc = `service-keys/${service}`;
    else for (const [d, fields] of layout) if (!d.includes("*") && fields.has(key)) doc = doc ?? d;
    lines.push(`    - secretKey: ${key}`);
    lines.push(`      remoteRef: { key: ${prefix}/${doc}, property: ${key} }`);
  }
  return lines.join("\n") + "\n";
}

function printTable(table, envs, log) {
  log(`\n  ${"service".padEnd(22)} ${envs.map((e) => e.padStart(10)).join(" ")}`);
  for (const [svc, row] of [...table].sort()) {
    log(`  ${svc.padEnd(22)} ${envs.map((e) => String(row[e]?.length ?? "-").padStart(10)).join(" ")}  ${row[envs[0]]?.join(",") ?? ""}`);
  }
}

/* ------------------------------------------------------------------------ */
/* Self-test: planted violations through the real render                     */
/* ------------------------------------------------------------------------ */

export function runSelfTest({ root = ROOT, chart = DEFAULT_CHART, log = console.log } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "secret-scoping-selftest-"));
  const write = (name, text) => {
    const f = path.join(tmp, name);
    fs.writeFileSync(f, text);
    return f;
  };
  const { traces } = traceHelmServices(root);
  const env = "production";
  const prefix = ENVIRONMENTS[env].vaultPrefix;
  const subset = new Map([...traces].filter(([n]) => ["identity-svc", "i18n-svc", "tutor-svc"].includes(n)));
  const cases = [
    {
      name: "clean control (identity-svc, i18n-svc, tutor-svc as committed)",
      extra: () => [],
      expect: [],
    },
    {
      name: "unreferenced secret planted on i18n-svc",
      extra: (_e, svc) =>
        svc === "i18n-svc"
          ? [write("i18n-stripe.yaml", `externalSecrets:\n  data:\n    - secretKey: STRIPE_SECRET_KEY\n      remoteRef: { key: ${prefix}/billing, property: STRIPE_SECRET_KEY }\n`)]
          : [],
      expect: [["i18n-svc", "SCOPE-UNREFERENCED"]],
    },
    {
      name: "signing key planted on tutor-svc",
      extra: (_e, svc) =>
        svc === "tutor-svc"
          ? [write("tutor-jwt.yaml", `externalSecrets:\n  data:\n    - secretKey: JWT_PRIVATE_KEY\n      remoteRef: { key: ${prefix}/identity, property: JWT_PRIVATE_KEY }\n`)]
          : [],
      expect: [["tutor-svc", "SCOPE-SIGNING-KEY"]],
    },
    {
      name: "fleet-wide aivo-common-env mounted on i18n-svc",
      extra: (_e, svc) =>
        svc === "i18n-svc"
          ? [write("i18n-common.yaml", "envFrom:\n  - secretRef:\n      name: aivo-common-env\n  - configMapRef:\n      name: aivo-svc-urls\n")]
          : [],
      expect: [["i18n-svc", "SCOPE-SIGNING-KEY"], ["i18n-svc", "SCOPE-UNREFERENCED"]],
    },
    {
      name: "identity-svc loses its own DATABASE_URL",
      extra: (_e, svc) =>
        svc === "identity-svc" ? [write("identity-nodb.yaml", "externalSecrets:\n  excludeKeys:\n    - DATABASE_URL\n")] : [],
      expect: [["identity-svc", "SCOPE-NOT-DELIVERED"]],
    },
    {
      name: "unknown Secret mounted on tutor-svc",
      extra: (_e, svc) =>
        svc === "tutor-svc"
          ? [write("tutor-unknown.yaml", "envFrom:\n  - secretRef:\n      name: hand-made-secret\n  - configMapRef:\n      name: aivo-svc-urls\n")]
          : [],
      expect: [["tutor-svc", "SCOPE-UNMODELLED-SOURCE"]],
    },
  ];
  const failures = [];
  for (const c of cases) {
    const { findings } = runGate({ root, chart, envs: [env], traces: subset, extraValuesFor: c.extra, includeWeb: false });
    const got = findings.map((f) => [f.subject, f.rule]);
    // Findings that only exist because the subset leaves out other services
    // (stale WITHHELD entries for services not rendered) are not judged here.
    const relevant = got.filter(([, rule]) => rule !== "SCOPE-STALE-EXCEPTION");
    const missing = c.expect.filter(([s, r]) => !relevant.some(([gs, gr]) => gs === s && gr === r));
    const unexpected = c.expect.length === 0 ? relevant : [];
    const ok = missing.length === 0 && unexpected.length === 0;
    log(`  ${ok ? "PASS" : "FAIL"}  ${c.name}`);
    if (!ok) {
      failures.push(c.name);
      for (const [s, r] of missing) log(`        missing: ${s} ${r}`);
      for (const f of findings.filter((f) => unexpected.some(([s, r]) => s === f.subject && r === f.rule))) {
        log(`        unexpected: ${f.subject} ${f.rule} — ${f.message}`);
      }
    }
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  return failures;
}

/* ------------------------------------------------------------------------ */
/* CLI                                                                       */
/* ------------------------------------------------------------------------ */

function main(argv) {
  const args = { envs: Object.keys(ENVIRONMENTS), chart: DEFAULT_CHART, report: false, selfTest: false, suggest: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--env") args.envs = [argv[++i]];
    else if (a === "--chart") args.chart = path.resolve(argv[++i]);
    else if (a === "--report") args.report = true;
    else if (a === "--self-test") args.selfTest = true;
    else if (a === "--suggest") args.suggest = argv[++i];
    else {
      console.error(`${SCRIPT_NAME}: unknown argument ${a}`);
      return 2;
    }
  }
  if (args.envs.some((e) => !ENVIRONMENTS[e])) {
    console.error(`${SCRIPT_NAME}: --env must be one of ${Object.keys(ENVIRONMENTS).join(", ")}`);
    return 2;
  }
  if (args.suggest) {
    const { traces } = traceHelmServices(ROOT);
    const trace = traces.get(args.suggest);
    if (!trace) {
      console.error(`${SCRIPT_NAME}: ${args.suggest} is not a helm component in ci/components.json`);
      return 2;
    }
    for (const env of args.envs) {
      console.log(`# values-${env}-${args.suggest}.yaml`);
      console.log(suggestBlock({ chart: args.chart, env, service: args.suggest, trace }));
    }
    return 0;
  }
  if (args.selfTest) {
    console.log(`${SCRIPT_NAME} --self-test: planted violations through the real render`);
    if (!toolAvailable("helm")) {
      console.error("  FAIL  helm is not installed — the self-test cannot render (fail closed)");
      return 1;
    }
    const failures = runSelfTest({ chart: args.chart });
    if (failures.length) {
      console.error(`${SCRIPT_NAME} --self-test: ${failures.length} case(s) failed`);
      return 1;
    }
    console.log(`${SCRIPT_NAME} --self-test: OK`);
    return 0;
  }
  const { findings, table, notes } = runGate({ chart: args.chart, envs: args.envs, log: console.log });
  if (args.report || findings.length) printTable(table, args.envs, console.log);
  for (const n of notes) console.log(`  note: ${n}`);
  // House findings shape ({script, ran_at, findings[{severity,file,rule,message}], summary}).
  const fileOf = (f) =>
    table.has(f.subject) && ENVIRONMENTS[f.env]
      ? `infra/helm/aivo-service/values-${f.env}-${f.subject}.yaml`
      : `scripts/ci/${SCRIPT_NAME}.mjs`;
  fs.mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true });
  fs.writeFileSync(
    FINDINGS_FILE,
    JSON.stringify(
      {
        script: SCRIPT_NAME,
        ran_at: new Date().toISOString(),
        findings: findings.map((f) => ({ ...f, file: fileOf(f) })),
        summary: { total: findings.length, P0: findings.length },
      },
      null,
      2,
    ) + "\n",
  );
  if (findings.length) {
    console.error(`\n${SCRIPT_NAME}: ${findings.length} finding(s):`);
    for (const f of findings) console.error(`  [${f.rule}] ${f.env} ${f.subject}: ${f.message}`);
    return 1;
  }
  console.log(`\n${SCRIPT_NAME}: OK — every Helm service receives exactly the secrets its code references; ${SIGNING_KEY} reaches ${SIGNING_KEY_OWNERS.join(", ")} only (plus the listed temporary web exceptions).`);
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  process.exit(main(process.argv.slice(2)));
}
