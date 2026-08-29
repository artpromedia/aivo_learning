/**
 * The EXPLICIT anonymous language choice — a marker separate from the locale CACHE.
 *
 * `LOCALE_STORAGE_KEY` (the cache) is written by everything that settles the locale: device
 * detection, account hydration, org policy. Sign-in promotion must not read it — hydration
 * writes the server-RESOLVED locale there first, and promoting that value back to the
 * account would manufacture a "choice" out of a resolution for every account with no stored
 * row. This key is written in exactly one situation: a signed-out person picked a language
 * themselves. It is cleared once the account has answered (a successful promotion, or a
 * payload that already carries a stored row).
 */
import * as SecureStore from "expo-secure-store";

export const ANONYMOUS_CHOICE_KEY = "aivo_locale_choice";

export const getAnonymousChoice = (): Promise<string | null> =>
  SecureStore.getItemAsync(ANONYMOUS_CHOICE_KEY);

export const setAnonymousChoice = (locale: string): Promise<void> =>
  SecureStore.setItemAsync(ANONYMOUS_CHOICE_KEY, locale);

export const clearAnonymousChoice = (): Promise<void> =>
  SecureStore.deleteItemAsync(ANONYMOUS_CHOICE_KEY);
