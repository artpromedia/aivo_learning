import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ADMIN_TOKENS, WEB_VARS } from "./generated/tokens";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const read = (relative: string) => fs.readFileSync(path.join(repoRoot, relative), "utf8");

/**
 * The admin namespace exists so the two admin contexts — the internal control
 * plane and the customer enterprise console — cannot drift apart the way the
 * seven hand-written colours in platform-admin's globals.css already had.
 * These tests pin the contract doc 04 describes.
 */
describe("admin token namespace", () => {
  it("carries every state family the admin design system names", () => {
    // Permission, audit, freshness and danger-zone states each need their own
    // token: their whole job is to be visibly different from one another.
    expect(Object.keys(ADMIN_TOKENS.perm).sort()).toEqual([
      "breakglass-bg", "breakglass-fg",
      "denied-bg", "denied-fg",
      "impersonation-bg", "impersonation-fg",
      "narrowed-bg", "narrowed-fg",
      "readonly-bg", "readonly-fg",
      "stepup-bg", "stepup-fg",
    ]);
    expect(Object.keys(ADMIN_TOKENS.audit).sort()).toEqual(["confirmed", "delayed", "failed", "pending"]);
    expect(Object.keys(ADMIN_TOKENS.freshness).sort()).toEqual([
      "estimated", "live", "partial", "stale", "unavailable",
    ]);
    expect(Object.keys(ADMIN_TOKENS.env).sort()).toEqual(["production", "sandbox", "staging"]);
  });

  it("gives all nine operator role families a badge colour", () => {
    // Doc 03 grows the platform from seven role families to nine; a role
    // without a colour renders an unlabelled badge.
    expect(Object.keys(ADMIN_TOKENS.role).sort()).toEqual([
      "care", "devops", "engineering", "finance", "marketing", "security", "sales", "super", "support",
    ].sort());
    expect(ADMIN_TOKENS.role.engineering).toBe("#0EA5E9");
    expect(ADMIN_TOKENS.role.care).toBe("#14B8A6");
  });

  it("resolves references to literals so Tailwind can compute opacity", () => {
    // ADMIN_TOKENS feeds apps/platform-admin/tailwind.config.ts, where
    // `bg-aivo-primary/[0.03]` (row hover) needs a parseable colour. A leftover
    // "{brand.600}" or "var(--brand-600)" would silently drop every alpha.
    const literals: string[] = [];
    const walk = (node: unknown) => {
      if (typeof node === "string") literals.push(node);
      else if (node && typeof node === "object") Object.values(node).forEach(walk);
    };
    walk(ADMIN_TOKENS);
    expect(literals.filter((v) => v.includes("{") || v.includes("var("))).toEqual([]);
    expect(ADMIN_TOKENS.chart["1"]).toBe(WEB_VARS["--access-accent"]);
    expect(ADMIN_TOKENS.plane["50"]).toBe(WEB_VARS["--slate-50"]);
  });

  it("keeps admin row heights at or above the pointer-target floor", () => {
    // Dense mode is for scanning thousands of rows, not for shrinking the
    // things an operator has to hit. 36px rows carry 44px controls inside.
    expect(Number.parseInt(ADMIN_TOKENS.row.comfortable, 10)).toBeGreaterThanOrEqual(44);
    expect(Number.parseInt(ADMIN_TOKENS.row.customer, 10)).toBeGreaterThanOrEqual(44);
  });

  it("keeps the internal band out of the customer app", () => {
    // The red band and the environment chips are how an operator knows which
    // surface they are on. If either ever renders inside apps/web, that signal
    // is worthless — so the customer app may not reference those tokens.
    const customerAdmin = [
      "apps/web/src/components/shell",
      "apps/web/src/components/admin",
    ].flatMap((dir) => {
      const walk = (d: string): string[] =>
        fs.existsSync(path.join(repoRoot, d))
          ? fs.readdirSync(path.join(repoRoot, d), { withFileTypes: true }).flatMap((e) =>
              e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)],
            )
          : [];
      return walk(dir);
    });
    const offenders = customerAdmin
      .filter((f) => f.endsWith(".tsx") || f.endsWith(".ts"))
      .filter((f) => /\b(bg-internal|text-env-|bg-env-|admin-internal)\b/.test(read(f)));
    expect(offenders).toEqual([]);
  });
});

describe("platform-admin consumes generated tokens", () => {
  const config = read("apps/platform-admin/tailwind.config.ts");

  it("declares no colour of its own", () => {
    const code = config.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    expect(code.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []).toEqual([]);
  });

  it("reads the admin namespace rather than re-declaring it", () => {
    expect(config).toContain('from "@aivo/design-tokens"');
    expect(config).toContain("ADMIN_TOKENS");
  });
});
