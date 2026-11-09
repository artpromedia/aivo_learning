import { act, renderHook, waitFor } from "@testing-library/react-native";

/**
 * Sign-in reconciliation (unified-i18n Wave 8, useAccountLocale):
 *
 *   • account precedence — stored:true always wins over the device cache;
 *   • anonymous → account promotion — exactly once, only when stored:false,
 *     only uiLocale, always source:"device_hint";
 *   • org-policy overlay — the resolved source is reported as
 *     "organization-policy";
 *   • scope isolation — no flow here ever writes notificationLocale or
 *     preferredContentLocale unless the caller saved that exact field;
 *   • anti-flash — a hydration that AGREES with the rendered locale never
 *     calls setLocale;
 *   • telemetry — the decision source is deterministic per scenario.
 */
const mockGetLanguagePreferences = jest.fn();
const mockSetLanguagePreference = jest.fn();
jest.mock("@/lib/api/locale", () => {
  class LocaleApiError extends Error {
    code: string;
    status: number;
    constructor(errCode: string, errStatus: number) {
      super(errCode);
      this.name = "LocaleApiError";
      this.code = errCode;
      this.status = errStatus;
    }
  }
  return {
    LocaleApiError,
    getLanguagePreferences: (...args: unknown[]) => mockGetLanguagePreferences(...args),
    setLanguagePreference: (...args: unknown[]) => mockSetLanguagePreference(...args),
  };
});

import { useAccountLocale } from "@mobile/useAccountLocale";
import { publicLocaleOptions } from "@aivo/i18n-contract";
import { _resetLocaleTelemetry, recentLocaleDecisions } from "@mobile/localeTelemetry";

type AnyPayload = Record<string, unknown>;

const payload = (over: AnyPayload = {}): AnyPayload => ({
  stored: true,
  preferences: {
    uiLocale: "es",
    notificationLocale: null,
    preferredContentLocale: null,
    source: "self",
    explicit: true,
    updatedAt: "2026-08-29T00:00:00Z",
  },
  effective: {
    uiLocale: "es",
    notificationLocale: "es",
    preferredContentLocale: "es",
    direction: "ltr",
    sources: { ui: "userPreference", notification: "userPreference", content: "userPreference" },
    fallbackApplied: false,
  },
  organizationPolicy: null,
  options: publicLocaleOptions("en"),
  ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  _resetLocaleTelemetry();
});

const mount = (opts: Partial<Parameters<typeof useAccountLocale>[0]> = {}) => {
  const setLocale = jest.fn();
  const cacheLocale = jest.fn(async () => {});
  const hook = renderHook(() =>
    useAccountLocale({
      userId: "user-1",
      setLocale,
      activeLocale: "en",
      cacheLocale,
      getCachedLocale: async () => null,
      ...opts,
    }),
  );
  return { ...hook, setLocale, cacheLocale };
};

test("account precedence: stored:true wins over the device cache — no promotion", async () => {
  mockGetLanguagePreferences.mockResolvedValue(payload());
  const { result, setLocale, cacheLocale } = mount({ getCachedLocale: async () => "fr" });
  await waitFor(() => expect(result.current.data).not.toBeNull());
  // The server's value applied and re-cached; the cached "fr" never won.
  expect(setLocale).toHaveBeenCalledWith("es");
  expect(cacheLocale).toHaveBeenCalledWith("es");
  // stored:true → the anonymous selection is NOT promoted.
  expect(mockSetLanguagePreference).not.toHaveBeenCalled();
  expect(result.current.localeSource).toBe("account");
  expect(recentLocaleDecisions().at(-1)).toMatchObject({ source: "account", locale: "es" });
});

test("promotion: stored:false + anonymous cache → exactly one device_hint write of uiLocale only", async () => {
  mockGetLanguagePreferences.mockResolvedValue(
    payload({
      stored: false,
      effective: {
        uiLocale: "en",
        notificationLocale: "en",
        preferredContentLocale: "en",
        direction: "ltr",
        sources: { ui: "acceptLanguage", notification: "acceptLanguage", content: "acceptLanguage" },
        fallbackApplied: false,
      },
    }),
  );
  mockSetLanguagePreference.mockResolvedValue(payload());
  const { result } = mount({ getCachedLocale: async () => "es" });
  await waitFor(() => expect(mockSetLanguagePreference).toHaveBeenCalledTimes(1));
  // ONLY uiLocale + the device_hint provenance — never another scope.
  expect(mockSetLanguagePreference).toHaveBeenCalledWith({ uiLocale: "es", source: "device_hint" });
  const patch = mockSetLanguagePreference.mock.calls[0]![0] as Record<string, unknown>;
  expect(Object.keys(patch).sort()).toEqual(["source", "uiLocale"]);

  // A second hydration (retry button) never promotes again.
  await act(async () => {
    await result.current.reload();
  });
  expect(mockSetLanguagePreference).toHaveBeenCalledTimes(1);
});

test("no promotion when the device holds no anonymous selection", async () => {
  mockGetLanguagePreferences.mockResolvedValue(payload({ stored: false }));
  const { result } = mount({ getCachedLocale: async () => null });
  await waitFor(() => expect(result.current.data).not.toBeNull());
  await act(async () => {});
  expect(mockSetLanguagePreference).not.toHaveBeenCalled();
});

test("org-policy overlay: an orgDefault-resolved locale reports organization-policy", async () => {
  mockGetLanguagePreferences.mockResolvedValue(
    payload({
      effective: {
        uiLocale: "fr",
        notificationLocale: "fr",
        preferredContentLocale: "fr",
        direction: "ltr",
        sources: { ui: "orgDefault", notification: "orgDefault", content: "orgDefault" },
        fallbackApplied: false,
      },
    }),
  );
  const { result, setLocale } = mount();
  await waitFor(() => expect(result.current.data).not.toBeNull());
  expect(setLocale).toHaveBeenCalledWith("fr");
  expect(result.current.localeSource).toBe("organization-policy");
  expect(recentLocaleDecisions().at(-1)).toMatchObject({
    source: "organization-policy",
    locale: "fr",
  });
});

test("anti-flash: hydration that agrees with the rendered locale never re-applies", async () => {
  mockGetLanguagePreferences.mockResolvedValue(payload());
  const { result, setLocale, cacheLocale } = mount({ activeLocale: "es" });
  await waitFor(() => expect(result.current.data).not.toBeNull());
  expect(setLocale).not.toHaveBeenCalled();
  // The cache still refreshes silently and the provenance is still recorded.
  expect(cacheLocale).toHaveBeenCalledWith("es");
  expect(result.current.localeSource).toBe("account");
});

test("saving one scope writes ONLY that scope's field", async () => {
  mockGetLanguagePreferences.mockResolvedValue(payload());
  mockSetLanguagePreference.mockResolvedValue(payload());
  const { result } = mount();
  await waitFor(() => expect(result.current.data).not.toBeNull());
  await act(async () => {
    await result.current.save("notificationLocale", "fr");
  });
  expect(mockSetLanguagePreference).toHaveBeenCalledWith({ notificationLocale: "fr" });
  const patch = mockSetLanguagePreference.mock.calls[0]![0] as Record<string, unknown>;
  expect(Object.keys(patch)).toEqual(["notificationLocale"]);
  // A notification save never touches the interface locale.
  expect("uiLocale" in patch).toBe(false);
});

test("capabilities: absent on the payload = deny-all; present = passed through", async () => {
  mockGetLanguagePreferences.mockResolvedValue(payload());
  const denied = mount();
  await waitFor(() => expect(denied.result.current.data).not.toBeNull());
  expect(denied.result.current.capabilities).toEqual({ canManageFamilyLanguage: false });
  denied.unmount();

  mockGetLanguagePreferences.mockResolvedValue(
    payload({ capabilities: { canManageFamilyLanguage: true } }),
  );
  const granted = mount({ userId: "user-2" });
  await waitFor(() =>
    expect(granted.result.current.capabilities).toEqual({ canManageFamilyLanguage: true }),
  );
});
