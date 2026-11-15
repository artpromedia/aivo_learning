/**
 * Probe 1: what the real web BFF route POST /api/parent/learners sends to
 * identity-svc for the bodies the web form and the native screen build
 * (apps/web/src/app/onboarding/learner/new/page.tsx:86-92,
 * apps/mobile/src/screens/Onboarding.tsx:223-229). The captured requests are
 * written to captured-bff-requests.json and replayed against the real
 * identity-svc route in 02-identity-replay.test.mts.
 */
import fs from "node:fs";
import path from "node:path";
import { createTestDb } from "@/server/db/client";

let db: any;
let actor: any;
vi.mock("@/server/core/http", async (importOriginal: any) => {
  const real = await importOriginal();
  return { ...real, authorize: async () => ({ actor }) };
});
vi.mock("@/server/db/client", async (importOriginal: any) => {
  const real = await importOriginal();
  return { ...real, getDb: async () => db };
});
vi.mock("@/lib/services/auth", async (importOriginal: any) => {
  const real = await importOriginal();
  return { ...real, getServiceSession: async () => ({ userId: actor.id, role: actor.role, tenantId: actor.tenantId, accessToken: "test-access-token" }) };
});

const OUT = path.join(path.dirname(new URL(import.meta.url).pathname), "captured-bff-requests.json");
const today = new Date();
const y = today.getUTCMonth() + 1 >= 8 ? today.getUTCFullYear() : today.getUTCFullYear() - 1;

/** Bodies exactly as the two clients build them. */
const CLIENT_BODIES: Record<string, Record<string, unknown>> = {
  "web: dob + confirmed suggestion + zip + iep no": { firstName: "Mila", dateOfBirth: `${y - 6}-01-15`, grade: "1", iep: "no", zipCode: "90210", country: "US" },
  "web: iep not answered (empty string)": { firstName: "Mila", dateOfBirth: `${y - 6}-01-15`, grade: "1", iep: "", zipCode: "90210", country: "US" },
  "web: iep unsure": { firstName: "Mila", dateOfBirth: `${y - 6}-01-15`, grade: "1", iep: "unsure", zipCode: "90210", country: "US" },
  "web: iep yes, PreK, age 3": { firstName: "Mila", dateOfBirth: `${y - 3}-01-15`, grade: "PreK", iep: "yes", zipCode: "10001", country: "US" },
  "web: K": { firstName: "Mila", dateOfBirth: `${y - 5}-01-15`, grade: "K", iep: "no", zipCode: "10001", country: "US" },
  "web: grade 12, age 17": { firstName: "Mila", dateOfBirth: `${y - 17}-01-15`, grade: "12", iep: "no", zipCode: "10001", country: "US" },
  "web: outside US (country only)": { firstName: "Mila", dateOfBirth: `${y - 8}-01-15`, grade: "3", iep: "no", country: "GB" },
  "web: override far from suggestion": { firstName: "Mila", dateOfBirth: `${y - 6}-01-15`, grade: "9", iep: "no", zipCode: "90210", country: "US" },
  "web: two-word first name": { firstName: "Mary Jane", dateOfBirth: `${y - 6}-01-15`, grade: "1", iep: "no", zipCode: "90210", country: "US" },
  "web: accented + apostrophe name": { firstName: "Zoë O'Neil-Çelik", dateOfBirth: `${y - 6}-01-15`, grade: "1", iep: "no", zipCode: "90210", country: "US" },
  "native: dob only (grade undefined, iep undefined)": { firstName: "Mila", dateOfBirth: `${y - 6}-01-15`, zipCode: "90210", country: "US" },
  "native: dob + grade, iep unsure": { firstName: "Mila", dateOfBirth: `${y - 10}-03-02`, grade: "5", iep: "unsure", zipCode: "73301", country: "US" },
  "api: dob only, no place": { firstName: "Mila", dateOfBirth: `${y - 6}-01-15` },
  "api: grade only (no dob)": { firstName: "Mila", grade: "4", zipCode: "90210", country: "US" },
  "api: legacy band": { firstName: "Mila", grade: "g35" },
  "api: schoolingMode homeschool": { firstName: "Mila", dateOfBirth: `${y - 6}-01-15`, schoolingMode: "homeschool", zipCode: "90210", country: "US" },
  "edge: 300-char first name": { firstName: "A".repeat(300), dateOfBirth: `${y - 6}-01-15`, grade: "1", iep: "no", zipCode: "90210", country: "US" },
  "edge: ZIP+4": { firstName: "Mila", dateOfBirth: `${y - 6}-01-15`, grade: "1", iep: "no", zipCode: "90210-1234", country: "US" },
};

it("captures the forwarded identity-svc request for each client body", async () => {
  db = await createTestDb();
  process.env.IDENTITY_SVC_URL = "http://identity.test";
  const captured: Array<{ label: string; clientBody: unknown; url: string; method: string; headers: Record<string, string>; body: unknown; bffStatusWhenIdentityAnswers503: number }> = [];
  for (const [label, clientBody] of Object.entries(CLIENT_BODIES)) {
    actor = { id: `parent-${crypto.randomUUID()}`, role: "parent", tenantId: `tenant-${crypto.randomUUID()}` };
    let seen: any = null;
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      if (String(url).includes("/api/users/learners")) {
        seen = { url: String(url), method: init.method, headers: init.headers, body: JSON.parse(String(init.body)) };
        return new Response(JSON.stringify({ error: "provision_unavailable", retryable: true }), { status: 503 });
      }
      return new Response("{}", { status: 404 });
    }));
    const { POST } = await import("@/app/api/parent/learners/route");
    const res = await POST(new Request("http://x/api/parent/learners", {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": `probe-capture-${crypto.randomUUID()}` },
      body: JSON.stringify(clientBody),
    }));
    const env = await res.json();
    if (!seen) {
      captured.push({ label, clientBody, url: "(BFF answered before calling identity-svc)", method: "", headers: {}, body: env, bffStatusWhenIdentityAnswers503: res.status });
      continue;
    }
    captured.push({ label, clientBody, ...seen, bffStatusWhenIdentityAnswers503: res.status });
  }
  fs.writeFileSync(OUT, JSON.stringify(captured, null, 2));
  for (const c of captured) console.log(c.label, "=>", c.bffStatusWhenIdentityAnswers503, JSON.stringify(c.body));
  expect(captured.length).toBe(Object.keys(CLIENT_BODIES).length);
});
