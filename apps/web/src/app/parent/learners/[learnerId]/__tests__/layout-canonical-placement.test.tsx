// @vitest-environment node
/**
 * C6: the learner profile header shows the grade, age and name child
 * settings saved, not the ones the web store's row was created with.
 *
 * Child settings saves to identity-svc only. The header is rendered from the
 * guardian's LOCAL row (services/family/access.ts), which only a roster read
 * refreshed, so after a save it kept the old grade and age. The layout now
 * asks access.ts to read the placement back from identity-svc first, the
 * same read-back the parent roster uses (canonical-placement-sync).
 *
 * Rendered through the REAL layout and the REAL access resolution against an
 * isolated PGlite store, with a sealed parent session and identity-svc
 * stubbed at the fetch boundary. The catalog is the real English one; only
 * the client tab bar, links and navigation are stubbed. Every id, name,
 * date and token is synthetic.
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

describe("learner profile header after a child-settings save", () => {
  it("with identity-svc unreachable, says what the local row holds (the creation-time grade estimate)", async () => {
    process.env.IDENTITY_SVC_URL = IDENTITY;
    const calls = stubIdentity(null);
    const { meta, name } = await header();
    // The saved grade (C6 c), not its band ("Grades K–2").
    expect(meta).toContain("Age 7 · Grade 2 · ");
    expect(name).toBe("Maya Okoro");
    expect(calls).toEqual([`${IDENTITY}/api/users/learners`]);
  });

  it("shows the saved grade, age and name at once, and writes them to the local row", async () => {
    process.env.IDENTITY_SVC_URL = IDENTITY;
    const calls = stubIdentity({
      id: LEARNER,
      tenantId: T,
      parentId: PARENT,
      name: "Maya Okoro Diaz",
      gradeLevel: "Grade 4",
      gradeSource: "parent_override",
      dateOfBirth: dobForAge(9),
      ageYears: 9,
    });
    const { meta, name } = await header();
    // Old code: "Age 7 · Grade K-2" until a roster read refreshed the row,
    // then the band "Grade 3-5" rather than the saved grade.
    expect(meta).toContain("Age 9 · Grade 4 · ");
    expect(meta).not.toContain("Grade Grade");
    expect(name).toBe("Maya Okoro Diaz");
    expect(calls).toEqual([`${IDENTITY}/api/users/learners`]);
    const row = await localRow();
    expect(row).toMatchObject({ grade: "Grade 4", firstName: "Maya", lastName: "Okoro Diaz", dateOfBirth: dobForAge(9) });
  });

  it("never applies a canonical record that is another parent's", async () => {
    process.env.IDENTITY_SVC_URL = IDENTITY;
    stubIdentity({ id: LEARNER, tenantId: T, parentId: "c6-someone-else", name: "Other Name", gradeLevel: "Grade 8" });
    const { meta, name } = await header();
    expect(meta).toContain("Age 9 · Grade 4 · ");
    expect(meta).not.toContain("Grade 8");
    expect(name).toBe("Maya Okoro Diaz");
  });
});
