/**
 * Shared fixtures and DOM helpers for the teacher curriculum component tests.
 * Server responses are built as wire JSON and adapted by the REAL parsers, so
 * a test exercises the same shapes the BFF returns.
 */
import * as React from "react";
import { act } from "react";
import { expect } from "vitest";
import { ToastProvider } from "@/components/primitives";
import { parseVersionDetail, type TeacherCurriculumDetail } from "@/lib/api/teacher-curriculum";
import enMessages from "../../../../../messages/en.json";

export const copy = (enMessages as unknown as { teacher: { curriculum: Record<string, Record<string, unknown>> } }).teacher
  .curriculum;

export const rev = (number: number) => ({
  id: `rev-${number}`,
  number,
  hash: `hash-${number}`,
  savedAt: "2026-11-10T10:00:00.000Z",
});

export const wireObjective = (id: string, text: string, over: Record<string, unknown> = {}) => ({
  id,
  orderIndex: 0,
  text,
  requirement: "required",
  cognitiveLevel: null,
  confidence: null,
  standards: [{ id: `${id}-s`, code: "4.OA.A.3", framework: null, validationStatus: "valid", validationEvidence: {} }],
  ...over,
});

export const wireUnit = (id: string, title: string, objectives: unknown[], over: Record<string, unknown> = {}) => ({
  id,
  termNumber: 1,
  orderIndex: 0,
  title,
  durationWeeks: 2,
  topics: [],
  vocabulary: [],
  pacingStart: null,
  pacingEnd: null,
  confidence: 0.9,
  objectives,
  ...over,
});

export const wireVersion = (over: Record<string, unknown> = {}) => ({
  id: "v1",
  title: "Grade 4 math",
  subject: "math",
  gradeLevel: "4",
  academicYear: "2026-2027",
  status: "NEEDS_REVIEW",
  versionNumber: 2,
  ...over,
});

export const wireDetail = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  version: wireVersion(),
  revision: rev(7),
  validatedRevision: 7,
  units: [wireUnit("u1", "Word problems", [wireObjective("o1", "Solve multi-step word problems")])],
  ...over,
});

export const detailOf = (wire: unknown): TeacherCurriculumDetail => {
  const detail = parseVersionDetail(wire);
  if (!detail) throw new Error("fixture is not a version detail");
  return detail;
};

export const ok = <T,>(data: T) => ({ status: "success" as const, data });
export const failure = (status: number, details?: Record<string, unknown>) => ({
  status: "error" as const,
  error: { code: `SVC_${status}`, message: "family request failed", ref: `AIVO-SVC-${status}`, ...(details ? { details } : {}) },
});
export const conflictResult = (current: number, over: Record<string, unknown> = {}) =>
  failure(409, {
    error: "This draft was changed elsewhere.",
    code: "revision_conflict",
    currentRevision: rev(current),
    diff: [],
    ...over,
  });

/** A promise the test settles by hand — for in-flight requests. */
export function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

export const withToasts = (node: React.ReactElement) => <ToastProvider>{node}</ToastProvider>;

export const flush = async () => {
  await act(async () => {
    await Promise.resolve();
    await new Promise((r) => setTimeout(r, 0));
  });
};

const text = (el: Element) => (el.textContent ?? "").replace(/\s+/g, " ").trim();

export const buttons = (root: ParentNode = document.body) => Array.from(root.querySelectorAll("button"));
export const button = (label: string, root: ParentNode = document.body) =>
  (buttons(root).find((b) => text(b) === label) as HTMLButtonElement | undefined) ?? null;

export const click = async (el: Element | null) => {
  expect(el).not.toBeNull();
  await act(async () => {
    (el as HTMLElement).click();
  });
  await flush();
};

export const typeInto = async (el: Element | null, value: string) => {
  expect(el).not.toBeNull();
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")!.set!;
  await act(async () => {
    setter.call(el, value);
    (el as HTMLElement).dispatchEvent(new Event("input", { bubbles: true }));
  });
};

export const dialog = () => document.body.querySelector('[role="dialog"], [role="alertdialog"]') as HTMLElement | null;
export const pageText = () => text(document.body);
