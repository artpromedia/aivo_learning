/**
 * Finds message keys built at runtime (`t(`prefix.${value}`)`) in the learner
 * and learning-experience screens, web and mobile (design sweep P1).
 *
 * A dynamic key is safe only when every value that can reach it has a
 * message. It passes when one of these holds:
 *   - its prefix is a registered server value set (./server-enum-keys.ts);
 *   - the same or the previous line guards it with `t.has(`;
 *   - the same or the previous line says why with `i18n-dynamic: <reason>`;
 *   - it is in the recorded baseline (keys that predate this check), which
 *     may only shrink.
 * Node-only (reads the source tree); used by __tests__/server-enum-keys.test.ts.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

export const DYNAMIC_KEY_SCAN_DIRS = [
  "apps/web/src/components/learner",
  "apps/web/src/components/learning-experience",
  "apps/mobile/src/screens",
  "apps/mobile/src/components",
] as const;

export interface DynamicKeyUse {
  file: string;
  line: number;
  /** Full message path before the first `${`, without a trailing dot. */
  prefix: string;
  guarded: boolean;
}

const SKIP_DIR = new Set(["__tests__", "__mocks__", "node_modules"]);
const SOURCE = /\.tsx?$/;
const TEST = /\.(?:test|spec|stories)\./;

function walk(dir: string, out: string[] = []): string[] {
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return out;
  }
  for (const name of names) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      if (!SKIP_DIR.has(name)) walk(path, out);
    } else if (SOURCE.test(name) && !TEST.test(name)) out.push(path);
  }
  return out;
}

const TRANSLATOR =
  /(?:const|let)\s+(\w+)\s*=\s*(?:await\s+)?(?:useTranslations|getTranslations)\(\s*(?:"([^"]*)"|'([^']*)'|\{[^}]*namespace:\s*["']([^"']+)["'][^}]*\}|)[^)]*\)/g;

export function scanDynamicKeys(repoRoot: string): DynamicKeyUse[] {
  const uses: DynamicKeyUse[] = [];
  for (const dir of DYNAMIC_KEY_SCAN_DIRS) {
    for (const path of walk(join(repoRoot, dir))) {
      const source = readFileSync(path, "utf8");
      const file = relative(repoRoot, path).split("\\").join("/");
      const declared: Array<{ name: string; ns: string; at: number }> = [];
      for (const match of source.matchAll(TRANSLATOR)) {
        declared.push({ name: match[1]!, ns: match[2] ?? match[3] ?? match[4] ?? "", at: match.index ?? 0 });
      }
      // `t` handed down as a prop or argument still builds keys.
      const names = new Set([...declared.map((d) => d.name), "t"]);
      const lines = source.split("\n");
      for (const name of names) {
        const call = new RegExp(`(?<![\\w.$])${name}(?:\\.(?:rich|raw|markup))?\\(\\s*\`([^\`]*?)\\$\\{`, "g");
        for (const match of source.matchAll(call)) {
          const at = match.index ?? 0;
          let ns = "";
          for (const d of declared) if (d.name === name && d.at < at) ns = d.ns;
          const written = match[1]!.replace(/\.$/, "");
          const prefix = [ns, written].filter(Boolean).join(".");
          const line = source.slice(0, at).split("\n").length;
          const nearby = `${lines[line - 2] ?? ""}\n${lines[line - 1] ?? ""}`;
          uses.push({ file, line, prefix, guarded: /\.has\(|i18n-dynamic:/.test(nearby) });
        }
      }
    }
  }
  return uses;
}

/** `file::prefix` → count, for the uses that are neither registered nor guarded. */
export function unregisteredDynamicKeys(uses: readonly DynamicKeyUse[], registered: readonly string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const use of uses) {
    if (use.guarded || registered.includes(use.prefix)) continue;
    const id = `${use.file}::${use.prefix}`;
    out[id] = (out[id] ?? 0) + 1;
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
}
