/**
 * MARKETING_FLAGS is declared for every deployed environment (base
 * ConfigMap + the staging and production overlays of infra/k8s/web), and
 * every declaration must be COMPLETE and VALID.
 *
 * Why a test and not just config: flags.ts falls back to FLAG_DEFAULTS per
 * key on a missing key, a wrong type or an unknown enum value — the fail-
 * closed choice at runtime, but it means a typo in a deployment silently
 * reverts that flag with no error anywhere. Before 2026-10-20 the variable
 * was set in no environment at all, so every deployment ran on defaults and
 * nobody could tell an intended "off" from missing configuration. This test
 * parses each declaration with the REAL resolver and fails CI if anything
 * would be dropped or replaced.
 */
import { afterEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { FLAG_DEFAULTS, resolveFlags, type FlagKey } from "@/lib/marketing/flags";
import { marketingFlagSource } from "@/server/core/release-identity";

const REPO = path.resolve(__dirname, "../../../../../..");
const BASE = "infra/k8s/web/base/feature-flags-configmap.yaml";
const OVERLAYS = ["infra/k8s/web/overlays/staging/kustomization.yaml", "infra/k8s/web/overlays/production/kustomization.yaml"];

const indentOf = (line: string) => line.length - line.trimStart().length;

/** Read the folded (`>-`) scalar that starts on `lines[at]`. */
function foldedAt(lines: string[], at: number): string {
  expect(lines[at].trimEnd().endsWith(">-"), `line ${at + 1} must open a folded scalar`).toBe(true);
  const keyIndent = indentOf(lines[at]);
  const body: string[] = [];
  for (let i = at + 1; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim() === "" || indentOf(line) <= keyIndent) break;
    body.push(line.trim());
  }
  return body.join(" ");
}

function baseDeclaration(): string {
  const lines = readFileSync(path.join(REPO, BASE), "utf8").split("\n");
  const at = lines.findIndex((l) => /^\s+MARKETING_FLAGS:\s*>-\s*$/.test(l));
  expect(at, `${BASE} must declare MARKETING_FLAGS`).toBeGreaterThanOrEqual(0);
  return foldedAt(lines, at);
}

function overlayDeclaration(file: string): string {
  const lines = readFileSync(path.join(REPO, file), "utf8").split("\n");
  const at = lines.findIndex((l) => /path:\s*\/data\/MARKETING_FLAGS\s*$/.test(l));
  expect(at, `${file} must declare this environment's MARKETING_FLAGS`).toBeGreaterThanOrEqual(0);
  expect(lines[at - 1]?.trim(), `${file}: the MARKETING_FLAGS patch must be a replace`).toBe("- op: replace");
  return foldedAt(lines, at + 1);
}

const saved = process.env.MARKETING_FLAGS;
afterEach(() => {
  if (saved === undefined) delete process.env.MARKETING_FLAGS;
  else process.env.MARKETING_FLAGS = saved;
});

function assertCompleteAndValid(label: string, raw: string): Record<string, unknown> {
  expect(marketingFlagSource({ MARKETING_FLAGS: raw }), `${label}: MARKETING_FLAGS must parse as a JSON object`).toBe("env");
  const declared = JSON.parse(raw) as Record<string, unknown>;
  expect(Object.keys(declared).sort(), `${label}: every flag must be declared, and only known flags`).toEqual(
    (Object.keys(FLAG_DEFAULTS) as FlagKey[]).slice().sort(),
  );
  // The resolver keeps a value only when it is valid; anything it would
  // replace with a default shows up as a difference here.
  process.env.MARKETING_FLAGS = raw;
  expect(resolveFlags(), `${label}: every declared value must survive the real resolver`).toEqual(declared);
  return declared;
}

describe("MARKETING_FLAGS deployment declarations", () => {
  it("the base ConfigMap declares the fail-safe defaults", () => {
    const declared = assertCompleteAndValid(BASE, baseDeclaration());
    expect(declared).toEqual({ ...FLAG_DEFAULTS });
  });

  for (const file of OVERLAYS) {
    it(`${file} declares a complete, valid value for its environment`, () => {
      assertCompleteAndValid(file, overlayDeclaration(file));
    });
  }

  it("the guard catches what the runtime would silently drop", () => {
    const typo = JSON.stringify({ ...FLAG_DEFAULTS, "pricing.pilot.state": "publik" });
    process.env.MARKETING_FLAGS = typo;
    expect(resolveFlags()).not.toEqual(JSON.parse(typo));
    const { "locale.ar.published": _missing, ...incomplete } = FLAG_DEFAULTS;
    expect(Object.keys(incomplete).sort()).not.toEqual(Object.keys(FLAG_DEFAULTS).sort());
  });
});
