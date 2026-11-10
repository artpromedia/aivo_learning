import { z } from "zod";

const name = z.string().regex(/^[a-z][a-z0-9-]{0,31}$/);
const permission = z.enum(["read", "write", "share"]);
const role = z.enum(["viewer", "editor", "guest"]);
const principal = z.object({ id: name, role, authenticated: z.boolean() }).strict();
const resource = z.object({ id: name, owner: name }).strict();
const rule = z.object({ role, resource: name, action: permission, effect: z.enum(["allow", "deny"]) }).strict();
const request = z.object({ id: name, principal: name, resource: name, action: permission }).strict();
const atom = z.union([z.string().max(24), z.number().finite(), z.boolean(), z.null()]);
const input = z.record(z.string().max(24), atom).refine(v => Object.keys(v).length <= 4, "At most four fields");
const threat = z.enum(["eavesdrop", "tamper", "loss", "unauthorized-read"]);
const control = z.enum(["confidential-channel", "checksum", "backup", "policy"]);
export const accessActionSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("policy"), principals: z.array(principal).max(6), resources: z.array(resource).max(4), rules: z.array(rule).max(12), requests: z.array(request).max(6), requireAuth: z.boolean() }).strict(),
  z.object({ op: z.literal("sharing"), owner: name, audience: z.array(z.object({ id: name, group: z.enum(["owner", "class", "outside"]) }).strict()).max(6), scope: z.enum(["private", "class", "public"]), consent: z.boolean() }).strict(),
  z.object({ op: z.literal("signin"), account: name, signedIn: z.boolean(), granted: z.boolean() }).strict(),
  z.object({ op: z.literal("password"), sample: z.string().regex(/^DEMO-[A-Za-z0-9!.-]{0,18}$/), minimum: z.number().int().min(6).max(20), digit: z.boolean(), symbol: z.boolean() }).strict(),
  z.object({ op: z.literal("cipher"), text: z.string().regex(/^[A-Z]{1,8}$/), shift: z.number().int().min(1).max(25), key: z.number().int().min(1).max(31) }).strict(),
  z.object({ op: z.literal("integrity"), original: z.array(z.number().int().min(0).max(255)).max(8), received: z.array(z.number().int().min(0).max(255)).max(8), check: z.enum(["checksum", "length", "encryption"]), encrypted: z.boolean() }).strict(),
  z.object({ op: z.literal("phishing"), sender: z.string().regex(/^[a-z]{1,12}\.invalid$/), link: z.string().regex(/^[a-z]{1,12}\.invalid$/), urgency: z.boolean(), asksSecret: z.boolean() }).strict(),
  z.object({ op: z.literal("validate"), input, maximum: z.number().int().min(1).max(20), strictTypes: z.boolean(), allowExtra: z.boolean() }).strict(),
  z.object({ op: z.literal("licence"), creator: name, credit: name.nullable(), source: z.boolean(), licence: z.enum(["credit-required", "no-remix", "no-commercial"]), remix: z.boolean(), commercial: z.boolean() }).strict(),
  z.object({ op: z.literal("provenance"), fields: z.array(z.object({ id: name, source: z.enum(["entered", "device", "inferred"]) }).strict()).max(6), onlyEntered: z.boolean(), includeInferred: z.boolean() }).strict(),
  z.object({ op: z.literal("threats"), threats: z.array(threat).max(4), controls: z.array(control).max(4) }).strict(),
]);
export const accessProgramSchema = z.object({ synthetic: z.literal(true), caseId: name, action: accessActionSchema }).strict().superRefine((p, ctx) => {
  const a = p.action;
  if (a.op === "policy") {
    const ids = new Set(a.principals.map(p => p.id)), resources = new Set(a.resources.map(r => r.id));
    if (ids.size !== a.principals.length || resources.size !== a.resources.length || new Set(a.requests.map(r => r.id)).size !== a.requests.length || a.resources.some(r => !ids.has(r.owner)) || a.requests.some(r => !ids.has(r.principal) || !resources.has(r.resource)) || a.rules.some(r => !resources.has(r.resource))) ctx.addIssue({ code: "custom", message: "Unique identities and known policy references required" });
  }
  if (a.op === "sharing" && (new Set(a.audience.map(p => p.id)).size !== a.audience.length || a.audience.filter(p => p.group === "owner").length !== 1 || !a.audience.some(p => p.id === a.owner && p.group === "owner"))) ctx.addIssue({ code: "custom", message: "One known owner and unique audience required" });
  if (a.op === "provenance" && new Set(a.fields.map(f => f.id)).size !== a.fields.length) ctx.addIssue({ code: "custom", message: "Unique field identities required" });
});
export type AccessProgram = z.infer<typeof accessProgramSchema>;
export const accessSnapshotSchema = z.object({ result: z.string().nullable(), facts: z.array(z.object({ subject: z.string(), outcome: z.string() }).strict()).max(24), event: z.string().nullable() }).strict();
export type AccessSnapshot = z.infer<typeof accessSnapshotSchema>;
export function runAccessControl(value: AccessProgram, budget = 256) {
  const p = accessProgramSchema.parse(value), a = p.action;
  if (!Number.isInteger(budget) || budget < 1 || budget > 2048) throw new RangeError("Invalid defensive simulation budget");
  let work = 0;
  const tick = () => { if (++work > budget) throw new RangeError("Defensive simulation budget exhausted"); };
  const initial: AccessSnapshot = { result: null, facts: [], event: null }, state: AccessSnapshot = { result: null, facts: [], event: null }, trace: AccessSnapshot[] = [];
  const snapshot = (): AccessSnapshot => ({ ...state, facts: state.facts.map(f => ({ ...f })) });
  const emit = (event: string) => { tick(); state.event = event; trace.push(snapshot()); };
  const fact = (subject: string, outcome: string) => { tick(); state.facts.push({ subject, outcome }); };
  const result = (s: string) => { state.result = `${p.caseId}: ${s}`; };
  if (a.op === "policy") {
    const allowed: string[] = [];
    for (const r of a.requests) {
      const who = a.principals.find(p => p.id === r.principal)!;
      const rules = a.rules.filter(rule => { tick(); return rule.role === who.role && rule.resource === r.resource && rule.action === r.action; });
      const reason = a.requireAuth && !who.authenticated ? "sign-in required" : rules.some(r => r.effect === "deny") ? "explicit deny" : rules.some(r => r.effect === "allow") ? "allow" : "default deny";
      if (reason === "allow") allowed.push(r.id); fact(r.id, reason); emit("evaluate " + r.id);
    }
    result(allowed.join(", ") || "none allowed");
  } else if (a.op === "sharing") {
    const viewers = a.audience.filter(who => { tick(); return a.consent && (who.group === "owner" || a.scope === "public" || a.scope === "class" && who.group === "class"); }).map(who => who.id).sort();
    fact("scope", a.scope); fact("permission recorded", String(a.consent)); result(a.consent ? viewers.join(", ") || "no viewers" : "withhold picture");
  } else if (a.op === "signin") {
    fact(a.account, a.signedIn ? "pretend identity checked" : "not signed in"); emit("check pretend identity");
    fact("action", a.signedIn && a.granted ? "allowed" : "denied"); result(`${a.signedIn ? "signed in" : "signed out"}; action ${a.signedIn && a.granted ? "allowed" : "denied"}`);
  } else if (a.op === "password") {
    const missing = [a.sample.length < a.minimum ? "length" : "", a.digit && !/[0-9]/.test(a.sample) ? "digit" : "", a.symbol && !/[!.]/.test(a.sample) ? "symbol" : ""].filter(Boolean);
    fact("pretend sample length", String(a.sample.length)); fact("toy rules missing", missing.join(", ") || "none"); result(missing.length ? "needs " + missing.join(", ") : "meets toy rules");
  } else if (a.op === "cipher") {
    const codes = [...a.text].map(c => { tick(); return c.charCodeAt(0); });
    const caesar = codes.map(n => String.fromCharCode(65 + (n - 65 + a.shift) % 26)).join("");
    const xor = codes.map(n => n ^ a.key);
    fact("Caesar", caesar); emit("shift letters with wraparound"); fact("XOR", xor.join(".")); result(`Caesar ${caesar}; XOR ${xor.join(".")}`);
  } else if (a.op === "integrity") {
    const sum = (bytes: number[]) => bytes.reduce((total, byte) => { tick(); return (total + byte) % 256; }, 0);
    const x = sum(a.original), y = sum(a.received); fact("original checksum", String(x)); fact("received checksum", String(y)); emit("compare synthetic byte arrays");
    result(a.check === "checksum" ? `sum ${x}/${y}; ${x === y ? "matches, not proof" : "differs"}` : a.check === "length" ? `length ${a.original.length}/${a.received.length}; ${a.original.length === a.received.length ? "same length" : "differs"}` : `${a.encrypted ? "encrypted" : "not encrypted"}; integrity unknown`);
  } else if (a.op === "phishing") {
    const signals = [a.sender !== a.link ? "link mismatch" : "", a.urgency ? "urgency" : "", a.asksSecret ? "secret request" : ""].filter(Boolean);
    for (const signal of signals) fact(signal, "review with a trusted helper"); result(signals.join(", ") || "no listed signals; not proof");
  } else if (a.op === "validate") {
    const issues: string[] = [], raw = a.input.count;
    const count = !a.strictTypes && typeof raw === "string" && /^\d{1,2}$/.test(raw) ? Number(raw) : raw;
    if (typeof a.input.name !== "string" || !/^[a-z]{1,8}$/.test(a.input.name)) issues.push("name");
    if (typeof count !== "number" || !Number.isInteger(count)) issues.push("count type"); else if (count < 0 || count > a.maximum) issues.push("count range");
    if (!a.allowExtra && Object.keys(a.input).some(k => k !== "name" && k !== "count")) issues.push("extra field");
    for (const issue of issues) fact(issue, "reject before use"); result(issues.length ? "reject " + issues.join(", ") : "valid by toy schema");
  } else if (a.op === "licence") {
    const needs = [a.credit !== a.creator ? "credit" : "", !a.source ? "source" : "", a.licence === "no-remix" && a.remix || a.licence === "no-commercial" && a.commercial ? "permission" : ""].filter(Boolean);
    fact("stipulated toy licence", a.licence); for (const need of needs) fact(need, "required by this case"); result(needs.length ? "needs " + needs.join(", ") : "ready under stated terms");
  } else if (a.op === "provenance") {
    const selected = a.fields.filter(f => { tick(); return a.onlyEntered ? f.source === "entered" : f.source === "device" || a.includeInferred && f.source === "inferred"; });
    for (const field of selected) fact(field.id, field.source); result(selected.map(f => f.id).join(", ") || "none");
  } else {
    const protects = { eavesdrop: "confidential-channel", tamper: "checksum", loss: "backup", "unauthorized-read": "policy" } as const;
    const gaps = a.threats.filter(t => { tick(); const covered = a.controls.includes(protects[t]); fact(t, covered ? t === "tamper" ? "toy checksum check" : "stated control present" : "unaddressed"); return !covered; });
    result(gaps.length ? "unaddressed " + gaps.join(", ") : "listed controls present");
  }
  emit("defensive result under stated rules"); return { initial, trace, final: snapshot(), work };
}
export type AccessMisconception = "sign-in-is-permission" | "skip-authentication" | "deny-useful-access" | "consent-is-public" | "ignore-consent" | "broaden-audience" | "weaken-password-rule" | "length-is-everything" | "wrong-cipher-key" | "encryption-solves-all" | "length-is-integrity" | "trust-sender" | "ignore-pressure" | "coercion-is-validation" | "ignore-extra-fields" | "credit-name-is-enough" | "source-is-credit" | "ignore-licence" | "omit-credit" | "collection-is-entry" | "inference-is-raw" | "ignore-other-threats" | "policy-is-encryption";
export function accessCounterfactuals(program: AccessProgram): { program: AccessProgram; misconception: AccessMisconception }[] {
  const a = accessProgramSchema.parse(program), b = accessProgramSchema.parse(program);
  let names: [AccessMisconception, AccessMisconception];
  const x = a.action, y = b.action;
  if (x.op === "policy" && y.op === "policy") {
    x.rules = x.requests.map(r => ({ role: x.principals.find(p => p.id === r.principal)!.role, resource: r.resource, action: r.action, effect: "allow" as const }));
    if (y.rules.some(r => r.role === "guest" && r.effect === "allow")) { y.requireAuth = false; names = ["sign-in-is-permission", "skip-authentication"]; }
    else { y.rules = y.rules.map(r => ({ ...r, effect: "deny" })); names = ["sign-in-is-permission", "deny-useful-access"]; }
  } else if (x.op === "sharing" && y.op === "sharing") {
    x.scope = "public";
    if (y.scope === "private") { y.scope = "class"; names = ["broaden-audience", "broaden-audience"]; }
    else { y.consent = false; names = ["consent-is-public", "ignore-consent"]; }
  } else if (x.op === "signin" && y.op === "signin") { x.granted = true; y.signedIn = false; names = ["sign-in-is-permission", "skip-authentication"]; }
  else if (x.op === "password" && y.op === "password") { x.minimum = 6; y.sample = "DEMO-xxx"; names = ["weaken-password-rule", "length-is-everything"]; }
  else if (x.op === "cipher" && y.op === "cipher") { x.shift = x.shift % 25 + 1; y.key = y.key % 31 + 1; names = ["wrong-cipher-key", "wrong-cipher-key"]; }
  else if (x.op === "integrity" && y.op === "integrity") { x.check = "encryption"; y.check = "length"; names = ["encryption-solves-all", "length-is-integrity"]; }
  else if (x.op === "phishing" && y.op === "phishing") { x.link = x.sender; y.urgency = false; y.asksSecret = false; names = ["trust-sender", "ignore-pressure"]; }
  else if (x.op === "validate" && y.op === "validate") { x.strictTypes = false; y.allowExtra = true; names = ["coercion-is-validation", "ignore-extra-fields"]; }
  else if (x.op === "licence" && y.op === "licence") {
    if (x.licence === "credit-required") { x.credit = x.creator; y.source = true; names = ["credit-name-is-enough", "source-is-credit"]; }
    else { x.licence = "credit-required"; y.credit = null; names = ["ignore-licence", "omit-credit"]; }
  } else if (x.op === "provenance" && y.op === "provenance") { x.onlyEntered = true; y.includeInferred = false; names = ["collection-is-entry", "inference-is-raw"]; }
  else if (x.op === "threats" && y.op === "threats") { x.threats = ["eavesdrop"]; y.controls = y.controls.filter(c => c !== "confidential-channel"); names = ["ignore-other-threats", "policy-is-encryption"]; }
  else throw new TypeError("Unsupported defensive action");
  return [a, b].map((program, i) => ({ program, misconception: names[i]! }));
}
