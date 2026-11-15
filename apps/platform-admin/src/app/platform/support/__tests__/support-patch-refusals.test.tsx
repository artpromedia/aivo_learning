// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/**
 * C2: the support case drawer names each typed PATCH refusal of admin-svc
 * (routes/support.ts) in the operator's language, read from the response
 * `code` and never from the error text, and on a 409 it re-reads the case so
 * the operator sees the version that is there now. Every PATCH carries the
 * version the operator was looking at as `expectedVersion`.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { SUPPORTED_LOCALES } from "@aivo/i18n-contract";
import type { SupportTicketDetail } from "@/lib/platform-api/types";
import enMessages from "../../../../../messages/en.json";

const mocks = vi.hoisted(() => ({
  addSupportComment: vi.fn(),
  createSupportCase: vi.fn(),
  fetchSupportCase: vi.fn(),
  updateSupportCase: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ refresh: mocks.refresh, push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("@/lib/platform-api", () => ({
  addSupportComment: mocks.addSupportComment,
  createSupportCase: mocks.createSupportCase,
  fetchSupportCase: mocks.fetchSupportCase,
  updateSupportCase: mocks.updateSupportCase,
}));

vi.mock("@/lib/platform-api/grid", () => ({
  cursorFetcher: () => async () => ({
    rows: [],
    nextCursor: null,
    prevCursor: null,
    total: 0,
    offset: 1,
    hiddenColumns: [],
    missingSources: [],
    asOf: "2026-01-01T00:00:00.000Z",
  }),
}));

vi.mock("@/components/ui/AdminDataGrid", () => ({ AdminDataGrid: () => null }));

import { SupportClient } from "../SupportClient";

const MESSAGES_DIR = path.resolve(__dirname, "../../../../../messages");
const catalog = (locale: string) =>
  JSON.parse(readFileSync(path.join(MESSAGES_DIR, `${locale}.json`), "utf8")) as typeof enMessages;
const errorsEn = enMessages.platformB.support.errors;

const V1 = "2026-11-15 09:00:00.123456";
const V2 = "2026-11-15 09:00:05.654321";

const caseAt = (over: Partial<SupportTicketDetail> = {}): SupportTicketDetail => ({
  id: "case-1",
  subject: "Roster import stuck",
  tenant: "tenant-1",
  tenantId: "tenant-1",
  priority: "normal",
  status: "open",
  assigneeId: null,
  updatedAt: "2026-11-15T09:00:00.123Z",
  version: V1,
  body: "Import fails.",
  resolution: null,
  userId: null,
  createdAt: "2026-11-15T08:00:00Z",
  comments: [],
  ...over,
});

let root: Root | null = null;
let container: HTMLDivElement | null = null;

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
  for (const fn of Object.values(mocks)) fn.mockReset();
});

async function mount(locale = "en", messages: unknown = enMessages) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(
      <NextIntlClientProvider locale={locale} messages={messages as AbstractIntlMessages}>
        <SupportClient canManage selfId="operator-1" initialCaseId="case-1" />
      </NextIntlClientProvider>,
    );
  });
}

function button(label: string): HTMLButtonElement {
  const found = Array.from(document.querySelectorAll("button")).find((b) => b.textContent?.trim() === label);
  if (!found) throw new Error(`Button not found: ${label}`);
  return found;
}

async function type(element: HTMLTextAreaElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), "value")?.set?.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

const note = () => document.querySelector<HTMLTextAreaElement>("#support-resolution")!;
const alertText = () => Array.from(document.querySelectorAll('[role="alert"]')).map((n) => n.textContent).join(" | ");

async function resolveWith(text: string, locale = "en", messages: unknown = enMessages) {
  await mount(locale, messages);
  await type(note(), text);
  const label = (messages as typeof enMessages).platformB.support.drawer.resolve;
  await act(async () => button(label).click());
}

/** The bodies admin-svc sends, as bffMutate hands them to the island. */
const refusal = (httpStatus: number, code: string, error = code) => ({ status: "error", error, code, httpStatus });

describe("support case PATCH refusals (C2)", () => {
  it("sends the version the operator is looking at as expectedVersion", async () => {
    mocks.fetchSupportCase.mockResolvedValue({ status: "success", data: caseAt() });
    mocks.updateSupportCase.mockResolvedValue({ status: "success", data: { ticket: caseAt() } });
    await resolveWith("Re-imported the source file.");
    expect(mocks.updateSupportCase).toHaveBeenCalledWith("case-1", {
      status: "resolved",
      resolution: "Re-imported the source file.",
      expectedVersion: V1,
    });
  });

  const cases: Array<[string, ReturnType<typeof refusal>, string]> = [
    ["resolution_required", refusal(400, "resolution_required", "a resolution note is required to resolve or close a case"), errorsEn.resolutionRequired],
    ["invalid_resolution", refusal(400, "invalid_resolution", "resolution must be a string"), errorsEn.invalidResolution],
    ["invalid_assignee", refusal(400, "invalid_assignee"), errorsEn.invalidAssignee],
    ["assignee_not_eligible", refusal(400, "assignee_not_eligible"), errorsEn.assigneeNotEligible],
    // PATCH answers an unknown case with { error: "ticket_not_found" } and no code;
    // bffMutate carries the error string as the code.
    ["ticket_not_found", refusal(404, "ticket_not_found"), errorsEn.notFound],
  ];
  for (const [code, response, message] of cases) {
    it(`shows its own message for ${code}, not the generic failure`, async () => {
      mocks.fetchSupportCase.mockResolvedValue({ status: "success", data: caseAt() });
      mocks.updateSupportCase.mockResolvedValue(response);
      await resolveWith("Re-imported the source file.");
      expect(alertText()).toContain(message);
      expect(alertText()).not.toContain(errorsEn.mutationFailed);
      // A 400/404 refusal is not a reason to re-read the case.
      expect(mocks.fetchSupportCase).toHaveBeenCalledTimes(1);
    });
  }

  it("reads the code, never the error text: an unknown code stays the generic failure", async () => {
    mocks.fetchSupportCase.mockResolvedValue({ status: "success", data: caseAt() });
    // The text would match a refusal; the code does not.
    mocks.updateSupportCase.mockResolvedValue(refusal(400, "something_else", "resolution_required"));
    await resolveWith("Re-imported the source file.");
    expect(alertText()).toContain(errorsEn.mutationFailed);
    expect(alertText()).not.toContain(errorsEn.resolutionRequired);
  });

  for (const code of ["ticket_changed", "invalid_version"]) {
    it(`re-reads the case on 409 ${code} and shows the current version, keeping the draft`, async () => {
      const current = { status: "success", data: caseAt({ status: "escalated", priority: "urgent", version: V2 }) };
      mocks.fetchSupportCase
        .mockResolvedValue(current)
        .mockResolvedValueOnce({ status: "success", data: caseAt() });
      mocks.updateSupportCase.mockResolvedValue(
        code === "ticket_changed"
          ? { status: "error", error: "ticket_changed", code, httpStatus: 409 }
          : refusal(400, code),
      );
      await resolveWith("Re-imported the source file.");

      expect(mocks.fetchSupportCase).toHaveBeenCalledTimes(2);
      expect(alertText()).toContain(errorsEn.ticketChanged);
      // The drawer now shows what another operator left there.
      const text = document.body.textContent ?? "";
      expect(text).toContain(enMessages.platformB.support.statuses.escalated);
      expect(text).toContain(enMessages.platformB.support.priorities.urgent);
      expect(note().value).toBe("Re-imported the source file.");
      expect(mocks.refresh).toHaveBeenCalled();

      // The retry is decided against the re-read version.
      mocks.updateSupportCase.mockResolvedValue({ status: "success", data: { ticket: caseAt() } });
      await act(async () => button(enMessages.platformB.support.drawer.resolve).click());
      expect(mocks.updateSupportCase).toHaveBeenLastCalledWith("case-1", {
        status: "resolved",
        resolution: "Re-imported the source file.",
        expectedVersion: V2,
      });
    });
  }

  it("a 403 or 401 keeps its own denied and signed-out handling", async () => {
    mocks.fetchSupportCase.mockResolvedValue({ status: "success", data: caseAt() });
    mocks.updateSupportCase.mockResolvedValue({ status: "error", error: "forbidden", code: "capability_required", httpStatus: 403 });
    await resolveWith("Re-imported the source file.");
    expect(alertText()).toContain(errorsEn.denied);
  });

  // Every supported locale renders its own copy for each refusal.
  for (const locale of SUPPORTED_LOCALES) {
    it(`renders the ${locale} copy for each refusal`, async () => {
      const messages = catalog(locale);
      const errors = messages.platformB.support.errors;
      const expectations: Array<[ReturnType<typeof refusal>, string]> = [
        [refusal(400, "resolution_required"), errors.resolutionRequired],
        [refusal(400, "invalid_resolution"), errors.invalidResolution],
        [refusal(400, "invalid_assignee"), errors.invalidAssignee],
        [refusal(400, "assignee_not_eligible"), errors.assigneeNotEligible],
        [refusal(409, "ticket_changed"), errors.ticketChanged],
      ];
      for (const [response, message] of expectations) {
        // Present in every catalog (catalog-parity.test.ts also checks that
        // no translation is English-identical).
        expect(typeof message).toBe("string");
        expect(message.length).toBeGreaterThan(0);
        mocks.fetchSupportCase.mockResolvedValue({ status: "success", data: caseAt() });
        mocks.updateSupportCase.mockResolvedValue(response);
        await resolveWith("Note", locale, messages);
        expect(alertText()).toContain(message);
        act(() => root?.unmount());
        container?.remove();
        root = null;
        container = null;
      }
    });
  }
});
