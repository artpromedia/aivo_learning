import { readFileSync, readdirSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const MOBILE_ROOT = fileURLToPath(new URL("..", import.meta.url));
const REPO_ROOT = resolve(MOBILE_ROOT, "../..");
const FLOW_DIRS = ["flows", "acceptance"].map(dir => join(MOBILE_ROOT, ".maestro", dir));
const HELPERS_DIR = join(MOBILE_ROOT, ".maestro", "helpers");
const RUN_FLOW_FILE = /^\s*file:\s*["']?([^"'#\s]+\.ya?ml)["']?/gm;

function yamlFilesUnder(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return yamlFilesUnder(path);
    return /\.ya?ml$/i.test(entry.name) ? [path] : [];
  });
}

function withoutComments(text) {
  return text
    .split("\n")
    .map((line) => line.replace(/\s+#.*$/, ""))
    .filter((line) => !/^\s*#/.test(line))
    .join("\n");
}

function runFlowTargets(text, sourcePath, knownFiles) {
  return [...withoutComments(text).matchAll(RUN_FLOW_FILE)]
    .map((match) => resolve(dirname(sourcePath), match[1]))
    .filter((target) => knownFiles.has(target));
}

export function selectorsIn(text) {
  const selectors = [];
  const clean = withoutComments(text);
  const re = /^\s*id:\s*(?:"((?:\\.|[^"])*)"|'([^']*)'|([^#\n]*?))\s*$/gm;
  for (const match of clean.matchAll(re)) {
    const raw = (match[1] ?? match[2] ?? match[3] ?? "").trim();
    if (raw) selectors.push(raw);
  }
  return selectors;
}

export function flowTestIdReferencesIn(text) {
  const clean = withoutComments(text);
  const references = selectorsIn(clean);
  const re = /^\s*FIELD_ID:\s*(?:"((?:\\.|[^"])*)"|'([^']*)'|([^#\n]*?))\s*$/gm;
  for (const match of clean.matchAll(re)) {
    const raw = (match[1] ?? match[2] ?? match[3] ?? "").trim();
    if (raw) references.push(raw);
  }
  return references;
}

export function testIdsIn(text) {
  const ids = [];
  const re = /\btestID\s*=\s*(?:"([^"]*)"|'([^']*)'|\{\s*"([^"]*)"\s*\}|\{\s*'([^']*)'\s*\}|\{\s*`([^`]*)`\s*\})/g;
  for (const match of text.matchAll(re)) {
    const value = match[1] ?? match[2] ?? match[3] ?? match[4] ?? match[5];
    if (value === undefined) continue;
    const dynamic = value.indexOf("${");
    ids.push({
      value: dynamic < 0 ? value : value.slice(0, dynamic),
      prefix: dynamic >= 0,
    });
  }
  return ids.filter((id) => id.value.length > 0);
}

export function selectorMatchesId(selector, id) {
  const dynamic = selector.indexOf("${");
  const pattern = dynamic < 0 ? selector : selector.slice(0, dynamic);
  if (!pattern) return false;
  const hasRegex = /[.*+?^${}()|[\]\\]/.test(pattern);
  if (!hasRegex) {
    return id.prefix ? pattern.startsWith(id.value) || id.value.startsWith(pattern) : pattern === id.value;
  }
  let regex;
  try {
    regex = new RegExp(pattern);
  } catch {
    return false;
  }
  const candidates = id.prefix ? [id.value, `${id.value}x`, `${id.value}0`] : [id.value];
  return candidates.some((candidate) => regex.test(candidate)) ||
    (id.prefix && pattern.startsWith(id.value));
}

// Metro bundles these shared API clients into the native lesson flow. They
// expose no testIDs, so use the same two-platform smoke check as native logic.
const SHARED_LESSON_API_FILES = new Set([
  "apps/web/src/lib/api/lesson-shell.ts",
  "apps/web/src/lib/api/profile-visibility.ts",
]);

function eligibleMobilePath(file) {
  const normalized = file.replaceAll("\\", "/").replace(/^\.\//, "");
  if (!normalized.startsWith("apps/mobile/") && !SHARED_LESSON_API_FILES.has(normalized)) return false;
  if (normalized.includes("/__tests__/") || /\.test\.[^/]+$/.test(normalized) || normalized.endsWith(".md")) return false;
  return true;
}

/**
 * Maps eligible mobile PR changes to Maestro flows. Source selectors are
 * matched only against selectors declared by the flow itself; helper callers
 * are reported separately so the planner can apply its bounded smoke policy.
 */
export function impactedFlowsForChangedFiles(changedFiles = []) {
  const eligibleFiles = [...new Set(changedFiles.map((file) => file.trim()).filter(eligibleMobilePath))].sort();
  const flowChanges = new Map();
  const directTestIdMatches = new Map();
  const helpers = new Map();
  const unlocalizableFiles = [];
  if (eligibleFiles.length === 0) return { eligibleFiles, flowChanges, directTestIdMatches, helpers, unlocalizableFiles };

  const flowFiles = FLOW_DIRS.flatMap(yamlFilesUnder).sort();
  const helperFiles = yamlFilesUnder(HELPERS_DIR).sort();
  const allFiles = [...flowFiles, ...helperFiles];
  const knownFiles = new Set(allFiles);
  const texts = new Map(allFiles.map((path) => [path, readFileSync(path, "utf8")]));
  const graph = new Map(allFiles.map((path) => [path, runFlowTargets(texts.get(path), path, knownFiles)]));

  const addImpact = (impacts, name, reason) => {
    const reasons = impacts.get(name) ?? new Set();
    reasons.add(reason);
    impacts.set(name, reasons);
  };
  const addDirectTestIdMatch = (name, id, file) => {
    const matches = directTestIdMatches.get(name) ?? new Map();
    const key = `${id.prefix ? "prefix" : "exact"}\0${id.value}`;
    const match = matches.get(key) ?? { id, reasons: new Set() };
    match.reasons.add(`testID ${id.prefix ? `prefix ${id.value}` : id.value} in ${file}`);
    matches.set(key, match);
    directTestIdMatches.set(name, matches);
  };
  const reaches = (from, target, seen = new Set()) => {
    if (from === target) return true;
    if (seen.has(from)) return false;
    seen.add(from);
    return (graph.get(from) ?? []).some((next) => reaches(next, target, seen));
  };
  for (const file of eligibleFiles) {
    const absolute = resolve(REPO_ROOT, file);
    const mobileRelative = relative(MOBILE_ROOT, absolute).replaceAll("\\", "/");
    if (/^\.maestro\/(?:flows|acceptance)\//.test(mobileRelative) && /\.ya?ml$/i.test(file)) {
      if (flowFiles.includes(absolute)) {
        addImpact(flowChanges, basename(absolute).replace(/\.ya?ml$/i, ""), `changed flow: ${file}`);
      }
      else unlocalizableFiles.push(file);
      continue;
    }
    if (mobileRelative.startsWith(".maestro/helpers/") && /\.ya?ml$/i.test(file)) {
      const callers = flowFiles.filter((flow) => reaches(flow, absolute))
        .map((flow) => basename(flow).replace(/\.ya?ml$/i, ""))
        .sort();
      if (callers.length === 0) unlocalizableFiles.push(file);
      else helpers.set(file, callers);
      continue;
    }
    if (mobileRelative.startsWith("src/") || mobileRelative === "App.tsx") {
      let source;
      try {
        source = readFileSync(absolute, "utf8");
      } catch {
        unlocalizableFiles.push(file);
        continue;
      }
      const ids = testIdsIn(source);
      const matched = new Set();
      if (ids.length > 0) {
        for (const flow of flowFiles) {
          const name = basename(flow).replace(/\.ya?ml$/i, "");
          for (const selector of flowTestIdReferencesIn(texts.get(flow) ?? "")) {
            for (const id of ids) {
              if (selectorMatchesId(selector, id)) {
                matched.add(name);
                addDirectTestIdMatch(name, id, file);
              }
            }
          }
        }
      }
      if (ids.length === 0 || matched.size === 0) unlocalizableFiles.push(file);
      continue;
    }
    unlocalizableFiles.push(file);
  }

  return {
    eligibleFiles,
    flowChanges,
    directTestIdMatches,
    helpers,
    unlocalizableFiles: [...new Set(unlocalizableFiles)].sort(),
  };
}
