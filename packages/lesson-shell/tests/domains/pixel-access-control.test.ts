import { describe, expect, it } from "vitest";
import { runAccessControl, accessCounterfactuals, type AccessProgram } from "../../src/teaching/domains/pixel-access-control.js";
import { ACCESS_FOCUSES, ACCESS_SCENARIOS, accessProgram, type AccessFocus } from "../../src/teaching/domains/pixel-access-scenarios.js";
import { accessControlModelSchema, deriveAccessState, accessAnswer, accessClaimHolds, type AccessModel } from "../../src/teaching/domains/pixel-access-model.js";
import { generatePixelSegment, PENDING_KINDS, pixelScoredAnswers } from "../../src/teaching/domains/pixel.js";
import { PIXEL_TOPIC_MAP } from "../../src/teaching/domains/pixel-topic-map.js";
import { isRenderableTeachingSegment } from "../../src/teaching-segment.js";
import type { Lesson } from "../../src/types.js";

const fixture = ACCESS_SCENARIOS[0]!;
const deferred = ["csta.1a-ic-17", "csta.3a-ic-28", "csta.3a-ic-30", "csta.3a-ni-07", "csta.3a-ni-08"];
function generate(focus: AccessFocus = "authorization", avoid?: ReadonlySet<string>) {
  const segment = generatePixelSegment({ kind: "access_control", focus, scenario: fixture.id, gradeBand: "68" }, { segmentId: "access-" + focus, avoid });
  expect(isRenderableTeachingSegment(segment), focus).toBe(true); return accessControlModelSchema.parse(segment!.model);
}
describe("bounded defensive interpreter", () => {
  it("separates sign-in and permission, defaults to deny and lets explicit deny override allow", () => {
    const p = accessProgram(fixture, "authorization");
    expect(runAccessControl(p).final).toMatchObject({ result: "lab-case: lab-read", facts: [{ subject: "lab-read", outcome: "allow" }, { subject: "lab-write", outcome: "default deny" }, { subject: "lab-guest", outcome: "sign-in required" }] });
    if (p.action.op !== "policy") throw new Error("policy");
    p.action.requireAuth = false; expect(runAccessControl(p).final.result).toBe("lab-case: lab-read, lab-guest");
    p.action.rules.push({ role: "viewer", resource: "lab-drawing", action: "read", effect: "deny" });
    expect(runAccessControl(p).final.facts[0]!.outcome).toBe("explicit deny");
    p.action.rules = []; expect(runAccessControl(p).final.result).toBe("lab-case: none allowed");
    p.action.requests = []; expect(runAccessControl(p).final.facts).toEqual([]);
    const signin = accessProgram(fixture, "pretend-signin"); expect(runAccessControl(signin).final.result).toBe("lab-case: signed in; action denied");
  });
  it("computes private, class and public audiences and withholds a picture without recorded consent", () => {
    const p = accessProgram(fixture, "sharing-scope");
    expect(runAccessControl(p).final.result).toBe("lab-case: lab-owner, lab-peer");
    if (p.action.op !== "sharing") throw new Error("sharing");
    p.action.scope = "private"; expect(runAccessControl(p).final.result).toBe("lab-case: lab-owner");
    p.action.scope = "public"; expect(runAccessControl(p).final.result).toContain("lab-visitor");
    p.action.consent = false; expect(runAccessControl(p).final.result).toBe("lab-case: withhold picture");
  });
  it("checks only DEMO password fixtures against explicit toy rules, never claiming real strength", () => {
    const p = accessProgram(fixture, "pretend-password"); expect(runAccessControl(p).final.result).toBe("lab-case: needs length");
    if (p.action.op !== "password") throw new Error("password");
    p.action.sample = "DEMO-abcdef7!"; expect(runAccessControl(p).final.result).toBe("lab-case: meets toy rules");
    p.action.sample = "DEMO-xxx"; expect(runAccessControl(p).final.result).toBe("lab-case: needs length, digit, symbol");
    p.action.sample = "not-a-demo"; expect(() => runAccessControl(p)).toThrow();
  });
  it("computes Caesar wraparound and XOR independently from character codes", () => {
    const p = accessProgram(fixture, "toy-ciphers");
    expect(runAccessControl(p).final.result).toBe("lab-case: Caesar UWP; XOR 81.87.76");
    if (p.action.op !== "cipher") throw new Error("cipher");
    p.action.text = "YZ"; expect(runAccessControl(p).final.facts[0]!.outcome).toBe("AB");
    const encoded = runAccessControl(p).final.facts[1]!.outcome.split(".").map(Number);
    const key = p.action.key;
    expect(encoded.map(n => String.fromCharCode(n ^ key)).join("")).toBe("YZ");
  });
  it("detects changed encrypted bytes but exposes checksum collisions and the limits of length checks", () => {
    const p = accessProgram(fixture, "integrity-check"); expect(runAccessControl(p).final.result).toBe("lab-case: sum 32/33; differs");
    if (p.action.op !== "integrity") throw new Error("integrity");
    p.action.original = [1, 2]; p.action.received = [2, 1]; expect(runAccessControl(p).final.result).toBe("lab-case: sum 3/3; matches, not proof");
    p.action.received = [3, 4]; p.action.check = "length"; expect(runAccessControl(p).final.result).toContain("same length");
    p.action.check = "encryption"; expect(runAccessControl(p).final.result).toContain("integrity unknown");
    p.action.original = []; p.action.received = []; p.action.check = "checksum"; expect(runAccessControl(p).final.result).toContain("sum 0/0");
  });
  it("computes phishing signals only for reserved synthetic domains, without a certainty verdict", () => {
    const p = accessProgram(fixture, "phishing-signals"); expect(runAccessControl(p).final.facts.map(f => f.subject)).toEqual(["link mismatch", "urgency", "secret request"]);
    if (p.action.op !== "phishing") throw new Error("phishing");
    p.action.link = p.action.sender; p.action.urgency = false; p.action.asksSecret = false;
    expect(runAccessControl(p).final.result).toContain("no listed signals; not proof");
    p.action.link = "example.com"; expect(() => runAccessControl(p)).toThrow();
  });
  it("validates malformed types, ranges and unknown fields without evaluating input", () => {
    const p = accessProgram(fixture, "input-validation"); expect(runAccessControl(p).final.result).toBe("lab-case: reject count type, extra field");
    if (p.action.op !== "validate") throw new Error("validate");
    p.action.input = { name: "demo", count: 2 }; expect(runAccessControl(p).final.result).toContain("valid by toy schema");
    p.action.input.count = -1; expect(runAccessControl(p).final.result).toContain("count range");
    p.action.input = { name: "2+2", count: null }; expect(runAccessControl(p).final.result).toContain("reject name, count type");
    p.action.input = {}; expect(runAccessControl(p).final.result).toContain("reject name, count type");
    p.action.input = { a: 1, b: 2, c: 3, d: 4, e: 5 }; expect(() => runAccessControl(p)).toThrow(/four fields/);
  });
  it("checks creator, source and stipulated licence restrictions, not legal or ethical judgments", () => {
    const p = accessProgram(fixture, "credit-work"); expect(runAccessControl(p).final.result).toBe("lab-case: needs credit, source");
    if (p.action.op !== "licence") throw new Error("licence");
    p.action.credit = p.action.creator; p.action.source = true; expect(runAccessControl(p).final.result).toContain("ready under stated terms");
    p.action.licence = "no-remix"; p.action.remix = true; expect(runAccessControl(p).final.result).toContain("needs permission");
    expect(runAccessControl(accessProgram(fixture, "licence-plan")).final.result).toBe("lab-case: needs permission");
  });
  it("traces automatic and inferred data without confusing origin and consent", () => {
    const p = accessProgram(fixture, "data-provenance"); expect(runAccessControl(p).final.result).toBe("lab-case: lab-light, lab-season");
    if (p.action.op !== "provenance") throw new Error("provenance");
    p.action.includeInferred = false; expect(runAccessControl(p).final.result).toBe("lab-case: lab-light");
    p.action.fields = []; expect(runAccessControl(p).final.result).toBe("lab-case: none");
  });
  it("matches distinct controls to stated threats and does not substitute encryption for backups or integrity", () => {
    const p = accessProgram(fixture, "threat-controls"); expect(runAccessControl(p).final.result).toBe("lab-case: unaddressed tamper, loss");
    if (p.action.op !== "threats") throw new Error("threats");
    p.action.controls.push("checksum", "backup"); expect(runAccessControl(p).final.result).toContain("listed controls present");
    expect(runAccessControl(p).final.facts.find(f => f.subject === "tamper")!.outcome).toBe("toy checksum check");
  });
  it("is deterministic and non-mutating, rejects unknown references and operations and bounds work", () => {
    const p = accessProgram(fixture, "authorization"), before = JSON.stringify(p), r = runAccessControl(p);
    expect(runAccessControl(p)).toEqual(r); expect(JSON.stringify(p)).toBe(before);
    r.final.facts[0]!.outcome = "changed"; expect(r.trace[0]!.facts[0]!.outcome).toBe("allow");
    expect(() => runAccessControl(p, 1)).toThrow(/budget/); expect(() => runAccessControl(p, 0)).toThrow(/budget/);
    for (const op of ["fetch", "exec", "credentials"]) expect(() => runAccessControl({ ...p, action: { op } } as unknown as AccessProgram)).toThrow();
    expect(() => runAccessControl({ ...p, synthetic: false } as unknown as AccessProgram)).toThrow();
    if (p.action.op !== "policy") throw new Error("policy");
    p.action.requests[0]!.principal = "unknown"; expect(() => runAccessControl(p)).toThrow(/references/);
  });
});
describe("access-control teaching", () => {
  it("generates sixteen rows while leaving five human-judged rows explicitly unresolved", () => {
    expect(PENDING_KINDS).not.toContain("access_control");
    const rows = PIXEL_TOPIC_MAP.filter(r => r.kind === "access_control"); expect(rows).toHaveLength(16);
    for (const row of rows) expect(isRenderableTeachingSegment(generatePixelSegment(row, { segmentId: row.skillId })), row.skillId).toBe(true);
    for (const id of deferred) { const row = PIXEL_TOPIC_MAP.find(r => r.skillId === id)!; expect(row.status).toBe("unresolved"); expect(row.reason!.length).toBeGreaterThan(50); expect(generatePixelSegment(row, { segmentId: id })).toBeNull(); }
  });
  it.each(ACCESS_FOCUSES)("%s computes every revealed fact, executes named distractors and changes fresh data and answers", focus => {
    const m = generate(focus); expect(generate(focus)).toEqual(m);
    for (const s of [...m.beats.map(b => b.state), m.misconception.state, ...m.misconception.reteach.map(b => b.state)]) expect(s.derived).toEqual(deriveAccessState(s));
    for (const t of [m.guided, m.misconception.fresh]) {
      expect(t.state.cursor).toBe(0); expect(t.state.derived).toEqual({ snapshot: { result: null, facts: [], event: null }, trace: [] });
      expect(t.choices[t.correct]!.label).toBe(accessAnswer(t.state)); expect(t.choices[t.correct]!.feedback).toBeUndefined();
      const wrong = accessCounterfactuals(t.state.program); expect(wrong.every(c => c.misconception.length > 0)).toBe(true);
      expect(t.choices.filter(c => c.feedback).map(c => c.label)).toEqual(wrong.map(c => runAccessControl(c.program).final.result));
    }
    expect(m.guided.state.program.action).not.toEqual(m.misconception.fresh.state.program.action); expect(accessAnswer(m.guided.state)).not.toBe(accessAnswer(m.misconception.fresh.state));
    expect(m.misconception.claimHolds).toBe(false); expect(accessClaimHolds(m.misconception.state, m.misconception.claim)).toBe(false);
    expect(m.misconception.reteach[0]!.state.derived.snapshot.result).not.toBe(m.misconception.reteach[1]!.state.derived.snapshot.result);
    const avoid = new Set([accessAnswer(m.guided.state).toUpperCase()]); expect(accessAnswer(generate(focus, avoid).guided.state)).not.toBe(accessAnswer(m.guided.state));
    expect(Object.keys(m).join(" ")).not.toMatch(/score|mastery|evidence/);
  });
  it("rejects tampered facts, traces, claims, correct choices, exposed results and unchanged fresh tasks", () => {
    const edits: ((m: AccessModel) => void)[] = [m => { m.beats[1]!.state.derived.snapshot.facts[0]!.outcome = "invented"; }, m => { m.beats[1]!.state.derived.trace = []; }, m => { m.guided.state.cursor = 1; m.guided.state.derived = deriveAccessState(m.guided.state); }, m => { m.guided.correct = (m.guided.correct + 1) % 3; }, m => { m.misconception.claimHolds = true; }, m => { m.misconception.fresh = structuredClone(m.guided); }];
    for (const edit of edits) { const m = generate(); edit(m); expect(accessControlModelSchema.safeParse(m).success).toBe(false); }
  });
  it("honours scored-answer exclusions and fails closed on unknown or exhausted scenarios", () => {
    const m = generate(), answer = accessAnswer(m.guided.state);
    const lesson = { steps: [{ id: "scored", stage: "practice", kind: "choice", choices: [{ t: answer, correct: true }] }] } as unknown as Lesson;
    expect(accessAnswer(generate("authorization", pixelScoredAnswers(lesson)).guided.state)).not.toBe(answer);
    const spec = { kind: "access_control" as const, focus: "authorization", scenario: fixture.id, gradeBand: "68" as const };
    expect(generatePixelSegment({ ...spec, focus: "unknown" }, { segmentId: "unknown" })).toBeNull(); expect(generatePixelSegment({ ...spec, scenario: "unknown" }, { segmentId: "unknown" })).toBeNull();
    const avoid = new Set(ACCESS_SCENARIOS.map(s => runAccessControl(accessProgram(s, "authorization")).final.result!));
    expect(generatePixelSegment(spec, { segmentId: "exhausted", avoid })).toBeNull();
  });
});
