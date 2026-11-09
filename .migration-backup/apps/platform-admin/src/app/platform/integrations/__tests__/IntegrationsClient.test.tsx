import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../../../messages/en.json";

import { IntegrationsClient } from "../IntegrationsClient";

describe("integrations fleet", () => {
  it("renders provider health without emoji", () => {
    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" messages={messages}>
        <IntegrationsClient fleet={{
          source: "admin-svc · integrations fleet",
          readAt: "2026-08-13T10:00:00Z",
          state: "ok",
          data: [{
            providerId: "clever", provider: "Clever", kind: "rostering", connections: 3,
            statusCounts: { connected: 3 }, health: "connected", lastSuccessfulSync: null,
            freshCount: undefined, staleCount: undefined, neverSyncedCount: undefined,
          }],
        }} />
      </NextIntlClientProvider>,
    );
    expect(html).toContain("Clever");
    expect(html).not.toMatch(/\p{Extended_Pictographic}/u);
  });
});
