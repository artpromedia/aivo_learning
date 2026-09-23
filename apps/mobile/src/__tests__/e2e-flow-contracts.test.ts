/**
 * Static harness-drift contracts for the Maestro flows (mobile E2E P06).
 * Each case pins a class of failure nightly 35815707186 met on a CORRECT app:
 *
 *  - navigation drift: caregiver-journey opened More and looked for an
 *    "Assignments" row after the nav registry had made Assignments a phone
 *    tab (android shard 3 hierarchy: the More sheet has no such row). A flow
 *    may reach a PHONE TAB only through nav-tab-<id>, and a More row only
 *    after opening More, and only if the registry really puts it there;
 *  - scroll drift: العربية is the 9th of 10 rows in the language sheet, so a
 *    bare tap on language-option-ar fails where the sheet ends above it;
 *  - device residue: a flow that commits a non-English anonymous language on
 *    the signed-out surface must clear it however it ends (the iOS Keychain
 *    keeps it across launchApp clearState);
 *  - roster drift: learner-switcher chips are looked up inside the switcher,
 *    in both directions, never with a one-way scroll;
 *  - iPad sign-in: the shared sign-in helper handles the Save Password alert
 *    both as visible text and as an obscuring remote alert.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { NAV_REGISTRY } from "../../../../packages/nav-registry/src/registry.ts";
import { SUPPORTED_LOCALES } from "../../../../packages/i18n-contract/src/index.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const MOBILE = resolve(HERE, "..", "..");
const FLOWS = join(MOBILE, ".maestro", "flows");
const HELPERS = join(MOBILE, ".maestro", "helpers");
const EN = JSON.parse(readFileSync(resolve(MOBILE, "..", "web", "messages", "en.json"), "utf8"));

const flowFiles = () => readdirSync(FLOWS).filter((f) => f.endsWith(".yaml")).sort();
const readFlow = (f: string) => readFileSync(join(FLOWS, f), "utf8");
/** Commands only: the YAML after the config separator, comments stripped. */
const commandsOf = (text: string) =>
  text
    .slice(text.indexOf("\n---") + 4)
    .split("\n")
    .map((l) => l.replace(/\s+#.*$/, "").replace(/^\s*#.*$/, ""))
    .join("\n");

const label = (key: string): string | null => {
  let cur: unknown = EN;
  for (const part of key.split(".")) cur = cur && typeof cur === "object" ? (cur as Record<string, unknown>)[part] : undefined;
  return typeof cur === "string" ? cur : null;
};

type Tap = { kind: "text" | "id"; value: string; line: number };
/** Every tapOn, in order: `- tapOn: "X"` (text) or `- tapOn:\n    id: "Y"`. */
function tapsOf(text: string): Tap[] {
  const lines = commandsOf(text).split("\n");
  const taps: Tap[] = [];
  for (let i = 0; i < lines.length; i++) {
    const inline = /^\s*-\s*tapOn:\s*"([^"]+)"\s*$/.exec(lines[i]);
    if (inline) {
      taps.push({ kind: "text", value: inline[1], line: i });
      continue;
    }
    if (/^\s*-\s*tapOn:\s*$/.test(lines[i])) {
      for (let j = i + 1; j < Math.min(lines.length, i + 4); j++) {
        const id = /^\s*id:\s*"([^"]+)"/.exec(lines[j]);
        const txt = /^\s*text:\s*"([^"]+)"/.exec(lines[j]);
        if (id) {
          taps.push({ kind: "id", value: id[1], line: i });
          break;
        }
        if (txt) {
          taps.push({ kind: "text", value: txt[1], line: i });
          break;
        }
      }
    }
  }
  return taps;
}

/** The single adult role a flow signs in as (adult-sign-in ROLE_ID), if any. */
function roleOf(text: string): string | null {
  const roles = [...new Set([...text.matchAll(/ROLE_ID:\s*"auth-role-([a-z]+)"/g)].map((m) => m[1]))];
  return roles.length === 1 ? roles[0] : null;
}

const destinations = (role: string) =>
  NAV_REGISTRY.filter((d) => d.role === role && (d as { platform?: string }).platform !== "webOnly");

test("tab navigation follows the nav registry: tabs by nav-tab-<id>, More rows only for destinations the registry puts in More", () => {
  const problems: string[] = [];
  let checkedFlows = 0;
  for (const f of flowFiles()) {
    const text = readFlow(f);
    const role = roleOf(text);
    if (!role) continue;
    const dests = destinations(role);
    if (dests.length === 0) continue;
    checkedFlows++;
    // The chrome's contract ids are nav-tab-<mobileScreen> / more-item-<mobileScreen>
    // (src/nav.ts toItem → navchrome.tsx).
    const tabIds = new Set(dests.filter((d) => d.phoneTab !== null).map((d) => d.mobileScreen));
    const moreIds = new Set(dests.filter((d) => d.phoneTab === null).map((d) => d.mobileScreen));
    const tabLabels = new Set(dests.filter((d) => d.phoneTab !== null).map((d) => label(d.nativeLabelKey)).filter(Boolean) as string[]);
    const moreLabels = new Set(dests.filter((d) => d.phoneTab === null).map((d) => label(d.nativeLabelKey)).filter(Boolean) as string[]);
    const taps = tapsOf(text);
    taps.forEach((tap, i) => {
      if (tap.kind === "id" && tap.value.startsWith("nav-tab-") && tap.value !== "nav-tab-more") {
        const id = tap.value.slice("nav-tab-".length);
        if (!tabIds.has(id)) problems.push(`${f}: ${tap.value} is not a ${role} phone tab (registry tabs: ${[...tabIds].join(", ")})`);
      }
      if (tap.kind === "id" && tap.value.startsWith("more-item-")) {
        const id = tap.value.slice("more-item-".length);
        if (!moreIds.has(id)) problems.push(`${f}: ${tap.value} is not a ${role} More row (it is a tab or not a ${role} destination)`);
      }
      const opensMore = (tap.kind === "text" && tap.value === "More") || (tap.kind === "id" && tap.value === "nav-tab-more");
      const next = taps[i + 1];
      if (opensMore && next && next.kind === "text" && tabLabels.has(next.value) && !moreLabels.has(next.value)) {
        problems.push(`${f}: opens More, then taps "${next.value}" — a ${role} PHONE TAB, which the More sheet does not list`);
      }
    });
  }
  assert.ok(checkedFlows >= 10, `only ${checkedFlows} role flows were checked — the role detector broke`);
  assert.deepEqual(problems, []);
});

test("a language row past the first screen is revealed inside the sheet before it is tapped", () => {
  // en/es/fr are the first rows and show on every phone; anything later is
  // revealed first (the sheet caps at 80 % of the screen).
  const late = SUPPORTED_LOCALES.slice(3);
  const problems: string[] = [];
  for (const f of flowFiles()) {
    const cmds = commandsOf(readFlow(f));
    for (const tag of late) {
      const tapRe = new RegExp(`-\\s*tapOn:\\s*\\n\\s*id:\\s*"language-option-${tag}"`, "g");
      for (const m of cmds.matchAll(tapRe)) {
        const before = cmds.slice(Math.max(0, m.index! - 400), m.index);
        const revealed = new RegExp(`scrollUntilVisible:\\s*\\n\\s*element:\\s*\\n\\s*id:\\s*"language-option-${tag}"`).test(before);
        if (!revealed) problems.push(`${f}: taps language-option-${tag} without revealing it in the sheet first`);
      }
    }
  }
  assert.deepEqual(problems, []);
});

test("every flow that commits a non-English ANONYMOUS language clears the app data and the iOS Keychain however it ends", () => {
  const nonEnglish = SUPPORTED_LOCALES.filter((t) => t !== "en");
  const committers: string[] = [];
  const problems: string[] = [];
  for (const f of flowFiles()) {
    const text = readFlow(f);
    const cmds = commandsOf(text);
    const preauthPick = cmds.includes('id: "preauth-language-trigger"') &&
      nonEnglish.some((t) => new RegExp(`id:\\s*"language-option-${t}"`).test(cmds));
    if (!preauthPick) continue;
    committers.push(f);
    const header = text.slice(0, text.indexOf("\n---"));
    const hook = /onFlowComplete:\s*\n((?:\s+.*\n?)*)/.exec(header)?.[1] ?? "";
    if (!/launchApp:\s*\n\s*clearState:\s*true\s*\n\s*clearKeychain:\s*true/.test(hook)) {
      problems.push(`${f}: commits a non-English pre-auth language but its onFlowComplete does not relaunch with clearState + clearKeychain`);
    }
  }
  assert.ok(committers.includes("language-rtl-restart-now.yaml"), "the detector must see the RTL flow");
  assert.ok(committers.length >= 4, `only ${committers.length} committers detected`);
  assert.deepEqual(problems, []);
});

test("learner-switcher chips are looked up inside the switcher and in both directions", () => {
  const problems: string[] = [];
  for (const f of flowFiles()) {
    const cmds = commandsOf(readFlow(f));
    // A bare, one-way scroll to a chip is the drift class: the chip can be on
    // either side of the viewport after a selection.
    const oneWay = /scrollUntilVisible:\s*\n\s*element:\s*\n\s*id:\s*"learner-switch-chip-/.test(cmds);
    if (oneWay) problems.push(`${f}: scrolls to a learner-switch-chip directly — use helpers/reveal-learner-chip.yaml`);
    for (const m of cmds.matchAll(/-\s*(tapOn|assertVisible):\s*\n\s*id:\s*"learner-switch-chip-[^"]+"\s*\n(\s*\w+:.*\n)*/g)) {
      if (!/childOf:\s*\n\s*id:\s*"learner-switcher"/.test(m[0])) {
        problems.push(`${f}: ${m[1]} on a learner-switch-chip is not scoped to the learner-switcher container`);
      }
    }
  }
  const helper = commandsOf(readFileSync(join(HELPERS, "reveal-learner-chip.yaml"), "utf8"));
  assert.match(helper, /direction: UP[\s\S]*direction: DOWN/, "the helper looks up before it looks down");
  assert.equal((helper.match(/childOf:\s*\n\s*id:\s*"learner-switcher"/g) ?? []).length, 2);
  assert.deepEqual(problems, []);
});

test("the shared adult sign-in dismisses Save Password as text AND as an obscuring remote alert, never via Save", () => {
  const helper = commandsOf(readFileSync(join(HELPERS, "adult-sign-in.yaml"), "utf8"));
  assert.match(helper, /visible: "Save Password\.\*"[\s\S]*tapOn: "\.\*Not Now\.\*"/);
  const obscured = /notVisible:\s*\n\s*id:\s*"auth-signed-\(in\|out\)-root"[\s\S]*?point:\s*"(\d+)%,(\d+)%"/.exec(helper);
  assert.ok(obscured, "the obscured-tree branch must exist");
  assert.ok(Number(obscured![1]) < 50, "the fallback tap must stay on the LEFT (dismissive) half — never Save");
  assert.doesNotMatch(helper, /tapOn:\s*"Save"/);
  // Both auth roots exist in the app, so "neither present" means obscured.
  const app = readFileSync(join(MOBILE, "App.tsx"), "utf8");
  const login = readFileSync(join(MOBILE, "src", "screens", "Login.tsx"), "utf8");
  assert.match(app, /testID="auth-signed-in-root"/);
  assert.match(login, /testID="auth-signed-out-root"/);
});
