import { readFileSync } from "node:fs";
import path from "node:path";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("next-intl", () => ({ NextIntlClientProvider: () => null }));
vi.mock("../RenderMatrixHarness", () => ({ default: () => null }));

import RenderMatrixPage, { metadata } from "../page";

afterEach(() => vi.unstubAllEnvs());

const repoRoot = path.basename(process.cwd()) === "web" ? path.join(process.cwd(), "..", "..") : process.cwd();
const readRepoJson = (relative: string) => JSON.parse(readFileSync(path.join(repoRoot, relative), "utf8"));

interface HarnessProps {
  matrix: { presentations: { id: string; accessClasses: string[] }[] };
  activities: { key: string; template: string; accessClass: string; carrier: string; step: Record<string, unknown> }[];
  problems: string[];
}

async function harnessProps(): Promise<HarnessProps> {
  const provider = (await RenderMatrixPage()) as ReactElement<{ children: ReactElement<HarnessProps> }>;
  return provider.props.children.props;
}

describe("/design-system/render-matrix", () => {
  it("is not found in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AIVO_SHOW_DESIGN_SYSTEM", "");
    await expect(RenderMatrixPage()).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("is never indexed", () => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });

  it("realizes every fixture lesson and hands the harness one activity for each template and access class the contract plans", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const props = await harnessProps();
    expect(props.problems).toEqual([]);

    const contract = readRepoJson("packages/lesson-shell/fixtures/generated-activity-contract.json") as {
      templates: { tag: string }[];
      cases: { plan: { accessClass: string; slots: { template?: { id: string; version: number } }[] } }[];
    };
    const planned = new Set<string>();
    for (const item of contract.cases) {
      for (const slot of item.plan.slots) {
        if (slot.template) planned.add(`${slot.template.id}@${slot.template.version}|${item.plan.accessClass}`);
      }
    }
    expect(props.activities.map((activity) => activity.key).sort()).toEqual([...planned].sort());
    expect(new Set(props.activities.map((activity) => activity.template))).toEqual(new Set(contract.templates.map((template) => template.tag)));
    // Every presentation of the matrix has at least one activity to draw.
    for (const presentation of props.matrix.presentations) {
      expect(props.activities.some((activity) => presentation.accessClasses.includes(activity.accessClass)), presentation.id).toBe(true);
    }
  });

  it("gives every activity both renderers something to draw", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const { activities } = await harnessProps();
    for (const activity of activities) {
      expect(activity.step.activity, `${activity.key} carries a learner-work activity`).toBeTruthy();
      expect(activity.step.studioTask, `${activity.key} carries a Studio task`).toBeTruthy();
    }
  });
});
