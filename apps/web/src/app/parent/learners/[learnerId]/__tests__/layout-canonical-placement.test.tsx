// @vitest-environment node
/**
 * C6 and O30: the learner profile header shows the grade, age and name child
 * settings saved, and a render of it never calls identity-svc.
 *
 * Child settings saves to identity-svc only. The header is rendered from the
 * guardian's LOCAL row (services/family/access.ts). O30 (owner accepted the
 * recommended default on 2026-11-15): the canonical learner is read back
 * ONLY right after a child-settings save, when child settings asks
 * GET /api/parent/learners/:learnerId?readBack=canonical once; that read
 * updates the local row, and the header refreshed next renders from it. A
 * plain render, and a plain detail read, make no identity-svc call.
 *
 * Rendered through the REAL layout, the REAL access resolution and the REAL
 * detail route against an isolated PGlite store, with a sealed parent
 * session and identity-svc stubbed at the fetch boundary. The catalog is the
 * real English one; only the client tab bar, links and navigation are
 * stubbed. Every id, name, date and token is synthetic.
 */
import * as React from "react";
import os from "node:os";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createTranslator } from "next-intl";
import enMessages from "../../../../../../messages/en.json";

let currentCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" && currentCookie ? { value: currentCookie } : undefined),
    set: () => {},
  }),
  headers: async () => ({ get: () => null }),
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirected to ${to}`);
  },
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async (namespace: string) =>
    createTranslator({ locale: "en", messages: enMessages as never, namespace: namespace as never }),
}));
vi.mock("@/components/parent/learner-profile/LearnerTabs", () => ({ LearnerTabs: () => <nav data-testid="tabs" /> }));

const IDENTITY = "http://identity-svc.c6-header.test";
const PARENT = "c6-header-parent";
const LEARNER = "c6-header-learner";
let T: string;

/** A date of birth that makes the learner exactly `years` old today (plus a month). */
function dobForAge(years: number): string {
  const d = new Date();
  d.setUTCFullYear(d.getUTCFullYear() - years);
  d.setUTCMonth(d.getUTCMonth() - 1);
  return d.toISOString().slice(0, 10);
}

async function localRow() {
  const { getDb } = await import("@/server/db/client");
  const { eq } = await import("drizzle-orm");
  const s = await import("@/server/db/schema");
  const [row] = await (await getDb()).select().from(s.learners).where(eq(s.learners.id, LEARNER));
  return row;
}

async function header(): Promise<{ meta: string; name: string }> {
  const { default: LearnerProfileLayout } = await import("../layout");
  const html = renderToStaticMarkup(
    await LearnerProfileLayout({ children: <div />, params: Promise.resolve({ learnerId: LEARNER }) }),
  );
  const text = (re: RegExp) => (re.exec(html)?.[1] ?? "").replace(/<[^>]+>/g, "").replace(/<!-- -->/g, "");
  return {
    meta: text(/data-testid="learner-profile-meta"[^>]*>([\s\S]*?)<\/div>/),
    name: text(/<h1[^>]*>([\s\S]*?)<\/h1>/),
  };
}

function stubIdentity(record: Record<string, unknown> | null) {
  const calls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      calls.push(String(input));
      if (!record) return new Response("unavailable", { status: 503 });
      return new Response(JSON.stringify([record]), { status: 200, headers: { "content-type": "application/json" } });
    }),
  );
  return calls;
}

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(
    os.tmpdir(),
    `aivo-c6-header-test-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );
  const { getDb } = await import("@/server/db/client");
  const { DEFAULT_TENANT_ID } = await import("@/server/core/rbac");
  T = DEFAULT_TENANT_ID;
  const s = await import("@/server/db/schema");
  // The row as onboarding created it: Grade 2, no date of birth on file.
  await (await getDb()).insert(s.learners).values({
    id: LEARNER,
    tenantId: T,
    firstName: "Maya",
    lastName: "Okoro",
    grade: "Grade 2",
    guardianIds: [PARENT],
  });
  const { sealSession } = await import("@/lib/auth/cookie-crypto");
  currentCookie = await sealSession({ userId: PARENT, role: "parent", tenantId: T, accessToken: "synthetic-c6-token" });
}, 120_000);

afterEach(() => {
  delete process.env.IDENTITY_SVC_URL;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function detail(query = ""): Promise<{ status: number; body: { data?: Record<string, unknown> } }> {
  const { GET } = await import("@/app/api/parent/learners/[learnerId]/route");
  const res = await GET(new Request(`http://web.test/api/parent/learners/${LEARNER}${query}`), {
    params: Promise.resolve({ learnerId: LEARNER }),
  });
  return { status: res.status, body: (await res.json()) as { data?: Record<string, unknown> } };
}

const saved = {
  id: LEARNER,
  tenantId: "",
  parentId: PARENT,
  name: "Maya Okoro Diaz",
  gradeLevel: "Grade 4",
  gradeSource: "parent_override",
  ageYears: 9,
};

describe("learner profile header after a child-settings save", () => {
  it("a render makes no identity-svc call and says what the local row holds (O30)", async () => {
    process.env.IDENTITY_SVC_URL = IDENTITY;
    const calls = stubIdentity({ ...saved, tenantId: T, dateOfBirth: dobForAge(9) });
    const { meta, name } = await header();
    // The creation-time row: Grade 2, no date of birth (age from the grade).
    expect(meta).toContain("Age 7 · Grade 2 · ");
    expect(name).toBe("Maya Okoro");
    // Old code read identity-svc on every layout render.
    expect(calls).toEqual([]);
  });

  it("a plain detail read makes no identity-svc call either (O30)", async () => {
    process.env.IDENTITY_SVC_URL = IDENTITY;
    const calls = stubIdentity({ ...saved, tenantId: T, dateOfBirth: dobForAge(9) });
    const got = await detail();
    expect(got.status).toBe(200);
    expect(got.body.data).toMatchObject({ id: LEARNER, gradeLevel: "Grade 2", lastName: "Okoro" });
    expect(calls).toEqual([]);
    expect(await localRow()).toMatchObject({ grade: "Grade 2", lastName: "Okoro", dateOfBirth: null });
  });

  it("with identity-svc unreachable, the read-back after a save serves and keeps the stored row", async () => {
    process.env.IDENTITY_SVC_URL = IDENTITY;
    const calls = stubIdentity(null);
    const got = await detail("?readBack=canonical");
    expect(got.status).toBe(200);
    expect(got.body.data).toMatchObject({ gradeLevel: "Grade 2", lastName: "Okoro" });
    expect(calls).toEqual([`${IDENTITY}/api/users/learners`]);
    expect((await header()).meta).toContain("Age 7 · Grade 2 · ");
  });

  it("the read-back after a save asks identity-svc once and updates the row; the header refreshed next shows the save", async () => {
    process.env.IDENTITY_SVC_URL = IDENTITY;
    const calls = stubIdentity({ ...saved, tenantId: T, dateOfBirth: dobForAge(9) });
    const got = await detail("?readBack=canonical");
    expect(got.status).toBe(200);
    expect(got.body.data).toMatchObject({ gradeLevel: "Grade 4", lastName: "Okoro Diaz", age: 9 });
    expect(JSON.stringify(got.body)).not.toContain(dobForAge(9));
    expect(calls).toEqual([`${IDENTITY}/api/users/learners`]);
    const row = await localRow();
    expect(row).toMatchObject({ grade: "Grade 4", firstName: "Maya", lastName: "Okoro Diaz", dateOfBirth: dobForAge(9) });

    const { meta, name } = await header();
    expect(meta).toContain("Age 9 · Grade 4 · ");
    expect(meta).not.toContain("Grade Grade");
    expect(name).toBe("Maya Okoro Diaz");
    // Still only the one call: the refreshed header did not ask again.
    expect(calls).toEqual([`${IDENTITY}/api/users/learners`]);
  });

  it("the read-back never applies a canonical record that is another parent's", async () => {
    process.env.IDENTITY_SVC_URL = IDENTITY;
    stubIdentity({ id: LEARNER, tenantId: T, parentId: "c6-someone-else", name: "Other Name", gradeLevel: "Grade 8" });
    await detail("?readBack=canonical");
    const { meta, name } = await header();
    expect(meta).toContain("Age 9 · Grade 4 · ");
    expect(meta).not.toContain("Grade 8");
    expect(name).toBe("Maya Okoro Diaz");
  });
});
