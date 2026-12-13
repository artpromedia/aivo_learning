import type { Metadata } from "next";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { notFound } from "next/navigation";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import {
  lessonSchema,
  projectLessonForClient,
  realizeGeneratedLesson,
  standardRenderProfile,
  type ClientStep,
} from "@aivo/lesson-shell";
import { designSystemVisible } from "../visibility";
import RenderMatrixHarness, { type HarnessActivity, type HarnessMatrix } from "./RenderMatrixHarness";

/**
 * Render-matrix harness (owner direction D13, lead item L2-6).
 *
 * Draws one generated activity at a time, mounted the way the lesson shell
 * mounts it, for a chosen renderer, presentation and grade register, so that
 * e2e/tests/ui/render-matrix.ui.spec.ts can measure it in a real browser. The
 * activities are the contract's own fixture lessons, realized here exactly as
 * the server realizes a generated lesson, then projected to the wire shape:
 * no answer key reaches the page.
 *
 * Internal, like the rest of /design-system: hidden in production.
 */
export const metadata: Metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const MATRIX_FILE = "scripts/ci/render-matrix/matrix.json";

interface ContractCase {
  name: string;
  plan: { accessClass: string } & Record<string, unknown>;
  example: Record<string, unknown>;
}

function repoRoot(): string {
  return path.basename(process.cwd()) === "web" ? path.join(process.cwd(), "..", "..") : process.cwd();
}

async function readJson<T>(relative: string): Promise<T> {
  return JSON.parse(await readFile(path.join(repoRoot(), relative), "utf8")) as T;
}

export default async function RenderMatrixPage() {
  if (!designSystemVisible()) notFound();
  // The matrix and the fixture live in the repository, not in a built image:
  // where they are absent (a container with the design system switched on)
  // there is nothing to draw, and the page is not found.
  let matrix: HarnessMatrix & { contractFixture: string };
  let contract: { cases: ContractCase[] };
  let messages: AbstractIntlMessages;
  try {
    matrix = await readJson<HarnessMatrix & { contractFixture: string }>(MATRIX_FILE);
    contract = await readJson<{ cases: ContractCase[] }>(matrix.contractFixture);
    messages = await readJson<AbstractIntlMessages>("apps/web/messages/en.json");
  } catch {
    notFound();
  }

  const context = { tutorSlug: "nova", skillCode: "4.NF.2", subject: "Mathematics" };
  const activities = new Map<string, HarnessActivity>();
  const problems: string[] = [];
  for (const item of contract.cases) {
    const realized = realizeGeneratedLesson(structuredClone(item.example) as never, item.plan as never, context as never);
    if (realized.problems.length > 0 || !realized.lesson) {
      problems.push(`${item.name}: ${realized.problems.map((p) => (typeof p === "string" ? p : JSON.stringify(p))).join("; ") || "no lesson"}`);
      continue;
    }
    // The server parses the realized lesson before it stores or serves it; so does the harness.
    const parsed = lessonSchema.safeParse({ ...realized.lesson, skillCode: context.skillCode });
    if (!parsed.success) {
      problems.push(`${item.name}: ${parsed.error.issues.slice(0, 3).map((issue) => `${issue.path.join(".") || "lesson"}: ${issue.message}`).join("; ")}`);
      continue;
    }
    const lesson = projectLessonForClient(parsed.data);
    for (const step of lesson.steps as ClientStep[]) {
      const template = step.activity?.template;
      if (!template) continue;
      const key = `${template.id}@${template.version}|${item.plan.accessClass}`;
      if (activities.has(key)) continue;
      activities.set(key, {
        key,
        template: `${template.id}@${template.version}`,
        accessClass: item.plan.accessClass,
        carrier: step.kind,
        source: `${item.name}/${step.id}`,
        step,
        lesson,
      });
    }
  }

  return (
    <NextIntlClientProvider locale="en" messages={messages}>
      <RenderMatrixHarness
        matrix={matrix}
        activities={[...activities.values()]}
        baseRenderProfile={standardRenderProfile()}
        problems={problems}
      />
    </NextIntlClientProvider>
  );
}
