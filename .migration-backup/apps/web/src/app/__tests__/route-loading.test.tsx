import { describe, expect, it } from "vitest";
import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { PageSkeleton } from "@/components/states/Skeleton";

const APP_DIR = path.resolve(__dirname, "..");

function loadingFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return loadingFiles(full);
    return name === "loading.tsx" ? [path.relative(APP_DIR, full)] : [];
  });
}

describe("route loading states (F01)", () => {
  it("PageSkeleton announces a single polite status with its label", () => {
    const html = renderToStaticMarkup(<PageSkeleton label="Loading…" />);
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('<span class="sr-only">Loading…</span>');
    expect(html.match(/role="status"/g)).toHaveLength(1);
  });

  it("adds route skeletons only to adult workspaces, never to learner routes", () => {
    expect(loadingFiles(APP_DIR).sort()).toEqual(
      ["(iep-workspace)/loading.tsx", "(staff)/loading.tsx", "admin/loading.tsx"].map((p) => path.normalize(p)).sort(),
    );
  });
});
