import { test, expect, request as apiRequest, type Browser } from "@playwright/test";
import { mintCookie } from "../../utils/session";
import {
  LOCALE_MUTATION_TEACHER,
  TEACHER_PARITY_TEACHER,
  describeLocaleState,
  harnessBaseURL,
  provisionAccountLocale,
  readAccountLanguage,
  recordLocaleEvidence,
  withAccountLocale,
  type LocaleActor,
} from "../../utils/locale-fixture";

/**
 * Locale state ownership — the regression for the cross-shard contamination.
 *
 * The original failure needed two files, six shards apart and one shared PGlite directory
 * to appear, which is exactly why it survived review: nothing in either file was wrong on
 * its own. This spec compresses that distance to a few seconds so the invariant is provable
 * in one invocation.
 *
 * The invariant: two teacher actors hold two INDEPENDENT account-language rows, and each
 * one's server render follows its own row. If the actors ever collapse onto a single
 * preference row — a shared user id, a tenant-only key, a repository that ignores the
 * subject — the second render in each ordering reports the first actor's language and these
 * assertions fail.
 *
 * Order is asserted BOTH ways on purpose. A one-directional test would pass against a bug
 * where the last writer wins, which is precisely the bug being regressed.
 *
 * No cookie is planted here. `EffectiveLanguageResolver` ranks the account record above the
 * `aivo_locale` cookie, so reading the language straight off `html[lang]` with no cookie
 * present is what proves the CANONICAL record drove the render rather than a cache that
 * happened to agree.
 */

test.describe("locale state ownership — cross-actor isolation", () => {
  test.setTimeout(180_000);

  /** Render `/teacher` as `actor` in a throwaway context and report the document language. */
  async function renderedLocale(browser: Browser, baseURL: string, actor: LocaleActor): Promise<string> {
    const context = await browser.newContext({ baseURL });
    try {
      const [name, value] = mintCookie(actor.role, actor.userId).split("=");
      await context.addCookies([
        { name, value, url: baseURL, httpOnly: true, sameSite: "Lax" as const },
      ]);
      const page = await context.newPage();
      await page.goto("/teacher");
      await expect(page.locator("html")).toHaveAttribute("lang", /^[a-z]{2}$/, { timeout: 60_000 });
      return (await page.locator("html").getAttribute("lang")) ?? "";
    } finally {
      await context.close();
    }
  }

  /**
   * Provision both actors, render both in `order`, and assert each saw its OWN language.
   * Returns nothing — every failure mode is an assertion inside.
   */
  async function assertIsolation(
    browser: Browser,
    baseURL: string,
    order: readonly [LocaleActor, LocaleActor],
    expected: Record<string, string>,
  ): Promise<void> {
    const api = await apiRequest.newContext({ baseURL });
    try {
      // 1 + 3 · establish each actor's language through the real account-language contract.
      for (const actor of order) {
        const state = await provisionAccountLocale(api, actor, expected[actor.userId]!);
        expect(
          state.effectiveUiLocale,
          `server must confirm ${actor.label} at ${expected[actor.userId]}`,
        ).toBe(expected[actor.userId]);
      }

      // 2 + 4 · each actor's own pages render in its own language, in this order.
      for (const actor of order) {
        const rendered = await renderedLocale(browser, baseURL, actor);
        const want = expected[actor.userId]!;
        expect(
          rendered,
          `${actor.label} rendered ${rendered} but owns ${want} — a locale crossed actors`,
        ).toBe(want);
        recordLocaleEvidence({
          invocation: "locale-actor-isolation.ui",
          actorId: actor.userId,
          expectedLocale: want,
          effectiveLocale: rendered,
          localeSource: "server_render",
          stored: true,
        });
      }

      // 5 · the two canonical records are still independent AFTER both renders. Reading them
      // back (rather than trusting the write responses) is what catches a store that keyed
      // the row by tenant, or by nothing at all, and served one row to both subjects.
      const [first, second] = order;
      const firstState = await readAccountLanguage(api, first);
      const secondState = await readAccountLanguage(api, second);
      expect(firstState.effectiveUiLocale, describeLocaleState(first, firstState)).toBe(
        expected[first.userId],
      );
      expect(secondState.effectiveUiLocale, describeLocaleState(second, secondState)).toBe(
        expected[second.userId],
      );
      expect(
        firstState.effectiveUiLocale === secondState.effectiveUiLocale,
        "both actors resolved to the same locale — they are sharing one preference row",
      ).toBe(false);
    } finally {
      await api.dispose();
    }
  }

  test("mutation actor first: Spanish for its own account never reaches the teacher-parity account", async ({
    browser,
  }) => {
    await assertIsolation(browser, harnessBaseURL(), [LOCALE_MUTATION_TEACHER, TEACHER_PARITY_TEACHER], {
      [LOCALE_MUTATION_TEACHER.userId]: "es",
      [TEACHER_PARITY_TEACHER.userId]: "en",
    });
  });

  test("teacher-parity actor first: establishing English never drags the mutation actor out of Spanish", async ({
    browser,
  }) => {
    await assertIsolation(browser, harnessBaseURL(), [TEACHER_PARITY_TEACHER, LOCALE_MUTATION_TEACHER], {
      [TEACHER_PARITY_TEACHER.userId]: "en",
      [LOCALE_MUTATION_TEACHER.userId]: "es",
    });
  });

  test("scoped third locale: French inside withAccountLocale never touches the parity record, and the fixture restores the prior record", async ({
    browser,
  }) => {
    const baseURL = harnessBaseURL();
    const api = await apiRequest.newContext({ baseURL });
    try {
      // French rather than Spanish: if the two rows were ever merged, the surviving value
      // would be whichever was written last, and a test that only ever writes es/en could
      // not tell a merged row from two correct ones.
      const before = await readAccountLanguage(api, LOCALE_MUTATION_TEACHER);
      const parityPinned = await provisionAccountLocale(api, TEACHER_PARITY_TEACHER, "en");
      expect(parityPinned.effectiveUiLocale).toBe("en");

      await withAccountLocale(api, LOCALE_MUTATION_TEACHER, "fr", async (state) => {
        expect(state.effectiveUiLocale).toBe("fr");
        expect(await renderedLocale(browser, baseURL, LOCALE_MUTATION_TEACHER)).toBe("fr");
        expect(await renderedLocale(browser, baseURL, TEACHER_PARITY_TEACHER)).toBe("en");
        const parity = await readAccountLanguage(api, TEACHER_PARITY_TEACHER);
        expect(
          parity.effectiveUiLocale,
          "the parity record moved while another actor held French — rows are shared",
        ).toBe("en");
      });

      // The finally-block restore put the PRIOR record back — uiLocale and the
      // explicit/source shape both — so even the dedicated mutation actor leaves a
      // namespace the way it found it when a test uses the scoped form.
      const after = await readAccountLanguage(api, LOCALE_MUTATION_TEACHER);
      expect(after.uiLocale, describeLocaleState(LOCALE_MUTATION_TEACHER, after)).toBe(before.uiLocale);
      expect(after.effectiveUiLocale).toBe(before.effectiveUiLocale);
      expect(after.explicit).toBe(before.explicit);
      recordLocaleEvidence({
        invocation: "locale-actor-isolation.ui",
        actorId: LOCALE_MUTATION_TEACHER.userId,
        expectedLocale: before.effectiveUiLocale,
        effectiveLocale: after.effectiveUiLocale,
        localeSource: after.effectiveSource,
        stored: after.stored,
      });
    } finally {
      await api.dispose();
    }
  });
});
