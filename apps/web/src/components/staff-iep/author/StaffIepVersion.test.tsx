// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import en from "../../../../messages/en.json";
import StaffIepEditPage from "@/app/(staff)/staff/iep/[learnerId]/edit/page";
import { oneProductIepEnabled } from "@/lib/one-product/area-flags";

vi.mock("@/lib/one-product/area-flags", () => ({ oneProductIepEnabled: vi.fn() }));

const copy = en.staffIep.author.edit;
const token = "2026-12-01T10:04:05.620Z";
const newer = "2026-12-02T12:30:00.150Z";
const rows = {
  presentLevels: ["present-levels", "Original", { area: "Reading", narrative: "Original" }],
  goals: ["goals", "Original goal", { statement: "Original goal", domain: "Reading", baselineStatement: "A", targetStatement: "B" }],
  accommodations: ["accommodations", "Original support", { name: "Original support", description: "Details" }],
  transition: ["transition-plans", "Original course", { coursesOfStudy: ["Original course"] }],
} as const;

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

async function mount(enabled: boolean, area: keyof typeof rows, updatedAt: string | null = token) {
  vi.mocked(oneProductIepEnabled).mockResolvedValue(enabled);
  const [slug, original, fields] = rows[area];
  const patches: RequestInit[] = [];
  let failRead = false;
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (init.method === "PATCH") {
      expect(url).toContain("/" + slug + "/item");
      patches.push(init);
      return Response.json({ error: "internal details", code: "STALE_VERSION", currentVersion: newer }, { status: 409 });
    }
    if (url.endsWith("/plans")) return Response.json([{ id: "plan", lifecycleState: "drafting" }]);
    if (url.endsWith("/versions")) return Response.json([{ id: "v1", versionNumber: 1, state: "draft" }]);
    if (url.endsWith("/v1")) return Response.json({ id: "v1", content: {} });
    if (url.endsWith("/" + slug)) {
      if (failRead) return Response.json({}, { status: 503 });
      return Response.json([{ ...fields, id: "item", versionId: "v1",
        ...(patches.length ? { updatedAt: newer, narrative: "Latest text" } : { updatedAt }) }]);
    }
    return Response.json([]);
  });
  const element = await StaffIepEditPage({ params: Promise.resolve({ learnerId: "synthetic" }) });
  render(<NextIntlClientProvider locale="en" messages={{ staffIep: en.staffIep, errors: en.errors }} timeZone="UTC">{element}</NextIntlClientProvider>);
  const tab = await screen.findByText(copy.sections[area], { selector: "button" });
  fireEvent.click(tab);
  const field = await screen.findByDisplayValue(original);
  fireEvent.change(field, { target: { value: "My edits" } });
  const save = screen.getByRole("button", { name: copy[area].save }) as HTMLButtonElement;
  fireEvent.click(save);
  return { patches, save, fail: (value: boolean) => { failRead = value; } };
}

it.each([false, true])("reads the server choice and guards every supported PATCH only when enabled (%s)", async (enabled) => {
  for (const area of Object.keys(rows) as (keyof typeof rows)[]) {
    const { patches, save } = await mount(enabled, area);
    await waitFor(() => expect(patches).toHaveLength(1));
    expect(new Headers(patches[0]!.headers).get("If-Match")).toBe(enabled ? '"' + token + '"' : null);
    expect(JSON.parse(String(patches[0]!.body))).not.toHaveProperty("expectedVersion");
    if (enabled) {
      expect(await screen.findByText(copy.versionCheck.stale)).toBeTruthy();
      expect(screen.getByDisplayValue("My edits")).toBeTruthy();
      expect(save.disabled).toBe(true);
      fireEvent.click(save);
      expect(patches).toHaveLength(1);
    }
    cleanup();
  }
});

it("retains the conflicted row while reviewing another section", async () => {
  const { patches } = await mount(true, "presentLevels");
  await screen.findByText(copy.versionCheck.stale);
  fireEvent.click(screen.getByText(copy.sections.learnerTeam, { selector: "button" }));
  fireEvent.click(screen.getByText(copy.sections.presentLevels, { selector: "button" }));
  expect(screen.getByDisplayValue("My edits")).toBeTruthy();
  expect(screen.getByText(copy.versionCheck.stale)).toBeTruthy();
  expect(patches).toHaveLength(1);
});

it("keeps edits on failed refresh and uses only the new read token after explicit discard", async () => {
  const { patches, fail } = await mount(true, "presentLevels");
  fail(true);
  fireEvent.click(await screen.findByText(copy.versionCheck.reload));
  expect(await screen.findByText(copy.versionCheck.failed)).toBeTruthy();
  expect(screen.getByDisplayValue("My edits")).toBeTruthy();
  fail(false);
  fireEvent.click(screen.getByText(copy.versionCheck.reload));
  const latest = await screen.findByDisplayValue("Latest text");
  expect(patches).toHaveLength(1);
  fireEvent.change(latest, { target: { value: "Reviewed edits" } });
  fireEvent.click(screen.getByText(copy.presentLevels.save));
  await waitFor(() => expect(patches).toHaveLength(2));
  expect(new Headers(patches[1]!.headers).get("If-Match")).toBe('"' + newer + '"');
});

it.each([null, "*", "invalid"])("blocks unversioned saves with token %s", async (updatedAt) => {
  const { patches, save } = await mount(true, "presentLevels", updatedAt);
  expect(save.disabled).toBe(true);
  expect(patches).toHaveLength(0);
  expect(screen.getByText(copy.versionCheck.missing)).toBeTruthy();
});

it("includes recovery copy in all ten languages", async () => {
  for (const loc of ["ar", "de", "en", "es", "fr", "hi", "ja", "ko", "pt", "zh"]) {
    const m = (await import(`../../../../messages/${loc}.json`)).default as typeof en;
    for (const key of ["stale", "reload", "failed", "missing"] as const) {
      expect(m.staffIep.author.edit.versionCheck[key].trim().length).toBeGreaterThan(0);
    }
  }
});
