"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/primitives/Button";
import { errorMessageKey } from "@/lib/errors/presentation";

type AccessIssue = "signedOut" | "denied";

/** Reads can carry a service code, an HTTP status or a named session error. */
export function readAccessIssue(code?: string): AccessIssue | null {
  const value = code?.trim();
  if (value === "401" || value === "UNAUTHORIZED" || value === "UNAUTHENTICATED" || value === "SESSION_EXPIRED") {
    return "signedOut";
  }
  if (value === "403") return "denied";
  const key = errorMessageKey({ code: value });
  return key === "signedOut" || key === "denied" ? key : null;
}

/** A combined retry must not reissue a read that needs a sign-in or permission. */
export function firstReadError(...codes: (string | undefined)[]): string | undefined {
  return codes.find((code) => readAccessIssue(code) === "signedOut")
    ?? codes.find((code) => readAccessIssue(code) === "denied")
    ?? codes.find((code) => code !== undefined);
}

export function ReadAccessMessage({ issue }: { issue: AccessIssue }) {
  const t = useTranslations("errors");
  return issue === "signedOut" ? t("signedOut") : t("denied");
}

export function SignInLink() {
  const t = useTranslations("auth.password");
  return <Button href="/signin" variant="dark" size="sm">{t("cta")}</Button>;
}
