import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../../messages/en.json";
import {
  classifySupportConsent,
  supportConsentSchema,
  type SupportConsent,
} from "../d05-support-state";
import type { D05Read } from "../d05-read-state";
import { SupportSessionFacts } from "@/app/platform/impersonation/support-view-state/SupportViewState";
vi.mock("server-only", () => ({}));
vi.mock("../server", () => ({ svcJsonMeta: vi.fn() }));
import { svcJsonMeta } from "../server";
import { readSupportViewState } from "../d05-dependencies-server";

const readAt = "2026-10-29T12:00:00Z";
const session = {
  id: "s",
  consentId: "c",
  subjectId: "user",
  tenantId: "tenant",
  startedAt: "2026-10-29T10:00:00Z",
  endsAt: "2026-10-29T13:00:00Z",
};
const evidence = {
  contract: "support-consent-state/v1",
  sessionId: "s",
  consent: {
    id: "c",
    subjectUserId: "user",
    tenantId: "tenant",
    policyVersion: "v1",
    scope: "read_only",
    grantedAt: "2026-10-29T10:00:00Z",
    expiresAt: "2026-10-29T13:00:00Z",
    revokedAt: null,
  },
  revocations: [],
  asOf: readAt,
};
const read = (value: unknown = evidence): D05Read<SupportConsent> => ({
  state: "ok",
  data: supportConsentSchema.parse(value),
  readAt,
});
afterEach(() => vi.resetAllMocks());
describe("support consent evidence", () => {
  it("classifies current, expired, revoked and future grants from server timestamps", () => {
    expect(classifySupportConsent(session, read()).state).toBe("current");
    for (const [change, state] of [
      [{ revokedAt: "2026-10-29T11:00:00Z" }, "revoked"],
      [{ expiresAt: readAt }, "expired"],
      [{ grantedAt: "2026-10-29T12:30:00Z" }, "not-yet-valid"],
    ] as const) {
      expect(
        classifySupportConsent(
          session,
          read({ ...evidence, consent: { ...evidence.consent, ...change } }),
        ).state,
      ).toBe(state);
    }
    expect(
      classifySupportConsent(
        session,
        read({
          ...evidence,
          revocations: [
            {
              event: "support.consent.revoked",
              actorId: "actor",
              actorRole: "support",
              reason: null,
              at: readAt,
            },
          ],
        }),
      ).state,
    ).toBe("revoked");
  });
  it("keeps stale and invalid times unknown rather than granting consent", () => {
    expect(
      classifySupportConsent(
        session,
        read({ ...evidence, asOf: "2026-10-29T11:54:59Z" }),
      ).state,
    ).toBe("stale");
    for (const grantedAt of ["invalid", "2026", "2026-10-30T00:00:00Z"])
      expect(
        classifySupportConsent(
          session,
          read({ ...evidence, consent: { ...evidence.consent, grantedAt } }),
        ).state,
      ).toBe("unknown");
    expect(
      classifySupportConsent(session, read({ ...evidence, asOf: "bad" })).state,
    ).toBe("unknown");
    expect(
      classifySupportConsent(
        session,
        read({
          ...evidence,
          revocations: [
            {
              event: "support.consent.revoked",
              actorId: "actor",
              actorRole: "support",
              reason: null,
              at: "invalid",
            },
          ],
        }),
      ).state,
    ).toBe("unknown");
  });
  it("fails closed on mismatched session, consent, subject or tenant IDs", () => {
    for (const value of [
      { ...evidence, sessionId: "other" },
      ...["id", "subjectUserId", "tenantId"].map((key) => ({
        ...evidence,
        consent: { ...evidence.consent, [key]: "other" },
      })),
      { ...evidence, consent: null },
    ])
      expect(classifySupportConsent(session, read(value))).toEqual({
        state: "unknown",
        mismatch: true,
      });
    expect(
      classifySupportConsent(
        { ...session, consentId: undefined },
        read({ ...evidence, consent: null }),
      ),
    ).toEqual({ state: "unknown", mismatch: false });
  });
  it("preserves unavailable and permission-limited, and renders mismatches and allowWrites warnings", () => {
    for (const state of ["permission_limited", "unavailable"] as const)
      expect(
        classifySupportConsent(session, { state, data: null, readAt }).state,
      ).toBe(state);
    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" timeZone="UTC" messages={messages}>
        <SupportSessionFacts
          session={{ ...session, allowWrites: true }}
          now={Date.parse(readAt)}
          consent={read({ ...evidence, sessionId: "other" })}
        />
      </NextIntlClientProvider>,
    );
    for (const text of [
      "Consent/session mismatch",
      "Unknown",
      "wire allowWrites is true",
      "does not establish permission to write",
      'role="alert"',
    ])
      expect(html).toContain(text);
  });
  it("bounds consent reads to 25 unique sessions and percent-encodes session IDs", async () => {
    const rows = Array.from({ length: 30 }, (_, i) => ({ id: `session/${i}` }));
    vi.mocked(svcJsonMeta)
      .mockResolvedValueOnce({ ok: true, body: { active: rows[0] } })
      .mockResolvedValueOnce({ ok: true, body: { sessions: rows } })
      .mockResolvedValue({ ok: false, reason: "forbidden" });
    const result = await readSupportViewState();
    expect(Object.keys(result.consents)).toHaveLength(25);
    expect(svcJsonMeta).toHaveBeenCalledTimes(27);
    expect(svcJsonMeta).toHaveBeenCalledWith(
      "identity",
      "/api/impersonation/sessions/session%2F0/consent",
    );
    expect(result.consents["session/0"].state).toBe("permission_limited");
  });
  it("validates real consent replies and rejects malformed successes without faking empty", async () => {
    const source = vi.mocked(svcJsonMeta);
    for (const body of [evidence, {}, { ...evidence, contract: "wrong" }]) {
      source
        .mockResolvedValueOnce({ ok: true, body: { active: session } })
        .mockResolvedValueOnce({ ok: true, body: { sessions: [] } })
        .mockResolvedValueOnce({ ok: true, body });
      const result = await readSupportViewState();
      expect(result.consents.s.state).toBe(
        body === evidence ? "ok" : "unavailable",
      );
    }
  });
});
