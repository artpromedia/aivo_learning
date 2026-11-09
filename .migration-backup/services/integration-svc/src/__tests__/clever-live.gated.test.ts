/**
 * GATED live integration test against a real Clever sandbox district.
 *
 * Runs ONLY when an explicit CI secret is present:
 *   CLEVER_SANDBOX_DISTRICT_TOKEN  district-app token for the sandbox district
 *                                  (NOT a user SSO token)
 *
 * Without it every case is skipped — never failed. STRICTLY READ-ONLY.
 * Clever is a roster source: this proves rostering only, never coursework.
 */
import { describe, expect, it } from "vitest";
import { extractClever } from "../connectors/clever/index.js";

const TOKEN = process.env.CLEVER_SANDBOX_DISTRICT_TOKEN;

describe.skipIf(!TOKEN)("Clever live sandbox district (gated)", () => {
  it("reads the district the token is scoped to", async () => {
    const res = await fetch("https://api.clever.com/v3.0/districts", {
      headers: { authorization: `Bearer ${TOKEN}`, accept: "application/json" },
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { data?: Array<{ data?: { id?: string } }> };
    expect(body.data?.length).toBe(1); // a district-app token sees exactly its district
    expect(typeof body.data?.[0]?.data?.id).toBe("string");
  }, 30_000);

  it("extracts a canonical roster snapshot (schools, sections, enrollments)", async () => {
    const snap = await extractClever({ token: TOKEN! });
    expect(snap.orgs.length).toBeGreaterThan(0);
    for (const u of snap.users) expect(u.sourcedId.length).toBeGreaterThan(0);
    const classIds = new Set(snap.classes.map((c) => c.sourcedId));
    for (const e of snap.enrollments) expect(classIds.has(e.classSourcedId)).toBe(true);
  }, 180_000);
});
