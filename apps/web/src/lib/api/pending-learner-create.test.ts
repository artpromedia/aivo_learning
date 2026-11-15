/**
 * The add-learner save whose outcome is unknown, kept where a reload can find
 * it (apps/web/src/lib/api/pending-learner-create.ts).
 *
 * identity-svc commits the learner, the answer is lost (503), and the parent
 * reloads the page or reopens the app. The operation key lived only in
 * memory, so the next save carried a new key and created the same child a
 * second time.
 *
 * Pinned here: what is stored and for how long, that a stored record is
 * reused only for the same unsaved child, and the per-tab storage the web
 * page uses.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CreateLearnerBody, PendingLearnerCreate } from "./learner-create-operation";
import {
  PENDING_LEARNER_CREATE_MAX_AGE_MS,
  PENDING_LEARNER_CREATE_SESSION_KEY,
  isSameUnsavedChild,
  parsePendingLearnerCreate,
  readSessionPendingLearnerCreate,
  serializePendingLearnerCreate,
  writeSessionPendingLearnerCreate,
} from "./pending-learner-create";

const body: CreateLearnerBody = { firstName: "Mila", dateOfBirth: "2020-01-15", grade: "1", iep: "no", zipCode: "90210", country: "US" };
const pending: PendingLearnerCreate = { key: "learner-create.3f0c7d52-9f1e-4c55-9d0a-1f6f3d1f2a10", body };
const NOW = Date.parse("2026-11-15T12:00:00Z");

describe("serialize and parse", () => {
  it("round-trips the key and the exact body, marked as restored", () => {
    const restored = parsePendingLearnerCreate(serializePendingLearnerCreate(pending, NOW), NOW + 5_000);
    expect(restored).toEqual({ key: pending.key, body, restored: true });
  });

  it("the replayed body is byte-for-byte the one first sent (the server compares its hash)", () => {
    const restored = parsePendingLearnerCreate(serializePendingLearnerCreate(pending, NOW), NOW);
    expect(JSON.stringify(restored?.body)).toBe(JSON.stringify(body));
  });

  it("a record older than a day is an abandoned draft", () => {
    const raw = serializePendingLearnerCreate(pending, NOW);
    expect(parsePendingLearnerCreate(raw, NOW + PENDING_LEARNER_CREATE_MAX_AGE_MS)).not.toBeNull();
    expect(parsePendingLearnerCreate(raw, NOW + PENDING_LEARNER_CREATE_MAX_AGE_MS + 1)).toBeNull();
    // A clock set back does not make a record immortal.
    expect(parsePendingLearnerCreate(raw, NOW - 60_000 - 1)).toBeNull();
  });

  it.each([
    ["nothing", null],
    ["an empty string", ""],
    ["not JSON", "{"],
    ["another shape", JSON.stringify({ step: "plan" })],
    ["a key the server would refuse", JSON.stringify({ v: 1, key: "short", body, savedAt: NOW })],
    ["no first name", JSON.stringify({ v: 1, key: pending.key, body: { ...body, firstName: "" }, savedAt: NOW })],
    ["a body field that is not text", JSON.stringify({ v: 1, key: pending.key, body: { ...body, grade: 2 }, savedAt: NOW })],
    ["no time", JSON.stringify({ v: 1, key: pending.key, body })],
    ["another version", JSON.stringify({ v: 2, key: pending.key, body, savedAt: NOW })],
  ])("%s restores nothing", (_label, raw) => {
    expect(parsePendingLearnerCreate(raw, NOW)).toBeNull();
  });

  it("keeps only the fields a create sends", () => {
    const raw = JSON.stringify({ v: 1, key: pending.key, body: { ...body, idempotencyKey: "x".repeat(20), extra: "y" }, savedAt: NOW });
    expect(parsePendingLearnerCreate(raw, NOW)?.body).toEqual(body);
  });
});

describe("isSameUnsavedChild", () => {
  it("the same first name and date of birth is the same child, whatever else changed", () => {
    expect(isSameUnsavedChild(body, { ...body })).toBe(true);
    expect(isSameUnsavedChild(body, { ...body, grade: "2", iep: "yes", zipCode: "10001" })).toBe(true);
    expect(isSameUnsavedChild(body, { ...body, firstName: "  mila " })).toBe(true);
  });

  it("another name or another date of birth is another child", () => {
    expect(isSameUnsavedChild(body, { ...body, firstName: "Max" })).toBe(false);
    expect(isSameUnsavedChild(body, { ...body, dateOfBirth: "2020-01-16" })).toBe(false);
    expect(isSameUnsavedChild(body, { ...body, lastName: "Stone" })).toBe(false);
  });

  it("twins: the same date of birth with another name is never the same child", () => {
    const twin: CreateLearnerBody = { ...body, firstName: "Milo" };
    expect(isSameUnsavedChild(body, twin)).toBe(false);
  });

  it("without a date of birth on both sides a name alone is not enough", () => {
    const { dateOfBirth: _dob, ...noDob } = body;
    expect(isSameUnsavedChild(noDob, noDob)).toBe(false);
    expect(isSameUnsavedChild(body, noDob)).toBe(false);
  });
});

describe("per-tab storage", () => {
  function stubSessionStorage() {
    const data = new Map<string, string>();
    const storage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    };
    vi.stubGlobal("sessionStorage", storage);
    return data;
  }
  afterEach(() => vi.unstubAllGlobals());

  it("writes the record, reads it back as restored, and removes it when there is nothing pending", () => {
    const data = stubSessionStorage();
    writeSessionPendingLearnerCreate(pending, NOW);
    expect([...data.keys()]).toEqual([PENDING_LEARNER_CREATE_SESSION_KEY]);
    expect(readSessionPendingLearnerCreate(NOW + 1_000)).toEqual({ key: pending.key, body, restored: true });
    writeSessionPendingLearnerCreate(null);
    expect(data.size).toBe(0);
    expect(readSessionPendingLearnerCreate(NOW)).toBeNull();
  });

  it("an expired record is removed when read", () => {
    const data = stubSessionStorage();
    writeSessionPendingLearnerCreate(pending, NOW);
    expect(readSessionPendingLearnerCreate(NOW + PENDING_LEARNER_CREATE_MAX_AGE_MS + 1)).toBeNull();
    expect(data.size).toBe(0);
  });

  it("storage that is missing or throws never breaks the save", () => {
    expect(readSessionPendingLearnerCreate(NOW)).toBeNull();
    expect(() => writeSessionPendingLearnerCreate(pending, NOW)).not.toThrow();
    vi.stubGlobal("sessionStorage", {
      getItem: () => { throw new Error("denied"); },
      setItem: () => { throw new Error("quota"); },
      removeItem: () => { throw new Error("denied"); },
    });
    expect(readSessionPendingLearnerCreate(NOW)).toBeNull();
    expect(() => writeSessionPendingLearnerCreate(pending, NOW)).not.toThrow();
    expect(() => writeSessionPendingLearnerCreate(null)).not.toThrow();
  });
});
