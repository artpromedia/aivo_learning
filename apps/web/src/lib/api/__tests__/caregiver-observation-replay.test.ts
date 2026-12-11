import { afterEach, expect, it, vi } from "vitest";
import { completeTaskRequest } from "../index";
import { executeCaregiverCommand, readCaregiverRecords } from "../../../../../../packages/adult-journeys/src/caregiver-bindings";
import type { JourneyContext, Route } from "../../../../../../packages/adult-journeys/src/ui";
import type { WorkspaceRequest } from "../../../../../../packages/adult-journeys/src/workspace-bindings";

const t = (key: string) => key;
const route: Route = { screen: "C1", learnerId: "child", source: "family", subview: "request", recordId: "request-1" };
const context: JourneyContext = {
  role: "caregiver", principalId: "caregiver", displayName: "Caregiver", permissions: ["Daily observation"],
  learnerId: "child", source: "family", verifiedParent: false, householdOwner: false,
};
const action = {
  kind: "command", name: "caregiver.respond", params: { requestId: "request-1", learnerId: "child", source: "family" },
} as const;
const task = {
  id: "request-1", recipientUserId: "caregiver", learnerId: "child", source: "family",
  status: "REQUESTED", kind: "observation_requested", supportsObservationReplay: true,
};
const linked = { ...task, completionEvidenceKind: "observation", completionEvidenceId: "obs-1" };
const completed = { ...linked, status: "COMPLETED" };

afterEach(() => { vi.unstubAllGlobals(); });

it("resumes a request whose first save committed but lost the response", async () => {
  let saves = 0;
  let row: typeof task = task;
  const request: WorkspaceRequest = async (path, init) => {
    if (init.method === "GET") return { requests: [row] };
    if (path.endsWith("/observations")) {
      saves++;
      expect(init.body).toEqual({ taskRequestId: task.id, learnerId: "child", notes: "Read today" });
      row = linked;
      throw new Error("dropped response");
    }
    expect(path).toMatch(/request-1\/complete$/);
    expect(init.body).toEqual({ evidence: { kind: "observation", id: "obs-1" } });
    return { request: completed };
  };
  const read = await readCaregiverRecords(request, t, route, context);
  expect(read.ok && !read.value.original).toBe(true);
  const run = () => executeCaregiverCommand(request, t, route, context, action, { observation: "Read today" });
  expect((await run()).ok).toBe(false);
  expect((await run()).ok).toBe(true);
  expect(saves).toBe(1);
});

it.each([{ ...task, supportsObservationReplay: false }, { ...task, source: undefined },
  { ...task, source: "district" }, { ...task, recipientUserId: "another" }, { ...task, status: "WITHDRAWN" }])(
  "does not write for an unverified request %j", async record => {
    const request = vi.fn(async () => ({ requests: [record] }));
    expect((await executeCaregiverCommand(request, t, route, context, action, { observation: "Read" })).ok).toBe(false);
    expect(request).toHaveBeenCalledTimes(1);
  },
);

it("verifies the observed contribution again before completing", async () => {
  const request: WorkspaceRequest = async (path, { method }) => {
    if (method === "GET") return { requests: [task] };
    expect(path).toMatch(/observations$/);
    return { id: "obs-1", learnerId: "child", submittedBy: "caregiver" };
  };
  const result = await executeCaregiverCommand(request, t, route, context, action, { observation: "Read today" });
  expect(result).toMatchObject({ ok: false, message: "bindings.caregiver.receiptNotVerified" });
});

it.each([{}, { request: linked }, { request: { ...completed, id: "other" } },
  { request: { ...completed, completionEvidenceId: "other" } }])("a 200 response is not enough for a completion receipt %j", async body => {
  vi.stubGlobal("fetch", vi.fn(async () => Response.json(body)));
  expect((await completeTaskRequest(task.id, { kind: "observation", id: "obs-1" })).status).toBe("error");
});

it("accepts a matching completion receipt", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ request: completed, deduped: true })));
  expect((await completeTaskRequest(task.id, { kind: "observation", id: "obs-1" })).data)
    .toEqual({ completed: true, deduped: true });
});
