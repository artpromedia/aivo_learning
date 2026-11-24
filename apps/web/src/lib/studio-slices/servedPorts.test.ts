import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { createServedPorts, StudioController, emptyWork } from "@aivo/studio-slices/core";

const fixture = <T = any>(name: string): T =>
  JSON.parse(readFileSync(new URL(`../../../../../packages/lesson-studio/fixtures/v1/${name}`, import.meta.url), "utf8")) as T;

const apiBase = () => ({
  delivery: vi.fn(),
  loadWork: vi.fn(),
  saveWork: vi.fn(),
  checkWork: vi.fn(),
  loadJourney: vi.fn(),
  advanceJourney: vi.fn(),
});

describe("served Studio adapters", () => {
  it("keeps two learners' approved presentations, tools and pins bound to their served steps", async () => {
    const table = fixture("growth-table.delivery.step-1.json");
    const pieces = fixture("growth-pieces.delivery.step-1.json");
    const api = apiBase();
    api.delivery.mockResolvedValueOnce(table).mockResolvedValueOnce(pieces);
    const { host } = createServedPorts(api as never, vi.fn());
    const tableSequence = fixture("growth-table.sequence.json").sequence;
    const piecesSequence = fixture("growth-pieces.sequence.json").sequence;
    const first = await host.resolve(tableSequence.steps[0], new AbortController().signal);
    const second = await host.resolve(piecesSequence.steps[0], new AbortController().signal);
    expect([first.learnerKey, first.objectiveId, first.rubricId]).toEqual([
      "synthetic-learner-scope-a", "synthetic-objective-plant-growth", "synthetic-rubric-plant-growth",
    ]);
    expect([second.learnerKey, second.objectiveId, second.rubricId]).toEqual([
      "synthetic-learner-scope-b", "synthetic-objective-plant-growth", "synthetic-rubric-plant-growth",
    ]);
    expect(first.studio.tool).toBe("model");
    expect(second.studio.tool).toBe("board");
    expect(first.presentation).not.toEqual(second.presentation);
    expect(api.delivery.mock.calls.map(([request]) => request)).toEqual([
      { contract: "aivo.lesson-delivery.v1", request: tableSequence.steps[0] },
      { contract: "aivo.lesson-delivery.v1", request: piecesSequence.steps[0] },
    ]);
  });

  it("uses only acknowledged revisions across revised saves and reloads", async () => {
    const api = apiBase();
    const empty = fixture("work.load.empty.response.json");
    const loaded = fixture("work.load.resume.response.json");
    let revision = 0;
    let session: unknown = null;
    api.loadWork.mockImplementation(async (draftKey) => ({ ...empty, draftKey, revision, session }));
    api.saveWork.mockImplementation(async (request) => {
      expect(request.baseRevision).toBe(revision);
      session = request.session;
      revision += 1;
      return { revision };
    });
    const { ports } = createServedPorts(api as never, vi.fn());
    const key = empty.draftKey;
    expect(await ports.load(key)).toBeNull();
    await ports.save(key, loaded.session);
    const revised = { ...loaded.session, work: { ...loaded.session.work, fields: { ...loaded.session.work.fields, p2: "revised locally" } } };
    await ports.save(key, revised);
    expect(api.saveWork.mock.calls.map(([request]) => request.baseRevision)).toEqual([0, 1]);
    expect(await ports.load(key)).toEqual(revised);
    expect(revision).toBe(2);
  });

  it("waits for the same key's save before checking and returns only the check value", async () => {
    const api = apiBase();
    const loaded = fixture("work.load.resume.response.json");
    const response = fixture("check.independent.response.json");
    const practice = fixture("check.practice.response.json");
    api.loadWork.mockResolvedValue({ ...fixture("work.load.empty.response.json"), revision: 0, session: null });
    let finishSave!: (value: unknown) => void;
    api.saveWork.mockImplementation(() => new Promise((resolve) => { finishSave = resolve; }));
    api.checkWork.mockResolvedValueOnce(practice).mockResolvedValueOnce(response);
    const { ports } = createServedPorts(api as never, vi.fn());
    const key = loaded.draftKey;
    await ports.load(key);
    const saving = ports.save(key, loaded.session);
    const checking = ports.check(fixture("growth-pieces.delivery.step-1.json").delivery.studio, loaded.session.work, { key, hintUsed: false });
    expect(api.checkWork).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(api.saveWork).toHaveBeenCalledTimes(1));
    finishSave({ revision: 1 });
    await saving;
    const check = await checking;
    expect(check).toEqual(practice.check);
    expect(api.checkWork.mock.calls[0]![0].baseRevision).toBe(1);
    expect(check).not.toHaveProperty("workReceipt");
    expect(check).not.toHaveProperty("independent");
    const independentCheck = await ports.check(fixture("growth-pieces.delivery.step-1.json").delivery.studio, loaded.session.work, { key, hintUsed: false });
    expect(independentCheck).toEqual(response.check);
    expect(independentCheck).not.toHaveProperty("workReceipt");
    expect(independentCheck).not.toHaveProperty("complete");
  });

  it("keeps saved-work errors local and leaves retry work on screen", async () => {
    const delivery = fixture("growth-table.delivery.step-1.json").delivery;
    const empty = fixture("work.load.empty.response.json");
    const api = apiBase();
    api.loadWork.mockResolvedValue({ ...empty, session: null, revision: 0 });
    api.saveWork.mockRejectedValue(Object.assign(new Error("stale work"), { code: "stale_work_revision" }));
    const { ports } = createServedPorts(api as never, vi.fn());
    const controller = new StudioController(delivery.studio, delivery.learnerKey, ports);
    await controller.hydrate();
    const draft = { ...emptyWork(), fields: { explanation: "my unsaved explanation" } };
    controller.edit(draft);
    await vi.waitFor(() => expect(controller.snapshot().saveState).toBe("error"));
    expect(controller.snapshot().session.work.fields.explanation).toBe("my unsaved explanation");
    expect(controller.snapshot().error).toContain("still on this screen");
  });

  it("retains the current draft after an ordinary failed save", async () => {
    const delivery = fixture("growth-table.delivery.step-1.json").delivery;
    const api = apiBase();
    api.loadWork.mockResolvedValue({ ...fixture("work.load.empty.response.json"), session: null, revision: 0 });
    api.saveWork.mockRejectedValue(new Error("offline"));
    const { ports } = createServedPorts(api as never, vi.fn());
    const controller = new StudioController(delivery.studio, delivery.learnerKey, ports);
    await controller.hydrate();
    controller.edit({ ...emptyWork(), fields: { explanation: "keep this draft" } });
    await vi.waitFor(() => expect(controller.snapshot().saveState).toBe("error"));
    expect(controller.snapshot().session.work.fields.explanation).toBe("keep this draft");
  });

  it("reopens preparation on a stale generation and resumes at the journey cursor", async () => {
    const table = fixture("growth-table.delivery.step-1.json");
    const api = apiBase();
    const reopen = vi.fn();
    api.delivery.mockRejectedValue(Object.assign(new Error("stale"), { code: "stale_generation" }));
    const ports = createServedPorts(api as never, reopen);
    await expect(ports.host.resolve(fixture("growth-table.sequence.json").sequence.steps[0], new AbortController().signal)).rejects.toThrow();
    expect(reopen).toHaveBeenCalledTimes(1);

    api.loadJourney.mockResolvedValue(fixture("journey.during.json"));
    const resumed = await ports.journey.load(fixture("growth-table.sequence.json").sequence, new AbortController().signal);
    expect(resumed).toEqual({ stepIndex: 1, complete: false });
    expect(api.loadJourney).toHaveBeenCalledWith(fixture("growth-table.sequence.json").sequence);
    expect(table.delivery.learnerKey).toBe("synthetic-learner-scope-a");
  });
});
