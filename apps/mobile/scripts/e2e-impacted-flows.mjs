import { readFileSync, readdirSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const MOBILE_ROOT = fileURLToPath(new URL("..", import.meta.url));
const REPO_ROOT = resolve(MOBILE_ROOT, "../..");
const FLOWS_DIR = join(MOBILE_ROOT, ".maestro", "flows");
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

function selectorsIn(text) {
  const selectors = [];
  const clean = withoutComments(text);
  const re = /^\s*id:\s*(?:"((?:\\.|[^"])*)"|'([^']*)'|([^#\n]*?))\s*$/gm;
  for (const match of clean.matchAll(re)) {
    const raw = (match[1] ?? match[2] ?? match[3] ?? "").trim();
    if (raw) selectors.push(raw);
  }
  return selectors;
}

function testIdsIn(text) {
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

function selectorMatchesId(selector, id) {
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

function eligibleMobilePath(file) {
  const normalized = file.replaceAll("\\", "/").replace(/^\.\//, "");
  if (!normalized.startsWith("apps/mobile/")) return false;
  if (normalized.includes("/__tests__/") || /\.test\.[^/]+$/.test(normalized) || normalized.endsWith(".md")) return false;
  return true;
}

/**
 * Maps eligible mobile PR changes to Maestro flows. Files that cannot be
 * localized are returned separately so the planner can select its safe
 * smoke + release-critical fallback.
 */
export function impactedFlowsForChangedFiles(changedFiles = []) {
  const eligibleFiles = [...new Set(changedFiles.map((file) => file.trim()).filter(eligibleMobilePath))].sort();
  const impacted = new Map();
  const unlocalizableFiles = [];
  if (eligibleFiles.length === 0) return { eligibleFiles, impacted, unlocalizableFiles };

  const flowFiles = yamlFilesUnder(FLOWS_DIR).sort();
  const helperFiles = yamlFilesUnder(HELPERS_DIR).sort();
  const allFiles = [...flowFiles, ...helperFiles];
  const knownFiles = new Set(allFiles);
  const texts = new Map(allFiles.map((path) => [path, readFileSync(path, "utf8")]));
  const graph = new Map(allFiles.map((path) => [path, runFlowTargets(texts.get(path), path, knownFiles)]));

  const addImpact = (path, reason) => {
    const name = basename(path).replace(/\.ya?ml$/i, "");
    const reasons = impacted.get(name) ?? new Set();
    reasons.add(reason);
    impacted.set(name, reasons);
  };
  const reaches = (from, target, seen = new Set()) => {
    if (from === target) return true;
    if (seen.has(from)) return false;
    seen.add(from);
    return (graph.get(from) ?? []).some((next) => reaches(next, target, seen));
  };
  const selectorsForFlow = (flowPath) => {
    const visited = new Set();
    const selectors = [];
    const visit = (path) => {
      if (visited.has(path)) return;
      visited.add(path);
      selectors.push(...selectorsIn(texts.get(path) ?? ""));
      for (const target of graph.get(path) ?? []) visit(target);
    };
    visit(flowPath);
    return selectors;
  };

  for (const file of eligibleFiles) {
    const absolute = resolve(REPO_ROOT, file);
    const mobileRelative = relative(MOBILE_ROOT, absolute).replaceAll("\\", "/");
    if (mobileRelative.startsWith(".maestro/flows/") && /\.ya?ml$/i.test(file)) {
      if (flowFiles.includes(absolute)) addImpact(absolute, `changed flow: ${file}`);
      else unlocalizableFiles.push(file);
      continue;
    }
    if (mobileRelative.startsWith(".maestro/helpers/") && /\.ya?ml$/i.test(file)) {
      const callers = flowFiles.filter((flow) => reaches(flow, absolute));
      if (callers.length === 0) unlocalizableFiles.push(file);
      else for (const flow of callers) addImpact(flow, `changed helper: ${file}`);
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
          for (const selector of selectorsForFlow(flow)) {
            const id = ids.find((candidate) => selectorMatchesId(selector, candidate));
            if (id) {
              matched.add(flow);
              addImpact(flow, `testID ${id.prefix ? `prefix ${id.value}` : id.value} in ${file}`);
            }
          }
        }
      }
      if (ids.length === 0 || matched.size === 0) unlocalizableFiles.push(file);
      continue;
    }
    unlocalizableFiles.push(file);
  }

  return { eligibleFiles, impacted, unlocalizableFiles: [...new Set(unlocalizableFiles)].sort() };
}
