/**
 * Four-area Discovery client surface (apps/web/src/lib/api/baseline-new.ts):
 * `pauseAdaptiveBaseline` targets the pause route with the right body, and the
 * bundle's four-area `discovery` coverage passes through start / respond /
 * finalize unchanged (the client never redefines the contracts type).
 */
import { describe, expect, it, vi, beforeEach } from "vitest";

const viaServiceWrite = vi.fn();
const viaService = vi.fn();
vi.mock("../wire/transport", () => ({
  viaServiceWrite: (...args: unknown[]) => viaServiceWrite(...args),
  viaService: (...args: unknown[]) => viaService(...args),
}));

import {
  pauseAdaptiveBaseline,
  getDiscoveryProgress,
  startAdaptiveBaseline,
  respondAdaptiveBaseline,
} from "../baseline-new";
import type { DiscoveryBundleCoverage } from "@aivo/aivo-intelligence-contracts";

const LEARNER = "11111111-1111-4111-8111-111111111111";

const COVERAGE: DiscoveryBundleCoverage = {
  bundleId: "b1",
  coverageBlueprintVersion: "discovery-coverage/1",
  coverageBlueprintHash: "sha256:abc",
  status: "in_progress",
  resumable: true,
  breaksTaken: 0,
  basis: "persisted",
  areas: [
    { key: "math", state: "assessing", reason: "section_active", itemsIndependent: 2, itemsNeeded: 4 },
    {
      key: "ela",
      state: "not_started",
      reason: "section_pending",
      itemsIndependent: 0,
      itemsNeeded: 8,
      subdomains: [
        { key: "reading", state: "not_started", reason: "section_pending", itemsIndependent: 0, itemsNeeded: 4 },
        { key: "writing", state: "not_started", reason: "section_pending", itemsIndependent: 0, itemsNeeded: 4 },
      ],
    },
    { key: "speech", state: "unsupported", reason: "no_reviewed_speech_tasks", itemsIndependent: 0, itemsNeeded: 0 },
    { key: "sel", state: "not_started", reason: "section_pending", itemsIndependent: 0, itemsNeeded: 4 },
  ],
  evaluatedAt: "2026-09-25T00:00:00.000Z",
};

beforeEach(() => {
  viaServiceWrite.mockReset();
  viaService.mockReset();
});

describe("pauseAdaptiveBaseline", () => {
  it("POSTs the pause route with sessionId + reason (+ deferSection) and returns the coverage", async () => {
    viaServiceWrite.mockImplementation((_svc, _path, _init, adapt) =>
      Promise.resolve({ status: "success", data: adapt({ sessionId: "s1", paused: true, breaksTaken: 1, discovery: COVERAGE }) }),
    );
    const res = await pauseAdaptiveBaseline(LEARNER, "s1", "break", "sel");
    expect(res.status).toBe("success");
    const [svc, path, init] = viaServiceWrite.mock.calls[0];
    expect(svc).toBe("assessment");
    expect(path).toBe(`/api/baseline/${LEARNER}/pause`);
    expect(init).toEqual({ method: "POST", body: { sessionId: "s1", reason: "break", deferSection: "sel" } });
    if (res.status !== "success" || !res.data) throw new Error("expected success");
    expect(res.data.paused).toBe(true);
    expect(res.data.discovery?.areas).toHaveLength(4);
  });

  it("omits deferSection when not given", async () => {
    viaServiceWrite.mockImplementation((_svc, _path, _init, adapt) =>
      Promise.resolve({ status: "success", data: adapt({ sessionId: "s1", paused: false, breaksTaken: 1 }) }),
    );
    await pauseAdaptiveBaseline(LEARNER, "s1", "finish_later");
    const [, , init] = viaServiceWrite.mock.calls[0];
    expect(init).toEqual({ method: "POST", body: { sessionId: "s1", reason: "finish_later" } });
  });
});

describe("discovery coverage passthrough", () => {
  it("start carries the four-area discovery coverage unchanged", async () => {
    viaServiceWrite.mockImplementation((_svc, _path, _init, adapt) =>
      Promise.resolve({ status: "success", data: adapt({ sessionId: "s1", bank: { bankId: "b", bankVersion: "v2.0.0" }, item: { servedActivityId: "i1", prompt: "p", choices: [], surface: "mc", modalities: [], lightReading: false, section: "math" }, done: false, discovery: COVERAGE }) }),
    );
    const res = await startAdaptiveBaseline(LEARNER);
    if (res.status !== "success" || !res.data) throw new Error("expected success");
    expect(res.data.discovery?.areas.map((a) => a.key)).toEqual(["math", "ela", "speech", "sel"]);
    expect(res.data.item?.section).toBe("math");
  });

  it("respond carries sectionCompleted / offerBreak / discovery", async () => {
    viaServiceWrite.mockImplementation((_svc, _path, _init, adapt) =>
      Promise.resolve({ status: "success", data: adapt({ item: null, done: false, itemsAnswered: 5, phase: "independent", sectionCompleted: true, offerBreak: true, discovery: COVERAGE }) }),
    );
    const res = await respondAdaptiveBaseline(LEARNER, "s1", "i1", "a");
    if (res.status !== "success" || !res.data) throw new Error("expected success");
    expect(res.data.sectionCompleted).toBe(true);
    expect(res.data.offerBreak).toBe(true);
    expect(res.data.discovery?.areas).toHaveLength(4);
  });

  it("getDiscoveryProgress reads the discovery route", async () => {
    viaService.mockImplementation((_svc, _path, adapt) =>
      Promise.resolve({ status: "success", data: adapt({ discovery: COVERAGE }) }),
    );
    const res = await getDiscoveryProgress(LEARNER);
    expect(res.status).toBe("success");
    const [svc, path] = viaService.mock.calls[0];
    expect(svc).toBe("assessment");
    expect(path).toBe(`/api/baseline/${LEARNER}/discovery`);
  });
});
