import { describe, expect, it } from "vitest";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import messages from "../../../../../../messages/en.json";
import { ConsentFacts } from "../ConsentFacts";

const session = { id: "session-1", subjectId: "subject-1", tenantId: "tenant-1" };

function render(read: Parameters<typeof ConsentFacts>[0]["read"]) {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="en" messages={messages as AbstractIntlMessages}>
      <ConsentFacts session={session} read={read} />
    </NextIntlClientProvider>,
  );
}

describe("support-view consent state", () => {
  it("distinguishes an unreadable consent state from a confirmed absent record", () => {
    const unavailable = render({
      state: "unavailable",
      data: null,
      readAt: "2026-08-13T10:00:00.000Z",
    });
    const noConsent = render({
      state: "ok",
      data: {
        contract: "support-consent-state/v1",
        sessionId: "session-1",
        consent: null,
        revocations: [],
        asOf: "2026-08-13T10:00:00.000Z",
      },
      readAt: "2026-08-13T10:00:00.000Z",
    });

    expect(unavailable).toContain(
      "Unknown — not readable by operators; consent status cannot be confirmed and absence is not established.",
    );
    expect(noConsent).toContain("No current consent record is present");
    expect(unavailable).not.toContain("No current consent record is present");
  });
});
