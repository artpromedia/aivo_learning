// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultAuthCapabilities } from "@/lib/auth/capabilities";
import { organizationLoginPath } from "@/lib/auth/organization-login-path";
import { AccessEntry } from "./AccessEntry";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const mock = vi.hoisted(() => ({
  create: vi.fn(),
  register: vi.fn(),
  verifySignup: vi.fn(),
  exchange: vi.fn(),
  push: vi.fn(),
  setActive: vi.fn(),
}));
vi.mock("@clerk/nextjs", () => ({ useAuth: () => ({ isLoaded: true, isSignedIn: false }) }));
vi.mock("@clerk/nextjs/legacy", () => ({
  useSignIn: () => ({
    isLoaded: true,
    signIn: { id: "attempt-1", create: mock.create },
    setActive: mock.setActive,
  }),
  useSignUp: () => ({
    isLoaded: true,
    signUp: { id: "signup-1", create: mock.register, attemptEmailAddressVerification: mock.verifySignup },
  }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mock.push }) }));
vi.mock("next-intl", async () => {
  const { default: en } = await import("../../../../messages/en.json");
  const { default: access } = await import("../../../../messages/access/en.json");
  const catalog = { ...en, auth: { ...en.auth, access } };
  return {
    useTranslations: (ns: string) => (key: string) =>
      [ns, ...key.split(".")]
        .join(".")
        .split(".")
        .reduce((o: any, k) => o[k], catalog),
  };
});
vi.mock("./ExchangeRunner", () => ({
  ExchangeRunner: (props: { familySignup?: boolean }) => {
    mock.exchange(props);
    return null;
  },
}));
let root: Root;
let mount: HTMLDivElement;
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

async function input(selector: string, value: string) {
  await act(async () => {
    const el = mount.querySelector<HTMLInputElement>(selector)!;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function submit() {
  await act(async () => {
    mount.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
}
async function click(label: string) {
  await act(async () => {
    const button = [...mount.querySelectorAll("button")].find((b) => b.textContent?.trim() === label)!;
    button.click();
  });
}
async function begin(email: string) {
  await act(async () => {
    root.render(<AccessEntry capabilities={defaultAuthCapabilities()} />);
  });
  await input("#aivo-entry-email", email);
  await submit();
}

describe("approved adult entry", () => {
  it.each(["known@example.org", "new@example.org"])(
    "gives either address the same password and recovery actions (%s)",
    async (email) => {
      await begin(email);
      expect(mount.querySelector("h1")?.textContent).toBe("Enter your password");
      expect(mount.textContent).toContain("Forgot password?");
      expect(mount.textContent).toContain("Email me a code instead");
      expect(mock.create).not.toHaveBeenCalled();
      expect(mock.register).not.toHaveBeenCalled();
    },
  );
  it.each(["strategy_for_user_invalid", "form_password_incorrect", "form_identifier_not_found"])(
    "gives one password mismatch for %s",
    async (code) => {
      await begin("grownup@example.org");
      await input("#aivo-entry-password", "example-only-value");
      mock.create.mockRejectedValue({ errors: [{ code }] });
      await submit();
      expect(mount.querySelector('[role="alert"]')?.textContent).toContain(
        "That email and password didn't match.",
      );
      const field = mount.querySelector<HTMLInputElement>("#aivo-entry-password");
      expect(field?.getAttribute("aria-invalid")).toBe("true");
      expect(field?.getAttribute("aria-describedby")).toBe("aivo-entry-error");
    },
  );
  it("links to family registration and hands a verified guardian email to family onboarding", async () => {
    const capabilities = defaultAuthCapabilities();
    await act(async () => root.render(<AccessEntry capabilities={capabilities} />));
    const familyLink = Array.from(mount.querySelectorAll("a")).find(
      (link) => link.textContent === "Create a family account",
    );
    expect(familyLink?.getAttribute("href")).toBe("/signup");

    await act(async () => root.render(<AccessEntry capabilities={capabilities} family />));
    expect(mount.querySelector("h1")?.textContent).toBe("Create a family account");
    const prepareVerification = vi.fn().mockResolvedValue(undefined);
    mock.register.mockResolvedValue({ id: "signup-1", prepareEmailAddressVerification: prepareVerification });
    await input("#aivo-entry-email", "guardian@example.org");
    await submit();
    expect(mock.register).toHaveBeenCalledWith({ emailAddress: "guardian@example.org" });
    expect(prepareVerification).toHaveBeenCalledWith({ strategy: "email_code" });
    expect(mount.querySelector("h1")?.textContent).toBe("Enter your code");
    expect(mock.exchange).not.toHaveBeenCalled();

    mock.verifySignup.mockResolvedValue({ status: "complete", createdSessionId: "family-session" });
    await input("input[autocomplete='one-time-code']", "317409");
    await submit();
    expect(mock.verifySignup).toHaveBeenCalledWith({ code: "317409" });
    expect(mock.setActive).toHaveBeenCalledWith({ session: "family-session" });
    expect(mock.exchange).toHaveBeenCalledWith(expect.objectContaining({ familySignup: true }));
    expect(mock.create).not.toHaveBeenCalled();
  });
  it("never starts public registration while requesting an email sign-in code", async () => {
    await begin("known@example.org");
    mock.create.mockResolvedValue({ id: "unused", supportedFirstFactors: [] });
    await click("Email me a code instead");
    expect(mount.querySelector("h1")?.textContent).toBe("Enter your code");
    expect(mount.textContent).toContain("If you can use this email");
    expect(mock.register).not.toHaveBeenCalled();
  });
  it("preserves the address on Change without putting it in the URL", async () => {
    await begin("known@example.org");
    await click("Change email");
    expect(mount.querySelector<HTMLInputElement>("#aivo-entry-email")?.value).toBe("known@example.org");
    expect(window.location.href).not.toContain("known");
  });
  it("accepts registered relative organization login paths only", () => {
    expect(organizationLoginPath("/api/sso/oidc/district-1/login")).toBe(
      "/api/sso/oidc/district-1/login",
    );
    expect(organizationLoginPath("https://elsewhere.example/api/sso/oidc/district-1/login")).toBeNull();
    expect(organizationLoginPath("/api/sso/oidc/district-1/login?next=//elsewhere.example")).toBeNull();
  });
});
