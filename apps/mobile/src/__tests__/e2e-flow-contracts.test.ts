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
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { NAV_REGISTRY } from "../../../../packages/nav-registry/src/registry.ts";
import { ALIAS_ENV_BRIDGE, BRIDGE_PLATFORMS, type FixtureAlias } from "../../../../e2e/fixtures/schema.ts";
import { parseYamlSubset } from "../../../../scripts/ops/staging-fixture-controller-core.mts";
import { JOURNEY_GROUPS } from "../../scripts/e2e-journey-groups.mjs";
import { IOS_EXCLUDED_TAGS } from "../../scripts/e2e-plan.mjs";
import { SUPPORTED_LOCALES } from "../../../../packages/i18n-contract/src/index.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const MOBILE = resolve(HERE, "..", "..");
const FLOWS = join(MOBILE, ".maestro", "flows");
const HELPERS = join(MOBILE, ".maestro", "helpers");
const EN = JSON.parse(readFileSync(resolve(MOBILE, "..", "web", "messages", "en.json"), "utf8"));

const ACCEPTANCE = join(MOBILE, ".maestro", "acceptance");
const flowFiles = () => readdirSync(FLOWS).filter((f) => f.endsWith(".yaml")).sort();
const readFlow = (f: string) => {
  const flowPath = join(FLOWS, f);
  return readFileSync(existsSync(flowPath) ? flowPath : join(ACCEPTANCE, f), "utf8");
};
const relativeSelectorKeys = new Set(["below", "above", "leftOf", "rightOf"]);
function yamlFilesUnder(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = join(dir, entry.name);
    if (entry.isDirectory()) return yamlFilesUnder(file);
    return /\.(?:yaml|yml)$/i.test(entry.name) ? [file] : [];
  });
}
function sourceFilesUnder(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) {
      return entry.name === "__tests__" ? [] : sourceFilesUnder(join(dir, entry.name));
    }
    return /\.(?:tsx?|jsx?)$/i.test(entry.name) ? [join(dir, entry.name)] : [];
  });
}
function jsxOpeningTagAt(text: string, start: number): string {
  let braces = 0;
  let quote: string | null = null;
  for (let i = start; i < text.length; i++) {
    const char = text[i];
    if (quote) {
      if (char === "\\") i++;
      else if (char === quote) quote = null;
      continue;
    }
    if (char === "\"" || char === "'" || char === "`") {
      quote = char;
    } else if (char === "{") {
      braces++;
    } else if (char === "}" && braces > 0) {
      braces--;
    } else if (char === ">" && braces === 0) {
      return text.slice(start, i + 1);
    }
  }
  return "";
}
function enclosingTypedFieldTag(text: string, attributeIndex: number): { name: "TextInput" | "Field"; opening: string } | null {
  for (const match of text.matchAll(/<(TextInput|Field)\b/g)) {
    const start = match.index!;
    if (start > attributeIndex) break;
    const opening = jsxOpeningTagAt(text, start);
    if (opening && attributeIndex < start + opening.length) {
      return { name: match[1] as "TextInput" | "Field", opening };
    }
  }
  return null;
}
function hasStableDefaultValue(opening: string): boolean {
  if (!/\bdefaultValue\s*=/.test(opening)) return true;
  return /\bdefaultValue\s*=\s*(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\{\s*(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|initial[A-Z]\w*(?:\s*\?\?\s*"")?)\s*\})/.test(opening);
}
function childOfRelativeConflicts(text: string): string[] {
  const levels = new Map<number, { childOf: boolean; relativeKey: string | null }>();
  const conflicts: string[] = [];
  for (const [index, line] of text.split("\n").entries()) {
    const clean = line.replace(/\s+#.*$/, "");
    const trimmed = clean.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    if (trimmed === "---") {
      levels.clear();
      continue;
    }
    const indent = clean.length - clean.trimStart().length;
    for (const level of levels.keys()) {
      if (level > indent) levels.delete(level);
    }
    const key = /^(?:-\s*)?([A-Za-z][\w-]*):(?:\s|$)/.exec(clean.trimStart())?.[1];
    if (!key) continue;
    const state = levels.get(indent) ?? { childOf: false, relativeKey: null };
    if (key === "childOf") {
      if (state.relativeKey) conflicts.push(`line ${index + 1}: childOf shares a level with ${state.relativeKey}`);
      state.childOf = true;
    } else if (relativeSelectorKeys.has(key)) {
      if (state.childOf) conflicts.push(`line ${index + 1}: ${key} shares a level with childOf`);
      state.relativeKey = key;
    }
    levels.set(indent, state);
  }
  return conflicts;
}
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

test("both learner-edit deep links reveal the save control without submitting the form", () => {
  const saveLabel = label("parent.learnerProfile.edit.save");
  assert.equal(saveLabel, "Save changes");
  for (const file of ["deeplink-parent-edit-form.yaml", "deeplink-parent-edit-form-scheme.yaml"]) {
    const text = readFlow(file);
    const commands = commandsOf(text);
    assert.deepEqual(revealsOf(text), [{ id: null, text: saveLabel, center: false, timeout: 30000 }], file);
    assert.match(commands, /assertVisible: "First name"[\s\S]*scrollUntilVisible:[\s\S]*text: "Save changes"[\s\S]*direction: DOWN[\s\S]*assertVisible: "Save changes"/, file);
    assert.doesNotMatch(commands, /optional:\s*true|-\s*(?:tapOn|inputText):/, `${file} must remain a required, read-only form assertion`);
  }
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

test("relative selectors are never combined with childOf in Maestro flows or helpers", () => {
  const files = [...yamlFilesUnder(FLOWS), ...yamlFilesUnder(HELPERS)].sort();
  const problems = files.flatMap((file) =>
    childOfRelativeConflicts(readFileSync(file, "utf8")).map((problem) => `${relative(join(MOBILE, ".maestro"), file)}: ${problem}`),
  );
  assert.deepEqual(
    childOfRelativeConflicts([
      "- tapOn:",
      "    id: \"chip\"",
      "    childOf:",
      "      id: \"switcher\"",
      "    below:",
      "      id: \"body\"",
    ].join("\n")).length,
    1,
    "the indentation-aware scanner detects sibling relative filters",
  );
  assert.deepEqual(problems, []);
});

test("every field typed through type-verified is an uncontrolled input", () => {
  const yamlFiles = yamlFilesUnder(join(MOBILE, ".maestro"));
  const fieldIds = [...new Set(yamlFiles.flatMap((file) => {
    const text = readFileSync(file, "utf8");
    return [...text.matchAll(/^\s*FIELD_ID:\s*(?:"([^"]+)"|'([^']+)'|([^\s#]+))/gm)]
      .map((match) => match[1] ?? match[2] ?? match[3]);
  }).filter((id): id is string => typeof id === "string"))].sort();
  assert.ok(fieldIds.length > 0, "the Maestro suite must pass FIELD_ID values to type-verified");

  const sourceFiles = [...sourceFilesUnder(join(MOBILE, "src")), join(MOBILE, "App.tsx")];
  const problems: string[] = [];
  let hasField = false;
  for (const id of fieldIds) {
    let matches = 0;
    for (const file of sourceFiles) {
      const source = readFileSync(file, "utf8");
      for (const attr of source.matchAll(/\btestID\s*=\s*(?:"([^"]+)"|\{\s*"([^"]+)"\s*\})/g)) {
        if ((attr[1] ?? attr[2]) !== id) continue;
        const element = enclosingTypedFieldTag(source, attr.index!);
        if (!element) {
          problems.push(`${relative(MOBILE, file)}: testID="${id}" is not on a TextInput or Field opening element`);
          continue;
        }
        matches++;
        hasField ||= element.name === "Field";
        if (/\bvalue\s*=/.test(element.opening)) {
          problems.push(`${relative(MOBILE, file)}: ${element.name} testID="${id}" has a controlled value prop`);
        }
        if (/\bdefaultValue\s*=/.test(element.opening) && !hasStableDefaultValue(element.opening)) {
          problems.push(`${relative(MOBILE, file)}: ${element.name} testID="${id}" has a state-bound defaultValue that is re-sent on every render and behaves as controlled`);
        }
      }
    }
    if (matches === 0) problems.push(`${id}: no matching source testID found`);
  }
  assert.deepEqual(problems, []);

  if (hasField) {
    const fieldSource = readFileSync(join(MOBILE, "src", "components", "onboarding", "SchoolStep.tsx"), "utf8");
    const fieldStart = fieldSource.indexOf("function Field(");
    assert.ok(fieldStart >= 0, "the Field component implementation exists");
    const inputStart = fieldSource.indexOf("<TextInput", fieldStart);
    assert.ok(inputStart >= 0, "the Field component renders a TextInput");
    const input = jsxOpeningTagAt(fieldSource, inputStart);
    assert.ok(input, "the Field TextInput opening element is complete");
    assert.doesNotMatch(input, /\bvalue\s*=/, "the Field component's TextInput must be uncontrolled");
    assert.ok(hasStableDefaultValue(input), "the Field component must capture its defaultValue once per mount");
  }
});

test("auth password inputs are uncontrolled and have stable defaults", () => {
  const sourceFiles = sourceFilesUnder(join(MOBILE, "src"));
  const problems: string[] = [];
  let matches = 0;
  for (const file of sourceFiles) {
    const source = readFileSync(file, "utf8");
    for (const attr of source.matchAll(/\btestID\s*=\s*(?:"auth-password-input"|\{\s*"auth-password-input"\s*\})/g)) {
      const element = enclosingTypedFieldTag(source, attr.index!);
      if (!element || element.name !== "TextInput") {
        problems.push(`${relative(MOBILE, file)}: testID="auth-password-input" is not on a TextInput opening element`);
        continue;
      }
      matches++;
      if (/\bvalue\s*=/.test(element.opening)) {
        problems.push(`${relative(MOBILE, file)}: auth-password-input has a controlled value prop`);
      }
      if (!/\bdefaultValue\s*=/.test(element.opening) || !hasStableDefaultValue(element.opening)) {
        problems.push(`${relative(MOBILE, file)}: auth-password-input must have a stable defaultValue`);
      }
    }
  }
  assert.ok(matches > 0, "at least one auth-password-input TextInput must exist under src");
  assert.deepEqual(problems, []);
});

test("learner chip viewport guard requires a shell-body top edge match", () => {
  const helper = commandsOf(readFileSync(join(HELPERS, "reveal-learner-chip.yaml"), "utf8"));
  assert.match(helper,
    /-\s*repeat:\s*\n\s*while:\s*\n\s*notVisible:\s*\n\s*id: "learner-switch-chip-\$\{CHIP_LEARNER_ID\}"\s*\n\s*below:\s*\n\s*id: "shell-body-\.\*"\s*\n\s*times:\s*\d+\s*\n\s*commands:\s*\n\s*-\s*swipe:\s*\n[\s\S]*?duration:\s*\d+/,
    "a bounded slow drag reveals the chip below the shell-body viewport top");
  assert.match(helper,
    /-\s*assertVisible:\s*\n\s*id: "learner-switch-chip-\$\{CHIP_LEARNER_ID\}"\s*\n\s*below:\s*\n\s*id: "shell-body-\.\*"\s*$/,
    "the final selector confirms the chip is inside the shell-body viewport");
  const app = readFileSync(join(MOBILE, "App.tsx"), "utf8");
  assert.match(app, /testID=\{`shell-body-\$\{role\}`\}/,
    "the viewport guard anchors to the role-specific shell body");
});

test("lesson tutor cards must clear the fixed header before entitlement assertions and taps", () => {
  const helper = commandsOf(readFileSync(join(HELPERS, "assert-lesson-tutor-unlocked.yaml"), "utf8"));
  assert.match(helper,
    /repeat:\s*\n\s*while:\s*\n\s*notVisible:\s*\n\s*id: "tutors-card-\$\{MAESTRO_LESSON_TUTOR_SLUG\}"\s*\n\s*below:\s*\n\s*id: "shell-body-learner"\s*\n\s*times: 4\s*\n\s*commands:\s*\n\s*- swipe:[\s\S]*?duration: 1500/);
  const viewportAssert = helper.indexOf('- assertVisible:\n    id: "tutors-card-${MAESTRO_LESSON_TUTOR_SLUG}"\n    below:\n      id: "shell-body-learner"');
  assert.ok(viewportAssert >= 0 && viewportAssert < helper.indexOf("platform: Android"));
  for (const name of ["learner-lesson-complete", "learner-lesson-complete-recovery", "learner-lesson-lock"]) {
    const flow = readFlow(`${name}.yaml`);
    const card = revealsOf(flow).find((reveal) => reveal.id === "tutors-card-${MAESTRO_LESSON_TUTOR_SLUG}");
    assert.ok(card, `${name}: reveal the manifest-selected card`);
    assert.equal(card.center, false, `${name}: centring can overscroll the card beneath the header`);
    const guard = flow.indexOf("file: ../helpers/assert-lesson-tutor-unlocked.yaml");
    const tap = flow.indexOf('- tapOn:\n    id: "tutors-card-${MAESTRO_LESSON_TUTOR_SLUG}"');
    assert.ok(guard >= 0 && tap > guard, `${name}: prove the card's position before tapping`);
  }
});

type Reveal = { id: string | null; text: string | null; center: boolean; timeout: number | null };
test("account-language flows keep settings targets clear of the fixed tab bar", () => {
  for (const file of [
    "language-settings-change.yaml",
    "language-settings-restart-later.yaml",
    "language-signin-reconciliation.yaml",
  ]) {
    const flow = readFlow(file);
    assert.doesNotMatch(commandsOf(flow), /tapOn:\s*"Settings"/, file);
    const rows = revealsOf(flow).filter((reveal) => reveal.id === "language-row-uiLocale");
    assert.ok(rows.length > 0, `${file}: must reveal the interface row`);
    assert.ok(rows.every((reveal) => reveal.center), `${file}: keep interface rows above the tab bar`);
  }
});

test("language round-trip reveals translated save receipts and restores the account after navigation drift", () => {
  const flow = readFlow("language-settings-change.yaml");
  const [header, body] = flow.split(/^---\s*$/m);
  const commands = commandsOf(body);
  assert.match(commands,
    /id: "language-option-es"[\s\S]*?scrollUntilVisible:\s*\n\s*element: "Guardado\.\*"\s*\n\s*direction: DOWN/,
    "Spanish reflow must reveal the saved receipt, not wait for it off-screen");
  assert.match(commands,
    /id: "language-option-en"[\s\S]*?scrollUntilVisible:\s*\n\s*element: "Saved"\s*\n\s*direction: UP/,
    "English reflow can move the saved receipt above the viewport");
  assert.match(header,
    /onFlowComplete:[\s\S]*?id: "nav-tab-more"[\s\S]*?id: "more-item-settings"[\s\S]*?direction: UP[\s\S]*?direction: DOWN[\s\S]*?id: "language-option-en"/,
    "cleanup must find Settings by stable id and restore English from either scroll position");
  assert.match(commands, /assertVisible: "Cerrar sesión\.\*"/);
  assert.match(commands, /assertVisible: "Sign out"/);
});

/** Every scrollUntilVisible block (nested ones included) with its selector, centring and timeout. */
function revealsOf(text: string): Reveal[] {
  const lines = commandsOf(text).split("\n");
  const out: Reveal[] = [];
  for (let i = 0; i < lines.length; i++) {
    const head = /^(\s*)-\s*scrollUntilVisible:\s*$/.exec(lines[i]);
    if (!head) continue;
    const indent = head[1].length;
    const body: string[] = [];
    for (let j = i + 1; j < lines.length; j++) {
      if (lines[j].trim() === "") continue;
      if (lines[j].length - lines[j].trimStart().length <= indent) break;
      body.push(lines[j]);
    }
    const block = body.join("\n");
    out.push({
      id: /^\s*id:\s*"([^"]+)"/m.exec(block)?.[1] ?? null,
      text: /^\s*text:\s*"([^"]+)"/m.exec(block)?.[1] ?? null,
      center: /^\s*centerElement:\s*true\s*$/m.test(block),
      timeout: Number(/^\s*timeout:\s*(\d+)/m.exec(block)?.[1] ?? NaN) || null,
    });
  }
  return out;
}

/**
 * Controls that END their scroll content, so Maestro can never centre them:
 * UiElement.isElementNearScreenCenter (2.8.0) wants the element within
 * screen/5 of the middle, and Orchestra.scrollUntilVisible falls back to the
 * plain visibility check only after FIVE centring swipes (retry cap 4). An
 * end-of-content element therefore costs ≥ 6 iterations — ~12 s on the
 * Android emulator, ~17–21 s on the iOS simulator (measured 3.0–3.5 s per
 * iteration) — and fails any shorter timeout while fully visible.
 * Evidence: small-phone-api30 in nightly 35815707186, learner-lesson-complete
 * (maestro.log: lesson-next "Visibility Percent: 1.0" on tries 0–3, then
 * "No visible element found" at 10 s).
 */
const END_OF_CONTENT: Array<{ id: string; why: string; source: [string, RegExp] }> = [
  {
    id: "lesson-next",
    why: "the scored step's advance control closes the phone lesson column (after FeedbackBanner)",
    source: ["src/screens/TutorStage.tsx", /<FeedbackBanner[\s\S]*?testID="lesson-next"/],
  },
  {
    id: "lesson-finish-armed",
    why: "the armed-finish marker (P04) wraps that same end-of-column lesson-next with the button's own bounds",
    source: ["src/screens/TutorStage.tsx", /<FeedbackBanner[\s\S]*?testID=\{session\.finishArmed \? "lesson-finish-armed" : undefined\}[\s\S]{0,200}testID="lesson-next"/],
  },
  {
    id: "lesson-complete-done",
    why: "the completion card's bottom controls, including the optional review action",
    source: ["src/components/lessonShell.tsx", /testID="lesson-complete-done"[\s\S]{0,200}<\/ScanTarget>[\s\S]{0,400}testID="lesson-complete-next"[\s\S]{0,250}<\/ScanTarget>[\s\S]{0,50}<\/View>/],
  },
  ...SUPPORTED_LOCALES.map((tag) => ({
    id: `language-option-${tag}`,
    why: "a row of the language sheet's capped list (the late rows sit at its end)",
    source: ["src/components/LanguageSheet.tsx", /testID=\{`language-option-\$\{option\.tag\}`\}/] as [string, RegExp],
  })),
];

test("a reveal of a control that ENDS its scroll content never asks Maestro to centre it", () => {
  for (const e of END_OF_CONTENT) {
    assert.match(readFileSync(join(MOBILE, e.source[0]), "utf8"), e.source[1], `${e.id}: ${e.why} — the source shape this rule relies on moved`);
  }
  const problems: string[] = [];
  const seen: Record<string, number> = {};
  for (const f of flowFiles()) {
    for (const r of revealsOf(readFlow(f))) {
      if (!r.id) continue;
      let re: RegExp;
      try {
        re = new RegExp(`^(?:${r.id})$`);
      } catch {
        continue; // ${MAESTRO_*} placeholders etc. — not an end-of-content id
      }
      const hits = END_OF_CONTENT.filter((e) => re.test(e.id)).map((e) => e.id);
      for (const h of hits) seen[h] = (seen[h] ?? 0) + 1;
      if (hits.length > 0 && r.center) {
        problems.push(`${f}: scrollUntilVisible "${r.id}" uses centerElement on ${hits.join(", ")} (end of its scroll content — never centrable)`);
      }
    }
  }
  // The detector must see the reveals this rule exists for.
  assert.ok((seen["lesson-next"] ?? 0) >= 3, `lesson-next reveals seen: ${seen["lesson-next"] ?? 0}`);
  assert.ok((seen["lesson-complete-done"] ?? 0) >= 1, "the completion Done reveal must be seen");
  assert.ok((seen["lesson-finish-armed"] ?? 0) >= 1, "the recovery walk's armed-finish reveal must be seen");
  assert.ok((seen["language-option-ar"] ?? 0) >= 2, `language-option-ar reveals seen: ${seen["language-option-ar"] ?? 0}`);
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

test("the legacy door dismisses a late remote Save Password prompt before re-opening or failing", () => {
  const helper = commandsOf(readFileSync(join(HELPERS, "dismiss-remote-save-password.yaml"), "utf8"));
  assert.match(helper, /^- runFlow:\s*\n\s*when:\s*\n\s*platform: iOS/m, "iOS only — Android never presents the prompt");
  assert.match(helper, /visible: "Save Password\.\*"[\s\S]*tapOn: "\.\*Not Now\.\*"/);
  const obscured =
    /notVisible:\s*\n\s*id:\s*"auth-signed-\(in\|out\)-root"[\s\S]*?notVisible: "Open in \.\*\(AIVO\|Aivo\) Learning\.\*"[\s\S]*?point:\s*"(\d+)%,(\d+)%"/.exec(helper);
  assert.ok(obscured, "the measured tap must require an obscured tree AND no pending Open-in confirmation (its left button is Cancel)");
  assert.ok(Number(obscured![1]) < 50, "the fallback tap must stay on the LEFT (dismissive) half — never Save");
  assert.doesNotMatch(helper, /tapOn:\s*"Save"/);

  // Failure paths only: a passing door never evaluates the extra lookups.
  const door = commandsOf(readFileSync(join(HELPERS, "legacy-door.yaml"), "utf8"));
  const retry =
    /- runFlow:\n {4}when:\n {6}notVisible:\n {8}id: "auth-legacy-screen"\n {4}commands:\n {6}- runFlow:\n {10}file: dismiss-remote-save-password\.yaml\n {6}- runFlow:\n {10}when:\n {12}notVisible:\n {14}id: "auth-legacy-screen"\n {10}commands:\n {12}- openLink: "aivo:\/\/signin\?method=legacy"/.exec(door);
  assert.ok(retry, "the bounded retry must dismiss an obscuring prompt first and re-open only if the card is still missing");
  const finalWait =
    /- extendedWaitUntil:\n {4}visible:\n {6}id: "auth-legacy-screen"\n {4}timeout: 20000\n {4}optional: true\n- runFlow:\n {4}when:\n {6}notVisible:\n {8}id: "auth-legacy-screen"\n {4}file: dismiss-remote-save-password\.yaml\n- extendedWaitUntil:\n {4}visible:\n {6}id: "auth-legacy-screen"\n {4}timeout: 10000\n/.exec(door);
  assert.ok(finalWait, "a prompt arriving after the retry must be dismissed before the door's hard wait");
  assert.ok(retry!.index < finalWait!.index);
  assert.doesNotMatch(door.slice(finalWait!.index + finalWait![0].length), /auth-legacy-screen"\n {4}timeout: \d+\n {4}optional: true/, "the door's last wait must stay a hard failure");
});

test("the shared adult sign-in retypes once when the CTA is idle without an error banner", () => {
  const helper = readFileSync(join(HELPERS, "adult-sign-in.yaml"), "utf8");
  const bannerGuardIndex = helper.indexOf(
    `- runFlow:\n    when:\n      visible:\n        id: "auth-error-banner"`,
  );
  const idleGuard = /- runFlow:\n    when:\n      visible:\n        id: "auth-legacy-submit"\n        text: "Sign in as \.\*"\n      notVisible:\n        id: "auth-error-banner"\n    commands:\n([\s\S]*?)(?=\n# iOS AutoFill:)/.exec(helper);
  assert.ok(bannerGuardIndex >= 0, "the existing error-banner retype guard must exist");
  assert.ok(idleGuard, "the idle-CTA/no-banner recovery guard must exist");
  assert.ok(bannerGuardIndex < idleGuard.index, "the idle-CTA guard must follow the error-banner guard");
  assert.ok(idleGuard.index < helper.indexOf("# iOS AutoFill:", idleGuard.index), "the guard must precede the iOS Save Password loop");

  const commands = idleGuard[1];
  const steps: [string, RegExp][] = [
    ["recovery explanation", /console\.log\("sign-in never submitted \(idle CTA, no error banner\) — retyping the password once and submitting via the CTA"\)/],
    ["password field tap", /- tapOn:\s*\n\s+id: "auth-password-input"/],
    ["password erase", /- eraseText: 64/],
    ["secure-password typing exemption", /# typing-guard-exempt: Secure password values are not exposed for exact-text verification\./],
    ["password retype", /- inputText: \$\{PASSWORD\}/],
    ["CTA scroll", /- scrollUntilVisible:\s*\n\s+element:\s*\n\s+id: "auth-legacy-submit"\s*\n\s+direction: DOWN\s*\n\s+timeout: 10000/],
    ["CTA tap", /- tapOn:\s*\n\s+id: "auth-legacy-submit"/],
  ];
  let previousStepIndex = -1;
  for (const [stepName, pattern] of steps) {
    const match = pattern.exec(commands);
    assert.ok(match, `${stepName} must exist in the recovery guard`);
    assert.ok(match.index > previousStepIndex, `${stepName} must follow the previous recovery step`);
    previousStepIndex = match.index;
  }
  assert.doesNotMatch(commands, /pressKey:\s*Enter/, "recovery must submit through the CTA, not the keyboard");
});

test("therapist-journey proves the file-note button sits below the fixed shell header before tapping it", () => {
  const flow = readFlow("therapist-journey.yaml");
  const scroll = flow.indexOf(`- scrollUntilVisible:\n    element:\n      id: "therapist-file-note"`);
  const guard = flow.indexOf(`- repeat:\n    while:\n      notVisible:\n        id: "therapist-file-note"\n        below:\n          id: "shell-body-.*"`);
  const assertBelow = flow.indexOf(`- assertVisible:\n    id: "therapist-file-note"\n    below:\n      id: "shell-body-.*"`);
  const tap = flow.indexOf(`- tapOn:\n    id: "therapist-file-note"`);
  assert.ok(scroll >= 0 && guard > scroll, "the header guard must follow the reveal scroll");
  assert.ok(assertBelow > guard, "the below-header assertion must follow the guard");
  assert.ok(tap > assertBelow, "the tap must only happen once the button is below the header");
});

test("RT-50: therapist-journey arms the file-note button, sees the warning, then confirms with a second tap", () => {
  const flow = readFlow("therapist-journey.yaml");
  const first = flow.indexOf(`- tapOn:\n    id: "therapist-file-note"`);
  const warning = flow.indexOf(`- assertVisible:\n    id: "therapist-file-note-warning"`);
  const second = flow.indexOf(`- tapOn:\n    id: "therapist-file-note"`, first + 1);
  const saved = flow.indexOf(`id: "therapist-note-saved"`);
  assert.ok(first >= 0 && warning > first, "the warning must follow the first tap");
  assert.ok(second > warning, "the confirming tap must follow the warning");
  assert.ok(saved > second, "the saved banner is awaited only after the confirming tap");
});

// ── Consumed fixtures: one flow per adopted id ───────────────────────────────
// The classroom-alignment stack shipped three teacher-curriculum flows that
// all opened ONE adopted draft (MAESTRO_CURRICULUM_VERSION_ID) while the
// group mutated it: revision-publish PUBLISHED it (web-handoff could no longer
// open it from Mine) and web-handoff SAVED the text the others type
// (revision-publish never saw a dirty draft). They conflicted in every order,
// and the plan orders a group's flows by guard slack (orderFlows) with no
// supported way to pin one of them last — so no ordering rule can cover two
// flows on one consumed id. Both device platforms also run a group against
// the SAME shared manifest, one after the other under its lease.

const REQUIRED_STATE = parseYamlSubset(
  readFileSync(resolve(MOBILE, "..", "..", "e2e", "fixtures", "required-state.yaml"), "utf8"),
) as { aliases?: Record<string, { writes?: unknown }> };

/** The non-secret env names of every alias that WRITES one of `resources`. */
function consumedFixtureEnvNames(resources: readonly string[]): Array<{ alias: FixtureAlias; env: string; perPlatform: boolean }> {
  const out: Array<{ alias: FixtureAlias; env: string; perPlatform: boolean }> = [];
  for (const [alias, spec] of Object.entries(REQUIRED_STATE.aliases ?? {})) {
    const writes = Array.isArray(spec?.writes) ? spec.writes.map(String) : [];
    if (!writes.some((w) => resources.includes(w))) continue;
    for (const bridge of ALIAS_ENV_BRIDGE[alias as FixtureAlias] ?? []) {
      if (!bridge.secret) out.push({ alias: alias as FixtureAlias, env: bridge.env, perPlatform: bridge.perPlatform === true });
    }
  }
  return out;
}

const readsEnv = (flow: string, env: string) => readFlow(`${flow}.yaml`).includes(`\${${env}}`);
const flowTags = (flow: string): string[] => {
  const header = readFlow(`${flow}.yaml`).split(/^---$/m)[0] ?? "";
  const block = /^tags:\s*\n((?:\s+- .+\n?)+)/m.exec(header)?.[1] ?? "";
  return [...block.matchAll(/- (\S+)/g)].map((m) => m[1]);
};
const runsOnIos = (flow: string) => !flowTags(flow).some((tag) => IOS_EXCLUDED_TAGS.includes(tag));

test("no two flows in one journey group read the same adopted id of a fixture that group mutates", () => {
  const conflicts: string[] = [];
  for (const [group, def] of Object.entries(JOURNEY_GROUPS) as Array<[string, { mutates?: string[]; flows: string[] }]>) {
    for (const { alias, env } of consumedFixtureEnvNames(def.mutates ?? [])) {
      const readers = def.flows.filter((flow) => readsEnv(flow, env));
      if (readers.length > 1) conflicts.push(`${group}: ${readers.join(" + ")} share ${env} (${alias})`);
    }
  }
  assert.deepEqual(
    conflicts,
    [],
    "flows that mutate one adopted fixture conflict in some order — the plan cannot pin order, so give each flow its own id",
  );
});

test("an adopted id a flow mutates on BOTH platforms is resolved per platform", () => {
  const shared: string[] = [];
  for (const [group, def] of Object.entries(JOURNEY_GROUPS) as Array<[string, { mutates?: string[]; flows: string[] }]>) {
    for (const { alias, env, perPlatform } of consumedFixtureEnvNames(def.mutates ?? [])) {
      const crossPlatform = def.flows.filter((flow) => readsEnv(flow, env) && runsOnIos(flow));
      if (crossPlatform.length > 0 && !perPlatform) shared.push(`${group}: ${crossPlatform.join(", ")} read ${env} (${alias}) on android AND ios`);
    }
  }
  assert.deepEqual(shared, [], "the second platform's flow would find the fixture the first platform already consumed");
  assert.deepEqual([...BRIDGE_PLATFORMS], ["android", "ios"]);
});

test("each teacher-curriculum flow opens only its own adopted draft", () => {
  const expected: Record<string, string> = {
    "teacher-curriculum-dirty-publish-blocked": "MAESTRO_CURRICULUM_DIRTY_VERSION_ID",
    "teacher-curriculum-revision-publish": "MAESTRO_CURRICULUM_PUBLISH_VERSION_ID",
    "teacher-curriculum-web-handoff": "MAESTRO_CURRICULUM_HANDOFF_VERSION_ID",
  };
  assert.deepEqual([...JOURNEY_GROUPS["teacher-curriculum"].flows].sort(), Object.keys(expected).sort());
  const bridged = ALIAS_ENV_BRIDGE["curriculum.version_publishable"];
  for (const [flow, env] of Object.entries(expected)) {
    const text = readFlow(`${flow}.yaml`);
    const names = [...new Set([...text.matchAll(/\$\{(MAESTRO_CURRICULUM_[A-Z_]+)\}/g)].map((m) => m[1]))];
    assert.deepEqual(names, [env], `${flow} reads exactly its own draft`);
    // Every curriculum-version-<id> it opens or asserts is that draft.
    for (const m of text.matchAll(/curriculum-version-\$\{([A-Z_]+)\}/g)) assert.equal(m[1], env, flow);
    assert.ok(bridged.some((b) => b.env === env && b.perPlatform === true && !b.secret), `${env} is bridged per platform`);
  }
  assert.ok(!readdirSync(FLOWS).some((f) => readFlow(f).includes("${MAESTRO_CURRICULUM_VERSION_ID}")), "the shared draft name is retired");
});

/**
 * Exact-release 43906969965 & 44235859801: reconciled PR #451 + PR #457
 * contracts for teacher-curriculum and parent-curriculum-sources-plans flows.
 */
type DirectedReveal = { id: string; direction: "UP" | "DOWN"; timeout: number; center: boolean };
function directedRevealsOf(text: string): DirectedReveal[] {
  const shape = /-\s*scrollUntilVisible:\s*\n\s+element:\s*\n\s+id:\s*"([^"]+)"\s*\n\s+direction:\s*(UP|DOWN)\s*\n\s+timeout:\s*(\d+)\s*\n(\s+centerElement:\s*true\s*\n)?/g;
  return [...commandsOf(text).matchAll(shape)].map((m) => ({
    id: m[1],
    direction: m[2] as "UP" | "DOWN",
    timeout: Number(m[3]),
    center: Boolean(m[4]),
  }));
}
function assertOverlaidTabBarShell(): void {
  assert.match(readFileSync(join(MOBILE, "src", "components", "navchrome.tsx"), "utf8"), /tabbar:\s*\{\s*position: "absolute", left: 0, right: 0, bottom: 0/);
  assert.match(readFileSync(join(MOBILE, "App.tsx"), "utf8"), /testID=\{`shell-body-\$\{role\}`\} contentContainerStyle=\{\{ padding: 18, paddingBottom: 120,/);
}

test("the teacher-curriculum flows reach both ends of the review editor by id, never by fixed swipes, and dismiss the multiline keyboard cross-platform", () => {
  assertOverlaidTabBarShell();
  const editor = readFileSync(join(MOBILE, "src", "screens", "TeacherSyllabus.tsx"), "utf8");
  assert.match(editor, /testID=\{`unit-objectives-heading-\$\{index \+ 1\}`\}/, "unit objectives heading must carry a non-input testID above objective-text-1-1");
  assert.match(editor, /testID="review-back"[\s\S]*testID="review-unsaved-banner"[\s\S]*testID="review-save"[\s\S]*testID="review-check"[\s\S]*testID="review-publish"/);

  const END_OF_EDITOR = /^review-(?:save|check|publish)$/;
  for (const name of JOURNEY_GROUPS["teacher-curriculum"].flows as string[]) {
    const file = `${name}.yaml`;
    const flow = readFlow(file);
    const commands = commandsOf(flow);
    assert.doesNotMatch(commands, /^\s*-\s*swipe:/m, `${file}: a fixed number of swipes stops short on a longer draft or a shorter screen`);
    assert.match(commands, /platform:\s*Android[\s\S]*?-\s*hideKeyboard/, `${file}: Android dismisses keyboard via hideKeyboard`);
    assert.match(commands, /platform:\s*iOS[\s\S]*?id:\s*"unit-objectives-heading-1"/, `${file}: iOS dismisses multiline keyboard via unit-objectives-heading-1`);
    assert.equal(revealsOf(flow).length, directedRevealsOf(flow).length, `${file}: every reveal is by id, with a direction and a timeout`);
    const reveals = directedRevealsOf(flow);
    const down = reveals.filter((r) => END_OF_EDITOR.test(r.id));
    assert.ok(down.length > 0, `${file}: must reveal the editor's closing controls`);
    for (const r of down) {
      assert.equal(r.direction, "DOWN", `${file}: ${r.id}`);
      assert.ok(r.center, `${file}: ${r.id} must be centred, or its tap can land on the tab bar`);
      assert.ok(r.timeout >= 60000, `${file}: ${r.id} needs time for the whole trip, has ${r.timeout} ms`);
    }
    const up = reveals.filter((r) => r.id === "review-back");
    assert.ok(up.length > 0, `${file}: must return to the start of the editor by id`);
    for (const r of up) {
      assert.equal(r.direction, "UP", file);
      assert.ok(!r.center, `${file}: the first control of the column can never be centred going up`);
      assert.ok(r.timeout >= 60000, `${file}: review-back needs time for the whole trip, has ${r.timeout} ms`);
    }
    const lines = commands.split("\n");
    for (const tap of tapsOf(flow).filter((t) => t.kind === "id" && END_OF_EDITOR.test(t.value))) {
      const before = lines.slice(0, tap.line).join("\n");
      const lastDown = Math.max(...["review-save", "review-check", "review-publish"].map((id) => before.lastIndexOf(`id: "${id}"\n    direction: DOWN`)));
      assert.ok(lastDown >= 0, `${file}: ${tap.value} is tapped before the closing block was revealed`);
      assert.doesNotMatch(before.slice(lastDown), /direction: UP/, `${file}: ${tap.value} is tapped after the flow scrolled back up`);
    }
  }
});

test("parent-curriculum-sources-plans centres every weekly-plans control it reveals and taps clear of the fixed bottom tab bar", () => {
  assertOverlaidTabBarShell();
  const parent = readFlow("parent-curriculum-sources-plans.yaml");
  const tapped = new Set(tapsOf(parent).filter((t) => t.kind === "id").map((t) => t.value));
  const revealedDown = directedRevealsOf(parent).filter((r) => r.direction === "DOWN" && tapped.has(r.id));
  assert.deepEqual(
    [...new Set(revealedDown.map((r) => r.id))].sort(),
    ["weekly-plan-composer-cancel", "weekly-plan-composer-save", "weekly-plans-add", "weekly-plans-toggle"],
  );
  for (const r of revealedDown) {
    assert.ok(r.center, `parent-curriculum-sources-plans: ${r.id} must be centred before its tap`);
    assert.ok(r.timeout >= 30000, `parent-curriculum-sources-plans: ${r.id} has ${r.timeout} ms`);
  }
  const allReveals = revealsOf(parent);
  for (const id of ["weekly-plans-toggle", "weekly-plans-add", "weekly-plan-composer-save", "weekly-plan-composer-cancel"]) {
    const matching = allReveals.filter((r) => r.id === id);
    assert.ok(matching.length > 0, `parent-curriculum-sources-plans: must reveal ${id}`);
    assert.ok(matching.every((r) => r.center), `parent-curriculum-sources-plans: every reveal of ${id} is centred`);
  }
});

test("D19 M1: teacher-curriculum-web-handoff leaves the Chrome Custom Tab via Close tab with a bounded Back fallback citing run 49390751469", () => {
  const flow = readFlow("teacher-curriculum-web-handoff.yaml");
  assert.match(flow, /49390751469/, "comment must cite run 49390751469");

  const shotIdx = flow.indexOf("- takeScreenshot: teacher-curriculum-web-handoff-chrome");
  const sourceBackIdx = flow.indexOf('id: "source-back"');
  assert.ok(shotIdx >= 0 && sourceBackIdx > shotIdx, "handoff chrome screenshot and source-back must stay intact");

  const leaveSection = flow.slice(shotIdx, sourceBackIdx);
  // Keep the first-run handling and pre-leave assertions intact.
  assert.match(flow, /Use without an account\.\*/);
  assert.match(flow, /text:\s*'\.\*web\\\.aivo-handoff\\\.test\.\*'/);
  assert.match(flow, /text:\s*"\.\*Close\.\*"/);
  assert.match(flow, /assertNotVisible:\s*\n\s*id:\s*"source-view"/);

  // Must tap "Close tab" instead of relying on a single unconditional Back press.
  assert.doesNotMatch(
    leaveSection,
    /takeScreenshot: teacher-curriculum-web-handoff-chrome\s*\n- pressKey: Back\s*\n- extendedWaitUntil:/,
    "must not rely on a single unconditional pressKey: Back after the screenshot",
  );
  assert.match(
    leaveSection,
    /- tapOn:\s*\n\s+text:\s*"(?:\.\*)?Close tab(?:\.\*)?"\s*\n\s+optional:\s*true/,
    "must tap the Custom Tab's Close tab control",
  );
  // Bounded fallback loop: press Back, check for source-view, at most 3 times.
  assert.match(
    leaveSection,
    /- repeat:\s*\n\s+while:\s*\n\s+notVisible:\s*\n\s+id:\s*"source-view"\s*\n\s+times:\s*3\s*\n\s+commands:\s*\n\s+- pressKey: Back\s*\n\s+- extendedWaitUntil:\s*\n\s+visible:\s*\n\s+id:\s*"source-view"/,
    "fallback must be a bounded (times: 3) Back-press loop checking source-view",
  );
  // Final hard wait for source-view remains intact.
  assert.match(
    leaveSection,
    /\n- extendedWaitUntil:\s*\n\s+visible:\s*\n\s+id:\s*"source-view"\s*\n\s+timeout:\s*15000\s*\n/,
    "hard 15s wait for source-view must remain intact",
  );
});

test("D19 M7: replace-multiline-text clears Android fields via Select all + end-of-field fallback within a bounded backspace budget", () => {
  const helper = readFileSync(join(HELPERS, "replace-multiline-text.yaml"), "utf8");
  // Preserve comment history explaining why one centre-tap erase was not enough (run 45266597854) and cite 49390751469.
  assert.match(helper, /45266597854/, "must keep run 45266597854 comment history");
  assert.match(helper, /49390751469/, "must cite run 49390751469 timing finding");

  const inputIdx = helper.indexOf("- inputText: ${TEXT}");
  assert.ok(inputIdx > 0, "helper must type ${TEXT}");
  const initialClear = helper.slice(0, inputIdx);
  const retypeSection = helper.slice(inputIdx);

  // iOS keeps its single fast tap + eraseText: 128 path.
  assert.match(initialClear, /platform:\s*iOS[\s\S]*?- tapOn:\s*\n\s+id:\s*\$\{MULTILINE_FIELD_ID\}[\s\S]*?- eraseText:\s*128/);

  // Android tries Select all + eraseText: 1 first, then falls back to end-of-field tap (point: "95%,90%") + bounded erase.
  const androidInitialIdx = initialClear.indexOf("platform: Android");
  assert.ok(androidInitialIdx >= 0, "Android must have its own fast clear block before inputText");
  const androidInitial = initialClear.slice(androidInitialIdx);
  assert.match(androidInitial, /- longPressOn:\s*\n\s+id:\s*\$\{MULTILINE_FIELD_ID\}/);
  assert.match(androidInitial, /visible:\s*"Select all"[\s\S]*?- tapOn:\s*"Select all"[\s\S]*?- eraseText:\s*1\b/);
  assert.match(androidInitial, /point:\s*"95%,90%"/);

  const sumErases = (segment: string) =>
    [...segment.matchAll(/^\s*- eraseText:\s*(\d+)/gm)].reduce((acc, m) => acc + Number(m[1]), 0);
  const initialAndroidErases = sumErases(androidInitial);
  assert.ok(
    initialAndroidErases <= 80,
    `Android initial clear budget must be <= 80 backspaces (was 384 across 3x128 in run 49390751469), got ${initialAndroidErases}`,
  );

  // Typed-value check, retype, and final assertVisible remain intact with a bounded Android retype budget.
  assert.match(retypeSection, /notVisible:\s*\n\s+id:\s*\$\{MULTILINE_FIELD_ID\}\s*\n\s+text:\s*\$\{TEXT\}/);
  assert.match(retypeSection, /# typing-guard-exempt:/);
  assert.match(retypeSection, /- assertVisible:\s*\n\s+id:\s*\$\{MULTILINE_FIELD_ID\}\s*\n\s+text:\s*\$\{TEXT\}/);
  const retypeAndroidErases = sumErases(retypeSection);
  assert.ok(
    retypeAndroidErases <= 125,
    `Android retype clear budget must be <= 125 backspaces (was 384 in run 49390751469), got ${retypeAndroidErases}`,
  );
});

test("discovery branch: a flow decides subjects-browser vs legacy catalog only after the catalogue has loaded", () => {
  // tutors-root mounts with the loading skeleton (tutors-loading) inside it,
  // before either surface exists, so a notVisible check on
  // subjects-browser-native taken then reads "subjects off" on a slow load.
  const tutors = readFileSync(join(MOBILE, "src", "screens", "Tutors.tsx"), "utf8");
  const browser = readFileSync(join(MOBILE, "src", "components", "learner-stage", "SubjectsBrowserNative.tsx"), "utf8");
  assert.match(tutors, /testID="tutors-root"/);
  assert.match(tutors, /tutors\.status === "loading" \? \([\s\S]{0,200}testID="tutors-loading"/);
  assert.match(browser, /testID="subjects-browser-native"/);

  const branching = flowFiles().filter((f) => /notVisible:\s*\n\s*id: "subjects-browser-native"/.test(readFlow(f)));
  assert.ok(branching.length > 0, "the discovery branch is still exercised by some flow");
  for (const f of branching) {
    const text = readFlow(f);
    const branchAt = text.search(/when:\s*\n\s*notVisible:\s*\n\s*id: "subjects-browser-native"/);
    const loadedAt = text.search(/- extendedWaitUntil:\s*\n\s*notVisible:\s*\n\s*id: "tutors-loading"/);
    assert.ok(loadedAt !== -1 && loadedAt < branchAt, `${f}: wait for tutors-loading to leave before branching on subjects-browser-native`);
  }
});
