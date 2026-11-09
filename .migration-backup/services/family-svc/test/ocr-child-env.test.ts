/**
 * The OCR child processes (tesseract, pdftoppm) run single-threaded unless an
 * operator sets OMP_THREAD_LIMIT. tesseract's OpenMP worker threads spin-wait;
 * under concurrent uploads they starved each other past the 20 s OCR timeout,
 * and the upload silently fell back to "no text" (observed while certifying
 * teacher-syllabus.test.ts in the P07 family leg at concurrency 3).
 */
import { test } from "node:test";
import assert from "node:assert/strict";

test("OCR children default to one OpenMP thread and keep the rest of the environment", async () => {
  const { ocrChildEnv } = await import("../src/lib/syllabus-alignment.js");
  const env = ocrChildEnv({ PATH: "/usr/bin", LANG: "C.UTF-8" });
  assert.equal(env.OMP_THREAD_LIMIT, "1");
  assert.equal(env.PATH, "/usr/bin");
  assert.equal(env.LANG, "C.UTF-8");
});

test("an operator-set OMP_THREAD_LIMIT wins; an empty one does not unbound the child", async () => {
  const { ocrChildEnv } = await import("../src/lib/syllabus-alignment.js");
  assert.equal(ocrChildEnv({ OMP_THREAD_LIMIT: "4" }).OMP_THREAD_LIMIT, "4");
  assert.equal(ocrChildEnv({ OMP_THREAD_LIMIT: "" }).OMP_THREAD_LIMIT, "1");
});

test("the default reads the service's own environment without mutating it", async () => {
  const { ocrChildEnv } = await import("../src/lib/syllabus-alignment.js");
  const before = process.env.OMP_THREAD_LIMIT;
  const env = ocrChildEnv();
  assert.equal(env.OMP_THREAD_LIMIT, before || "1");
  assert.equal(process.env.OMP_THREAD_LIMIT, before);
});
