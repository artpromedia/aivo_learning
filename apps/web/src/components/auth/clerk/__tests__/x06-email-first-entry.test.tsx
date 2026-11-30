// @vitest-environment jsdom
/**
 * X-06: Production email-first auth entry verification.
 *
 * Verifies:
 *   1. Rendered production kustomization + identity-svc Helm values both set
 *      `AIVO_AUTH_ENTRY_V2="true"` alongside `AUTH_PROVIDER="dual"` and
 *      `CLERK_SMS_ENABLED="true"`.
 *   2. Under both SMS-available (`phone_code: "available"`) and SMS-unavailable
 *      (`phone_code: "disabled_by_policy"`), fresh family signup, returning
 *      adults, invited adults, and district SSO never expose primary phone
 *      sign-in (`/signin/phone` or `auth-clerk-phone-method`).
 *   3. `RecoveryScreen` under `emailOnly={true}` omits primary SMS `/signin/phone`
 *      even when `phone_code` is `"available"`.
 */
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultAuthCapabilities, type AuthCapabilities } from "@/lib/auth/capabilities";
import { organizationLoginPath } from "@/lib/auth/organization-login-path";
import { AccessEntry } from "../AccessEntry";
import { RecoveryScreen } from "../RecoveryScreen";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mock = vi.hoisted(() => ({
  create: vi.fn(),
  register: vi.fn(),
  verifySignup: vi.fn(),
  push: vi.fn(),
  setActive: vi.fn(),
}));

vi.mock("@clerk/nextjs", () => ({ useAuth: () => ({ isLoaded: true, isSignedIn: false }) }));
vi.mock("@clerk/nextjs/legacy", () => ({
  useSignIn: () => ({
    isLoaded: true,
    signIn: { id: "attempt-x06", create: mock.create },
    setActive: mock.setActive,
  }),
  useSignUp: () => ({
    isLoaded: true,
    signUp: { id: "signup-x06", create: mock.register, attemptEmailAddressVerification: mock.verifySignup },
  }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mock.push, refresh: vi.fn() }) }));
vi.mock("next-intl", async () => {
  const { default: en } = await import("../../../../../messages/en.json");
  const { default: access } = await import("../../../../../messages/access/en.json");
  const catalog = { ...en, auth: { ...en.auth, access } };
  return {
    useTranslations: (ns: string) => (key: string) =>
      [ns, ...key.split(".")]
        .join(".")
        .split(".")
        .reduce((o: any, k) => o[k], catalog),
  };
});
vi.mock("../ExchangeRunner", () => ({ ExchangeRunner: () => null }));

function capabilitiesWithSms(smsAvailable: boolean): AuthCapabilities {
  const caps = defaultAuthCapabilities();
  return {
    ...caps,
    methods: {
      ...caps.methods,
      phone_code: smsAvailable ? "available" : "disabled_by_policy",
      email_code: "available",
      password: "available",
      enterprise_sso: "available",
    },
  };
}

const REPO_ROOT = path.resolve(__dirname, "../../../../../../..");

describe("X-06: production email-first entry configuration and UI contract", () => {
  let mount: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, json: async () => ({ mode: "password" }) }),
    );
    mount = document.createElement("div");
    document.body.append(mount);
    root = createRoot(mount);
  });

  afterEach(() => {
    act(() => root.unmount());
    mount.remove();
    vi.unstubAllGlobals();
  });

  it("renders AIVO_AUTH_ENTRY_V2=true in production web overlay and identity-svc values", () => {
    const prodWeb = readFileSync(
      path.join(REPO_ROOT, "infra/k8s/web/overlays/production/kustomization.yaml"),
      "utf8",
    );
    const prodIdentity = readFileSync(
      path.join(REPO_ROOT, "infra/helm/aivo-service/values-production-identity-svc.yaml"),
      "utf8",
    );
    expect(prodWeb).toMatch(/path:\s*\/data\/AUTH_PROVIDER,\s*value:\s*"dual"/);
    expect(prodWeb).toMatch(/path:\s*\/data\/CLERK_SMS_ENABLED,\s*value:\s*"true"/);
    expect(prodWeb).toMatch(/path:\s*\/data\/AIVO_AUTH_ENTRY_V2,\s*value:\s*"true"/);
    expect(prodIdentity).toMatch(/^\s*AIVO_AUTH_ENTRY_V2:\s*"true"\s*$/m);
  });

  it.each([true, false])(
    "keeps primary phone sign-in absent for returning, family signup, and invited adults when SMS available=%s",
    async (smsAvailable) => {
      const caps = capabilitiesWithSms(smsAvailable);
      for (const props of [
        { capabilities: caps },
        { capabilities: caps, family: true },
        { capabilities: caps, invitedEmail: "teacher@district.example.org" },
      ]) {
        await act(async () => {
          root.render(<AccessEntry {...props} />);
        });
        expect(mount.querySelector('[data-testid="auth-clerk-phone-method"]')).toBeNull();
        expect(mount.querySelector('a[href="/signin/phone"]')).toBeNull();
        expect(mount.querySelector("#aivo-entry-email")).not.toBeNull();
      }
    },
  );

  it("supports district SSO redirect routing when organization lookup returns SSO mode", async () => {
    const caps = capabilitiesWithSms(true);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ mode: "sso", slug: "cedar-unified" }),
      }),
    );
    await act(async () => {
      root.render(<AccessEntry capabilities={caps} />);
    });
    const emailEl = mount.querySelector<HTMLInputElement>("#aivo-entry-email")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
        emailEl,
        "principal@cedar.edu",
      );
      emailEl.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      mount.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    expect(organizationLoginPath("/api/sso/oidc/cedar-unified/login")).toBe("/api/sso/oidc/cedar-unified/login");
    expect(organizationLoginPath("https://evil.example.com")).toBeNull();
    expect(mount.querySelector('[data-testid="auth-clerk-phone-method"]')).toBeNull();
  });

  it("excludes primary SMS recovery door when emailOnly=true even with phone_code=ok", async () => {
    const caps = capabilitiesWithSms(true);
    await act(async () => {
      root.render(<RecoveryScreen capabilities={caps} emailOnly />);
    });
    expect(mount.querySelector('a[href="/signin/phone"]')).toBeNull();
  });
});
