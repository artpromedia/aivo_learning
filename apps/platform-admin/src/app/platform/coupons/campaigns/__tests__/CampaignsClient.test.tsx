// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import enMessages from "../../../../../../messages/en.json";

const api = vi.hoisted(() => ({
  listCampaigns: vi.fn(),
  listCampaignTemplates: vi.fn(),
  createCampaignDraft: vi.fn(),
  publishCampaign: vi.fn(),
  retryCampaignSync: vi.fn(),
  revokeCampaign: vi.fn(),
  stepUpRun: vi.fn(),
}));

vi.mock("@/components/auth/useStepUp", () => ({
  useStepUp: () => ({
    run: api.stepUpRun,
    node: null,
  }),
}));

vi.mock("@/lib/platform-api/commercial/campaigns", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/platform-api/commercial/campaigns")>();
  return {
    ...actual,
    listCampaigns: api.listCampaigns,
    listCampaignTemplates: api.listCampaignTemplates,
    createCampaignDraft: api.createCampaignDraft,
    publishCampaign: api.publishCampaign,
    retryCampaignSync: api.retryCampaignSync,
    revokeCampaign: api.revokeCampaign,
  };
});

import { CampaignsClient } from "../CampaignsClient";

const DRAFT_CAMPAIGN = {
  id: "cmp-1",
  version: 2,
  name: "Back to School",
  templateKey: null,
  status: "draft" as const,
  providerSync: { state: "not_required" as const, error: null, syncedAt: null },
  offer: { kind: "percent_off" as const, percentOff: 25 },
  codes: { mode: "public" as const, code: "BTS25" },
  eligibility: {
    planIds: ["pro"],
    channels: ["web_checkout" as const],
    currencies: ["USD"],
    customerRestriction: "none",
  },
  window: { startsAt: "2026-08-01T00:00:00Z", endsAt: "2026-09-01T00:00:00Z", timezone: "UTC" },
  limits: { maxRedemptions: 100, maxPerCustomer: 1 },
  duration: { kind: "once" as const, months: null },
  usage: { reserved: 0, confirmed: 0, released: 0, expired: 0 },
  outcomes: null,
  capabilities: ["campaign.publish" as const, "campaign.revoke" as const],
};

let root: Root | null = null;
let container: HTMLDivElement | null = null;

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
  vi.clearAllMocks();
});

async function mountCampaigns(props: { canDraft: boolean; canPublish: boolean }) {
  api.listCampaigns.mockResolvedValue({ status: "success", data: [DRAFT_CAMPAIGN] });
  api.listCampaignTemplates.mockResolvedValue({ status: "success", data: [] });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(
      <NextIntlClientProvider locale="en" timeZone="UTC" messages={enMessages}>
        <CampaignsClient
          canDraft={props.canDraft}
          canPublish={props.canPublish}
          operator={{ name: "Op User", email: "op@aivolearning.com", initials: "OU" }}
        />
      </NextIntlClientProvider>,
    );
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe("A04 Campaigns draft vs publish authority split", () => {
  it("shows draft controls and finance handoff without publish buttons for Marketing (canDraft=true, canPublish=false)", async () => {
    await mountCampaigns({ canDraft: true, canPublish: false });
    expect(container!.querySelector('[data-testid="campaigns-finance-handoff"]')).not.toBeNull();
    expect(container!.textContent).toContain("Blank campaign");

    // Select the draft campaign row to open its detail card
    const rowTrigger = [...container!.querySelectorAll("tr, button")].find((el) =>
      el.textContent?.includes("Back to School"),
    ) as HTMLElement | undefined;
    expect(rowTrigger).toBeTruthy();
    await act(async () => {
      rowTrigger!.click();
    });

    expect(container!.textContent).toContain("Awaiting Finance Operations publish approval");
    const buttons = [...container!.querySelectorAll("button")].map((b) => b.textContent?.trim());
    expect(buttons).not.toContain("Publish");
    expect(buttons).not.toContain("Revoke");
  });

  it("requires step-up verification and renders a mutation receipt when Finance publishes a draft campaign", async () => {
    api.stepUpRun.mockImplementation(async (_op, _title, fn) => {
      const r = await fn("stepup-tok-1");
      return { status: "succeeded", data: r.data };
    });
    api.publishCampaign.mockResolvedValue({
      status: "success",
      data: {
        campaign: { ...DRAFT_CAMPAIGN, status: "active", version: 3 },
        receipt: {
          operationId: "rcpt-cmp-1",
          actionKey: "price_campaigns.publish",
          actor: { id: "fin-1", displayName: "Finance Op" },
          at: "2026-08-13T10:05:00Z",
          result: "ok",
          auditStatus: "confirmed",
          deliveryStatus: "none",
        },
      },
    });

    await mountCampaigns({ canDraft: false, canPublish: true });
    expect(container!.querySelector('[data-testid="campaigns-finance-handoff"]')).toBeNull();

    // Select the draft campaign row to open its detail card
    const rowTrigger = [...container!.querySelectorAll("tr, button")].find((el) =>
      el.textContent?.includes("Back to School"),
    ) as HTMLElement | undefined;
    expect(rowTrigger).toBeTruthy();
    await act(async () => {
      rowTrigger!.click();
    });

    const publishBtn = [...container!.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Publish");
    expect(publishBtn).toBeTruthy();

    await act(async () => {
      publishBtn!.click();
    });

    const dialogConfirm = [...container!.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find(
      (b) => b.textContent?.trim() === "Publish",
    );
    expect(dialogConfirm).toBeTruthy();

    await act(async () => {
      dialogConfirm!.click();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(api.stepUpRun).toHaveBeenCalledWith(
      "price_campaigns.publish",
      expect.any(String),
      expect.any(Function),
    );
    expect(api.publishCampaign).toHaveBeenCalledWith(
      "cmp-1",
      2,
      "stepup-tok-1",
      expect.any(String),
    );
    expect(container!.textContent).toContain("rcpt-cmp-1");
  });
});
