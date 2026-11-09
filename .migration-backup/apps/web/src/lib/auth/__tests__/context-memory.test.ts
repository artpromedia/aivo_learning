// @vitest-environment jsdom
/**
 * Last-learner device memory (design contract 05): IDs only under
 * aivo_ctx:{adultUserId}, corrupt/blocked storage reads as "no memory", and
 * the arrival-note flag is strictly one-shot.
 */
import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import {
  readContextMemory,
  writeContextMemory,
  clearContextMemory,
  writeRestoredNote,
  readAndClearRestoredNote,
} from "../context-memory";

const ADULT = "adult-uuid-1";

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("context memory (localStorage)", () => {
  it("round-trips learnerId + tenantId under the per-adult key", () => {
    writeContextMemory(ADULT, { learnerId: "learner-1", tenantId: "tenant-1" });
    const mem = readContextMemory(ADULT);
    expect(mem).not.toBeNull();
    expect(mem!.learnerId).toBe("learner-1");
    expect(mem!.tenantId).toBe("tenant-1");
    expect(mem!.savedAt).toBeGreaterThan(0);
    expect(window.localStorage.getItem(`aivo_ctx:${ADULT}`)).not.toBeNull();
  });

  it("stores IDs only — no name field ever lands in the value", () => {
    writeContextMemory(ADULT, { learnerId: "learner-1", tenantId: "tenant-1" });
    const raw = window.localStorage.getItem(`aivo_ctx:${ADULT}`)!;
    expect(Object.keys(JSON.parse(raw)).sort()).toEqual(["learnerId", "savedAt", "tenantId"]);
  });

  it("is scoped per adult — another adult reads nothing", () => {
    writeContextMemory(ADULT, { learnerId: "learner-1", tenantId: null });
    expect(readContextMemory("adult-uuid-2")).toBeNull();
  });

  it("accepts a null tenantId", () => {
    writeContextMemory(ADULT, { learnerId: "learner-1", tenantId: null });
    expect(readContextMemory(ADULT)).toMatchObject({ learnerId: "learner-1", tenantId: null });
  });

  it("clearContextMemory removes only that adult's entry", () => {
    writeContextMemory(ADULT, { learnerId: "learner-1", tenantId: "t" });
    writeContextMemory("adult-uuid-2", { learnerId: "learner-9", tenantId: "t" });
    clearContextMemory(ADULT);
    expect(readContextMemory(ADULT)).toBeNull();
    expect(readContextMemory("adult-uuid-2")).not.toBeNull();
  });

  it("returns null for missing, corrupt, or shape-invalid values", () => {
    expect(readContextMemory(ADULT)).toBeNull();
    window.localStorage.setItem(`aivo_ctx:${ADULT}`, "not json{");
    expect(readContextMemory(ADULT)).toBeNull();
    window.localStorage.setItem(`aivo_ctx:${ADULT}`, JSON.stringify({ tenantId: "t" }));
    expect(readContextMemory(ADULT)).toBeNull();
    window.localStorage.setItem(`aivo_ctx:${ADULT}`, JSON.stringify({ learnerId: "" }));
    expect(readContextMemory(ADULT)).toBeNull();
    window.localStorage.setItem(`aivo_ctx:${ADULT}`, JSON.stringify(["learner-1"]));
    expect(readContextMemory(ADULT)).toBeNull();
  });

  it("ignores writes without an adult id or learner id", () => {
    writeContextMemory("", { learnerId: "learner-1", tenantId: null });
    writeContextMemory(ADULT, { learnerId: "", tenantId: null });
    expect(window.localStorage.length).toBe(0);
  });

  it("swallows blocked-storage throws on read, write, and clear", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(() => writeContextMemory(ADULT, { learnerId: "l", tenantId: null })).not.toThrow();
    expect(readContextMemory(ADULT)).toBeNull();
    expect(() => clearContextMemory(ADULT)).not.toThrow();
  });
});

describe("restored arrival note (sessionStorage, one-shot)", () => {
  it("round-trips once, then reads null (cleared on first read)", () => {
    writeRestoredNote({ learnerId: "learner-1", learnerName: "Milo" });
    expect(readAndClearRestoredNote()).toEqual({ learnerId: "learner-1", learnerName: "Milo" });
    expect(readAndClearRestoredNote()).toBeNull();
    expect(window.sessionStorage.getItem("aivo_ctx_restored")).toBeNull();
  });

  it("clears and returns null on a corrupt flag", () => {
    window.sessionStorage.setItem("aivo_ctx_restored", "{broken");
    expect(readAndClearRestoredNote()).toBeNull();
    expect(window.sessionStorage.getItem("aivo_ctx_restored")).toBeNull();
  });

  it("swallows blocked-storage throws", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(() => writeRestoredNote({ learnerId: "l", learnerName: "n" })).not.toThrow();
    expect(readAndClearRestoredNote()).toBeNull();
  });
});
