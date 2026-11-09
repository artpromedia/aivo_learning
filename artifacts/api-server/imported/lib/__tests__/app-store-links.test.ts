import { describe, it, expect } from "vitest";
import { ANDROID_PACKAGE_NAME, IOS_BUNDLE_IDENTIFIER } from "@aivo/mobile-store-contract";
import {
  APP_STORE_URL_ENV,
  LEGACY_APP_STORE_URL_ENV,
  LEGACY_PLAY_STORE_URL_ENV,
  PLAY_STORE_URL_ENV,
  resolveStoreAvailability,
  resolveStoreLinksFromEnv,
  validateStoreListingUrl,
} from "../app-store-links";

/**
 * Store-link availability is a governed public claim ("app-availability"):
 * a badge must never point at a guessed, dead, or off-host listing. These
 * tests pin the fail-closed contract every surface relies on. The env var
 * NAMES come from @aivo/mobile-store-contract so this file cannot drift from
 * the deploy pipeline's ConfigMap keys.
 */

const APPLE = "https://apps.apple.com/us/app/aivo-learning/id6740000001";
const GOOGLE = `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE_NAME}`;

describe("env var contract", () => {
  it("reads the AIVO_* runtime names registered in the store contract", () => {
    expect(APP_STORE_URL_ENV).toBe("AIVO_APP_STORE_URL");
    expect(PLAY_STORE_URL_ENV).toBe("AIVO_PLAY_STORE_URL");
  });
});

describe("validateStoreListingUrl — Apple", () => {
  it("accepts the canonical country/slug/id listing and the short id form", () => {
    expect(validateStoreListingUrl(APPLE, "apple").url).toBe(APPLE);
    expect(validateStoreListingUrl("https://apps.apple.com/app/id6740000001", "apple").url).toBe(
      "https://apps.apple.com/app/id6740000001",
    );
    expect(validateStoreListingUrl("https://apps.apple.com/app/aivo-learning/id6740000001", "apple").rejection).toBeNull();
  });

  it("rejects a listing without the numeric app id (a guessed URL 404s)", () => {
    expect(validateStoreListingUrl("https://apps.apple.com/us/app/aivo-learning", "apple").rejection).toBe("wrong_path");
    expect(validateStoreListingUrl("https://apps.apple.com/us/app/aivo-learning/id", "apple").rejection).toBe("wrong_path");
    expect(validateStoreListingUrl("https://apps.apple.com/us/app/aivo-learning/id12", "apple").rejection).toBe("wrong_path");
  });

  it("rejects the Play host for the Apple slot and vice versa", () => {
    expect(validateStoreListingUrl(GOOGLE, "apple").rejection).toBe("wrong_host");
    expect(validateStoreListingUrl(APPLE, "google").rejection).toBe("wrong_host");
  });
});

describe("validateStoreListingUrl — Google Play", () => {
  it("accepts the details URL for the canonical Android package", () => {
    expect(validateStoreListingUrl(GOOGLE, "google").url).toBe(GOOGLE);
    expect(validateStoreListingUrl(`${GOOGLE}&hl=en`, "google").rejection).toBeNull();
  });

  it("rejects a missing, foreign, or iOS-bundle package id and the wrong path", () => {
    expect(validateStoreListingUrl("https://play.google.com/store/apps/details", "google").rejection).toBe("wrong_app_id");
    expect(validateStoreListingUrl("https://play.google.com/store/apps/details?id=com.example.other", "google").rejection).toBe("wrong_app_id");
    expect(validateStoreListingUrl(`https://play.google.com/store/apps/details?id=${IOS_BUNDLE_IDENTIFIER}`, "google").rejection).toBe("wrong_app_id");
    expect(validateStoreListingUrl("https://play.google.com/store/search?q=aivo", "google").rejection).toBe("wrong_path");
  });
});

describe("validateStoreListingUrl — fail closed on unsafe values", () => {
  it.each([
    ["", "absent"],
    ["   ", "absent"],
    ["apps.apple.com/us/app/aivo/id6740000001", "not_a_url"],
    ["//apps.apple.com/us/app/aivo/id6740000001", "not_a_url"],
    ["not a url", "not_a_url"],
    ["http://apps.apple.com/us/app/aivo/id6740000001", "not_https"],
    ["javascript:alert(1)", "not_https"],
    ["data:text/html,hi", "not_https"],
    ["https://user:pw@apps.apple.com/us/app/aivo/id6740000001", "credentials"],
    ["https://apps.apple.com:8443/us/app/aivo/id6740000001", "wrong_host"],
    ["https://localhost/us/app/aivo/id6740000001", "wrong_host"],
    ["https://apps.apple.com.evil.example/us/app/aivo/id6740000001", "wrong_host"],
    ["https://evil.example/apps.apple.com/us/app/aivo/id6740000001", "wrong_host"],
  ])("%s → %s", (raw, rejection) => {
    const r = validateStoreListingUrl(raw, "apple");
    expect(r.url).toBeNull();
    expect(r.rejection).toBe(rejection);
  });

  it("strips fragments and never throws on null/undefined", () => {
    expect(validateStoreListingUrl(`${APPLE}#frag`, "apple").url).toBe(APPLE);
    expect(validateStoreListingUrl(null, "apple").rejection).toBe("absent");
    expect(validateStoreListingUrl(undefined, "google").rejection).toBe("absent");
  });
});

describe("resolveStoreLinksFromEnv — availability matrix", () => {
  it("both configured → two links in Apple, Google order", () => {
    const links = resolveStoreLinksFromEnv({ [PLAY_STORE_URL_ENV]: GOOGLE, [APP_STORE_URL_ENV]: APPLE });
    expect(links.map((l) => l.store)).toEqual(["apple", "google"]);
  });

  it("Apple only / Google only → exactly that store", () => {
    expect(resolveStoreLinksFromEnv({ [APP_STORE_URL_ENV]: APPLE }).map((l) => l.store)).toEqual(["apple"]);
    expect(resolveStoreLinksFromEnv({ [PLAY_STORE_URL_ENV]: GOOGLE }).map((l) => l.store)).toEqual(["google"]);
  });

  it("neither configured → empty; an invalid value counts as absent", () => {
    expect(resolveStoreLinksFromEnv({})).toEqual([]);
    expect(resolveStoreLinksFromEnv({ [APP_STORE_URL_ENV]: "https://example.com/app" })).toEqual([]);
  });

  it("reads the runtime AIVO_* names first and the legacy NEXT_PUBLIC_* names only as a fallback", () => {
    const legacyOnly = resolveStoreAvailability({ [LEGACY_APP_STORE_URL_ENV]: APPLE, [LEGACY_PLAY_STORE_URL_ENV]: GOOGLE });
    expect(legacyOnly.map((a) => a.source)).toEqual([LEGACY_APP_STORE_URL_ENV, LEGACY_PLAY_STORE_URL_ENV]);
    expect(legacyOnly.every((a) => a.link !== null)).toBe(true);

    const both = resolveStoreAvailability({
      [APP_STORE_URL_ENV]: APPLE,
      [LEGACY_APP_STORE_URL_ENV]: "https://apps.apple.com/us/app/other/id6749999999",
    });
    expect(both[0].source).toBe(APP_STORE_URL_ENV);
    expect(both[0].link?.url).toBe(APPLE);
  });

  it("reports the rejection reason per store for operator diagnostics", () => {
    const out = resolveStoreAvailability({ [APP_STORE_URL_ENV]: "http://apps.apple.com/app/id6740000001" });
    expect(out[0]).toMatchObject({ store: "apple", source: APP_STORE_URL_ENV, link: null, rejection: "not_https" });
    expect(out[1]).toMatchObject({ store: "google", source: null, link: null, rejection: "absent" });
  });
});
