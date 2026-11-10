import type { AccessProgram } from "./pixel-access-control.js";

export const ACCESS_FOCUSES = ["pretend-signin", "credit-work", "picture-permission", "private-sharing", "sharing-scope", "authorization", "toy-ciphers", "licence-plan", "data-provenance", "phishing-signals", "integrity-check", "threat-controls", "input-validation", "least-privilege", "credit-ideas", "pretend-password"] as const;
export type AccessFocus = typeof ACCESS_FOCUSES[number];
export const ACCESS_SCENARIOS = [
  { id: "lab-sandbox", prefix: "lab", text: "SUN", amount: 2 },
  { id: "pond-sandbox", prefix: "pond", text: "MAP", amount: 4 },
  { id: "dune-sandbox", prefix: "dune", text: "BAG", amount: 6 },
  { id: "glen-sandbox", prefix: "glen", text: "OWL", amount: 8 },
] as const;
export type AccessScenario = typeof ACCESS_SCENARIOS[number];
export function accessProgram(s: AccessScenario, focus: AccessFocus): AccessProgram {
  const id = (x: string) => `${s.prefix}-${x}`;
  let action: AccessProgram["action"];
  if (focus === "authorization" || focus === "least-privilege") {
    action = { op: "policy", requireAuth: true, principals: [{ id: id("member"), role: "viewer", authenticated: true }, { id: id("visitor"), role: "guest", authenticated: false }], resources: [{ id: id("drawing"), owner: id("member") }],
      rules: [{ role: "viewer", resource: id("drawing"), action: "read", effect: "allow" }, ...(focus === "authorization" ? [{ role: "guest" as const, resource: id("drawing"), action: "read" as const, effect: "allow" as const }] : [])],
      requests: [{ id: id("read"), principal: id("member"), resource: id("drawing"), action: "read" }, { id: id("write"), principal: id("member"), resource: id("drawing"), action: "write" }, { id: id("guest"), principal: id("visitor"), resource: id("drawing"), action: "read" }] };
  } else if (["picture-permission", "private-sharing", "sharing-scope"].includes(focus)) {
    action = { op: "sharing", owner: id("owner"), audience: [{ id: id("owner"), group: "owner" }, { id: id("peer"), group: "class" }, { id: id("visitor"), group: "outside" }], scope: focus === "private-sharing" ? "private" : "class", consent: true };
  } else if (focus === "pretend-signin") action = { op: "signin", account: id("account"), signedIn: true, granted: false };
  else if (focus === "pretend-password") action = { op: "password", sample: `DEMO-${s.prefix}7!`, minimum: 12, digit: true, symbol: true };
  else if (focus === "toy-ciphers") action = { op: "cipher", text: s.text, shift: s.amount, key: s.amount };
  else if (focus === "integrity-check") action = { op: "integrity", original: [s.amount, 10, 20], received: [s.amount, 10, 21], check: "checksum", encrypted: true };
  else if (focus === "phishing-signals") action = { op: "phishing", sender: `${s.prefix}.invalid`, link: `${s.prefix}help.invalid`, urgency: true, asksSecret: true };
  else if (focus === "input-validation") action = { op: "validate", input: { name: s.prefix, count: String(s.amount), extra: "demo" }, maximum: 10, strictTypes: true, allowExtra: false };
  else if (focus === "data-provenance") action = { op: "provenance", fields: [{ id: id("colour"), source: "entered" }, { id: id("light"), source: "device" }, { id: id("season"), source: "inferred" }], onlyEntered: false, includeInferred: true };
  else if (focus === "threat-controls") action = { op: "threats", threats: ["eavesdrop", "tamper", "loss", "unauthorized-read"], controls: ["confidential-channel", ...(s.amount === 8 ? [] : ["policy" as const]), ...(s.amount === 4 ? ["checksum" as const] : s.amount === 6 ? ["backup" as const] : [])] };
  else action = { op: "licence", creator: id("maker"), credit: focus === "licence-plan" ? id("maker") : null, source: focus === "licence-plan", licence: focus === "licence-plan" ? "no-commercial" : "credit-required", remix: false, commercial: focus === "licence-plan" };
  return { synthetic: true, caseId: id("case"), action };
}
