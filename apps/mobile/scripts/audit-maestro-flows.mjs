#!/usr/bin/env node
/**
 * Keeps the Maestro flows runnable between actual device runs.
 *
 * These flows assert on English copy — "Your students' progress at a glance.",
 * "Note saved.", "{name} at a glance". None of that is checked by anything at
 * build time, so the failure mode is silent and slow: someone reasonably
 * rewords a heading, every test still passes locally and in CI, and the E2E
 * suite only breaks hours later on a runner that has a device — or, worse,
 * keeps passing because the assertion was on a substring that still matches
 * something else on screen.
 *
 * A device is not needed to catch that. Every literal a flow waits for should
 * exist in the app's English catalog, so this cross-checks them and reports
 * the ones that don't.
 *
 * Checks:
 *   1. COPY DRIFT — each literal a flow asserts resolves to a real string in
 *      apps/web/messages/en.json (exactly, or as a prefix/suffix of one after
 *      interpolation holes are accounted for).
 *   2. CREDENTIALS — no flow hardcodes an email or password; they come from
 *      ${MAESTRO_*} placeholders.
 *   3. APP ID — every flow targets the app id in app.json, so a renamed
 *      bundle cannot leave flows pointed at nothing.
 *
 * Regex-shaped assertions (".*Progress.*") are reported as unverifiable rather
 * than passed silently: they are legitimate, but the check cannot vouch for
 * them and should say so instead of implying coverage it doesn't have.
 *
 * Usage:  node scripts/audit-maestro-flows.mjs [--json]
 */
import { stageActionTestIds } from "./stage-action-test-ids.mjs";
import { readdirSync, readFileSync, existsSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const FLOW_DIRS = [
  "flows",
  "helpers",
  "screen-certification",
  "screen-certification/helpers",
].map((dir) => join(ROOT, ".maestro", dir));
const CATALOG = join(ROOT, "..", "..", "apps", "web", "messages", "en.json");
const APP_JSON = join(ROOT, "app.json");

const appId = JSON.parse(readFileSync(APP_JSON, "utf8")).expo?.android?.package;

/** Every leaf string in the English catalog, with its `{var}` holes removed so
 *  "Ada at a glance" matches the template "{name} at a glance". */
function catalogStrings() {
  const out = new Set();
  const walk = (node) => {
    if (typeof node === "string") { out.add(node); return; }
    if (node && typeof node === "object") for (const v of Object.values(node)) walk(v);
  };
  walk(JSON.parse(readFileSync(CATALOG, "utf8")));
  return [...out];
}

const STRINGS = catalogStrings();
const CATALOG_JSON = JSON.parse(readFileSync(CATALOG, "utf8"));
const NAV_REGISTRY = join(ROOT, "..", "..", "packages", "nav-registry", "src", "registry.ts");

/** Resolve a dotted i18n key ("mobile.nav.messages") to its English string. */
function catalogLookup(key) {
  let node = CATALOG_JSON;
  for (const part of key.split(".")) {
    node = node?.[part];
    if (node == null) return null;
  }
  return typeof node === "string" ? node : null;
}

/**
 * Labels of nav destinations that carry a live badge. On iOS the badge merges
 * into the row's single accessibility label ("Notes, 1 new" —
 * navchrome.tsx `mobile.nav.badgeLabel`), so a text selector on the bare
 * label fails whenever staging has a count. These must be reached by their
 * `nav-tab-*` / `more-item-*` ids instead.
 */
function badgeCapableLabels() {
  const labels = new Set();
  if (!existsSync(NAV_REGISTRY)) return labels;
  const registry = readFileSync(NAV_REGISTRY, "utf8");
  for (const match of registry.matchAll(/\{[^{}]*badgeSource:[^{}]*\}/gs)) {
    for (const keyMatch of match[0].matchAll(/(?:labelKey|nativeLabelKey):\s*"([^"]+)"/g)) {
      const resolved = catalogLookup(keyMatch[1]);
      if (resolved) labels.add(resolved);
    }
  }
  return labels;
}

const BADGE_CAPABLE_LABELS = badgeCapableLabels();

/**
 * Does this asserted literal appear in the app's copy?
 *
 * Containment runs ONE way: the assertion must be a substring of a message the
 * app renders. Maestro matches substrings, so asserting part of a longer
 * message is legitimate — but the reverse is not. An earlier version accepted
 * either direction, which meant "Your students progress at a glance TYPO."
 * passed because the catalog contains the fragment "at a glance": the check
 * reported 99 verified strings while silently blessing copy the app never
 * renders. A test that cannot fail is worse than no test, so this direction is
 * load-bearing.
 */
function resolves(literal) {
  const text = literal.trim();
  if (!text) return true;
  if (STRINGS.some((s) => s === text || s.includes(text))) return true;
  // A bare "." is ambiguous: sentence punctuation, or a wildcard dodging
  // characters that would need escaping ("Additional subjects .Pro." for
  // "(Pro)"). Try it as a pattern before calling it drift — but only as a
  // fallback, so a genuine typo still fails.
  if (!text.includes(".")) return false;
  try {
    const rx = new RegExp(text);
    return STRINGS.some((s) => rx.test(s));
  } catch {
    return false;
  }
}

/**
 * Is this a pattern assertion rather than literal copy?
 *
 * Only regex-DISTINCTIVE constructs count. An earlier version treated any "."
 * as regex syntax, which meant every assertion ending in a full stop — i.e.
 * most real sentences — was silently filed as "unverifiable" and never
 * checked. Mutating "Note saved." to "Note stored." passed. A period on its
 * own is punctuation; `.*`, an anchor, a class, a group or an alternation is
 * a pattern.
 */
const isRegexish = (s) => /\.[*+?]|[\^$[\]()|\\]|\{\d+(,\d*)?\}/.test(s);
/** A literal made only of ${MAESTRO_*} placeholders carries no copy. */
const isPlaceholderOnly = (s) => !s.replace(/\$\{[^}]*\}/g, "").trim();

const findings = [];
let verified = 0;
let unverifiable = 0;

for (const dir of FLOW_DIRS) {
  if (!existsSync(dir)) continue;
  for (const name of readdirSync(dir).filter((f) => f.endsWith(".yaml"))) {
    const file = relative(ROOT, join(dir, name));
    const source = readFileSync(join(dir, name), "utf8");
    // CRLF-tolerant: with a trailing \r, `(.+)$` never matches and the whole
    // copy gate silently verifies 0 strings on a Windows checkout.
    const lines = source.split(/\r?\n/);

    const declared = /^appId:\s*(\S+)/m.exec(source)?.[1];
    if (appId && declared && declared !== appId) {
      findings.push({ file, line: 1, kind: "app-id", detail: `targets ${declared}, app.json says ${appId}` });
    }

    lines.forEach((line, i) => {
      // A per-command appId (launchApp/stopApp `appId:`) is NOT rewritten by
      // the iOS lane, which maps only the top-level `appId:` line to the
      // bundle identifier: the command then targets the Android package on
      // the simulator and launchApp fails with "Failed to get app binary
      // directory" (nightly 34434510318, ios shard 2, both onboarding flows).
      // Commands inherit the flow's appId; never restate it.
      if (/^\s+appId:\s*\S/.test(line) && !line.trim().startsWith("#")) {
        findings.push({ file, line: i + 1, kind: "launch-app-id", detail: `${line.trim()} — drop it; commands inherit the flow appId (the iOS lane rewrites only the top-level one)` });
      }
      // Credentials must come from the environment.
      if (/\b(PASSWORD|EMAIL)\s*:\s*(?!\$\{)["']?[^\s"'$]/.test(line) && !line.trim().startsWith("#")) {
        findings.push({ file, line: i + 1, kind: "credential", detail: line.trim().slice(0, 60) });
      }

      if (/^\s*file:\s*\.\.\/helpers\/type-verified\.yaml\s*$/.test(line) && !line.trim().startsWith("#")) {
        const nextCommand = lines.findIndex((nearby, index) => index > i && /^-\s/.test(nearby));
        const runFlowLines = lines.slice(i + 1, nextCommand < 0 ? undefined : nextCommand);
        const envIndex = runFlowLines.findIndex((nearby) => /^\s*env:\s*$/.test(nearby));
        const envLines = envIndex < 0 ? [] : runFlowLines.slice(envIndex + 1);
        if (!envLines.some((nearby) => /^\s*FIELD_ID:\s*\S/.test(nearby))) {
          findings.push({
            file,
            line: i + 1,
            kind: "type-verified-field-id",
            detail: "runFlow for helpers/type-verified.yaml must pass FIELD_ID in env",
          });
        }
      }

      // Run 37244887649's iOS shard 1 left "Collin Pwell Elementaryo":
      // Maestro displaced a character while typing into the school field.
      if (/^\s*-\s*inputText:\s*\S/.test(line) && !line.trim().startsWith("#")) {
        const previousLines = lines.slice(Math.max(0, i - 3), i);
        const previousContext = lines.slice(Math.max(0, i - 6), i);
        const nextLines = lines.slice(i + 1, i + 16);
        const guardedByFollowingErase = nextLines.some((nearby) => /\beraseText:\s*\d+/.test(nearby));
        const guardedRetype =
          previousLines.some((nearby) => /\beraseText:\s*\d+/.test(nearby)) &&
          previousContext.some((nearby) => /\bnotVisible:/.test(nearby));
        const exempt = previousLines.some((nearby) => /^\s*#\s*typing-guard-exempt:\s*\S/.test(nearby));
        if (
          file !== ".maestro/helpers/type-verified.yaml" &&
          !guardedByFollowingErase &&
          !guardedRetype &&
          !exempt
        ) {
          findings.push({
            file,
            line: i + 1,
            kind: "unguarded-input",
            detail: `${line.trim()} — type through helpers/type-verified.yaml or add '# typing-guard-exempt: <reason>'`,
          });
        }
      }

      // Strings the flow waits for or asserts.
      const m = /^\s*-?\s*(?:visible|text|assertVisible|assertNotVisible|tapOn|extendedWaitUntil):\s*(.+)$/.exec(line);
      if (!m) return;
      const raw = m[1].trim();
      if (!raw || raw === "|" || raw.startsWith("{") || raw.endsWith(":")) return;
      const literal = raw.replace(/^["']|["']$/g, "");
      if (!literal || isPlaceholderOnly(literal)) return;
      const isNativeClearButtonLabel = file === ".maestro/helpers/type-verified.yaml" && literal === "Clear text";
      if (isNativeClearButtonLabel) return;
      // A pure ${VAR} tapOn target (a learner's name from the seed) is not copy.
      if (/^\$\{[^}]*\}$/.test(literal)) return;

      // A bare badge-capable nav label collapses into "Label, N new" on iOS.
      if (BADGE_CAPABLE_LABELS.has(literal)) {
        findings.push({
          file,
          line: i + 1,
          kind: "badge-fragile",
          detail: `"${literal}" is a badge-capable nav label; select by nav-tab-*/more-item-* id — the badge merges into the a11y label ("${literal}, N new")`,
        });
        return;
      }

      if (isRegexish(literal)) { unverifiable++; return; }
      // Strip placeholders before matching: "${NAME} at a glance" → "at a glance".
      const stripped = literal.replace(/\$\{[^}]*\}/g, "{}").trim();
      const probe = stripped.split(/\{\}/g).map((s) => s.trim()).filter((s) => s.length >= 4);
      const ok = probe.length === 0 ? true : probe.every((p) => resolves(p));
      if (ok) verified++;
      else findings.push({ file, line: i + 1, kind: "copy-drift", detail: literal.slice(0, 80) });
    });
  }
}

// ---------------------------------------------------------------------------
// 3.5 ID EXISTENCE (AIVO-DR-0021-C §04.8). Every `id:` selector a flow anchors
//     on must exist as a testID= occurrence somewhere in the app source — a
//     renamed id breaks CI in seconds instead of a device run 25 minutes in.
//     Dynamic ids (`billing-plan-${…}`-style templates and per-record ids
//     produced from data) are matched by their static prefix.
{
  // studio-slices' native components ship in the app through a relative
  // import (src/components/lessonShellGeneratedActivity.tsx), testIDs and all.
  const SRC_ROOTS = [join(ROOT, "src"), join(ROOT, "App.tsx"), join(ROOT, "..", "..", "packages", "studio-slices", "src", "native")];
  const idHaystack = [];
  const collect = (p) => {
    if (!existsSync(p)) return;
    const st = statSync(p);
    if (st.isDirectory()) {
      for (const entry of readdirSync(p)) {
        if (entry === "__tests__" || entry === "node_modules") continue;
        collect(join(p, entry));
      }
      return;
    }
    if (/\.(tsx?|jsx?)$/.test(p)) idHaystack.push(readFileSync(p, "utf8"));
  };
  for (const root of SRC_ROOTS) collect(root);
  const srcText = idHaystack.join("\n");
  // CTA ids are forwarded by shared action cards to their Pressable's testID.
  // Static ids: testID="foo" or ctaTestID="foo". Dynamic ids:
  // testID={`foo-${bar}`} — record the
  // template's static prefix so `learner-detail-tab-overview` matches
  // testID={`learner-detail-tab-${tb.id}`}.
  const staticIds = new Set([...srcText.matchAll(/(?:testID|ctaTestID)\s*=\s*["']([^"']+)["']/g)].map((m) => m[1]));
  // Object-property form — testID: "foo" — used where a screen passes its CTA
  // spec into a shared scaffold (activation-v2 ActivationScaffold cta/secondary
  // props). The scaffold forwards the value to the real element's testID, so
  // the id exists at runtime exactly like the JSX-attribute form.
  for (const m of srcText.matchAll(/(?:testID|ctaTestID)\s*:\s*["']([^"']+)["']/g)) staticIds.add(m[1]);
  // Conditional/computed testIDs — testID={cond ? "a" : "b"}, testID={`x-${y}`}:
  // collect every string literal and template prefix inside the expression.
  for (const expr of [...srcText.matchAll(/(?:testID|ctaTestID)\s*=\s*\{([^}]*(?:\{[^}]*\}[^}]*)*)\}/g)].map((m) => m[1])) {
    for (const lit of [...expr.matchAll(/["']([A-Za-z0-9_.:-]+)["']/g)].map((m) => m[1])) staticIds.add(lit);
  }
  for (const m of srcText.matchAll(/testIdPrefix\s*=\s*["']([A-Za-z0-9_.:-]+)["']/g)) staticIds.add(m[1]);
  for (const m of srcText.matchAll(/setBannerTestId\(\s*["']([A-Za-z0-9_.:-]+)["']\s*\)/g)) staticIds.add(m[1]);
  const dynamicPrefixes = [
    ...srcText.matchAll(/(?:testID|ctaTestID|testIdPrefix)\s*=\s*\{[^}]*?`([^`$]*)\$\{/g),
  ].map((m) => m[1]).filter(Boolean);
  const actionIds = stageActionTestIds(srcText);
  for (const id of actionIds.ids) staticIds.add(id);
  dynamicPrefixes.push(...actionIds.prefixes);
  const idExists = (sel) => {
    // Selectors may interpolate seed vars (billing-learner-${MAESTRO_LEARNER_ID}):
    // compare on the static prefix before the first placeholder.
    const probe = sel.split(/\$\{/)[0];
    if (staticIds.has(sel) || staticIds.has(probe)) return true;
    if ([...staticIds].some((id) => probe && id.startsWith(probe))) return true;
    return dynamicPrefixes.some((pre) => probe.startsWith(pre) || pre.startsWith(probe));
  };
  for (const dir of FLOW_DIRS) {
    if (!existsSync(dir)) continue;
    for (const name of readdirSync(dir).filter((f) => f.endsWith(".yaml"))) {
      const file = relative(ROOT, join(dir, name));
      const lines = readFileSync(join(dir, name), "utf8").split(/\r?\n/);
      lines.forEach((line, i) => {
        if (line.trim().startsWith("#")) return;
        const m = /^\s*id:\s*["']?([A-Za-z0-9_${}.:-]+)["']?\s*$/.exec(line);
        if (!m) return;
        const sel = m[1];
        if (isPlaceholderOnly(sel)) return;
        if (!idExists(sel)) {
          findings.push({ file, line: i + 1, kind: "id-missing", detail: `id "${sel}" has no testID= in apps/mobile source` });
        }
      });
    }
  }
}

// ---------------------------------------------------------------------------
// 4. AUTH-DOOR POLICY (directive Phase 1.2; design spec §2.1). The adult
//    surface is chosen at runtime by EXPO_PUBLIC_AUTH_PROVIDER, so no flow may
//    ASSUME the legacy card: it must open the door via helpers/legacy-door.yaml
//    (directly or through a canonical sign-in helper) BEFORE waiting on the
//    card. This is the failure class that turned one flag flip into eighteen
//    red flows — the audit makes it structurally impossible to reintroduce.
// ---------------------------------------------------------------------------
{
  const helpersDir = join(ROOT, ".maestro", "helpers");
  const flowsDir = join(ROOT, ".maestro", "flows");
  const read = (d, n) => readFileSync(join(d, n), "utf8");
  // Policy checks look at COMMANDS, never comments: a comment that merely
  // mentions legacy-door.yaml or "Welcome back" must not satisfy (or trip)
  // a rule. audit-allow markers are read from the RAW text — they are
  // deliberately comments.
  const commandsOnly = (src) =>
    src.split("\n").filter((l) => !l.trim().startsWith("#")).join("\n");

  // (a) The door helper itself must exist and wait for the legacy card.
  const doorPath = join(helpersDir, "legacy-door.yaml");
  if (!existsSync(doorPath)) {
    findings.push({ file: ".maestro/helpers/legacy-door.yaml", line: 1, kind: "door-policy",
      detail: "helpers/legacy-door.yaml is missing — dual-mode builds cannot reach the legacy card" });
  } else if (!commandsOnly(read(helpersDir, "legacy-door.yaml")).includes("aivo://signin?method=legacy")) {
    findings.push({ file: ".maestro/helpers/legacy-door.yaml", line: 1, kind: "door-policy",
      detail: "legacy-door.yaml no longer opens aivo://signin?method=legacy" });
  }

  // (b) The canonical adult + learner helpers must open the door before any
  //     legacy-card wait ("Welcome back" or the auth-legacy-screen id).
  for (const helper of ["adult-sign-in.yaml", "learner-sign-in.yaml"]) {
    const src = existsSync(join(helpersDir, helper)) ? commandsOnly(read(helpersDir, helper)) : "";
    if (src && !src.includes("legacy-door.yaml")) {
      findings.push({ file: `.maestro/helpers/${helper}`, line: 1, kind: "door-policy",
        detail: "canonical helper no longer routes through legacy-door.yaml" });
    }
  }

  const legacyCardMark = (src) => {
    const byCopy = src.indexOf("Welcome back");
    const byId = src.indexOf("auth-legacy-screen");
    if (byCopy < 0) return byId;
    if (byId < 0) return byCopy;
    return Math.min(byCopy, byId);
  };

  for (const name of readdirSync(flowsDir).filter((f) => f.endsWith(".yaml"))) {
    const raw = read(flowsDir, name);
    const src = commandsOnly(raw);
    const file = `.maestro/flows/${name}`;
    const isClerkFlow = /^tags:[\s\S]*?- clerk\b/m.test(raw.split(/^---$/m)[0] ?? "");

    // (c) Clerk-only flows must never open the legacy door: in clerk mode the
    //     door is inert (Login honors method=legacy only in dual), so a Clerk
    //     flow invoking it would hang exactly like the failures this replaces.
    if (isClerkFlow && src.includes("legacy-door.yaml")) {
      findings.push({ file, line: 1, kind: "door-policy",
        detail: "clerk-tagged flow invokes legacy-door.yaml — the door does not exist in clerk mode" });
    }

    // (d) A flow that waits on the legacy card must have opened the door
    //     first — via the door helper or a canonical sign-in helper — unless
    //     it documents an exception with `# audit-allow: legacy-card`.
    const mark = legacyCardMark(src);
    if (mark >= 0 && !raw.includes("audit-allow: legacy-card")) {
      const before = src.slice(0, mark);
      const opened = /legacy-door\.yaml|adult-sign-in(?:-in-place)?\.yaml|learner-sign-in\.yaml/.test(before);
      if (!opened) {
        findings.push({ file, line: src.slice(0, mark).split("\n").length, kind: "door-policy",
          detail: "waits on the legacy card before opening the legacy door (mode-blind entry — the 18-flow failure class)" });
      }
    }

    // (e) Legacy credentials imply the canonical helper: a flow reading a
    //     MAESTRO_*_PASSWORD must go through adult-sign-in(-in-place) — or
    //     document why not with `# audit-allow: direct-legacy-credentials`.
    if (/MAESTRO_[A-Z]+_PASSWORD/.test(src)
        && !/adult-sign-in(?:-in-place)?\.yaml/.test(src)
        && !raw.includes("audit-allow: direct-legacy-credentials")) {
      findings.push({ file, line: 1, kind: "door-policy",
        detail: "uses MAESTRO_*_PASSWORD without the canonical adult sign-in helper (or a documented audit-allow)" });
    }
  }
}

if (process.argv.includes("--json")) {
  console.log(JSON.stringify({ findings, verified, unverifiable }, null, 2));
} else if (findings.length) {
  console.error(`✗ ${findings.length} Maestro flow problem(s):\n`);
  for (const f of findings) console.error(`  ${f.file}:${f.line}  [${f.kind}]  ${f.detail}`);
  console.error(
    "\ncopy-drift means a flow waits for a string the app no longer renders — the flow " +
      "would hang on a device until it timed out. Update the flow, or the message key it tracks.",
  );
} else {
  console.log(
    `✓ Maestro flows consistent with the app: ${verified} asserted string(s) matched the ` +
      `English catalog, ${unverifiable} pattern assertion(s) not machine-checkable, ` +
      "no hardcoded credentials, app ids aligned, auth-door policy holds.",
  );
}

process.exit(findings.length ? 1 : 0);
