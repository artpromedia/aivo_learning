/**
 * Public prompt 9 (design sweep): the public site cannot drift back to the old
 * warm direction (D1, D11, D15; `design-sweep/public-site-brand.md`).
 *
 * 1. Every live public route renders through `@/components/public-site/` and
 *    branches on `oneProductPublicSiteEnabled()`. A route `next.config.mjs`
 *    redirects is not live. The allowlist may only shrink.
 * 2. `components/public-site/**` reuses gate3 only for data modules and the
 *    two components the rebuild adopted, and never the old shells.
 * 3. No public-site stylesheet carries an old-direction colour or face.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import nextConfig from "../../../next.config.mjs";

const APP = path.resolve(__dirname, "..");
const PUBLIC_SITE = path.resolve(__dirname, "../../components/public-site");

/** Routes still off the direction. Must reach and stay at zero: remove an entry when it passes. */
const NOT_YET_ON_DIRECTION: ReadonlySet<string> = new Set<string>([]);

function files(dir: string, keep: (name: string) => boolean, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files(full, keep, out);
    else if (keep(entry.name)) out.push(full);
  }
  return out;
}

function routeOf(pageFile: string): string {
  const segments = path.relative(APP, path.dirname(pageFile)).split(path.sep).filter((s) => !/^\(.*\)$/.test(s));
  return `/${segments.join("/")}`.replace(/\/$/, "") || "/";
}

async function liveRoutes(): Promise<Array<{ route: string; file: string }>> {
  const rules = (await nextConfig.redirects!()) as Array<{ source: string }>;
  const redirected = new Set(rules.map((r) => r.source));
  const pages = ["(marketing)", "(campaign)", "(approved-marketing)"]
    .flatMap((group) => files(path.join(APP, group), (n) => n === "page.tsx"))
    .concat([path.join(APP, "case-study/page.tsx")].filter((f) => fs.existsSync(f)));
  return pages.map((file) => ({ route: routeOf(file), file })).filter(({ route }) => !redirected.has(route));
}

const onDirection = (source: string) =>
  source.includes("@/components/public-site/") && source.includes("oneProductPublicSiteEnabled(");

describe("public routes are on the one-product direction", () => {
  it("finds the public route groups (the glob is not silently empty)", async () => {
    expect((await liveRoutes()).length).toBeGreaterThan(30);
  });

  it("renders every live public route through components/public-site behind its switch", async () => {
    const off = (await liveRoutes())
      .filter(({ route, file }) => !NOT_YET_ON_DIRECTION.has(route) && !onDirection(fs.readFileSync(file, "utf8")))
      .map(({ route, file }) => `${route} (${path.relative(APP, file)})`);
    expect(off, "rebuild these on components/public-site, or redirect them").toEqual([]);
  });

  it("keeps the allowlist exact, so it can only shrink", async () => {
    const live = new Map((await liveRoutes()).map(({ route, file }) => [route, file]));
    const stale = [...NOT_YET_ON_DIRECTION].filter((route) => {
      const file = live.get(route);
      return !file || onDirection(fs.readFileSync(file, "utf8"));
    });
    expect(stale, "remove these from NOT_YET_ON_DIRECTION").toEqual([]);
  });
});

/** gate3 modules the public site may reuse: data, and the two components the rebuild adopted. */
const GATE3_ALLOWED = new Set([
  "familyMessages.json",
  "pilotMessages.json",
  "institutionsContent",
  "ParentAccounts",
  "familyInteractive",
]);

describe("components/public-site stays off the old shells and palette", () => {
  const sources = files(PUBLIC_SITE, (n) => /\.(tsx?|css)$/.test(n) && !/\.test\./.test(n));

  it("imports gate3 only for its data and the adopted components, and never an old shell", () => {
    const bad: string[] = [];
    for (const file of sources.filter((f) => /\.tsx?$/.test(f))) {
      const src = fs.readFileSync(file, "utf8");
      for (const m of src.matchAll(/from\s+["']@\/components\/gate3\/([^"']+)["']/g)) {
        if (!GATE3_ALLOWED.has(m[1]!)) bad.push(`${path.basename(file)} imports gate3/${m[1]}`);
      }
      if (/MarketingSurface|approved-family/.test(src)) bad.push(`${path.basename(file)} uses an old marketing shell`);
    }
    expect(bad).toEqual([]);
  });

  it("carries no old-direction colour or typeface in its stylesheets", () => {
    const banned = /#fffaf1|#143f35|#e0eddb|#6836aa|#425c52|#cad9ca|#ced6c9|#e9dcfa|Manrope|DM Sans|Georgia/i;
    const bad = sources
      .filter((f) => f.endsWith(".css"))
      .flatMap((file) =>
        fs.readFileSync(file, "utf8").split("\n")
          .map((line, i) => (banned.test(line) ? `${path.basename(file)}:${i + 1}: ${line.trim()}` : null))
          .filter((x): x is string => x !== null),
      );
    expect(bad).toEqual([]);
  });
});
