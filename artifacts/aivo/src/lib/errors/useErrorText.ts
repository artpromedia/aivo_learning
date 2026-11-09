"use client";

/**
 * `useErrorText()` — the component-facing half of the error display boundary.
 *
 * Screens used to write:
 *
 *     setError(res.error?.message ?? t("saveFailed"));
 *
 * which lets the SERVICE's English, engineer-facing text take precedence over
 * the reviewed, localized message the screen already has. The replacement
 * reads the same way but inverts the precedence:
 *
 *     const errorText = useErrorText();
 *     setError(errorText(res.error, t("saveFailed")));
 *
 * A recognised `error.code` resolves to reviewed copy in the reader's
 * language; anything else falls back to the screen's OWN message, which is why
 * every call site keeps the fallback it already had. `error.message` is never
 * consulted, so nothing engineer-facing can reach the UI through this path.
 *
 * This file is imported by BOTH apps. The `next-intl` import resolves for the
 * web app; the mobile bundle maps it to the native shim (see the mobile
 * Metro/babel alias), which exposes the same `useTranslations` surface.
 */
import { useCallback } from "react";
import { useTranslations } from "next-intl";
import { errorText as resolveErrorText, supportRef, type ResultError } from "./presentation";

export type ErrorTextFn = (error: ResultError | null | undefined, fallback: string) => string;

/**
 * Returns a function that turns a `Result.error` into text a reader can act on.
 *
 * The fallback is required: an unrecognised failure must still say something
 * specific to what the person was doing, never an empty string and never a
 * bare "Error".
 */
export function useErrorText(): ErrorTextFn {
  const t = useTranslations("errors");
  // Memoized so a call site can list it in a useCallback/useEffect dependency
  // array — which exhaustive-deps correctly requires — without the dependency
  // changing identity on every render.
  return useCallback(
    (error, fallback) => resolveErrorText(error, (key) => t(key), fallback),
    [t],
  );
}

/**
 * The support reference line, already localized, or null when the service did
 * not return a reference. Never invents one.
 */
export function useSupportRefText(): (error: ResultError | null | undefined) => string | null {
  const t = useTranslations("errors");
  return useCallback(
    (error) => {
      const ref = supportRef(error);
      return ref ? t("supportRef", { ref }) : null;
    },
    [t],
  );
}
