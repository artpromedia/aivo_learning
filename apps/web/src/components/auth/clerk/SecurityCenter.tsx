"use client";

/**
 * Security center (design contract screen I): the adult's sign-in methods —
 * emails, phones, connected providers — plus 2-step status, all read from and
 * mutated through the live Clerk user object. Learner PINs are separate and
 * never managed here (vocabulary rule §5). The last-method guard disables
 * removal client-side; Clerk enforces the same rule server-side.
 */
import * as React from "react";
import { useUser } from "@clerk/nextjs";
import { useTranslations } from "next-intl";
import { Mail, Smartphone, ShieldCheck, KeyRound, Fingerprint } from "lucide-react";
import { Button } from "@/components/primitives/Button";
import { Input, Label } from "@/components/primitives/Input";
import { Banner } from "./Banner";
import { FocusHeading } from "./FocusHeading";
import { AccessSecurity } from "./AccessSecurity";
import { MethodRow, type MethodAction } from "./MethodRow";
import { OtpInput } from "./OtpInput";
import { ProviderButton, type SocialProvider } from "./ProviderButton";
import { maskEmail, maskPhone, emailDomainTail, phoneTail } from "./mask";

type AddFlow =
  | { kind: "none" }
  | { kind: "email-entry" }
  | { kind: "email-verify"; id: string; masked: string }
  | { kind: "phone-entry" }
  | { kind: "phone-verify"; id: string; masked: string }
  | { kind: "totp-setup"; secret: string; uri: string };

const PROVIDERS: readonly SocialProvider[] = ["google", "apple", "microsoft"];
const OAUTH_STRATEGY: Record<SocialProvider, "oauth_google" | "oauth_apple" | "oauth_microsoft"> = {
  google: "oauth_google",
  apple: "oauth_apple",
  microsoft: "oauth_microsoft",
};

export function SecurityCenter({ accessV2 = false, setupPassword = false, privileged = false, guardian = false, needsPairing = false }: { accessV2?: boolean; setupPassword?: boolean; privileged?: boolean; guardian?:boolean; needsPairing?:boolean } = {}) {
  const t = useTranslations("auth.security");
  const states = useTranslations("common.states");
  const { user, isLoaded } = useUser();
  const [flow, setFlow] = React.useState<AddFlow>({ kind: "none" });
  const [draft, setDraft] = React.useState("");
  const [code, setCode] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  if (!isLoaded) return <p role="status" className="aivo-access-status">{states("loading")}</p>;
  if (!user) return null;

  const verifiedEmails = user.emailAddresses.filter((e) => e.verification?.status === "verified");
  const verifiedPhones = user.phoneNumbers.filter((p) => p.verification?.status === "verified");
  const connectedAccounts = user.externalAccounts.filter(
    (a) => a.verification?.status === "verified" || a.verification == null,
  );
  const methodCount = verifiedEmails.length + verifiedPhones.length + connectedAccounts.length;
  const lastMethodGuard = accessV2 ? verifiedEmails.length + connectedAccounts.length <= 1 : methodCount <= 1;
  const phoneOnly = verifiedEmails.length === 0 && connectedAccounts.length === 0 && verifiedPhones.length > 0;

  const run = async (fn: () => Promise<void>, doneNotice?: string) => {
    setError(null);
    setNotice(null);
    setPending(true);
    try {
      await fn();
      if (doneNotice) setNotice(doneNotice);
    } catch {
      setError(t("actionFailed"));
    } finally {
      setPending(false);
    }
  };

  const removeGuard = (extra = false): Pick<MethodAction, "disabled" | "disabledReason"> => ({
    disabled: lastMethodGuard || extra,
    disabledReason: lastMethodGuard ? t("lastMethodGuard") : undefined,
  });

  const startAddEmail = () => {
    setFlow({ kind: "email-entry" });
    setDraft("");
    setCode("");
    setError(null);
    setNotice(null);
  };
  const startAddPhone = () => {
    setFlow({ kind: "phone-entry" });
    setDraft("");
    setCode("");
    setError(null);
    setNotice(null);
  };

  const submitNewEmail = () =>
    run(async () => {
      const created = await user.createEmailAddress({ email: draft.trim() });
      await created.prepareVerification({ strategy: "email_code" });
      setFlow({ kind: "email-verify", id: created.id, masked: maskEmail(draft.trim()) });
      setCode("");
    });

  const submitNewPhone = () =>
    run(async () => {
      const created = await user.createPhoneNumber({ phoneNumber: draft.trim() });
      await created.prepareVerification();
      setFlow({ kind: "phone-verify", id: created.id, masked: maskPhone(draft.trim()) });
      setCode("");
    });

  const verifyAdded = (submitted: string) =>
    run(async () => {
      if (flow.kind === "email-verify") {
        const target = user.emailAddresses.find((e) => e.id === flow.id);
        if (!target) throw new Error("gone");
        await target.attemptVerification({ code: submitted });
      } else if (flow.kind === "phone-verify") {
        const target = user.phoneNumbers.find((p) => p.id === flow.id);
        if (!target) throw new Error("gone");
        await target.attemptVerification({ code: submitted });
      }
      setFlow({ kind: "none" });
    }, t("methodAdded"));

  const startTotp = () =>
    run(async () => {
      const totp = await user.createTOTP();
      setFlow({
        kind: "totp-setup",
        secret: totp.secret ?? "",
        uri: totp.uri ?? "",
      });
      setCode("");
    });

  const verifyTotp = (submitted: string) =>
    run(async () => {
      await user.verifyTOTP({ code: submitted });
      setFlow({ kind: "none" });
    }, t("totpEnabled"));

  const passkeySupported = typeof window !== "undefined" && "PublicKeyCredential" in window;

  const addPasskey = async () => {
    setError(null);
    setNotice(null);
    setPending(true);
    try {
      await user.createPasskey();
      setNotice(t("passkeyAdded"));
    } catch (err) {
      // Closing the browser's passkey sheet is a choice, not a failure.
      const code =
        (err as { errors?: Array<{ code?: string }> })?.errors?.[0]?.code ?? "";
      if (code !== "passkey_registration_cancelled" && code !== "passkey_operation_aborted") {
        setError(t("actionFailed"));
      }
    } finally {
      setPending(false);
    }
  };

  const connectProvider = (provider: SocialProvider) =>
    run(async () => {
      const account = await user.createExternalAccount({
        strategy: OAUTH_STRATEGY[provider],
        redirectUrl: "/account/security",
      });
      const url = account.verification?.externalVerificationRedirectURL;
      if (url) window.location.assign(url.toString());
    });

  return (
    <div className="mx-auto w-full max-w-2xl">
      <FocusHeading className="aivo-access-heading text-center font-heading text-3xl font-bold text-ink">{t("title")}</FocusHeading>
      <p className="aivo-access-lede mt-2 text-center text-base leading-relaxed text-muted">{t("subtitle")}</p>

      <div className="mt-5 space-y-3">
        {pending && <p role="status" className="aivo-access-status">{states("loading")}</p>}
        {notice && <Banner tone="success">{notice}</Banner>}
        {error && <Banner tone="error">{error}</Banner>}
        {phoneOnly && <Banner tone="warn">{t("lastMethodGuard")}</Banner>}
        {!user.twoFactorEnabled && <Banner tone="info">{t("mfaOffHint")}</Banner>}
      </div>

      <h2 className="mb-4 mt-8 border-t border-default pt-6 font-heading text-lg font-semibold text-ink">
        {t("methodsHeading")}
      </h2>
      <div className="space-y-3">
        {user.emailAddresses.map((email) => {
          const verified = email.verification?.status === "verified";
          const primary = email.id === user.primaryEmailAddressId;
          const actions: MethodAction[] = [];
          if (verified && !primary) {
            actions.push({
              key: "make-primary",
              label: t("makePrimary"),
              onPress: () =>
                void run(async () => {
                  await user.update({ primaryEmailAddressId: email.id });
                }, t("primaryUpdated")),
            });
          }
          if (!primary) {
            actions.push({
              key: "remove",
              label: t("remove"),
              tone: "danger",
              onPress: () =>
                void run(async () => {
                  await email.destroy();
                }, t("methodRemoved")),
              ...(verified ? removeGuard() : {}),
            });
          }
          return (
            <MethodRow
              key={email.id}
              icon={<Mail className="size-5" aria-hidden />}
              name={t("emailMethod")}
              value={maskEmail(email.emailAddress)}
              valueLabel={t("srEmail", { domain: emailDomainTail(email.emailAddress) })}
              badges={[
                ...(verified ? [{ tone: "verified" as const, label: t("verifiedBadge") }] : [{ tone: "warn" as const, label: t("unverifiedBadge") }]),
                ...(primary ? [{ tone: "primary" as const, label: t("primaryBadge") }] : []),
              ]}
              actions={actions}
            />
          );
        })}

        {!accessV2 && user.phoneNumbers.map((phone) => {
          const verified = phone.verification?.status === "verified";
          return (
            <MethodRow
              key={phone.id}
              icon={<Smartphone className="size-5" aria-hidden />}
              name={t("phoneMethod")}
              value={maskPhone(phone.phoneNumber)}
              valueLabel={t("srPhone", { digits: phoneTail(phone.phoneNumber) })}
              badges={verified ? [{ tone: "verified", label: t("verifiedBadge") }] : [{ tone: "warn", label: t("unverifiedBadge") }]}
              actions={[
                {
                  key: "remove",
                  label: t("remove"),
                  tone: "danger",
                  onPress: () =>
                    void run(async () => {
                      await phone.destroy();
                    }, t("methodRemoved")),
                  ...(verified ? removeGuard() : {}),
                },
              ]}
            />
          );
        })}

        {connectedAccounts.map((account) => (
          <MethodRow
            key={account.id}
            icon={<KeyRound className="size-5" aria-hidden />}
            name={t("providerMethod", { provider: account.provider })}
            value={t("connected")}
            badges={[{ tone: "verified", label: t("connectedBadge") }]}
            actions={[
              {
                key: "disconnect",
                label: t("disconnect"),
                tone: "danger",
                onPress: () =>
                  void run(async () => {
                    await account.destroy();
                  }, t("methodRemoved")),
                ...removeGuard(),
              },
            ]}
          />
        ))}

        {user.passkeys.map((pk) => (
          <MethodRow
            key={pk.id}
            icon={<Fingerprint className="size-5" aria-hidden />}
            name={t("passkeyMethod")}
            value={pk.name || t("passkeyUnnamed")}
            badges={[{ tone: "verified", label: t("passkeyBadge") }]}
            actions={[
              {
                key: "remove",
                label: t("remove"),
                tone: "danger",
                onPress: () =>
                  void run(async () => {
                    await pk.delete();
                  }, t("methodRemoved")),
              },
            ]}
          />
        ))}

        <MethodRow
          icon={<ShieldCheck className="size-5" aria-hidden />}
          name={t("mfaMethod")}
          value={user.twoFactorEnabled ? t("mfaOn") : t("mfaOff")}
          badges={user.twoFactorEnabled ? [{ tone: "verified", label: t("onBadge") }] : [{ tone: "warn", label: t("offBadge") }]}
          actions={
            user.totpEnabled
              ? [
                  {
                    key: "disable-totp",
                    disabled: accessV2 && privileged,
                    label: t("turnOff"),
                    tone: "danger",
                    onPress: () =>
                      void run(async () => {
                        await user.disableTOTP();
                      }, t("totpDisabled")),
                  },
                ]
              : [{ key: "enable-totp", label: t("turnOn"), onPress: () => void startTotp() }]
          }
        />
      </div>

      {flow.kind === "none" && (
        <div className="mt-6 grid gap-3">
          <Button className="aivo-access-secondary" type="button" variant="secondary" shape="rounded" onClick={startAddEmail}>
            {t("addEmail")}
          </Button>
          {!accessV2 && <Button className="aivo-access-secondary" type="button" variant="secondary" shape="rounded" onClick={startAddPhone}>
            {t("addPhone")}
          </Button>}
          {passkeySupported && (
            <Button className="aivo-access-secondary" type="button" variant="secondary" shape="rounded" loading={pending} onClick={() => void addPasskey()}>
              {t("addPasskey")}
            </Button>
          )}
        </div>
      )}

      {flow.kind === "email-entry" && (
        <form
          className="mt-6 min-w-0 rounded-input border border-default bg-surface p-3 sm:p-5"
          onSubmit={(e) => {
            e.preventDefault();
            void submitNewEmail();
          }}
        >
          <Label htmlFor="add-email">{t("addEmailLabel")}</Label>
          <Input
            id="add-email"
            name="email"
            type="email"
            dir="ltr"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            containerClassName="aivo-access-field"
            autoFocus
            required
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <div className="mt-4 flex flex-wrap gap-3">
            <Button type="submit" className="aivo-access-primary" shape="rounded" loading={pending}>
              {t("sendCode")}
            </Button>
            <Button type="button" variant="ghost" shape="rounded" onClick={() => setFlow({ kind: "none" })}>
              {t("cancel")}
            </Button>
          </div>
        </form>
      )}

      {flow.kind === "phone-entry" && (
        <form
          className="mt-6 min-w-0 rounded-input border border-default bg-surface p-3 sm:p-5"
          onSubmit={(e) => {
            e.preventDefault();
            void submitNewPhone();
          }}
        >
          <Label htmlFor="add-phone">{t("addPhoneLabel")}</Label>
          <Input
            id="add-phone"
            name="tel"
            type="tel"
            dir="ltr"
            autoComplete="tel"
            containerClassName="aivo-access-field"
            autoFocus
            required
            placeholder="+15551234567"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <div className="mt-4 flex flex-wrap gap-3">
            <Button type="submit" className="aivo-access-primary" shape="rounded" loading={pending}>
              {t("sendCode")}
            </Button>
            <Button type="button" variant="ghost" shape="rounded" onClick={() => setFlow({ kind: "none" })}>
              {t("cancel")}
            </Button>
          </div>
        </form>
      )}

      {(flow.kind === "email-verify" || flow.kind === "phone-verify") && (
        <div className="mt-6 min-w-0 rounded-input border border-default bg-surface p-3 sm:p-5">
          <p role="status" className="mb-4 break-words text-sm font-bold text-ink">{t("verifySent", { identifier: flow.masked })}</p>
          <OtpInput
            value={code}
            onChange={setCode}
            onComplete={(full) => void verifyAdded(full)}
            disabled={pending}
            label={t("codeLabel")}
          />
          <div className="mt-4 flex flex-wrap gap-3">
            <Button type="button" className="aivo-access-primary" shape="rounded" loading={pending} disabled={code.length < 6} onClick={() => void verifyAdded(code)}>
              {t("verify")}
            </Button>
            <Button type="button" variant="ghost" shape="rounded" onClick={() => setFlow({ kind: "none" })}>
              {t("cancel")}
            </Button>
          </div>
        </div>
      )}

      {flow.kind === "totp-setup" && (
        <div className="mt-6 min-w-0 rounded-input border border-default bg-surface p-3 sm:p-5">
          <p className="text-sm font-bold text-ink">{t("totpSetup")}</p>
          <p dir="ltr" className="mt-2 select-all break-all rounded-input bg-card px-3 py-2 font-mono text-sm text-ink">{flow.secret}</p>
          <div className="mt-4">
            <OtpInput
              value={code}
              onChange={setCode}
              onComplete={(full) => void verifyTotp(full)}
              disabled={pending}
              label={t("codeLabel")}
            />
          </div>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button type="button" className="aivo-access-primary" shape="rounded" loading={pending} disabled={code.length < 6} onClick={() => void verifyTotp(code)}>
              {t("verify")}
            </Button>
            <Button type="button" variant="ghost" shape="rounded" onClick={() => setFlow({ kind: "none" })}>
              {t("cancel")}
            </Button>
          </div>
        </div>
      )}

      {accessV2 && <AccessSecurity setupPassword={setupPassword} guardian={guardian} needsPairing={needsPairing} />}

      <h2 className="mb-4 mt-8 border-t border-default pt-6 font-heading text-lg font-semibold text-ink">
        {t("connectHeading")}
      </h2>
      <div className="space-y-3">
        {PROVIDERS.filter((p) => !connectedAccounts.some((a) => a.provider === p)).map((provider) => (
          <ProviderButton key={provider} provider={provider} loading={pending} onPress={() => void connectProvider(provider)}>
            {t("connectProvider", { provider })}
          </ProviderButton>
        ))}
      </div>

      <p className="mt-7 rounded-input bg-surface px-4 py-3 text-sm leading-snug text-muted">
        {t("learnerNote")}
      </p>
    </div>
  );
}
