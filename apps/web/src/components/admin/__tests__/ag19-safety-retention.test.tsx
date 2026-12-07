// @vitest-environment jsdom
import * as React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  SAFETY_RECORD_RETENTION_RULES,
  type SafetyRetentionRule,
} from "@aivo/aivo-intelligence-contracts";
import en from "../../../../messages/en.json";
import es from "../../../../messages/es.json";
import {
  describeSafetyRecordRetention,
  formatSafeguardingAccessListCsv,
} from "@/lib/safety/retention";
import { SafetyRetentionBadge } from "../SafetyRetentionBadge";
import { SchoolSafeguardingAccessList } from "../SchoolSafeguardingAccessList";
import { CustodianDestructionAction } from "../CustodianDestructionAction";
import { SafetyRecordDecisionsPanel } from "../SafetyRecordDecisionsPanel";
import { SchoolRecordsRequestSection } from "@/components/parent/privacy/SchoolRecordsRequestSection";
import { BFF_ALLOWLIST } from "@/lib/services/bff-allowlist";

const useParentLearners = vi.fn();
vi.mock("@/components/parent/ParentLearnerContext", () => ({
  useParentLearners: () => useParentLearners(),
}));

const CHECKED_RULES: SafetyRetentionRule[] = SAFETY_RECORD_RETENTION_RULES.map((rule) => ({
  ...rule,
  check: {
    writer: "claude-code-cc17",
    checker: "codex-cx13",
    checkedOn: "2026-12-06",
    batch: "test-checked",
  },
}));

function wrap(ui: React.ReactElement, locale: "en" | "es" = "en") {
  const messages = (locale === "es" ? es : en) as unknown as React.ComponentProps<
    typeof NextIntlClientProvider
  >["messages"];
  return render(
    <NextIntlClientProvider locale={locale} messages={messages}>
      {ui}
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  vi.restoreAllMocks();
  useParentLearners.mockReturnValue({
    learners: [
      { id: "11111111-1111-4111-8111-111111111111", firstName: "Maya", lastName: "Lin" },
      { id: "22222222-2222-4222-8222-222222222222", firstName: "Leo", lastName: "Lin" },
    ],
    activeLearner: null,
    status: "success",
    reload: vi.fn(),
  });
});

afterEach(() => {
  cleanup();
});

describe("AG19 — D14 safety-record retention display", () => {
  it("says 'Kept: no rule for this place yet' when no checked rule exists (and localizes to Spanish)", () => {
    const enView = wrap(
      <SafetyRetentionBadge retention={{ jurisdiction: "US-IA", serviceContext: "school" }} />,
      "en",
    );
    const panel = enView.getByTestId("safety-retention-panel");
    expect(panel.getAttribute("data-retention-status")).toBe("unruled");
    expect(panel.textContent).toContain("Kept: no rule for this place yet");
    expect(panel.textContent).toContain("Never deleted automatically");
    enView.unmount();

    const esView = wrap(
      <SafetyRetentionBadge retention={{ jurisdiction: "US-IA", serviceContext: "school" }} />,
      "es",
    );
    expect(esView.getByTestId("safety-retention-panel").textContent).toContain(
      "Conservado: aún no hay regla para este lugar",
    );
    expect(esView.getByTestId("safety-retention-panel").textContent).not.toContain(
      "Kept: no rule for this place yet",
    );
  });

  it("shows rule IDs, legal citations, custodian, and retain-until date when checked rules apply (including unknown IDEA status)", () => {
    wrap(
      <SafetyRetentionBadge
        retention={{
          jurisdiction: "US-IA",
          serviceContext: "school",
          servedUnderIdea: null,
          safetyCategory: "self_harm",
          retainUntil: "2033-06-30T00:00:00Z",
        }}
        rules={CHECKED_RULES}
      />,
    );
    const panel = screen.getByTestId("safety-retention-panel");
    expect(panel.getAttribute("data-retention-status")).toBe("ruled");
    expect(panel.getAttribute("data-retention-rule-ids")).toContain("us-school-ferpa-school-official.v2");
    expect(panel.getAttribute("data-retention-rule-ids")).toContain("us-school-idea-confidentiality.v1");
    expect(panel.textContent).toContain("34 CFR 99.31(a)(1)(i)(B)");
    expect(panel.textContent).toContain("34 CFR 300.623(d)");
    expect(panel.textContent).toContain("34 CFR 300.624");
    expect(panel.textContent).toContain("School records officer");
    expect(panel.textContent).toContain("Retain until");
    const link = screen.getByRole("link", { name: "34 CFR 300.623(d)" });
    expect(link.getAttribute("href")).toBe("https://www.ecfr.gov/current/title-34/section-300.623");
  });

  it("never marks abuse_disclosure for automatic destruction even under a checked family rule", () => {
    const display = describeSafetyRecordRetention(
      {
        jurisdiction: "US-MN",
        serviceContext: "family",
        learnerAge: 9,
        safetyCategory: "abuse_disclosure",
      },
      CHECKED_RULES,
    );
    expect(display.ruled).toBe(true);
    expect(display.automaticDestruction).toBe(false);
    expect(display.custodianDecides).toBe(true);
    expect(display.custodian).toBe("safety_moderator");
  });

  it("shows AIVO's published family limit for a family record whose place and age are unknown (CX13)", () => {
    const display = describeSafetyRecordRetention(
      { jurisdiction: null, serviceContext: "family", learnerAge: null, safetyCategory: "distress" },
      CHECKED_RULES,
    );
    expect(display.ruled).toBe(true);
    expect(display.ruleIds).toEqual(["aivo-family-published-retention.v1"]);
    expect(display.automaticDestruction).toBe(true);
    expect(display.custodian).toBe("safety_moderator");
    expect(display.citations.map((c) => c.url)).toEqual([
      "https://aivolearning.com/delete-account",
      "https://aivolearning.com/coppa",
    ]);
  });
});

describe("AG19 — 34 CFR 300.623(d) SchoolSafeguardingAccessList", () => {
  it("loads active names and positions from GET /api/school/safeguarding-contacts/access-list and formats safe CSV", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/api/comms/safety-records/decisions")) {
        return new Response(JSON.stringify({ items: [] }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response(
        JSON.stringify({
          schoolId: "sch-1",
          contacts: [
            { name: "Dr. Elena Gomez", position: "records_officer" },
            { name: "Sam Patel", position: "designated_reporter" },
            { name: "Nurse Morgan", position: "school_nurse" },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });

    wrap(<SchoolSafeguardingAccessList schoolId="sch-1" />);

    await waitFor(() => {
      expect(screen.getByTestId("safeguarding-access-table")).toBeTruthy();
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/bff/identity/api/school/safeguarding-contacts/access-list?schoolId=sch-1",
      expect.objectContaining({ method: "GET" }),
    );
    const table = screen.getByTestId("safeguarding-access-table");
    expect(table.textContent).toContain("Dr. Elena Gomez");
    expect(table.textContent).toContain("Records officer");
    expect(table.textContent).toContain("Sam Patel");
    expect(table.textContent).toContain("Designated reporter");
    expect(table.textContent).toContain("Nurse Morgan");
    expect(table.textContent).toContain("School nurse");

    const csv = formatSafeguardingAccessListCsv(
      [
        { name: "Dr. Elena Gomez", position: "records_officer" },
        { name: "=HYPERLINK(\"bad\")", position: "counselor" },
      ],
      { name: "Name", position: "Position" },
      (p) => p,
    );
    expect(csv).toContain("Name,Position\r\n");
    expect(csv).toContain("Dr. Elena Gomez,records_officer\r\n");
    expect(csv).toContain("\"'=HYPERLINK(\"\"bad\"\")\",counselor\r\n");
  });
});

describe("AG19 — Parent SchoolRecordsRequestSection", () => {
  it("routes view and destroy requests to POST /api/comms/safety-record-requests with neutral confirmation and never calls safety-excerpts", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: "queued", custodian: "school" }), {
          status: 202,
          headers: { "content-type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ error: "School custodian unavailable", code: "school_custodian_unavailable" }),
          { status: 409, headers: { "content-type": "application/json" } },
        ),
      );

    wrap(<SchoolRecordsRequestSection />);

    const select = screen.getByLabelText("Select a learner") as HTMLSelectElement;
    fireEvent.change(select, { target: { value: "11111111-1111-4111-8111-111111111111" } });

    await act(async () => {
      fireEvent.click(screen.getByTestId("school-records-request-view"));
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "/api/bff/comms/api/comms/safety-record-requests",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          learnerId: "11111111-1111-4111-8111-111111111111",
          action: "view",
        }),
      }),
    );
    const status = screen.getByTestId("school-records-request-status");
    expect(status.textContent).toContain("View request sent to the school records officer");
    expect(status.textContent).toContain("does not confirm whether any record exists");

    // 409 school_custodian_unavailable on destroy request
    await act(async () => {
      fireEvent.click(screen.getByTestId("school-records-request-destroy"));
    });
    expect(screen.getByTestId("school-records-request-unavailable").textContent).toContain(
      "No school records officer is currently named in AIVO",
    );

    // Guardrail: parent surface NEVER calls safety-excerpts
    for (const [url] of fetchMock.mock.calls) {
      expect(String(url)).not.toContain("safety-excerpts");
    }
  });

  it("shows an honest rate-limit message on 429 Retry-After", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ error: "Too many requests" }), {
        status: 429,
        headers: { "content-type": "application/json", "retry-after": "1800" },
      }),
    );

    wrap(<SchoolRecordsRequestSection />);
    const select = screen.getByLabelText("Select a learner") as HTMLSelectElement;
    fireEvent.change(select, { target: { value: "11111111-1111-4111-8111-111111111111" } });

    await act(async () => {
      fireEvent.click(screen.getByTestId("school-records-request-view"));
    });
    expect(screen.getByTestId("school-records-request-rate-limited").textContent).toContain(
      "Too many school-record requests",
    );
  });
});

describe("AG19 — CustodianDestructionAction (POST /api/comms/safety-records/:alertId/destroy)", () => {
  it("handles 409 notice_required, 409 retained, 404 denied, and 200 destroyed with receipt ID", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: "notice_required" }), {
          status: 409,
          headers: { "content-type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: "destroyed", destructionId: "dest-999" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: "retained" }), {
          status: 409,
          headers: { "content-type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: "Not found" }), {
          status: 404,
          headers: { "content-type": "application/json" },
        }),
      );

    wrap(<CustodianDestructionAction />);

    const input = screen.getByTestId("custodian-destroy-alert-id") as HTMLInputElement;
    const checkbox = screen.getByTestId("custodian-destroy-notice-checkbox") as HTMLInputElement;
    const submit = screen.getByTestId("custodian-destroy-submit") as HTMLButtonElement;

    expect(checkbox.checked).toBe(false);
    fireEvent.change(input, { target: { value: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" } });

    // 1. Without notice checkbox -> server returns 409 notice_required
    await act(async () => {
      fireEvent.click(submit);
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "/api/bff/comms/api/comms/safety-records/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/destroy",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ parentNoticeConfirmed: false }),
      }),
    );
    expect(screen.getByTestId("custodian-destroy-notice-required").textContent).toContain("34 CFR 300.624");

    // 2. Check parental notice confirmation -> server returns 200 destroyed with destructionId
    fireEvent.click(checkbox);
    expect(checkbox.checked).toBe(true);
    await act(async () => {
      fireEvent.click(submit);
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "/api/bff/comms/api/comms/safety-records/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/destroy",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ parentNoticeConfirmed: true }),
      }),
    );
    expect(screen.getByTestId("custodian-destroy-receipt").textContent).toContain("dest-999");

    // 3. 409 retained
    await act(async () => {
      fireEvent.click(submit);
    });
    expect(screen.getByTestId("custodian-destroy-retained").textContent).toContain("legal retention period");

    // 4. 404 not accessible / wrong school officer
    await act(async () => {
      fireEvent.click(submit);
    });
    expect(screen.getByTestId("custodian-destroy-denied").textContent).toContain(
      "school records officer authority",
    );
  });
});

describe("0510 — abuse-disclosure custodian decisions (BFF allowlist, badge, and panel)", () => {
  it("allowlists the three 0510 comms safety-record decision routes in BFF_ALLOWLIST.comms", () => {
    const comms = BFF_ALLOWLIST.comms;
    expect(comms).toContainEqual({ method: "GET", pattern: "/api/comms/safety-records/decisions" });
    expect(comms).toContainEqual({ method: "POST", pattern: "/api/comms/safety-records/:param/keep" });
    expect(comms).toContainEqual({
      method: "POST",
      pattern: "/api/comms/safety-records/:param/decision-destroy",
    });
  });

  it("renders decisionDueAt, overdue badge, and lastKeepReviewAt on SafetyRetentionBadge (EN and ES)", () => {
    const enView = wrap(
      <SafetyRetentionBadge
        retention={{
          jurisdiction: "US-MN",
          serviceContext: "family",
          learnerAge: 9,
          safetyCategory: "abuse_disclosure",
          decisionDueAt: "2026-11-01T00:00:00Z",
          overdue: true,
          lastKeepReviewAt: "2026-10-15T00:00:00Z",
        }}
        rules={CHECKED_RULES}
      />,
      "en",
    );
    expect(enView.getByTestId("safety-decision-due").textContent).toContain("Decision due by");
    expect(enView.getByTestId("safety-decision-overdue").textContent).toBe("Overdue");
    expect(enView.getByTestId("safety-last-review").textContent).toContain("Last review date:");
    enView.unmount();

    const esView = wrap(
      <SafetyRetentionBadge
        retention={{
          serviceContext: "school",
          safetyCategory: "abuse_disclosure",
          decisionDueAt: "2026-11-01T00:00:00Z",
          overdue: true,
          lastKeepReviewAt: "2026-10-15T00:00:00Z",
        }}
      />,
      "es",
    );
    expect(esView.getByTestId("safety-decision-due").textContent).toContain("Decisión prevista");
    expect(esView.getByTestId("safety-decision-overdue").textContent).toBe("Vencida");
    expect(esView.getByTestId("safety-last-review").textContent).toContain("Última fecha de revisión:");
  });

  it("lists records by ID only, records a keep decision, and hides moderator destroy for school officers", async () => {
    const alertId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [
              {
                alertId,
                serviceContext: "school",
                retentionRuleIds: ["us-school-idea-confidentiality.v1"],
                ruleDueAt: "2026-12-01T00:00:00Z",
                decisionDueAt: "2026-11-01T00:00:00Z",
                escalatedAt: "2026-11-02T00:00:00Z",
                escalationCount: 1,
                safetyCategory: "abuse_disclosure",
                overdue: true,
                lastKeep: {
                  decidedAt: "2025-11-01T00:00:00Z",
                  reviewAt: "2026-11-01T00:00:00Z",
                  deciderRole: "records_officer",
                },
                // Even if an unexpected field were ever injected, the panel must never render it.
                learnerName: "NEVER_RENDER_CHILD_NAME",
                excerpt: "NEVER_RENDER_CHILD_WORDS",
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: "kept",
            keepDecisionId: "keep-123",
            decisionDueAt: "2027-06-01T00:00:00.000Z",
          }),
          { status: 201, headers: { "content-type": "application/json" } },
        ),
      );

    wrap(<SafetyRecordDecisionsPanel />);

    await waitFor(() => {
      expect(screen.getByTestId(`safety-decision-row-${alertId}`)).toBeTruthy();
    });
    const panelText = screen.getByTestId("safety-record-decisions-panel").textContent ?? "";
    expect(panelText).toContain(alertId);
    expect(panelText).not.toContain("NEVER_RENDER_CHILD_NAME");
    expect(panelText).not.toContain("NEVER_RENDER_CHILD_WORDS");
    expect(screen.queryByTestId(`safety-decision-destroy-${alertId}`)).toBeNull();

    // Open keep form and save decision
    fireEvent.click(screen.getByTestId(`safety-decision-keep-toggle-${alertId}`));
    fireEvent.change(screen.getByTestId(`safety-decision-keep-reason-${alertId}`), {
      target: { value: "Active safeguarding follow-up with county agency." },
    });
    fireEvent.change(screen.getByTestId(`safety-decision-keep-date-${alertId}`), {
      target: { value: "2027-06-01" },
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId(`safety-decision-keep-submit-${alertId}`));
    });

    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      `/api/bff/comms/api/comms/safety-records/${alertId}/keep`,
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          reason: "Active safeguarding follow-up with county agency.",
          reviewAt: "2027-06-01T00:00:00.000Z",
        }),
      }),
    );
    expect(screen.getByTestId(`safety-decision-status-${alertId}`).textContent).toContain(
      "Keep decision recorded.",
    );
  });

  it("requires two-step confirmation before a granted safety moderator destroys an overdue family abuse disclosure, sets min review date, and maps 409/404/400 errors", async () => {
    const alertId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [
              {
                alertId,
                serviceContext: "family",
                retentionRuleIds: ["aivo-family-published-retention.v1"],
                ruleDueAt: "2026-12-01T00:00:00Z",
                decisionDueAt: "2026-11-01T00:00:00Z",
                escalatedAt: "2026-11-02T00:00:00Z",
                escalationCount: 2,
                safetyCategory: "abuse_disclosure",
                overdue: true,
                lastKeep: null,
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: "conflict" }), {
          status: 409,
          headers: { "content-type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: "Not found" }), {
          status: 404,
          headers: { "content-type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: "tenantId is required", code: "tenant_required" }), {
          status: 400,
          headers: { "content-type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ status: "destroyed", destructionId: "mod-dest-456" }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      );

    wrap(<SafetyRecordDecisionsPanel tenantId="tenant-fam-1" canModeratorDestroy />);

    await waitFor(() => {
      expect(screen.getByTestId(`safety-decision-destroy-${alertId}`)).toBeTruthy();
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "/api/bff/comms/api/comms/safety-records/decisions?tenantId=tenant-fam-1",
      expect.objectContaining({ method: "GET" }),
    );

    // Check min attribute on keep review date input + keep 409 and 404 specific errors
    fireEvent.click(screen.getByTestId(`safety-decision-keep-toggle-${alertId}`));
    const dateInput = screen.getByTestId(`safety-decision-keep-date-${alertId}`) as HTMLInputElement;
    expect(dateInput.min).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(dateInput.max).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(dateInput.min < dateInput.max).toBe(true);

    fireEvent.change(screen.getByTestId(`safety-decision-keep-reason-${alertId}`), {
      target: { value: "Pending agency review" },
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId(`safety-decision-keep-submit-${alertId}`));
    });
    expect(screen.getByTestId(`safety-decision-status-${alertId}`).textContent).toContain(
      "current state",
    );

    await act(async () => {
      fireEvent.click(screen.getByTestId(`safety-decision-keep-submit-${alertId}`));
    });
    expect(screen.getByTestId(`safety-decision-status-${alertId}`).textContent).toContain(
      "not found or outside your custodian scope",
    );

    // First click on Destroy MUST NOT send request; it opens confirmation dialog.
    fireEvent.click(screen.getByTestId(`safety-decision-destroy-${alertId}`));
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(screen.getByTestId(`safety-decision-destroy-confirm-${alertId}`)).toBeTruthy();

    // Confirming when server returns 400 shows specific tenant-invalid message.
    await act(async () => {
      fireEvent.click(screen.getByTestId(`safety-decision-destroy-confirm-yes-${alertId}`));
    });
    expect(screen.getByTestId(`safety-decision-status-${alertId}`).textContent).toContain(
      "valid tenant ID",
    );

    // Re-open confirm and confirm -> 200 destroyed with receipt
    fireEvent.click(screen.getByTestId(`safety-decision-destroy-${alertId}`));
    await act(async () => {
      fireEvent.click(screen.getByTestId(`safety-decision-destroy-confirm-yes-${alertId}`));
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      5,
      `/api/bff/comms/api/comms/safety-records/${alertId}/decision-destroy`,
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ tenantId: "tenant-fam-1" }),
      }),
    );
    expect(screen.getByTestId("safety-decision-destroyed-receipt").textContent).toContain("mod-dest-456");
    expect(screen.queryByTestId(`safety-decision-row-${alertId}`)).toBeNull();
  });
});


