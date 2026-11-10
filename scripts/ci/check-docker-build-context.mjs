import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, posix, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const VALUE_FLAGS = new Set([
  "--chown",
  "--chmod",
  "--from",
  "--exclude",
  "--checksum",
]);
const URL_SOURCE = /^[a-z][a-z0-9+.-]*:\/\//i;
const GIT_URL_SOURCE = /^git@[^:]+:/i;

function readShellWord(value, start) {
  let index = start;
  let token = "";
  let quote = null;
  let escaped = false;

  while (index < value.length) {
    const character = value[index];

    if (escaped) {
      token += character;
      escaped = false;
      index += 1;
      continue;
    }

    if (character === "\\" && quote !== "'") {
      escaped = true;
      index += 1;
      continue;
    }

    if (quote) {
      if (character === quote) quote = null;
      else token += character;
      index += 1;
      continue;
    }

    if (character === "'" || character === '"') {
      quote = character;
      index += 1;
      continue;
    }

    if (/\s/.test(character)) break;
    token += character;
    index += 1;
  }

  return { token, end: index };
}

function shellWords(value) {
  const words = [];
  let index = 0;

  while (index < value.length) {
    while (/\s/.test(value[index] ?? "")) index += 1;
    if (index >= value.length) break;

    const { token, end } = readShellWord(value, index);
    if (!token) break;
    words.push(token);
    index = end;
  }

  return words;
}

function instructionRecords(dockerfileText) {
  const lines = String(dockerfileText).replace(/\r\n/g, "\n").split("\n");
  const records = [];

  for (let index = 0; index < lines.length;) {
    let instruction = lines[index++].trim();
    if (!instruction || instruction.startsWith("#")) continue;

    while (/\\\s*$/.test(instruction) && index < lines.length) {
      instruction = instruction.replace(/\\\s*$/, " ") + lines[index++].trim();
    }

    const match = instruction.match(/^([A-Za-z]+)(?:\s+([\s\S]*))?$/);
    if (!match) continue;

    const keyword = match[1].toUpperCase();
    const payload = match[2] ?? "";
    const heredocMarkers = [
      ...payload.matchAll(/<<-?['"]?([A-Za-z0-9_.-]+)['"]?/g),
    ].map((entry) => entry[1]);

    if (heredocMarkers.length) {
      for (const marker of heredocMarkers) {
        while (index < lines.length) {
          if (lines[index++].trim() === marker) break;
        }
      }
      continue;
    }

    records.push({ keyword, payload });
  }

  return records;
}

function parseFrom(payload) {
  const words = shellWords(payload);
  let imageIndex = 0;
  while (words[imageIndex]?.startsWith("--")) imageIndex += 1;

  const image = words[imageIndex];
  if (!image) return null;

  const asIndex = words.findIndex(
    (word, index) => index > imageIndex && word.toUpperCase() === "AS",
  );
  const alias = asIndex >= 0 ? words[asIndex + 1] : null;
  return { image, alias };
}

function parseLeadingFlags(payload) {
  let index = 0;
  let from = null;

  while (index < payload.length) {
    while (/\s/.test(payload[index] ?? "")) index += 1;
    if (!payload.startsWith("--", index)) break;

    const { token, end } = readShellWord(payload, index);
    if (!token.startsWith("--")) break;

    const equals = token.indexOf("=");
    const name = equals >= 0 ? token.slice(0, equals) : token;
    let value = equals >= 0 ? token.slice(equals + 1) : null;
    index = end;

    if (value === null && VALUE_FLAGS.has(name)) {
      while (/\s/.test(payload[index] ?? "")) index += 1;
      const next = readShellWord(payload, index);
      value = next.token;
      index = next.end;
    }

    if (name === "--from") from = value;
  }

  return { from, payload: payload.slice(index).trimStart() };
}

function parseCopyPayload(payload) {
  const { from, payload: sourcesText } = parseLeadingFlags(payload);
  if (sourcesText.includes("<<")) return null;

  let words;
  if (sourcesText.startsWith("[")) {
    try {
      words = JSON.parse(sourcesText);
    } catch {
      return null;
    }
    if (!Array.isArray(words) || words.some((word) => typeof word !== "string"))
      return null;
  } else {
    words = shellWords(sourcesText);
  }

  if (words.length < 2) return null;
  return { from, sources: words.slice(0, -1), destination: words.at(-1) };
}

function sourceIsSkipped(source) {
  return (
    !source ||
    source.startsWith("<<") ||
    source.includes("${") ||
    /[*?\[]/.test(source) ||
    URL_SOURCE.test(source) ||
    GIT_URL_SOURCE.test(source)
  );
}

function contextPath(source) {
  if (sourceIsSkipped(source)) return null;

  const normalized = posix
    .normalize(source.replaceAll("\\", "/").replace(/^\/+/, ""))
    .replace(/\/+$/, "");
  if (!normalized || normalized === ".") return ".";
  if (normalized === ".." || normalized.startsWith("../")) return null;
  return normalized.replace(/^(?:\.\/)+/, "");
}

function stagePathFromContext(source, stage) {
  if (!stage?.rootCopied || !stage.workdir || sourceIsSkipped(source))
    return null;

  const absoluteSource = source.startsWith("/")
    ? posix.normalize(source)
    : posix.resolve(stage.workdir, source);
  const relativeSource = posix.relative(stage.workdir, absoluteSource);
  if (
    relativeSource === ".." ||
    relativeSource.startsWith("../") ||
    posix.isAbsolute(relativeSource)
  )
    return null;
  return contextPath(relativeSource || ".");
}

function workdirPath(current, directory) {
  if (!directory || directory.includes("${") || /[*?\[]/.test(directory))
    return null;
  const normalized = directory.replaceAll("\\", "/");
  return posix.normalize(
    normalized.startsWith("/")
      ? normalized
      : posix.join(current ?? "/", normalized),
  );
}

function isDotPath(value) {
  return value === "." || value === "./";
}

export function contextSourcePaths(dockerfileText) {
  const paths = new Set();
  const stages = [];
  const stagesByName = new Map();
  let currentStage = null;

  for (const { keyword, payload } of instructionRecords(dockerfileText)) {
    if (keyword === "FROM") {
      const parsed = parseFrom(payload);
      if (!parsed) {
        currentStage = null;
        continue;
      }

      const parent = stagesByName.get(parsed.image.toLowerCase());
      currentStage = {
        workdir: parent?.workdir ?? "/",
        rootCopied: parent?.rootCopied ?? false,
        index: stages.length,
      };
      stages.push(currentStage);
      stagesByName.set(String(currentStage.index), currentStage);
      if (parsed.alias)
        stagesByName.set(parsed.alias.toLowerCase(), currentStage);
      continue;
    }

    if (keyword === "WORKDIR" && currentStage) {
      const [directory] = shellWords(payload);
      currentStage.workdir = workdirPath(currentStage.workdir, directory);
      continue;
    }

    if ((keyword !== "COPY" && keyword !== "ADD") || !currentStage) continue;

    const parsed = parseCopyPayload(payload);
    if (!parsed) continue;

    if (parsed.from) {
      const sourceStage = stagesByName.get(parsed.from.toLowerCase());
      for (const source of parsed.sources) {
        const mapped = stagePathFromContext(source, sourceStage);
        if (mapped) paths.add(mapped);
      }
      continue;
    }

    for (const source of parsed.sources) {
      const mapped = contextPath(source);
      if (mapped) paths.add(mapped);
    }

    if (
      keyword === "COPY" &&
      parsed.sources.some((source) => contextPath(source) === ".") &&
      isDotPath(parsed.destination)
    ) {
      currentStage.rootCopied = true;
    }
  }

  return [...paths];
}

function scalarValue(value) {
  const trimmed = value.trim().replace(/\s+#.*$/, "");
  const quoted = trimmed.match(/^(['"])(.*)\1$/);
  return quoted ? quoted[2] : trimmed;
}

function repositoryPath(value) {
  const candidate = scalarValue(value).replaceAll("\\", "/");
  if (!candidate || candidate.includes("${") || candidate.startsWith("$"))
    return null;

  const normalized = posix
    .normalize(candidate)
    .replace(/^(?:\.\/)+/, "")
    .replace(/^\/+/, "");
  if (normalized === ".." || normalized.startsWith("../")) return null;
  return normalized || ".";
}

function buildContextPath(value) {
  const candidate = scalarValue(value);
  if (
    /^\$\{\{\s*github\.workspace\s*\}\}\/?$/i.test(candidate) ||
    /^\$GITHUB_WORKSPACE\/?$/i.test(candidate)
  ) {
    return ".";
  }
  return repositoryPath(candidate) ?? `<dynamic:${candidate}>`;
}

function actionBuildContexts(workflowText) {
  const lines = workflowText.replace(/\r\n/g, "\n").split("\n");
  const builds = [];

  for (let index = 0; index < lines.length; index += 1) {
    const uses = lines[index].match(
      /^(\s*)uses:\s*docker\/build-push-action@/i,
    );
    if (!uses) continue;

    const usesIndent = uses[1].length;
    let context = null;
    let file = null;

    for (let next = index + 1; next < lines.length; next += 1) {
      const line = lines[next];
      const indent = line.match(/^\s*/)[0].length;
      if (indent < usesIndent && line.trimStart().startsWith("- ")) break;

      const contextMatch = line.match(/^\s*context:\s*(.*?)\s*$/);
      if (contextMatch) context = scalarValue(contextMatch[1]);
      const fileMatch = line.match(/^\s*file:\s*(.*?)\s*$/);
      if (fileMatch) file = scalarValue(fileMatch[1]);
    }

    if (context && file)
      builds.push({
        context: buildContextPath(context),
        file: repositoryPath(file),
      });
  }

  return builds;
}

function shellBuildContexts(workflowText) {
  const flattened = workflowText.replace(/\\[ \t]*\r?\n[ \t]*/g, " ");
  const builds = [];

  for (const line of flattened.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const start = trimmed.search(/\bdocker\s+build(?:x\s+build)?\b/);
    if (start < 0) continue;

    const command = trimmed.slice(start).split(/&&|\|\||;/, 1)[0];
    const words = shellWords(command);
    if (words[0] !== "docker") continue;

    let commandIndex = 1;
    if (words[commandIndex] === "buildx") commandIndex += 1;
    if (words[commandIndex] !== "build") continue;

    const args = words.slice(commandIndex + 1);
    let file = null;
    for (let index = 0; index < args.length; index += 1) {
      if (args[index] === "-f" || args[index] === "--file") {
        file = args[index + 1] ?? null;
        index += 1;
      } else if (args[index].startsWith("--file=")) {
        file = args[index].slice("--file=".length);
      }
    }

    const context = args.at(-1);
    if (!context || context.startsWith("-")) continue;
    const normalizedContext = buildContextPath(context);
    const dockerfile = file
      ? repositoryPath(file)
      : normalizedContext.startsWith("<dynamic:")
        ? null
        : posix.join(normalizedContext, "Dockerfile");
    if (dockerfile)
      builds.push({ context: normalizedContext, file: dockerfile });
  }

  return builds;
}

function discoverBuildContexts() {
  const contexts = new Map();
  const add = (file, context, source) => {
    if (!file) return;
    const entries = contexts.get(file) ?? new Map();
    const sources = new Set(entries.get(context) ?? []);
    sources.add(source);
    entries.set(context, [...sources]);
    contexts.set(file, entries);
  };

  const workflowsDirectory = join(ROOT, ".github/workflows");
  for (const name of readdirSync(workflowsDirectory).filter((entry) =>
    /\.ya?ml$/i.test(entry),
  )) {
    const workflowPath = join(workflowsDirectory, name);
    const workflowText = readFileSync(workflowPath, "utf8");
    for (const build of actionBuildContexts(workflowText)) {
      add(build.file, build.context, `.github/workflows/${name}`);
    }
    for (const build of shellBuildContexts(workflowText)) {
      add(build.file, build.context, `.github/workflows/${name}`);
    }
  }

  const componentManifest = JSON.parse(
    readFileSync(join(ROOT, "ci/components.json"), "utf8"),
  );
  const buildArtifacts = readFileSync(
    join(ROOT, ".github/workflows/build-artifacts.yml"),
    "utf8",
  );
  const componentBuild = actionBuildContexts(buildArtifacts).find(
    (build) => build.file === null,
  );
  if (componentBuild) {
    for (const component of componentManifest.components ?? []) {
      if (
        ["node-service", "python-service", "webapp", "ops-image"].includes(
          component.kind,
        ) &&
        component.dockerfile
      ) {
        add(
          repositoryPath(component.dockerfile),
          componentBuild.context,
          "build-artifacts.yml + ci/components.json",
        );
      }
    }
  }

  return contexts;
}

function trackedFiles() {
  // The tracked-file list is over Node's 1 MiB default maxBuffer, which
  // surfaces as `spawnSync git ENOBUFS`; size the buffer explicitly.
  return execFileSync("git", ["ls-files", "-z"], {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
  })
    .split("\0")
    .filter(Boolean);
}

function trackedPathExists(candidate, tracked) {
  if (candidate === ".") return tracked.size > 0;
  if (tracked.has(candidate)) return true;
  const prefix = `${candidate.replace(/\/+$/, "")}/`;
  for (const file of tracked) {
    if (file.startsWith(prefix)) return true;
  }
  return false;
}

function probeDockerfile(paths) {
  return [
    "FROM scratch",
    ...paths.map(
      (source) =>
        `COPY ${JSON.stringify([source, `/probe/${source === "." ? "." : source}`])}`,
    ),
    "",
  ].join("\n");
}

function buildKitProbe(paths) {
  const destination = mkdtempSync(join(tmpdir(), "aivo-docker-context-"));
  try {
    const result = spawnSync(
      "docker",
      [
        "buildx",
        "build",
        "--progress=plain",
        "--output",
        `type=local,dest=${destination}`,
        "-f",
        "-",
        ".",
      ],
      {
        cwd: ROOT,
        input: probeDockerfile(paths),
        encoding: "utf8",
        maxBuffer: 30 * 1024 * 1024,
      },
    );
    const output = `${result.stdout ?? ""}${result.stderr ?? ""}`;

    if (result.error || result.status !== 0) {
      const missing = new Set(
        [...output.matchAll(/["']([^"']+)["']\s*:\s*not found/gi)].map(
          (match) => match[1].replace(/^\/+/, ""),
        ),
      );
      if (missing.size) {
        console.error(
          `BuildKit context is missing tracked path(s): ${[...missing].join(", ")}`,
        );
      } else {
        console.error(
          `BuildKit context probe failed${result.status === null ? "" : ` (exit ${result.status})`}.`,
        );
      }
      if (result.error) console.error(result.error.message);
      if (output) console.error(output);
      return false;
    }

    console.log(
      `BuildKit context probe passed for ${paths.length} deduplicated tracked source path(s).`,
    );
    return true;
  } finally {
    rmSync(destination, { recursive: true, force: true });
  }
}

export function main(argv = process.argv.slice(2)) {
  try {
    const allTracked = trackedFiles();
    const tracked = new Set(allTracked);
    const explicit = argv.length > 0;
    const candidates = explicit
      ? argv.map(repositoryPath)
      : allTracked.filter((file) => file.includes("Dockerfile"));

    if (candidates.some((file) => !file || !tracked.has(file))) {
      console.error(
        "Every requested Dockerfile must be a tracked repository path.",
      );
      return 1;
    }

    const contexts = explicit ? new Map() : discoverBuildContexts();
    const included = [];

    console.log("Dockerfile build-context selection:");
    for (const file of candidates) {
      if (explicit) {
        included.push(file);
        console.log(
          `  INCLUDE ${file} — explicit path, repository-root context`,
        );
        continue;
      }

      const builds = contexts.get(file);
      if (builds?.has(".")) {
        included.push(file);
        console.log(
          `  INCLUDE ${file} — context . (${builds.get(".").join(", ")})`,
        );
      } else if (builds?.size) {
        console.log(
          `  EXCLUDE ${file} — non-root context(s): ${[...builds.keys()].join(", ")}`,
        );
      } else {
        console.log(
          `  EXCLUDE ${file} — no active workflow/component build context found`,
        );
      }
    }

    if (included.length === 0) {
      console.error("No repository-root Dockerfiles were selected.");
      return 1;
    }

    const sources = new Set();
    const skipped = new Set();
    for (const file of included) {
      const dockerfileText = readFileSync(join(ROOT, file), "utf8");
      for (const source of contextSourcePaths(dockerfileText)) {
        if (trackedPathExists(source, tracked)) sources.add(source);
        else skipped.add(source);
      }
    }

    const probePaths = [...sources].sort();
    console.log(
      `Probing ${probePaths.length} deduplicated tracked source path(s); skipped ${skipped.size} untracked/generated path(s).`,
    );
    if (probePaths.length === 0) {
      console.error("No tracked Dockerfile source paths were found.");
      return 1;
    }

    return buildKitProbe(probePaths) ? 0 : 1;
  } catch (error) {
    console.error(error instanceof Error ? error.stack : String(error));
    return 1;
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  process.exitCode = main();
}
