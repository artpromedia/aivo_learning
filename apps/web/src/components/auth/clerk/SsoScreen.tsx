"use client";

/**
 * Enterprise SSO discovery (design contract screen J) — restyled shell over
 * the UNCHANGED backend flow: identity-svc /api/auth/discover resolves the
 * email domain to its SAML/OIDC login URL and the browser follows it
 * (components/auth/sso.ts). Clerk is not involved; district IdPs stay
 * authoritative.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Building2, Mail } from "lucide-react";
import { startSsoForEmail } from "@/components/auth/sso";
import { Input, Label } from "@/components/primitives/Input";
import { Button } from "@/components/primitives/Button";
import { trackAuthEvent } from "@/lib/auth/analytics";
import { Banner } from "./Banner";
import { FocusHeading } from "./FocusHeading";

async function domainHash(email: string): Promise<string | null> {
  const domain = email.split("@")[1]?.toLowerCase();
  if (!domain) return null;
  try {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(domain));
    return Array.from(new Uint8Array(digest).slice(0, 8))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  } catch {
    return null;
  }
}

export function SsoScreen() {
  const t = useTranslations("auth.ssoStart");
  const [email, setEmail] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const address = email.trim();
    if (!address || pending) return;
    setError(null);
    setPending(true);
    const hash = await domainHash(address);
    trackAuthEvent("auth_sso_started", hash ? { domainHash: hash } : {});
    const res = await startSsoForEmail(address);
    if (!res.ok) {
      // Enumeration-safe: one neutral "no SSO for that domain" message covers
      // unknown domains and config errors alike.
      setError(t("domainUnknown"));
      setPending(false);
    }
    // ok → the helper navigates via window.location.
  };

  return (
    <>
      <div className="mb-4 flex justify-center">
        <span className="grid size-14 place-items-center rounded-input bg-primary/10 text-primary" aria-hidden>
          <Building2 className="size-7" />
        </span>
      </div>
      <FocusHeading className="aivo-access-heading text-center font-heading text-3xl font-bold text-ink">
        {t("title")}
      </FocusHeading>
      <p className="aivo-access-lede mt-2 text-center text-base text-muted">{t("subtitle")}</p>

      {error && (
        <Banner tone="error" className="mt-4">
          {error}
        </Banner>
      )}

      <form onSubmit={submit} className="mt-5">
        <Label htmlFor="sso-email">{t("label")}</Label>
        <Input
          id="sso-email"
          type="email"
          inputMode="email"
          dir="ltr"
          autoCapitalize="none"
          spellCheck={false}
          autoComplete="email"
          autoFocus
          containerClassName="aivo-access-field"
          aria-describedby="sso-email-help"
          required
          placeholder={t("placeholder")}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          leftIcon={<Mail className="size-[18px]" aria-hidden />}
        />
        <p id="sso-email-help" className="mb-5 mt-1.5 text-sm leading-snug text-muted">{t("help")}</p>
        <Button type="submit" className="aivo-access-primary" size="lg" shape="rounded" fullWidth loading={pending}>
          {t("cta")}
        </Button>
      </form>

      <p className="mt-5 text-center">
        <Link href="/signin" className="inline-flex min-h-[44px] items-center text-sm font-extrabold text-primary hover:underline">
          {t("back")}
        </Link>
      </p>
    </>
  );
}
