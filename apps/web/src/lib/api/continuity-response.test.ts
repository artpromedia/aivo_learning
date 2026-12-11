import { afterEach, describe, expect, it, vi } from "vitest";
import {
  listContinuityLinks, listContinuityTransitions, getContinuityTransition, searchContinuityDestinations,
  createContinuityTransition, previewContinuityTransition, decideContinuityTransition, commitContinuityTransition,
  cancelContinuityTransition, compensateContinuityTransition,
} from "./index";
const t = { id: "transitionA", learnerId: "learnerA", kind: "school_change", status: "drafted",
  version: 1, previewVersion: 0, idempotencyKey: "keyA", destinationTenantId: "schoolA" };
const draft = { kind: "school_change" as const, learnerId: t.learnerId, destinationTenantId: t.destinationTenantId, idempotencyKey: t.idempotencyKey, request: {} };
const decision = { party: "source_guardian" as const, decision: "approve" as const, previewVersion: 2, expectedVersion: 4, verification: { method: "jwt" as const } };
const record = { id: "decisionA", transitionId: t.id, ...decision };
const receipt = { id: "effectA", transitionId: t.id, effectKey: "one", effectKind: "grant", outcome: "applied" };
const preview = { willLink: [], willTransfer: [], staysPrivate: [], requiresReview: [], unavailable: [],
  irreversibleExternal: [], evidence: {compatible: [], incompatible: [], stale: []}, reassessmentRouted: false };
function serve(body: unknown, status=200) {
  vi.stubGlobal("fetch",vi.fn(async()=>new Response(status===204 ? null : JSON.stringify(body), { status })));
}
afterEach(() => vi.unstubAllGlobals());
describe("parent continuity service responses", () => {
  it("accepts an authorized saved draft and rejects a receipt for a different operation", async () => {
    serve({transition: t}); expect((await createContinuityTransition(draft)).status).toBe("success");
    for (const change of [{ idempotencyKey: "other" }, { learnerId: "other" }, { kind: "payer_change" }, { destinationTenantId: "other" }]) {
      serve({transition: {...t,...change}}); expect(await createContinuityTransition(draft)).toMatchObject({ status: "error", error: { code: "SVC_PARSE" } });
    }
  });
  it("validates every listed transition and record link before exposing the list", async () => {
    serve({transitions: [{transition:t},{transition:{...t, learnerId:"other"}}]});
    expect((await listContinuityTransitions(t.learnerId)).data).toBeUndefined();
    serve({links:[{id:"link", learnerId:"other", scope:[]}]}); expect((await listContinuityLinks(t.learnerId)).status).toBe("error");
    serve({links:[]}); expect(await listContinuityLinks(t.learnerId)).toMatchObject({status:"success",data:[]});
  });
  it("rejects decisions and effect receipts associated with a different transition", async () => {
    for (const wrong of [{ decisions: [{...record, transitionId:"other"}] },{ receipts:[{...receipt, transitionId:"other"}] }, {receipts:[{...receipt,outcome:"unknown"}]}]){
      serve({transition:t,...wrong}); expect((await getContinuityTransition(t.id)).status).toBe("error");
    }
    serve({transition:t,decisions:[record],receipts:[receipt]}); expect((await getContinuityTransition(t.id)).status).toBe("success");
  });
  it("requires the preview revision and its sharing effects", async () => {
    for (const bad of [{ previewVersion:1,preview },{ previewVersion:2,preview:{...preview,staysPrivate:null} }]){
      serve({transition:{...t,previewVersion:2},...bad});expect((await previewContinuityTransition(t.id,1)).status).toBe("error");
    }
    serve({transition:{...t,previewVersion:2},previewVersion:2,preview}); expect((await previewContinuityTransition(t.id,1)).status).toBe("success");
  });
  it("keeps empty bodies and no-op acknowledgements from reporting a completed change", async () => {
    for (const act of [()=>cancelContinuityTransition(t.id,1,"changed"),()=>compensateContinuityTransition(t.id,1,"changed"),()=>commitContinuityTransition(t.id,1),()=>decideContinuityTransition(t.id,decision)]) {
      serve(null,204); expect((await act()).status).toBe("error");
      serve({transition:t}); expect((await act()).status).toBe("error");
    }
    serve({transition:{...t,status:"cancelled"}});expect((await cancelContinuityTransition(t.id,1,"changed")).status).toBe("success");
    serve({transition:{...t,status:"awaiting_decisions"},decisions:[record]});expect((await decideContinuityTransition(t.id,decision)).status).toBe("success");
  });
  it("does not display another learner's school lookup or equate malformed data to zero results", async () => {
    const q = {learnerId:t.learnerId,kind:"school_change" as const,q:"East"};
    for(const bad of [{learnerId:"other",kind:q.kind,destinations:[]},{kind:q.kind},{kind:q.kind,destinations:[{}]}]){
      serve(bad); expect((await searchContinuityDestinations(q)).status).toBe("error");
    }
    serve({kind:q.kind,destinations:[]}); expect((await searchContinuityDestinations(q)).status).toBe("success");
  });
  it("preserves the service's refusal when the caller no longer has access", async () => {
    serve({error:"Forbidden"},403); expect(await getContinuityTransition(t.id)).toMatchObject({status:"error",error:{code:"SVC_403"}});
  });
});
