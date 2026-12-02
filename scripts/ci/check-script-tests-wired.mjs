#!/usr/bin/env node
// =============================================================================
// check-script-tests-wired.mjs
// -----------------------------------------------------------------------------
// A script test that no workflow runs goes stale without anyone seeing it:
// five files under scripts/ci/__tests__ and scripts/__tests__ were found red
// on main while the staging journey-evidence lane was being fixed, and none of
// them was run by any job. This check lists every *.test.mjs under those two
// folders (and every Python unittest file there, test_*.py or *_test.py),
// resolves which ones a workflow under .github/workflows actually runs, and
// fails with the list of files that no job runs.
//
// "Actually runs" is resolved the way the runner would, not by searching the
// workflow text for the path:
//
//   - only `run:` steps of jobs that can run are read: a reusable workflow
//     counts when a triggered workflow calls it (jobs.<id>.uses), and a job
//     or step whose `if` is the literal false never counts. Local composite
//     actions (uses: ./.github/actions/<x>) are read through to their steps;
//   - the step's shell text is tokenised (comments, quotes, heredocs, line
//     continuations, `&&`, `;`, pipes, subshells), so a path in a comment, an
//     `echo` or a heredoc is not a run;
//   - a test command is `node … --test …` (or `tsx --test`), also behind
//     `env`, `time`, `timeout`, `npx`, `pnpm exec` and similar wrappers. Its
//     arguments are resolved against the working directory in force
//     (`working-directory`, `defaults.run`, `cd`, `pushd`, subshell scope);
//   - globs are expanded as the shell does (unquoted, `**` is `*`) and then as
//     Node 22 does (every argument is a glob, `**` crosses directories);
//   - `pnpm <script>`, `pnpm run`, `npm run`, `npm test` and `yarn <script>`
//     are followed into the package.json of the working directory, to any
//     depth, and `bash <file>.sh` into that file;
//   - simple variables and arrays set in the same script (`tests=(…)`,
//     `for f in …`) and literal `env:` values are substituted;
//   - `node --test` with no file argument is Node's own discovery from the
//     working directory, which takes every *.test.mjs below it;
//   - a DIRECTORY argument runs nothing on Node 22 (`node --test dir` loads
//     the directory as a module and fails with "Cannot find module"; only
//     Node 20 and older searched it). It is reported and credits no file;
//   - a Python test is run by `python3 -m unittest <file.py>…`, or by
//     `python3 <file.py>` when the file calls unittest.main() itself.
//     unittest discovery, dotted module names and pytest are not resolved:
//     they are reported and credit no file.
//
// Anything the check cannot resolve (an argument built from a runtime value,
// a `pnpm --filter` script, files piped to `xargs`, a `node some-runner.mjs`
// that spawns tests itself)
// credits nothing: the test is then reported as unwired, which is visible,
// instead of being assumed to run, which is how tests went stale.
//
// There is no allowlist. A test that truly cannot run in CI (it needs a tool
// or a database no job provides) is recorded in
// scripts/ci/script-tests-not-in-ci.json with the reason, and every run of
// this check prints each such entry and its reason. An entry with no reason,
// for a file that does not exist, or for a file a job does run, fails.
//
// Node builtins + python3/PyYAML for parsing (the repo's existing workflow
// test convention, cf. check-reusable-workflow-permissions.mjs).
//
// Usage:
//   node scripts/ci/check-script-tests-wired.mjs            # check (exit 1 on an unwired test)
//   node scripts/ci/check-script-tests-wired.mjs --list     # every test and the jobs that run it
//   node scripts/ci/check-script-tests-wired.mjs --json     # the same, machine readable
//   node scripts/ci/check-script-tests-wired.mjs --root <dir> [--registry <file>]
//
// Self-test: scripts/ci/__tests__/check-script-tests-wired.test.mjs
// =============================================================================

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const REPO_ROOT = path.resolve(path.dirname(__filename), "..", "..");
const PYTHON = process.platform === "win32" ? "python" : "python3";

/** The folders whose test files must each be run by a job. */
export const TEST_DIRS = ["scripts/ci/__tests__", "scripts/__tests__"];
/** A Node test file: `node --test` runs it. */
export const isNodeTest = (file) => file.endsWith(".test.mjs");
/** A Python unittest file (the names unittest and pytest collect): `python3 -m unittest` runs it. */
export const isPythonTest = (file) => /^(test_.+|.+_test)\.py$/.test(path.posix.basename(file));
export const WORKFLOWS_DIR = ".github/workflows";
export const REGISTRY_FILE = "scripts/ci/script-tests-not-in-ci.json";
/** A reason shorter than this says nothing a reviewer could check. */
export const MIN_REASON_LENGTH = 20;

// A path that stands for the repository root inside a script
// ($GITHUB_WORKSPACE, ${{ github.workspace }}). No real path starts with it.
const ROOT_SENTINEL = "/\u0000repo";
const MAX_DEPTH = 12;

// ---------------------------------------------------------------------------
// Paths and globs
// ---------------------------------------------------------------------------

const GLOB_CHARS = /[*?[\]{}\\]/g;
const escapeGlob = (text) => text.replace(GLOB_CHARS, "\\$&");

/** True when `pattern` holds a glob character that is not backslash-escaped. */
export function hasMagic(pattern) {
  for (let i = 0; i < pattern.length; i += 1) {
    const c = pattern[i];
    if (c === "\\") i += 1;
    else if (c === "*" || c === "?" || c === "[") return true;
    else if (c === "{" && braceGroup(pattern, i)) return true;
  }
  return false;
}

/** The comma-separated alternatives of the brace group opening at `start`, or null. */
function braceGroup(pattern, start) {
  const parts = [];
  let depth = 0;
  let from = start + 1;
  for (let i = start; i < pattern.length; i += 1) {
    const c = pattern[i];
    if (c === "\\") i += 1;
    else if (c === "{") depth += 1;
    else if (c === "}") {
      depth -= 1;
      if (depth === 0) {
        if (parts.length === 0) return null; // `{x}` is literal
        parts.push(pattern.slice(from, i));
        return { parts, end: i };
      }
    } else if (c === "," && depth === 1) {
      parts.push(pattern.slice(from, i));
      from = i + 1;
    }
  }
  return null;
}

/** `a/{b,c}/d` → [`a/b/d`, `a/c/d`]; nested groups expand too. */
export function expandBraces(pattern) {
  for (let i = 0; i < pattern.length; i += 1) {
    const c = pattern[i];
    if (c === "\\") {
      i += 1;
      continue;
    }
    if (c !== "{") continue;
    const group = braceGroup(pattern, i);
    if (!group) continue;
    const head = pattern.slice(0, i);
    const tail = pattern.slice(group.end + 1);
    return group.parts.flatMap((part) => expandBraces(`${head}${part}${tail}`));
  }
  return [pattern];
}

/** One path segment of a glob as an anchored RegExp (`*`, `?`, `[…]`, `\x`). */
function segmentRegExp(segment) {
  let re = "";
  for (let i = 0; i < segment.length; i += 1) {
    const c = segment[i];
    if (c === "\\" && i + 1 < segment.length) {
      i += 1;
      re += segment[i].replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    } else if (c === "*") {
      while (segment[i + 1] === "*") i += 1;
      re += "[^/]*";
    } else if (c === "?") re += "[^/]";
    else if (c === "[") {
      const close = segment.indexOf("]", i + 2);
      if (close < 0) re += "\\[";
      else {
        let body = segment.slice(i + 1, close);
        const negate = body[0] === "!" || body[0] === "^";
        if (negate) body = body.slice(1);
        re += `[${negate ? "^" : ""}${body.replace(/[\\\]^]/g, "\\$&")}]`;
        i = close;
      }
    } else re += c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${re}$`);
}

const unescapeGlob = (segment) => segment.replace(/\\(.)/g, "$1");

function statKind(abs) {
  try {
    const st = fs.statSync(abs);
    return st.isDirectory() ? "dir" : "file";
  } catch {
    return null;
  }
}

function listDir(abs) {
  try {
    return fs.readdirSync(abs, { withFileTypes: true });
  } catch {
    return [];
  }
}

/**
 * Entries of the repository that `pattern` (repo-relative, POSIX, already
 * joined with the working directory) matches: [{ path, kind }].
 * `globstar` false is the shell without `shopt -s globstar` (`**` is `*`);
 * true is Node's test runner. A pattern with no glob character matches the
 * entry of that name when it exists.
 */
export function expandGlob(root, pattern, { globstar }) {
  const found = new Map();
  for (const alternative of expandBraces(pattern)) {
    const segments = alternative.split("/").filter((s) => s !== "");
    const walk = (dirRel, index) => {
      if (index === segments.length) {
        const kind = statKind(path.join(root, dirRel));
        if (kind) found.set(dirRel, kind);
        return;
      }
      const segment = segments[index];
      const dirAbs = path.join(root, dirRel);
      if (segment === "**" && globstar) {
        walk(dirRel, index + 1);
        for (const entry of listDir(dirAbs)) {
          if (!entry.isDirectory() || entry.name.startsWith(".") || entry.name === "node_modules") continue;
          walk(path.posix.join(dirRel, entry.name), index);
        }
        return;
      }
      if (!hasMagic(segment)) {
        const next = path.posix.join(dirRel, unescapeGlob(segment));
        if (statKind(path.join(root, next))) walk(next, index + 1);
        return;
      }
      const re = segmentRegExp(segment);
      const dotAllowed = unescapeGlob(segment).startsWith(".");
      for (const entry of listDir(dirAbs)) {
        if (entry.name.startsWith(".") && !dotAllowed) continue;
        if (re.test(entry.name)) walk(path.posix.join(dirRel, entry.name), index + 1);
      }
    };
    walk("", 0);
  }
  return [...found].map(([p, kind]) => ({ path: p, kind })).sort((a, b) => a.path.localeCompare(b.path));
}

/**
 * `target` (a path or glob as written) against `cwd` (repo-relative; "" is
 * the root; null is unknown) → repo-relative POSIX, or null when it cannot be
 * placed inside the repository.
 */
export function resolveInRepo(cwd, target) {
  let rest;
  let base;
  if (target === ROOT_SENTINEL || target.startsWith(`${ROOT_SENTINEL}/`)) {
    base = [];
    rest = target.slice(ROOT_SENTINEL.length);
  } else if (target.startsWith("/")) {
    return null; // an absolute path outside the checkout
  } else {
    if (cwd === null) return null;
    base = cwd === "" ? [] : cwd.split("/");
    rest = target;
  }
  const out = [...base];
  for (const segment of rest.split("/")) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") {
      if (out.length === 0) return null; // climbs out of the checkout
      out.pop();
    } else out.push(segment);
  }
  return out.join("/");
}

// ---------------------------------------------------------------------------
// Shell text → tokens
// ---------------------------------------------------------------------------

/** Index just past the `close` that balances the bracket already opened before `start`. */
function matchClose(src, start, open, close) {
  let depth = 1;
  let i = start;
  while (i < src.length) {
    const c = src[i];
    if (c === "\\") i += 2;
    else if (c === "'") {
      const end = src.indexOf("'", i + 1);
      i = end < 0 ? src.length : end + 1;
    } else if (c === '"') {
      i += 1;
      while (i < src.length && src[i] !== '"') i += src[i] === "\\" ? 2 : 1;
      i += 1;
    } else if (c === open) {
      depth += 1;
      i += 1;
    } else if (c === close) {
      depth -= 1;
      i += 1;
      if (depth === 0) return i;
    } else i += 1;
  }
  return src.length;
}

/**
 * Tokens of a shell script: words (as parts, so quoting and expansions
 * survive), control operators, redirections and array assignments. Comments
 * and heredoc bodies produce nothing.
 */
export function tokenize(src) {
  const tokens = [];
  const heredocs = [];
  let word = null;
  let i = 0;

  const part = (p) => {
    word ??= [];
    const last = word.at(-1);
    if (p.k === "lit" && last?.k === "lit" && last.q === p.q) last.text += p.text;
    else word.push(p);
  };
  const flush = () => {
    if (word) tokens.push({ t: "word", parts: word });
    word = null;
  };
  const dollar = (quoted) => {
    const next = src[i + 1];
    if (next === "(") {
      if (src[i + 2] === "(") {
        i = matchClose(src, i + 2, "(", ")");
        part({ k: "unknown" });
        return;
      }
      const end = matchClose(src, i + 2, "(", ")");
      part({ k: "cmdsub", src: src.slice(i + 2, end - 1) });
      i = end;
      return;
    }
    if (next === "{") {
      const end = matchClose(src, i + 2, "{", "}");
      const inner = src.slice(i + 2, end - 1);
      const scalar = /^[A-Za-z_]\w*$/.exec(inner);
      const array = /^([A-Za-z_]\w*)\[[@*]\]$/.exec(inner);
      if (scalar) part({ k: "var", name: inner, array: false, q: quoted });
      else if (array) part({ k: "var", name: array[1], array: true, q: quoted });
      else part({ k: "unknown" });
      i = end;
      return;
    }
    const name = /^[A-Za-z_]\w*/.exec(src.slice(i + 1));
    if (name) {
      part({ k: "var", name: name[0], array: false, q: quoted });
      i += 1 + name[0].length;
      return;
    }
    if (next !== undefined && /[0-9@*#?$!-]/.test(next)) {
      part({ k: "unknown" });
      i += 2;
      return;
    }
    part({ k: "lit", text: "$", q: quoted });
    i += 1;
  };
  const backtick = () => {
    let end = i + 1;
    while (end < src.length && src[end] !== "`") end += src[end] === "\\" ? 2 : 1;
    part({ k: "cmdsub", src: src.slice(i + 1, end) });
    i = end + 1;
  };

  while (i < src.length) {
    const c = src[i];
    if (c === "\\") {
      if (src[i + 1] === "\n") i += 2;
      else {
        part({ k: "lit", text: src[i + 1] ?? "", q: true });
        i += 2;
      }
    } else if (c === "'") {
      const end = src.indexOf("'", i + 1);
      const stop = end < 0 ? src.length : end;
      part({ k: "lit", text: src.slice(i + 1, stop), q: true });
      i = stop + 1;
    } else if (c === '"') {
      i += 1;
      part({ k: "lit", text: "", q: true });
      while (i < src.length && src[i] !== '"') {
        const d = src[i];
        if (d === "\\" && /[$`"\\\n]/.test(src[i + 1] ?? "")) {
          if (src[i + 1] !== "\n") part({ k: "lit", text: src[i + 1], q: true });
          i += 2;
        } else if (d === "$") dollar(true);
        else if (d === "`") backtick();
        else {
          part({ k: "lit", text: d, q: true });
          i += 1;
        }
      }
      i += 1;
    } else if (c === "$") dollar(false);
    else if (c === "`") backtick();
    else if (c === "#" && !word) {
      while (i < src.length && src[i] !== "\n") i += 1;
    } else if (c === "\n") {
      flush();
      tokens.push({ t: "op", v: "\n" });
      i += 1;
      while (heredocs.length) {
        const { delimiter, stripTabs } = heredocs.shift();
        while (i < src.length) {
          const eol = src.indexOf("\n", i);
          const line = src.slice(i, eol < 0 ? src.length : eol);
          i = eol < 0 ? src.length : eol + 1;
          if ((stripTabs ? line.replace(/^\t+/, "") : line) === delimiter) break;
        }
      }
    } else if (c === " " || c === "\t" || c === "\r") {
      flush();
      i += 1;
    } else if (c === "&") {
      flush();
      if (src[i + 1] === "&") {
        tokens.push({ t: "op", v: "&&" });
        i += 2;
      } else if (src[i + 1] === ">") {
        tokens.push({ t: "redir" });
        i += src[i + 2] === ">" ? 3 : 2;
      } else {
        tokens.push({ t: "op", v: "&" });
        i += 1;
      }
    } else if (c === "|") {
      flush();
      const two = src[i + 1] === "|";
      tokens.push({ t: "op", v: two ? "||" : "|" });
      i += two || src[i + 1] === "&" ? 2 : 1;
    } else if (c === ";") {
      flush();
      tokens.push({ t: "op", v: ";" });
      i += src[i + 1] === ";" ? 2 : 1;
    } else if (c === "(") {
      const assign = word?.length === 1 && word[0].k === "lit" && !word[0].q ? /^([A-Za-z_]\w*)(\+?)=$/.exec(word[0].text) : null;
      if (assign) {
        const end = matchClose(src, i + 1, "(", ")");
        const words = tokenize(src.slice(i + 1, end - 1)).filter((t) => t.t === "word");
        tokens.push({ t: "array", name: assign[1], append: assign[2] === "+", words });
        word = null;
        i = end;
      } else {
        flush();
        tokens.push({ t: "op", v: "(" });
        i += 1;
      }
    } else if (c === ")") {
      flush();
      tokens.push({ t: "op", v: ")" });
      i += 1;
    } else if (c === "<" || c === ">") {
      // A word of digits right before a redirection is its file descriptor.
      if (word?.length === 1 && word[0].k === "lit" && !word[0].q && /^\d+$/.test(word[0].text)) word = null;
      flush();
      if (src[i + 1] === "(") {
        // <(cmd) / >(cmd): the command inside runs.
        const end = matchClose(src, i + 2, "(", ")");
        tokens.push({ t: "word", parts: [{ k: "cmdsub", src: src.slice(i + 2, end - 1) }] });
        i = end;
      } else if (c === "<" && src[i + 1] === "<" && src[i + 2] !== "<") {
        i += 2;
        const stripTabs = src[i] === "-";
        if (stripTabs) i += 1;
        while (src[i] === " " || src[i] === "\t") i += 1;
        let delimiter = "";
        while (i < src.length && !/[\s;&|<>()]/.test(src[i])) {
          if (src[i] === "'" || src[i] === '"') {
            const end = src.indexOf(src[i], i + 1);
            delimiter += src.slice(i + 1, end < 0 ? src.length : end);
            i = end < 0 ? src.length : end + 1;
          } else {
            if (src[i] === "\\") i += 1;
            delimiter += src[i] ?? "";
            i += 1;
          }
        }
        heredocs.push({ delimiter, stripTabs });
      } else {
        while (src[i] === "<" || src[i] === ">" || src[i] === "&" || src[i] === "|") i += 1;
        tokens.push({ t: "redir" });
      }
    } else {
      part({ k: "lit", text: c, q: false });
      i += 1;
    }
  }
  flush();
  return tokens;
}

// ---------------------------------------------------------------------------
// Tokens → the test files a script runs
// ---------------------------------------------------------------------------

const KEYWORDS = new Set(["if", "then", "else", "elif", "fi", "do", "done", "while", "until", "!", "{", "}", "esac"]);
// Options that take their value as the NEXT argument (so it is not a test file).
/** `python -m unittest` options that take a value. */
const UNITTEST_VALUE_OPTIONS = new Set(["-k", "--durations", "-s", "--start-directory", "-p", "--pattern", "-t", "--top-level-directory"]);
const NODE_VALUE_OPTIONS = new Set([
  "-r", "--require", "--import", "--loader", "--experimental-loader", "-C", "--conditions", "--env-file",
  "--test-reporter", "--test-reporter-destination", "--test-name-pattern", "--test-skip-pattern",
  "--test-concurrency", "--test-timeout", "--test-shard", "--test-coverage-include", "--test-coverage-exclude",
  "--input-type", "--title", "--watch-path", "-e", "--eval", "-p", "--print",
]);
// `pnpm <word>` is one of pnpm's own commands, not a package.json script.
const PNPM_COMMANDS = new Set([
  "add", "audit", "bin", "config", "create", "dedupe", "deploy", "dlx", "doctor", "env", "exec", "fetch", "import",
  "info", "init", "install", "i", "install-test", "it", "licenses", "link", "list", "ls", "outdated", "pack",
  "patch", "patch-commit", "prune", "publish", "rebuild", "remove", "rm", "root", "run", "run-script", "setup",
  "store", "unlink", "update", "up", "why", "view", "version", "approve-builds", "self-update",
]);
const PNPM_VALUE_FLAGS = new Set(["--filter", "-F", "-C", "--dir", "--workspace-concurrency", "--reporter", "--loglevel", "--config"]);

class Analysis {
  constructor({ root, targets }) {
    this.root = root;
    this.targets = targets;
    /** file → [{ origin, via, live, dead }] */
    this.runs = new Map();
    this.notes = new Map();
    this.packageCache = new Map();
  }

  note(origin, text) {
    const key = `${origin.label}\u0000${text}`;
    if (!this.notes.has(key)) this.notes.set(key, { where: origin.label, text });
  }

  credit(file, env) {
    if (!this.targets.has(file)) return;
    const list = this.runs.get(file) ?? [];
    const via = env.via.join(" → ");
    if (!list.some((r) => r.origin === env.origin && r.via === via)) list.push({ origin: env.origin, via });
    this.runs.set(file, list);
  }

  packageJson(dirRel) {
    if (!this.packageCache.has(dirRel)) {
      let parsed = null;
      try {
        parsed = JSON.parse(fs.readFileSync(path.join(this.root, dirRel, "package.json"), "utf8"));
      } catch {
        parsed = null;
      }
      this.packageCache.set(dirRel, parsed);
    }
    return this.packageCache.get(dirRel);
  }

  /** Read `text` as shell run from env.cwd and credit every test file it runs. */
  script(text, env) {
    if (env.depth > MAX_DEPTH) return;
    this.tokens(tokenize(text), env);
  }

  tokens(tokens, env) {
    const scopes = [];
    let command = [];
    const end = () => {
      if (command.length) this.command(command, env);
      command = [];
    };
    for (const token of tokens) {
      if (token.t !== "op") {
        command.push(token);
        continue;
      }
      end();
      if (token.v === "(") scopes.push({ cwd: env.cwd, vars: new Map(env.vars), dirs: [...env.dirs], loops: new Set(env.loops) });
      else if (token.v === ")" && scopes.length) Object.assign(env, scopes.pop());
    }
    end();
  }

  /**
   * A word → the fields it expands to. Each field is { value, pattern } where
   * `pattern` is the value with quoted glob characters escaped (so only
   * unquoted ones are expanded by the shell), or { unknown: true }.
   */
  fields(parts, env) {
    // A `for` variable takes each of its values in turn: the word is expanded
    // once per value, and every expansion counts.
    const looped = parts.findIndex((p) => p.k === "var" && env.loops.has(p.name) && Array.isArray(env.vars.get(p.name)));
    if (looped >= 0) {
      const p = parts[looped];
      return env.vars.get(p.name).flatMap((value) => this.fields([...parts.slice(0, looped), { k: "lit", text: value, q: p.q }, ...parts.slice(looped + 1)], env));
    }
    const out = [];
    let cur = null;
    const open = () => (cur ??= { value: "", pattern: "", unknown: false });
    const close = () => {
      if (cur) out.push(cur);
      cur = null;
    };
    for (const p of parts) {
      if (p.k === "lit") {
        open().value += p.text;
        cur.pattern += p.q ? escapeGlob(p.text) : p.text;
      } else if (p.k === "var") {
        const values = env.vars.get(p.name);
        if (values === undefined || values === null) open().unknown = true;
        else if (p.q) {
          const elements = p.array ? values : [values.join(" ")];
          elements.forEach((element, index) => {
            if (index > 0) close();
            open().value += element;
            cur.pattern += escapeGlob(element);
          });
        } else {
          const pieces = (p.array ? values : [values.join(" ")]).flatMap((v) => v.split(/\s+/).filter(Boolean));
          pieces.forEach((piece, index) => {
            if (index > 0) close();
            open().value += piece;
            cur.pattern += piece;
          });
        }
      } else {
        if (p.k === "cmdsub") this.script(p.src, { ...env, vars: new Map(env.vars), dirs: [...env.dirs], loops: new Set(env.loops), depth: env.depth + 1 });
        open().unknown = true;
      }
    }
    close();
    return out;
  }

  /** What the shell passes for one field: its glob matches (relative to cwd), or the field itself. */
  shellExpand(field, env) {
    if (field.unknown || !hasMagic(field.pattern)) return [field.value];
    const resolved = resolveInRepo(env.cwd, field.pattern);
    if (resolved === null) return [field.value];
    const matches = expandGlob(this.root, resolved, { globstar: false });
    if (matches.length === 0) return [field.value];
    return matches.map((m) => (field.pattern.startsWith(ROOT_SENTINEL) ? `${ROOT_SENTINEL}/${m.path}` : path.posix.relative(env.cwd, m.path) || "."));
  }

  command(tokens, env) {
    let rest = [...tokens];
    // Redirections and their targets are not arguments.
    for (let i = 0; i < rest.length; i += 1) {
      if (rest[i].t === "redir") rest.splice(i--, 2);
    }
    const first = () => (rest[0]?.t === "word" && rest[0].parts.length === 1 && rest[0].parts[0].k === "lit" && !rest[0].parts[0].q ? rest[0].parts[0].text : null);
    while (KEYWORDS.has(first())) rest.shift();
    if (rest.length === 0) return;

    if (first() === "for") {
      const name = rest[1]?.t === "word" && rest[1].parts[0]?.k === "lit" ? rest[1].parts[0].text : null;
      if (name && /^[A-Za-z_]\w*$/.test(name) && rest[2]?.parts?.[0]?.text === "in") {
        const fields = rest.slice(3).flatMap((t) => (t.t === "word" ? this.fields(t.parts, env) : []));
        env.vars.set(name, fields.some((f) => f.unknown) ? null : fields.flatMap((f) => this.shellExpand(f, env)));
        env.loops.add(name);
      }
      return;
    }

    // Leading assignments: alone they set variables; before a command they
    // are that command's environment and change nothing here.
    const assignments = [];
    while (rest.length) {
      const token = rest[0];
      if (token.t === "array") assignments.push(rest.shift());
      else if (token.t === "word" && token.parts[0]?.k === "lit" && !token.parts[0].q && /^[A-Za-z_]\w*\+?=/.test(token.parts[0].text)) assignments.push(rest.shift());
      else break;
    }
    if (rest.length === 0) {
      for (const token of assignments) this.assign(token, env);
      return;
    }

    const fields = rest.flatMap((t) => (t.t === "word" ? this.fields(t.parts, env) : []));
    if (fields.length) this.run(fields, env);
  }

  assign(token, env) {
    env.loops.delete(token.t === "array" ? token.name : /^([A-Za-z_]\w*)/.exec(token.parts[0].text)[1]);
    if (token.t === "array") {
      const fields = token.words.flatMap((w) => this.fields(w.parts, env));
      const values = fields.some((f) => f.unknown) ? null : fields.flatMap((f) => this.shellExpand(f, env));
      const before = token.append ? env.vars.get(token.name) : [];
      env.vars.set(token.name, values === null || before === null || before === undefined ? null : [...before, ...values]);
      return;
    }
    const [head, ...tail] = token.parts;
    const match = /^([A-Za-z_]\w*)(\+?)=(.*)$/s.exec(head.text);
    const fields = this.fields([{ ...head, text: match[3] }, ...tail], env);
    env.vars.set(match[1], fields.some((f) => f.unknown) ? null : [fields.map((f) => f.value).join(" ")]);
  }

  /** One simple command, as fields. Unwraps wrappers until it names something that runs tests. */
  run(fields, env) {
    const name = fields[0].unknown ? null : fields[0].value;
    if (name === null) return;
    const args = fields.slice(1);
    const base = path.posix.basename(name);
    const literal = (f) => (f && !f.unknown ? f.value : null);
    const skipFlags = (list, valueFlags = new Set()) => {
      let i = 0;
      while (i < list.length && literal(list[i])?.startsWith("-")) i += valueFlags.has(literal(list[i])) ? 2 : 1;
      return list.slice(i);
    };

    if (base === "cd" || base === "pushd") {
      const target = literal(skipFlags(args)[0]);
      if (base === "pushd") env.dirs.push(env.cwd);
      env.cwd = target === null ? null : resolveInRepo(env.cwd, target);
      if (env.cwd !== null && statKind(path.join(this.root, env.cwd)) !== "dir") env.cwd = null;
      return;
    }
    if (base === "popd") {
      env.cwd = env.dirs.length ? env.dirs.pop() : null;
      return;
    }
    if (base === "env") {
      let list = skipFlags(args, new Set(["-u", "--unset", "-C", "--chdir"]));
      while (literal(list[0]) !== null && /^[A-Za-z_]\w*=/.test(literal(list[0]))) list = list.slice(1);
      if (list.length) this.run(list, env);
      return;
    }
    if (base === "time" || base === "command" || base === "exec" || base === "nohup" || base === "stdbuf" || base === "xvfb-run" || base === "sudo" || base === "nice") {
      const list = skipFlags(args, new Set(["-o", "--output", "-f", "--format", "-n", "-u", "-a"]));
      if (list.length) this.run(list, env);
      return;
    }
    if (base === "timeout") {
      const list = skipFlags(args, new Set(["-k", "--kill-after", "-s", "--signal"])).slice(1);
      if (list.length) this.run(list, env);
      return;
    }
    if (base === "npx" || base === "bunx") {
      const list = skipFlags(args, new Set(["-p", "--package", "-c", "--call"]));
      if (list.length) this.run(list, env);
      return;
    }
    if (base === "xargs" || base === "parallel") {
      // The file arguments arrive on standard input at run time.
      const list = skipFlags(args, new Set(["-n", "-P", "-I", "-L", "-d", "-a", "-s", "-E", "-j"]));
      const inner = literal(list[0]);
      if (inner !== null && /^(node|tsx)$/.test(path.posix.basename(inner)) && list.some((f) => literal(f) === "--test")) {
        this.note(env.origin, `\`${base} … ${path.posix.basename(inner)} --test\` takes its files from standard input at run time and credits no file`);
      }
      return;
    }
    if (base === "node" || base === "tsx") return this.node(args, env);
    if (/^python(\d+(\.\d+)?)?$/.test(base)) return this.python(args, env);
    if (base === "pytest" || base === "py.test") return this.pytest(args, env);
    if (base === "pnpm" || base === "npm" || base === "yarn" || base === "bun") return this.packageManager(base, args, env);
    if (base === "bash" || base === "sh") {
      const file = literal(skipFlags(args, new Set(["-c", "-o"]))[0]);
      const inline = args.findIndex((a) => literal(a) === "-c");
      if (inline >= 0) {
        const text = literal(args[inline + 1]);
        if (text !== null) this.script(text, { ...env, vars: new Map(env.vars), dirs: [...env.dirs], loops: new Set(env.loops), depth: env.depth + 1 });
      } else if (file !== null) this.shellFile(file, env);
      return;
    }
    if (/\.sh$/.test(name)) this.shellFile(name, env);
  }

  shellFile(file, env) {
    const resolved = resolveInRepo(env.cwd, file);
    if (resolved === null || statKind(path.join(this.root, resolved)) !== "file") return;
    const key = `sh:${resolved}`;
    if (env.stack.includes(key)) return;
    const text = fs.readFileSync(path.join(this.root, resolved), "utf8");
    this.script(text, { ...env, vars: new Map(), dirs: [], loops: new Set(), via: [...env.via, resolved], stack: [...env.stack, key], depth: env.depth + 1 });
  }

  /** `node [options] --test [options] [files…]`: credit what Node 22's runner would execute. */
  node(args, env) {
    const positionals = [];
    let testMode = false;
    for (let i = 0; i < args.length; i += 1) {
      const arg = args[i];
      // An option stays an option when its value is unknown (--flag=${{ … }}).
      const option = arg.value.startsWith("-");
      if (option && positionals.length === 0) {
        if (!arg.unknown && arg.value === "--test") testMode = true;
        else if (!arg.unknown && NODE_VALUE_OPTIONS.has(arg.value)) i += 1;
        continue;
      }
      if (!testMode) return; // `node file.mjs …`: an ordinary script, not the test runner
      if (option) continue;
      positionals.push(arg);
    }
    if (!testMode) return;

    if (positionals.length === 0) {
      // Node's own discovery: every *.test.{js,cjs,mjs} below the working directory.
      if (env.cwd === null) this.note(env.origin, "`node --test` with no file argument, in a working directory this check cannot resolve");
      else for (const file of this.targets) if (isNodeTest(file) && (env.cwd === "" || file.startsWith(`${env.cwd}/`))) this.credit(file, env);
      return;
    }
    for (const field of positionals) {
      if (field.unknown) {
        this.note(env.origin, `a \`node --test\` argument is built at run time (${field.value || "an expansion"}…) and credits no file`);
        continue;
      }
      for (const passed of this.shellExpand(field, env)) {
        const resolved = resolveInRepo(env.cwd, passed);
        if (resolved === null) {
          if (TEST_DIRS.some((d) => passed.includes(d))) this.note(env.origin, `cannot place \`${passed}\` in the repository (unknown working directory)`);
          continue;
        }
        for (const match of expandGlob(this.root, resolved, { globstar: true })) {
          if (match.kind === "dir") {
            this.note(env.origin, `\`node --test ${passed}\` names a directory: Node 22 loads it as a module and runs none of the tests inside (use "${passed.replace(/\/$/, "")}/*.test.mjs")`);
          } else if (isNodeTest(match.path)) this.credit(match.path, env);
        }
      }
    }
  }

  /**
   * `python3 [options] -m unittest [options] <file.py>…` runs the named files;
   * `python3 <file.py>` runs a file's tests only through its own unittest.main().
   */
  python(args, env) {
    let i = 0;
    let module = null;
    for (; i < args.length; i += 1) {
      const arg = args[i];
      if (arg.unknown || !arg.value.startsWith("-")) break;
      if (arg.value === "-c") return; // inline code, not a test file
      if (arg.value === "-m") {
        module = args[i + 1] && !args[i + 1].unknown ? args[i + 1].value : "";
        i += 2;
        break;
      }
      if (arg.value === "-X" || arg.value === "-W") i += 1;
    }
    const rest = args.slice(i);
    if (module === "pytest") return this.pytest(rest, env);
    if (module === null) {
      const file = rest[0];
      if (!file || file.unknown) return;
      const resolved = resolveInRepo(env.cwd, this.shellExpand(file, env)[0]);
      if (resolved === null || !this.targets.has(resolved) || !isPythonTest(resolved)) return;
      const source = fs.readFileSync(path.join(this.root, resolved), "utf8");
      if (/^\s*(?:sys\.exit\(|raise SystemExit\()?unittest\.main\(/m.test(source)) this.credit(resolved, env);
      else this.note(env.origin, `\`python ${file.value}\` runs the file as a script, and it does not call unittest.main(): none of its tests run (use \`python3 -m unittest ${file.value}\`)`);
      return;
    }
    if (module !== "unittest") return;

    const positionals = [];
    let start = null; // discovery's start directory: -s <dir>, or the first argument after `discover`
    for (let j = 0; j < rest.length; j += 1) {
      const arg = rest[j];
      if (!arg.unknown && arg.value.startsWith("-")) {
        const [flag, inline] = arg.value.split(/=(.*)/s);
        if (flag === "-s" || flag === "--start-directory") start = inline !== undefined ? { value: inline, unknown: false } : (rest[j + 1] ?? null);
        if (inline === undefined && UNITTEST_VALUE_OPTIONS.has(flag)) j += 1;
        continue;
      }
      positionals.push(arg);
    }
    const discover = positionals.length > 0 && !positionals[0].unknown && positionals[0].value === "discover";
    if (positionals.length === 0 || discover) {
      // Discovery imports what it finds below its start directory. It is not
      // resolved here; say so when that directory could hold a script test.
      start ??= positionals[1] ?? { value: ".", unknown: false };
      const dir = start.unknown ? null : resolveInRepo(env.cwd, start.value);
      const near = dir === null || dir === "" || TEST_DIRS.some((d) => d === dir || d.startsWith(`${dir}/`) || dir.startsWith(`${d}/`));
      if (near) this.note(env.origin, "`python -m unittest` discovery is not resolved by this check and credits no file (name the files: `python3 -m unittest <dir>/test_x.py`)");
      return;
    }
    for (const field of positionals) {
      if (field.unknown) {
        this.note(env.origin, `a \`python -m unittest\` argument is built at run time (${field.value || "an expansion"}…) and credits no file`);
        continue;
      }
      for (const passed of this.shellExpand(field, env)) {
        if (!passed.endsWith(".py")) {
          this.note(env.origin, `\`python -m unittest ${passed}\` names a module, not a file: it is not resolved by this check and credits no file`);
          continue;
        }
        const resolved = resolveInRepo(env.cwd, passed);
        if (resolved !== null && isPythonTest(resolved) && statKind(path.join(this.root, resolved)) === "file") this.credit(resolved, env);
      }
    }
  }

  /** pytest's collection depends on its configuration (rootdir, python_files, conftest): not resolved. */
  pytest(args, env) {
    const names = args.filter((a) => !a.unknown).map((a) => a.value);
    const here = env.cwd !== null && TEST_DIRS.some((d) => env.cwd === d || env.cwd.startsWith(`${d}/`));
    if (here || names.some((n) => TEST_DIRS.some((d) => n.includes(d)))) {
      this.note(env.origin, "pytest is not resolved by this check and credits no file (run script tests with `python3 -m unittest <file.py>`)");
    }
  }

  packageManager(tool, args, env) {
    const literal = (f) => (f && !f.unknown ? f.value : null);
    let cwd = env.cwd;
    let scoped = false; // --filter / -r: runs in packages this check does not enumerate
    let i = 0;
    for (; i < args.length; i += 1) {
      const text = literal(args[i]);
      if (text === null || !text.startsWith("-")) break;
      const [flag, inlineValue] = text.includes("=") ? [text.slice(0, text.indexOf("=")), text.slice(text.indexOf("=") + 1)] : [text, undefined];
      const takesValue = (tool === "pnpm" && PNPM_VALUE_FLAGS.has(flag)) || (tool === "npm" && (flag === "--prefix" || flag === "-w" || flag === "--workspace")) || (tool === "yarn" && flag === "--cwd");
      const value = inlineValue ?? (takesValue ? literal(args[i + 1]) : undefined);
      if (takesValue && inlineValue === undefined) i += 1;
      if (flag === "-C" || flag === "--dir" || flag === "--prefix" || flag === "--cwd") cwd = value == null ? null : resolveInRepo(cwd, value);
      else if (flag === "--filter" || flag === "-F" || flag === "-r" || flag === "--recursive" || flag === "-w" || flag === "--workspace" || flag === "--workspaces") scoped = true;
    }
    const rest = args.slice(i);
    const command = literal(rest[0]);
    if (command === null) return;
    const inner = { ...env, cwd };

    if (command === "exec" || command === "dlx" || command === "x") {
      if (scoped) return;
      const list = rest.slice(1).filter((f, index) => !(index === 0 && literal(f) === "--"));
      if (list.length) this.run(list, inner);
      return;
    }
    let script = null;
    let extra = [];
    if (command === "run" || command === "run-script") {
      const after = rest.slice(1).filter((f) => !(literal(f)?.startsWith("-") && literal(f) !== "--"));
      script = literal(after[0]);
      extra = after.slice(1);
    } else if (command === "test" || command === "t" || command === "start") {
      script = command === "t" ? "test" : command;
      extra = rest.slice(1);
    } else if (tool !== "npm" && !(tool === "pnpm" && PNPM_COMMANDS.has(command))) {
      script = command;
      extra = rest.slice(1);
    }
    if (script === null || scoped || cwd === null) return;
    const pkg = this.packageJson(cwd);
    const body = pkg?.scripts?.[script];
    if (typeof body !== "string") {
      // `pnpm tsx …` / `yarn tsx …`: no such script, so the binary of that name runs.
      if (tool !== "npm" && command === script) this.run(rest, inner);
      return;
    }
    const key = `pkg:${cwd}:${script}`;
    if (env.stack.includes(key)) return;
    const forwarded = extra.filter((f) => literal(f) !== "--").map((f) => (f.unknown ? '"$unknown"' : `'${f.value.replace(/'/g, "'\\''")}'`));
    this.script([body, ...forwarded].join(" "), {
      ...inner,
      vars: new Map(),
      dirs: [],
      loops: new Set(),
      via: [...env.via, `${tool} ${script}`],
      stack: [...env.stack, key],
      depth: env.depth + 1,
    });
  }
}

// ---------------------------------------------------------------------------
// Workflows
// ---------------------------------------------------------------------------

function parseYamlFiles(files) {
  if (files.length === 0) return {};
  const res = spawnSync(
    PYTHON,
    ["-c", "import json,sys,yaml\nprint(json.dumps({p: yaml.safe_load(open(p,encoding='utf-8')) for p in sys.argv[1:]}))", ...files],
    { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 },
  );
  if (res.status !== 0) throw new Error(`cannot parse workflow YAML (python3 + PyYAML are required): ${res.stderr || res.error}`);
  return JSON.parse(res.stdout);
}

/** { fileName: parsedWorkflow } for every *.yml / *.yaml under <root>/.github/workflows. */
export function loadWorkflows(root) {
  const dir = path.join(root, WORKFLOWS_DIR);
  const names = fs.existsSync(dir) ? fs.readdirSync(dir).filter((n) => /\.ya?ml$/.test(n)).sort() : [];
  const parsed = parseYamlFiles(names.map((n) => path.join(dir, n)));
  return Object.fromEntries(names.map((n) => [n, parsed[path.join(dir, n)] ?? {}]));
}

/** The events that start a workflow. PyYAML reads the bare key `on` as true. */
export function triggersOf(workflow) {
  const on = workflow?.on ?? workflow?.true;
  if (on === undefined || on === null) return [];
  if (typeof on === "string") return [on];
  if (Array.isArray(on)) return on.map(String);
  return Object.keys(on);
}

const isLiteralFalse = (condition) => condition === false || (typeof condition === "string" && /^\s*(\$\{\{\s*)?false(\s*\}\})?\s*$/.test(condition));

/** `uses: ./.github/workflows/x.yml` (optionally @ref) → "x.yml", else null. */
const calledWorkflow = (uses) => (typeof uses === "string" ? (/^\.\/\.github\/workflows\/([^@]+)/.exec(uses)?.[1] ?? null) : null);

/** GitHub expressions → shell: the workspace becomes $GITHUB_WORKSPACE, anything else an unknown value. */
const expressionsToShell = (text) =>
  text.replace(/\$\{\{\s*github\.workspace\s*\}\}/g, "${GITHUB_WORKSPACE}").replace(/\$\{\{[\s\S]*?\}\}/g, "${__GHA_EXPRESSION__}");

function workingDirectory(value) {
  if (value === undefined || value === null) return "";
  const text = expressionsToShell(String(value)).replace(/\$\{GITHUB_WORKSPACE\}/g, ROOT_SENTINEL);
  if (text.includes("$")) return null;
  return resolveInRepo("", text);
}

function literalEnv(...maps) {
  const vars = new Map([["GITHUB_WORKSPACE", [ROOT_SENTINEL]]]);
  for (const map of maps) {
    if (!map || typeof map !== "object") continue;
    for (const [name, value] of Object.entries(map)) {
      if (typeof value === "string" && !value.includes("${{")) vars.set(name, [value]);
      else if (typeof value === "number") vars.set(name, [String(value)]);
      else vars.set(name, null);
    }
  }
  return vars;
}

const isShell = (shell) => shell === undefined || shell === null || /^(bash|sh)\b/.test(String(shell));

/**
 * Which test files the repository's workflows run.
 * → { tests, runs: Map<file, [{ workflow, job, step, via, events, live, dead }]>, notes, scripts }
 */
export function analyze({ root = REPO_ROOT, workflows = loadWorkflows(root) } = {}) {
  const tests = listTests(root);
  const analysis = new Analysis({ root, targets: new Set(tests) });

  // Which workflows run at all: one with a trigger of its own, or a reusable
  // one that such a workflow calls (through any number of reusable hops).
  const events = new Map();
  const visit = (file, inherited, seen) => {
    if (!workflows[file] || seen.has(file)) return;
    seen.add(file);
    const set = events.get(file) ?? new Set();
    for (const e of inherited) set.add(e);
    events.set(file, set);
    for (const job of Object.values(workflows[file].jobs ?? {})) {
      const callee = calledWorkflow(job?.uses);
      if (callee && !isLiteralFalse(job.if)) visit(callee, inherited, seen);
    }
  };
  for (const [file, workflow] of Object.entries(workflows)) {
    const own = triggersOf(workflow).filter((e) => e !== "workflow_call");
    if (own.length) visit(file, own, new Set());
  }

  const actionCache = new Map();
  const loadAction = (dirRel) => {
    if (!actionCache.has(dirRel)) {
      const file = ["action.yml", "action.yaml"].map((n) => path.join(root, dirRel, n)).find((f) => fs.existsSync(f));
      actionCache.set(dirRel, file ? parseYamlFiles([file])[file] : null);
    }
    return actionCache.get(dirRel);
  };

  for (const [file, workflow] of Object.entries(workflows)) {
    const workflowEvents = [...(events.get(file) ?? [])].sort();
    const workflowDead = events.has(file) ? null : `no triggered workflow calls ${file}`;
    for (const [jobId, job] of Object.entries(workflow.jobs ?? {})) {
      if (!job || !Array.isArray(job.steps)) continue;
      const jobDead = workflowDead ?? (isLiteralFalse(job.if) ? `job ${jobId} has \`if: false\`` : null);
      const steps = (list, context, prefix) => {
        list.forEach((step, index) => {
          if (!step || typeof step !== "object") return;
          const stepName = `${prefix}${step.name ?? step.id ?? `step ${index + 1}`}`;
          const dead = context.dead ?? (isLiteralFalse(step.if) ? `step "${stepName}" has \`if: false\`` : null);
          const origin = {
            workflow: file,
            job: jobId,
            step: stepName,
            events: workflowEvents,
            dead,
            label: `${WORKFLOWS_DIR}/${file} job ${jobId}, step "${stepName}"`,
          };
          if (typeof step.uses === "string" && step.uses.startsWith("./") && !calledWorkflow(step.uses)) {
            const actionDir = resolveInRepo("", step.uses);
            const action = actionDir === null ? null : loadAction(actionDir);
            if (Array.isArray(action?.runs?.steps)) steps(action.runs.steps, { ...context, dead, defaultDirectory: undefined, defaultShell: undefined, env: [...context.env, step.env] }, `${stepName} › `);
            return;
          }
          if (typeof step.run !== "string" || !isShell(step.shell ?? context.defaultShell)) return;
          analysis.script(expressionsToShell(step.run), {
            cwd: workingDirectory(step["working-directory"] ?? context.defaultDirectory),
            vars: literalEnv(...context.env, step.env),
            dirs: [],
            loops: new Set(),
            origin,
            via: [],
            stack: [],
            depth: 0,
          });
        });
      };
      steps(
        job.steps,
        {
          dead: jobDead,
          defaultDirectory: job.defaults?.run?.["working-directory"] ?? workflow.defaults?.run?.["working-directory"],
          defaultShell: job.defaults?.run?.shell ?? workflow.defaults?.run?.shell,
          env: [workflow.env, job.env],
        },
        "",
      );
    }
  }

  // For the failure message: which root package.json scripts would run each
  // test, whether or not a workflow calls them (release:gate:meta ran in none).
  const scripts = new Map();
  const rootPackage = analysis.packageJson("");
  const shadow = new Analysis({ root, targets: new Set(tests) });
  for (const [name, body] of Object.entries(rootPackage?.scripts ?? {})) {
    if (typeof body !== "string") continue;
    shadow.script(body, {
      cwd: "",
      vars: literalEnv(),
      dirs: [],
      loops: new Set(),
      origin: { script: name, label: `package.json script ${name}` },
      via: [],
      stack: [`pkg::${name}`],
      depth: 0,
    });
  }
  for (const [file, list] of shadow.runs) scripts.set(file, [...new Set(list.map((r) => r.origin.script))]);

  const runs = new Map();
  for (const file of tests) {
    runs.set(
      file,
      (analysis.runs.get(file) ?? []).map(({ origin, via }) => ({
        workflow: origin.workflow,
        job: origin.job,
        step: origin.step,
        via,
        events: origin.events,
        live: origin.dead === null,
        dead: origin.dead,
      })),
    );
  }
  return { tests, runs, notes: [...analysis.notes.values()], scripts };
}

/** Every Node and Python test file under TEST_DIRS, repo-relative POSIX, sorted. */
export function listTests(root = REPO_ROOT) {
  const out = [];
  const walk = (dirRel) => {
    for (const entry of listDir(path.join(root, dirRel))) {
      const rel = `${dirRel}/${entry.name}`;
      if (entry.isDirectory()) {
        if (entry.name !== "node_modules") walk(rel);
      } else if (isNodeTest(entry.name) || isPythonTest(entry.name)) out.push(rel);
    }
  };
  for (const dir of TEST_DIRS) walk(dir);
  return out.sort();
}

// ---------------------------------------------------------------------------
// The record of tests that cannot run in CI, and the verdict
// ---------------------------------------------------------------------------

/** → { entries: [{ file, reason }], problems: [string] } */
export function loadRegistry(file) {
  if (!fs.existsSync(file)) return { entries: [], problems: [] };
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (err) {
    return { entries: [], problems: [`${file} is not valid JSON: ${err.message}`] };
  }
  const list = parsed?.notRunInCi;
  if (!Array.isArray(list)) return { entries: [], problems: [`${file}: "notRunInCi" must be an array of { file, reason }`] };
  const entries = [];
  const problems = [];
  list.forEach((entry, index) => {
    if (!entry || typeof entry !== "object" || typeof entry.file !== "string") {
      problems.push(`${file}: notRunInCi[${index}] must be { "file": "<path>", "reason": "<why no job can run it>" }`);
      return;
    }
    entries.push({ file: entry.file, reason: typeof entry.reason === "string" ? entry.reason.trim() : "" });
  });
  return { entries, problems };
}

/**
 * The verdict: { ok, wired, orphans, recorded, problems, outsidePullRequests }.
 * A recorded entry excuses its file only while it is true and explained.
 */
export function evaluate({ tests, runs, scripts }, registry) {
  const liveRuns = (file) => (runs.get(file) ?? []).filter((r) => r.live);
  const problems = [...registry.problems];
  const recorded = new Map();
  for (const entry of registry.entries) {
    if (recorded.has(entry.file)) problems.push(`${entry.file} is recorded twice as not run in CI`);
    else if (!tests.includes(entry.file)) problems.push(`${entry.file} is recorded as not run in CI but is not a test file under ${TEST_DIRS.join(" or ")} (remove the entry)`);
    else if (entry.reason.length < MIN_REASON_LENGTH) problems.push(`${entry.file} is recorded as not run in CI without a reason (say which tool or service it needs and why no job provides it)`);
    else if (liveRuns(entry.file).length) {
      const r = liveRuns(entry.file)[0];
      problems.push(`${entry.file} is recorded as not run in CI, but ${r.workflow} job ${r.job} runs it (remove the entry)`);
    }
    recorded.set(entry.file, entry.reason);
  }
  const wired = tests.filter((f) => liveRuns(f).length > 0);
  const unwired = tests.filter((f) => liveRuns(f).length === 0);
  const orphans = unwired
    .filter((f) => !recorded.has(f) || (recorded.get(f) ?? "").length < MIN_REASON_LENGTH)
    .map((file) => ({
      file,
      hints: [
        ...(scripts.get(file) ?? []).map((name) => `the package.json script "${name}" runs it, but no workflow job calls that script`),
        ...(runs.get(file) ?? []).filter((r) => !r.live).map((r) => `${r.workflow} job ${r.job} names it, but never runs: ${r.dead}`),
      ],
    }));
  const outsidePullRequests = wired.filter((f) => !liveRuns(f).some((r) => r.events.includes("pull_request") || r.events.includes("pull_request_target")));
  return {
    ok: orphans.length === 0 && problems.length === 0,
    wired,
    orphans,
    recorded: [...recorded].filter(([file]) => unwired.includes(file)).map(([file, reason]) => ({ file, reason })),
    problems,
    outsidePullRequests,
  };
}

function report({ tests, runs, notes }, verdict, registryFile, out) {
  const liveRuns = (file) => runs.get(file).filter((r) => r.live);
  out(`check-script-tests-wired: ${tests.length} test file(s) under ${TEST_DIRS.join(", ")}`);
  out(`  ${verdict.wired.length} run by at least one workflow job`);
  if (verdict.recorded.length) {
    out(`  ${verdict.recorded.length} recorded in ${registryFile} as not runnable in CI. No job runs these:`);
    for (const { file, reason } of verdict.recorded) out(`    ${file}\n      reason: ${reason || "(none given)"}`);
  }
  if (verdict.outsidePullRequests.length) {
    out(`  ${verdict.outsidePullRequests.length} run only by workflows that a pull request does not start (a break shows after merge, or on the next schedule or dispatch):`);
    for (const file of verdict.outsidePullRequests) {
      const where = [...new Set(liveRuns(file).map((r) => `${r.workflow} [${r.events.join(", ")}]`))].join("; ");
      out(`    ${file} — ${where}`);
    }
  }
  if (notes.length) {
    out("  test commands this check could not credit:");
    for (const note of notes) out(`    ${note.where}: ${note.text}`);
  }
  for (const problem of verdict.problems) out(`  PROBLEM: ${problem}`);
  if (verdict.orphans.length) {
    out(`\nFAIL: ${verdict.orphans.length} test file(s) are run by no workflow job:`);
    for (const { file, hints } of verdict.orphans) {
      out(`  ${file}`);
      for (const hint of hints) out(`      ${hint}`);
    }
    out(
      [
        "",
        "Run each from a job: verify-static in .github/workflows/ci.yml for a fast test that needs",
        "nothing installed, or a job that already provides what it needs (a Postgres service",
        "container, a tool). Delete the test if what it covers is gone. If no job can run it, record",
        `it with the reason in ${registryFile}; this check prints that reason on every run.`,
      ].join("\n"),
    );
  } else if (verdict.problems.length) out("\nFAIL: see PROBLEM above.");
  else out("OK: every script test is run by a workflow job or recorded with its reason.");
}

function main(argv) {
  const value = (flag) => (argv.includes(flag) ? argv[argv.indexOf(flag) + 1] : undefined);
  const root = path.resolve(value("--root") ?? REPO_ROOT);
  const registryFile = value("--registry") ?? path.join(root, REGISTRY_FILE);
  const result = analyze({ root });
  const verdict = evaluate(result, loadRegistry(registryFile));
  const shownRegistry = path.relative(root, registryFile).split(path.sep).join("/");

  if (argv.includes("--json")) {
    const tests = result.tests.map((file) => ({ file, runs: result.runs.get(file) }));
    process.stdout.write(`${JSON.stringify({ ...verdict, tests, notes: result.notes }, null, 2)}\n`);
  } else if (argv.includes("--list")) {
    for (const file of result.tests) {
      const live = result.runs.get(file).filter((r) => r.live);
      console.log(file);
      if (live.length === 0) console.log("    (no job runs it)");
      for (const r of live) console.log(`    ${r.workflow} job ${r.job}, step "${r.step}"${r.via ? ` (via ${r.via})` : ""} [${r.events.join(", ")}]`);
    }
  } else {
    report(result, verdict, shownRegistry, verdict.ok ? console.log : console.error);
  }
  return verdict.ok ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main(process.argv.slice(2));
}
