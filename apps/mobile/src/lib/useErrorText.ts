/**
 * `useErrorText()` — the native half of the error display boundary
 * (audit UI-STR-04).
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
 * The code→copy mapping itself lives in the SHARED, pure module
 * (@/lib/errors/presentation), so web and native agree on what each structured
 * failure means. Only the translator binding differs — next-intl on the web,
 * this app's shim here.
 */
import { useCallback } from "react";
import { useTranslations } from "@mobile/i18n";
import {
  errorText as resolveErrorText,
  supportRef,
  type ResultError,
} from "@/lib/errors/presentation";

export type { ResultError };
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
  return useCallback(
    (error, fallback) => resolveErrorText(error, (key) => t(key), fallback),
    [t],
  );
}

/**
 * The support reference line, already localized, or null when the service did
 * not return a reference. Never invents one — a made-up code wastes a support
 * agent's time and the reader's.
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
