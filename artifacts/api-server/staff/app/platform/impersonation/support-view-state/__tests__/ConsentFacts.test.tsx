import { describe, expect, it } from "vitest";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import messages from "../../../../../../messages/en.json";
import { ConsentFacts } from "../ConsentFacts";
import { readFileSync } from "node:fs";
import path from "node:path";

const session = { id: "session-1", subjectId: "subject-1", tenantId: "tenant-1" };

function render(read: Parameters<typeof ConsentFacts>[0]["read"]) {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="en" timeZone="UTC" messages={messages as AbstractIntlMessages}>
      <ConsentFacts session={session} read={read} />
    </NextIntlClientProvider>,
  );
}

describe("support-view consent state", () => {
  it("renders consent facts with labelled fields and formatted dates, never JSON", () => {
    const document = readFileSync(path.resolve(__dirname, "../../../../../../../../docs/redesign/addendum/ws3-cross-service-reads.md"), "utf8");
    const payload = [...document.matchAll(/```json\n([\s\S]*?)\n```/g)]
      .map((match) => JSON.parse(match[1])).find((value) => value.contract === "support-consent-state/v1");
    const html = render({ state: "ok", data: payload, readAt: payload.readAt });
    for (const value of ["Consent ID", payload.consent.id, "Policy version", "support-read/v1", "Nov 2, 2026", "Actor name not recorded", "PARENT", "Not recorded", "As of"]) expect(html).toContain(value);
    expect(html).not.toContain("<pre");
    expect(html).not.toContain(payload.revocations[0].actorId);
  });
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
