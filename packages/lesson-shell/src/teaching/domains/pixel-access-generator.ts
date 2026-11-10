import { runAccessControl, accessCounterfactuals, type AccessProgram, type AccessMisconception } from "./pixel-access-control.js";
import { accessControlModelSchema, deriveAccessState, accessAnswer, accessClaimHolds, type AccessModel, type AccessState } from "./pixel-access-model.js";
import { ACCESS_FOCUSES, ACCESS_SCENARIOS, accessProgram, type AccessFocus, type AccessScenario } from "./pixel-access-scenarios.js";
import { pixelChoicePosition } from "./pixel-copy.js";
import { normalizePixelAnswer } from "./pixel-grid-generator.js";
import type { PixelSpec } from "./pixel-topic-map.js";

const copy: Record<AccessFocus, { title: string; rule: string; prompt: string }> = {
  "pretend-signin": { title: "Finish a pretend sign-in", rule: "Signing in checks who you are. It does not allow every action.", prompt: "What do the pretend sign-in and permission checks show?" },
  "credit-work": { title: "Attach useful credit", rule: "This toy licence requires the creator and a source. Credit does not replace permission.", prompt: "Which required credit details are missing?" },
  "picture-permission": { title: "Check picture permission", rule: "Recorded permission is for the class only. It does not allow public sharing.", prompt: "Who can see this synthetic picture under the recorded permission?" },
  "private-sharing": { title: "Protect a private draft", rule: "A private draft is visible only to its owner. Signing in does not widen its audience.", prompt: "Who can see this private synthetic draft?" },
  "sharing-scope": { title: "Check a sharing boundary", rule: "Class sharing includes the owner and class members, not outside viewers.", prompt: "Who can see this class-only synthetic post?" },
  "authorization": { title: "Separate identity and permission", rule: "Check authentication and the requested action separately. A signed-in reader cannot automatically write.", prompt: "Which requests does this policy allow?" },
  "toy-ciphers": { title: "Compare two toy ciphers", rule: "Caesar shifts letters. XOR combines character codes with a key. Neither toy cipher is real security.", prompt: "What do both toy ciphers compute with these keys?" },
  "licence-plan": { title: "Check a licence against a plan", rule: "Use the stipulated terms. Attribution alone does not permit a commercial use forbidden by this toy licence.", prompt: "What does the plan still need under these stated toy terms?" },
  "data-provenance": { title: "Trace collected and inferred data", rule: "Device observations and inferences are not typed entries. Origin does not establish consent.", prompt: "Which synthetic fields were not directly entered?" },
  "phishing-signals": { title: "Review synthetic message signals", rule: "Compare sender and link domains, urgency and secret requests. Signals invite review, not a guaranteed verdict.", prompt: "Which listed signals need review with a trusted helper?" },
  "integrity-check": { title: "Check for changed data", rule: "Compare byte checksums. Encryption alone does not establish integrity. A matching toy checksum can hide changes.", prompt: "What does this toy checksum comparison show?" },
  "threat-controls": { title: "Match controls to threats", rule: "The board assumes a confidential channel. That does not address tampering or loss. Toy ciphers are not secure channels.", prompt: "Which listed threats still lack a matching control?" },
  "input-validation": { title: "Reject malformed toy input", rule: "Check types, ranges and allowed fields before use. Never execute input text.", prompt: "Which schema checks reject this synthetic input?" },
  "least-privilege": { title: "Keep only needed access", rule: "Grant the stated read task, not writing or visitor access. Deny unmatched requests.", prompt: "Which requests remain allowed under the narrow policy?" },
  "credit-ideas": { title: "Give credit for borrowed ideas", rule: "Name the maker and show the source. These pretend terms ask for both.", prompt: "Which credit details does this pretend example need?" },
  "pretend-password": { title: "Check a pretend password", rule: "Check only the DEMO sample against the toy rules. Never enter or share a real password.", prompt: "Which stated rules does this pretend sample still need?" },
};
const feedback: Record<AccessMisconception, string> = {
  "sign-in-is-permission": "That grants extra actions instead of checking the stated permission.",
  "skip-authentication": "That skips the identity check.",
  "deny-useful-access": "That removes the needed read permission too.",
  "consent-is-public": "That widens class permission to public sharing.",
  "ignore-consent": "That removes the recorded permission.",
  "broaden-audience": "That widens a private audience.",
  "weaken-password-rule": "That weakens the stated length rule.",
  "length-is-everything": "That substitutes a sample without a digit or required symbol.",
  "wrong-cipher-key": "That changes one cipher key.",
  "encryption-solves-all": "That checks encryption instead of integrity.",
  "length-is-integrity": "That compares lengths instead of byte checksums.",
  "trust-sender": "That replaces the mismatching link with the sender domain.",
  "ignore-pressure": "That removes the urgency and secret request.",
  "coercion-is-validation": "That converts text instead of enforcing the stated type.",
  "ignore-extra-fields": "That ignores unexpected fields.",
  "credit-name-is-enough": "That adds the creator but not the source.",
  "source-is-credit": "That adds the source but not the creator.",
  "ignore-licence": "That replaces the restriction with different terms.",
  "omit-credit": "That drops required credit.",
  "collection-is-entry": "That looks only at typed entries.",
  "inference-is-raw": "That omits inferred fields.",
  "ignore-other-threats": "That removes every threat except eavesdropping.",
  "policy-is-encryption": "That removes the confidential channel.",
};
export function accessState(program: AccessProgram, cursor = 0): AccessState {
  const raw = { access: "sandbox" as const, program, cursor }; return { ...raw, derived: deriveAccessState(raw) };
}
function taskFor(s: AccessScenario, focus: AccessFocus, segmentId: string, id: string): AccessModel["guided"] {
  const program = accessProgram(s, focus), state = accessState(program), actual = accessAnswer(state), correct = pixelChoicePosition(segmentId, id);
  const choices: { label: string; feedback?: string }[] = accessCounterfactuals(program).map(c => ({ label: runAccessControl(c.program).final.result!, feedback: `${feedback[c.misconception]} Follow the sandbox rules.` }));
  choices.splice(correct, 0, { label: actual });
  return { id, state, ask: "result", prompt: copy[focus].prompt, choices, correct, hints: [copy[focus].rule], right: `Yes. The sandbox gives ${actual}. ${copy[focus].rule}` };
}
export function generateAccessControlModel(spec: PixelSpec, segmentId: string, avoid: ReadonlySet<string> = new Set()): AccessModel | null {
  if (!ACCESS_FOCUSES.includes(spec.focus as AccessFocus) || !ACCESS_SCENARIOS.some(s => s.id === spec.scenario)) return null;
  const focus = spec.focus as AccessFocus, c = copy[focus], excluded = new Set([...avoid].map(normalizePixelAnswer));
  const pool = [...ACCESS_SCENARIOS].sort((a, b) => Number(b.id === spec.scenario) - Number(a.id === spec.scenario));
  for (const demo of pool) {
    const program = accessProgram(demo, focus), run = runAccessControl(program), changed = accessCounterfactuals(program)[0]!, bad = runAccessControl(changed.program);
    if ([run, bad].some(r => r.trace.some(t => t.result !== null && excluded.has(normalizePixelAnswer(t.result))))) continue;
    for (const a of pool.filter(s => s.id !== demo.id)) for (const b of pool.filter(s => s.id !== demo.id && s.id !== a.id)) {
      const guided = taskFor(a, focus, segmentId, "access-guided"), fresh = taskFor(b, focus, segmentId, "access-fresh");
      if ([guided, fresh].some(t => t.choices.some(v => excluded.has(normalizePixelAnswer(v.label))))) continue;
      const state = accessState(program), explanation = `${feedback[changed.misconception]} The changed sandbox gives ${bad.final.result}. The original gives ${run.final.result}.`;
      const model: AccessModel = { kind: "access_control", family: "C11", focus, construct: c.title,
        beats: Array.from({ length: run.trace.length + 1 }, (_, cursor) => ({ id: `access-model-${cursor}`, state: accessState(program, cursor), caption: cursor === 0 ? `Sandbox only. ${c.rule}` : `Sandbox trace: ${run.trace[cursor - 1]!.event}.`, ...(cursor === run.trace.length ? { why: c.rule } : {}) })),
        guided, misconception: { id: "access-check", prompt: `${feedback[changed.misconception]} Would that change leave the simulated result unchanged?`, state, claim: { type: "ignore-control", params: {} }, claimHolds: accessClaimHolds(state, { type: "ignore-control", params: {} }), feedbackYes: explanation, feedbackNo: `Right. ${explanation}`,
          reteach: [{ id: "access-changed", state: accessState(changed.program, bad.trace.length), caption: `Changed sandbox: ${bad.final.result}.` }, { id: "access-original", state: accessState(program, run.trace.length), caption: `Original sandbox: ${run.final.result}.`, why: "Synthetic, defensive cases only. Never share secrets or test real systems. These rules are not legal advice or security guarantees." }], fresh } };
      const parsed = accessControlModelSchema.safeParse(model); if (parsed.success) return parsed.data;
    }
  }
  return null;
}
