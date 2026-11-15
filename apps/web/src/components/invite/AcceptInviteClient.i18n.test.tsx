// @vitest-environment jsdom
/**
 * AcceptInviteClient — every screen reads its text from the message catalog.
 *
 * The confirm, accepted, declined, "no pending invitation" and wrong-account
 * screens used to carry English string literals, so an invitee whose language
 * is one of the other nine saw English headings and buttons on the page they
 * reach from the invitation email. Each screen is rendered here in every
 * catalog the app ships: the text must be the catalog's, no English literal
 * may remain outside English, and next-intl must report no missing key or
 * argument.
 *
 * The real API client and transport are driven; only `fetch` is stubbed.
 */
import * as React from "react";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl, messagesFor, WEB_LOCALES, type IntlRender, type WebLocale } from "@/test/render-with-intl";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("@/lib/invites/analytics", () => ({ trackInviteEvent: () => undefined }));

import { AcceptInviteClient } from "./AcceptInviteClient";

const TOKEN = "example-invite-token";
const EMAIL = "aunt@example.test";
const OTHER_EMAIL = "someone.else@example.test";
const LEARNER_ID = "0b1c2d3e-4f50-4a61-8b72-c3d4e5f6a7b8";

/** The literals the component used to render, whatever the language. */
const FORMER_ENGLISH_LITERALS = [
  "Secure invitation",
  "Accept your invitation",
  "signed in as",
  "care team lets you contribute insights",
  "This invitation was sent to",
  "Switch account",
  "Accept invitation",
  "Decline",
  "Invitations are single-use and expire automatically.",
  "on the team!",
  "Your invitation has been accepted.",
  "Go to dashboard",
  "Invitation declined",
  "let the person who invited you know",
  "No pending invitation",
  "find an open invitation for your verified email",
];

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** family-svc for a Team-page invitation link, with the composite accept answering as given. */
function stubFamilyService(accepted: { role: string; learnerId: string }[]) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/access/invitations/resolve")) return json(404, { error: "Invitation not found" });
      if (url.includes("/api/access/invitations/me")) return json(200, { invitations: [] });
      if (url.includes("/api/family/collaboration/pending-invites")) return json(200, { invites: [] });
      if (url.includes("/api/family/collaboration/accept-invite")) {
        return json(200, { accepted, count: accepted.length, notAccepted: [] });
      }
      if (url.includes("/api/family/collaboration/decline-invite")) {
        return json(200, { declined: [{ role: "caregiver", learnerId: LEARNER_ID }], count: 1 });
      }
      return json(404, { error: "not stubbed" });
    }),
  );
}

let view: IntlRender | null = null;
afterEach(() => {
  view?.unmount();
  view = null;
  vi.unstubAllGlobals();
});

async function settle() {
  for (let i = 0; i < 6; i += 1) await act(async () => {});
}
async function mount(locale: WebLocale, inviteEmail = EMAIL) {
  view = await renderWithIntl(
    <AcceptInviteClient token={TOKEN} inviteEmail={inviteEmail} currentEmail={EMAIL} homeHref="/home" />,
    { locale, messages: await messagesFor(locale) },
  );
  await settle();
}
const byTestId = (id: string) => view!.container.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
async function click(el: HTMLElement | null) {
  expect(el, "the control is rendered").toBeTruthy();
  await act(async () => el!.click());
  await settle();
}
const text = () => view!.container.textContent ?? "";

/** A catalog message as the page shows it: arguments filled in, rich-text tags dropped. */
async function message(locale: WebLocale, key: string, args: Record<string, string> = {}): Promise<string> {
  const catalog = (await messagesFor(locale)) as unknown as Record<string, Record<string, Record<string, unknown>>>;
  const [ns, group, name] = key.split(".");
  let value = catalog[ns]?.[group]?.[name];
  expect(typeof value, `${locale}: ${key} is in the catalog`).toBe("string");
  for (const [arg, replacement] of Object.entries(args)) value = (value as string).replaceAll(`{${arg}}`, replacement);
  return (value as string).replace(/<\/?b>/g, "");
}

/** Everything on screen is the catalog's, and (outside English) none of the old literals is left. */
async function expectCatalogText(locale: WebLocale, keys: [key: string, args?: Record<string, string>][]) {
  for (const [key, args] of keys) expect(text(), `${locale}: ${key}`).toContain(await message(locale, key, args));
  if (locale !== "en") {
    for (const literal of FORMER_ENGLISH_LITERALS) expect(text(), `${locale}: "${literal}"`).not.toContain(literal);
  }
  expect(view!.intlErrors, `${locale}: next-intl errors`).toEqual([]);
}

describe.each([...WEB_LOCALES])("AcceptInviteClient in %s", (locale) => {
  it("the confirm screen", async () => {
    stubFamilyService([]);
    await mount(locale);

    await expectCatalogText(locale, [
      ["team.accept.secure"],
      ["team.accept.confirmTitle"],
      ["team.accept.confirmBody", { email: EMAIL }],
      ["team.accept.accept"],
      ["team.accept.declineShort"],
      ["team.accept.singleUseNote"],
    ]);
    // The address stays emphasised inside the translated sentence.
    expect(Array.from(view!.container.querySelectorAll("p span")).map((s) => s.textContent)).toContain(EMAIL);
  });

  it("the confirm screen for a link sent to another address", async () => {
    stubFamilyService([]);
    await mount(locale, OTHER_EMAIL);

    await expectCatalogText(locale, [
      ["team.accept.confirmWrongAccount", { invited: OTHER_EMAIL, current: EMAIL }],
      ["team.accept.wrongAccountCta"],
    ]);
    expect((byTestId("invite-accept-cta") as HTMLButtonElement).disabled).toBe(true);
  });

  it("the accepted screen of a care-team member", async () => {
    stubFamilyService([{ role: "caregiver", learnerId: LEARNER_ID }]);
    await mount(locale);
    await click(byTestId("invite-accept-cta"));

    expect(byTestId("invite-accepted")).toBeTruthy();
    await expectCatalogText(locale, [
      ["team.accept.joinedTitle"],
      ["team.accept.joinedBody"],
      ["team.accept.goToDashboard"],
    ]);
  });

  it("the accepted screen of a co-parent", async () => {
    stubFamilyService([{ role: "parent", learnerId: LEARNER_ID }]);
    await mount(locale);
    await click(byTestId("invite-accept-cta"));

    expect(byTestId("invite-guardian-assessment-cta")).toBeTruthy();
    await expectCatalogText(locale, [["team.accept.joinedTitle"], ["team.accept.goToDashboard"]]);
  });

  it("the declined screen", async () => {
    stubFamilyService([]);
    await mount(locale);
    await click(byTestId("invite-decline"));
    await click(byTestId("invite-decline"));

    await expectCatalogText(locale, [["team.accept.declinedTitle"], ["team.accept.declinedNotice"]]);
  });

  it("the no-pending-invitation screen", async () => {
    stubFamilyService([]);
    await mount(locale);
    await click(byTestId("invite-accept-cta"));

    expect(byTestId("invite-unavailable-consumed")).toBeTruthy();
    await expectCatalogText(locale, [
      ["team.accept.noneTitle"],
      ["team.accept.noneBody"],
      ["team.accept.goToDashboard"],
    ]);
  });
});
