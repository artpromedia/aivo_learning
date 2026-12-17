#!/usr/bin/env node
/**
 * Learner-surface flag gate (platform red-team, lead item L2-3).
 *
 * A flag that decides which screen a learner sees is also a decision about
 * which flows are true. Mobile E2E went red for weeks partly this way: the
 * product moved behind a flag and the flows that walk it did not move with
 * it (README section 5, "Flows not updated after product changes"; Deploy —
 * Staging #1282 was the same fault for sign-in).
 *
 * A pull request that changes the value of a learner-surface flag, in any
 * environment's manifest or mobile build profile, must in the same pull
 * request either
 *   - change at least one of the flows or specs that walk that surface
 *     (LEARNER_SURFACE_FLAGS lists them per flag), or
 *   - add or update an evidence record in docs/release/flag-evidence/ that
 *     names the flag and links the run that walked the surface with the new
 *     value (docs/release/flag-evidence/README.md has the format).
 *
 * The gate does not judge the change and never looks at a run's result. It
 * makes "the flows still match" a statement someone made in the pull request,
 * next to the "## Flag changes" section check-flag-change-declared.mjs asks
 * for.
 *
 * What counts as a change: the flag's value in a file differs between the
 * two sides, where an absent flag has its code default. Declaring a flag at
 * its default is therefore not a change, and neither is a comment.
 *
 * Usage (pull requests only):
 *   node scripts/ci/check-learner-surface-flag-flows.mjs [--base <rev>] [--head <rev>]
 * Defaults: --base HEAD^1 --head HEAD (the checkout of a PR merge commit).
 */
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const LESSON_FLOWS = [
  /^apps\/mobile\/\.maestro\/flows\/learner-lesson-[^/]+\.yaml$/,
  /^apps\/mobile\/\.maestro\/flows\/session-review\.yaml$/,
  /^apps\/mobile\/\.maestro\/helpers\/(drive-generated-studio|drive-teaching-studio|walk-lesson-fast|settle-docked-lesson-control|wait-for-lesson-welcome)\.yaml$/,
  /^e2e\/tests\/learning-studio-matrix\.spec\.ts$/,
  /^e2e\/playwright\.studio-matrix\.config\.ts$/,
];

/**
 * Flags that change what a learner sees, with their code default and the
 * flows and specs that walk the surface. Add a flag here when it starts to
 * gate a learner screen; a flow path that no longer exists fails the
 * self-test, so a renamed flow is noticed here too.
 */
export const LEARNER_SURFACE_FLAGS = [
  {
    keys: ["AIVO_FEATURE_LEARNER_STAGE_V1"],
    surface: "the Learner Stage (learner Home and Today, web and mobile)",
    default: "false",
    flows: [
      /^apps\/mobile\/\.maestro\/flows\/learner-stage-[^/]+\.yaml$/,
      /^apps\/mobile\/\.maestro\/flows\/deeplink-stage-[^/]+\.yaml$/,
      /^e2e\/tests\/learning-loop\/learner-stage-v1\.e2e\.spec\.ts$/,
    ],
  },
  {
    keys: ["EXPO_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO", "NEXT_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO"],
    surface: "the Unified Learning Studio lesson (web and mobile)",
    default: "false",
    flows: LESSON_FLOWS,
  },
  {
    keys: ["AIVO_FEATURE_LEARNER_SUBJECTS_V1", "EXPO_PUBLIC_AIVO_FEATURE_LEARNER_SUBJECTS_V1"],
    surface: "the Subjects Learn page (web /learner/stages and mobile Tutors)",
    default: "false",
    flows: [
      /^e2e\/tests\/ui\/tutor-entitlement-states\.ui\.spec\.ts$/,
      /^apps\/mobile\/\.maestro\/screen-certification\/learner-tutor-path\.yaml$/,
      ...LESSON_FLOWS,
    ],
  },
  {
    keys: ["AIVO_FEATURE_LEARNER_EXPERIENCE_V2"],
    surface: "the learner's lesson projection (learner experience v2)",
    default: "false",
    flows: [
      ...LESSON_FLOWS,
      /^e2e\/tests\/adaptive-tutor-lesson-shell\.e2e\.spec\.ts$/,
      /^e2e\/tests\/learner-journeys\/[^/]+\.spec\.ts$/,
    ],
  },
];

/** Files that set a deployed or built-in flag value. */
export const FLAG_FILE_PATTERNS = [
  /^infra\/k8s\/.*feature-flags-configmap\.yaml$/,
  /^infra\/k8s\/.*\/kustomization\.yaml$/,
  /^infra\/helm\/[^/]+\/values-(staging|production)(-[^/]+)?\.yaml$/,
  /^apps\/mobile\/eas\.json$/,
];

export const EVIDENCE_DIR = "docs/release/flag-evidence/";
const RUN_LINK = /https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/actions\/runs\/\d+/;

export function isFlagFile(file) {
  return FLAG_FILE_PATTERNS.some((pattern) => pattern.test(file));
}

function unquote(value) {
  return value.trim().replace(/^(["'])(.*)\1$/, "$2");
}

/** Line `i` and the lines after it that belong to the same YAML list item (at most three). */
function listItemFrom(lines, i) {
  const item = [lines[i]];
  for (let j = i + 1; j < lines.length && j <= i + 3 && !/^\s*-\s/.test(lines[j]); j++) item.push(lines[j]);
  return item.join("\n");
}

/**
 * Every value one file gives a flag, in order; `[fallback]` when it gives none.
 *   - eas.json: each build profile's effective value, following `extends`;
 *   - YAML: `KEY: value` map entries, `- name: KEY` / `value:` env entries,
 *     and kustomize patches on `/data/KEY`, inline or in block form.
 * @param {string | null} text the file's content, null when it does not exist
 */
export function flagValues(file, text, key, fallback) {
  if (text === null) return [fallback];
  if (file.endsWith(".json")) {
    let build;
    try {
      build = JSON.parse(text).build ?? {};
    } catch {
      return ["(unreadable)"];
    }
    const effective = (name, seen = new Set()) => {
      const profile = build[name];
      if (!profile || seen.has(name)) return undefined;
      seen.add(name);
      return profile.env?.[key] ?? (profile.extends ? effective(profile.extends, seen) : undefined);
    };
    return Object.keys(build).sort().map((name) => `${name}=${effective(name) ?? fallback}`);
  }

  const values = [];
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*#/.test(line)) continue;
    const entry = new RegExp(`^[\\s-]*${key}:\\s*([^#]*?)\\s*(?:#.*)?$`).exec(line);
    if (entry) {
      values.push(unquote(entry[1]));
      continue;
    }
    const item = listItemFrom(lines, i);
    if (new RegExp(`path:\\s*["']?/data/${key}["']?(?![\\w.-])`).test(line)) {
      if (/op:\s*["']?remove\b/.test(item) || /op:\s*["']?remove\b/.test(lines[i - 1] ?? "")) values.push(fallback);
      else {
        const value = /value:\s*("[^"]*"|'[^']*'|[^\s,}#]+)/.exec(item);
        values.push(value ? unquote(value[1]) : "(unreadable)");
      }
    } else if (new RegExp(`name:\\s*["']?${key}["']?\\s*$`).test(line)) {
      const value = /\n\s*value:\s*("[^"]*"|'[^']*'|[^\s#]+)/.exec(item);
      values.push(value ? unquote(value[1]) : "(unreadable)");
    }
  }
  return values.length > 0 ? values : [fallback];
}

/**
 * The learner-surface flags whose value changes between two sides of the tree.
 * @param {string[]} files changed files
 * @param {(side: "base" | "head", file: string) => string | null} read
 * @returns {{ key: string, file: string, from: string[], to: string[], flag: object }[]}
 */
export function changedSurfaceFlags(files, read, flags = LEARNER_SURFACE_FLAGS) {
  const changes = [];
  for (const file of files.filter(isFlagFile)) {
    const base = read("base", file);
    const head = read("head", file);
    for (const flag of flags) {
      for (const key of flag.keys) {
        const from = flagValues(file, base, key, flag.default);
        const to = flagValues(file, head, key, flag.default);
        if (JSON.stringify(from) !== JSON.stringify(to)) changes.push({ key, file, from, to, flag });
      }
    }
  }
  return changes;
}

/**
 * Changes not accompanied by a matching flow or an evidence record.
 * @param {string[]} files every file the pull request changes (deleted ones excluded)
 * @param {(file: string) => string | null} readHead
 */
export function unaccompanied(changes, files, readHead) {
  const records = files
    .filter((file) => file.startsWith(EVIDENCE_DIR) && file.endsWith(".md") && !file.endsWith("/README.md"))
    .map((file) => readHead(file) ?? "");
  return changes.filter(({ key, flag }) => {
    if (files.some((file) => flag.flows.some((pattern) => pattern.test(file)))) return false;
    const named = new RegExp(`(^|[^A-Z0-9_])${key}([^A-Z0-9_]|$)`);
    return !records.some((record) => named.test(record) && RUN_LINK.test(record));
  });
}

function git(args) {
  return execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

function main(argv) {
  const arg = (name, fallback) => {
    const at = argv.indexOf(name);
    return at >= 0 && argv[at + 1] ? argv[at + 1] : fallback;
  };
  const base = arg("--base", "HEAD^1");
  const head = arg("--head", "HEAD");
  const show = (rev, file) => {
    try {
      return git(["show", `${rev}:${file}`]);
    } catch {
      return null;
    }
  };
  const changedFiles = git(["diff", "--name-only", base, head]).split("\n").filter(Boolean);
  const present = git(["diff", "--name-only", "--diff-filter=d", base, head]).split("\n").filter(Boolean);

  const changes = changedSurfaceFlags(changedFiles, (side, file) => show(side === "base" ? base : head, file));
  if (changes.length === 0) {
    console.log("OK: no learner-surface flag value changed.");
    return 0;
  }
  const missing = unaccompanied(changes, present, (file) => show(head, file));
  for (const { key, file, from, to } of changes) {
    console.log(`  ${key} in ${file}: ${from.join(", ")} -> ${to.join(", ")}`);
  }
  if (missing.length === 0) {
    console.log(`OK: ${changes.length} learner-surface flag change(s), each with its flows or an evidence record.`);
    return 0;
  }
  console.error("FAIL: this pull request changes what a learner sees without the flows or evidence for it.");
  for (const { key, file, flag } of missing) {
    console.error(`  - ${key} (${file}) changes ${flag.surface}.`);
    console.error(`      Change a flow or spec that walks it: ${flag.flows.map((p) => p.source.replace(/\\\//g, "/")).join("  ")}`);
  }
  console.error(`    Or add a record under ${EVIDENCE_DIR} that names the flag and links the run that`);
  console.error(`    walked the surface with the new value (${EVIDENCE_DIR}README.md).`);
  return 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) process.exit(main(process.argv.slice(2)));
