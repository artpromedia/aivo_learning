"use client";

import * as React from "react";
import { useAuth, useReverification, useUser } from "@clerk/nextjs";
import { useTranslations } from "next-intl";
import { Button } from "@/components/primitives/Button";
import { Input, Label } from "@/components/primitives/Input";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { signOutAction } from "@/lib/auth/actions";
import { FocusHeading } from "./FocusHeading";
import { ExchangeRunner } from "./ExchangeRunner";
import { Banner } from "./Banner";
import { CountrySelect } from "./CountrySelect";
import { countryByCode } from "./countries";
import { OtpInput } from "./OtpInput";

type ContactState = { phone: { ending: string } | null; available: boolean };
type ContactResult = {
  phone?: { ending: string } | null;
  challengeId?: string;
  ending?: string;
  clerk_error?: unknown;
};
type Device = {
  id: string;
  latestActivity: { browserName?: string; deviceType?: string };
  lastActiveAt: Date;
  revoke: () => Promise<unknown>;
};

export function AccessSecurity({
  setupPassword = false,
  guardian = false,
  needsPairing = false,
}: {
  setupPassword?: boolean;
  guardian?: boolean;
  needsPairing?: boolean;
}) {
  const t = useTranslations("auth");
  const states = useTranslations("common.states");
  const { user, isLoaded } = useUser();
  const { sessionId } = useAuth();
  const [current, setCurrent] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [country, setCountry] = React.useState("US");
  const [number, setNumber] = React.useState("");
  const [code, setCode] = React.useState("");
  const [challenge, setChallenge] = React.useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = React.useState<string | null>(null);
  const [contact, setContact] = React.useState<ContactState | null>(null);
  const [devices, setDevices] = React.useState<Device[] | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const [notice, setNotice] = React.useState("");
  const [pairingPending, setPairingPending] = React.useState(needsPairing);
  const [reconcilePassword, setReconcilePassword] = React.useState(false);
  const [refresh, setRefresh] = React.useState(0);
  React.useEffect(() => {
    let live = true;
    setDevices(null);
    setContact(null);
    if (!user || setupPassword) return;
    user
      .getSessions()
      .then((rows) => {
        if (live) setDevices(rows.filter((d) => d.status === "active"));
      })
      .catch(() => {
        if (live) setError(t("access.service"));
      });
    fetch("/api/account/recovery-contact", { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw Error("contact");
        const data = await r.json();
        if (live) setContact(data);
      })
      .catch(() => {
        if (live) setError(t("access.service"));
      });
    return () => {
      live = false;
    };
  }, [user, refresh, t, setupPassword]);

  const updateContact = useReverification(
    async (op: "start" | "confirm" | "remove"): Promise<ContactResult> => {
      const url = "/api/account/recovery-contact/phone" + (op === "confirm" ? "/confirm" : "");
      const response = await fetch(url, {
        method: op === "remove" ? "DELETE" : "POST",
        headers: { "content-type": "application/json" },
        ...(op !== "remove"
          ? {
              body: JSON.stringify(
                op === "confirm"
                  ? { challengeId: challenge, code }
                  : { phoneNumber: number.replace(/[()\s-]/g, "") },
              ),
            }
          : {}),
      });
      const data = await response.json();
      if (!response.ok && !data.clerk_error) throw Error("contact");
      return data;
    },
  );
  const savePassword = useReverification(async () => {
    if (!user) throw Error("session");
    return (
      await user.updatePassword({
        newPassword: password,
        ...(user.passwordEnabled ? { currentPassword: current } : {}),
        signOutOfOtherSessions: true,
      })
    ).id;
  });
  const endDevice = useReverification(async (device: Device) => {
    await device.revoke();
    return true;
  });
  const perform = async (fn: () => Promise<void>, failureMessage = t("access.service")) => {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await fn();
    } catch {
      setError(failureMessage);
    } finally {
      setBusy(false);
    }
  };
  if (!user) return isLoaded ? null : <p role="status" className="aivo-access-status">{states("loading")}</p>;
  if (reconcilePassword) return <ExchangeRunner />;
  return (
    <section className={setupPassword ? "space-y-4" : "mt-8 space-y-8 border-t border-default pt-6"}>
      <form
        className="space-y-4"
        aria-labelledby="password-heading"
        onSubmit={(e) => {
          e.preventDefault();
          void perform(async () => {
            if (!(await savePassword())) {
              setError(t("reset.error"));
              return;
            }
            setCurrent("");
            setPassword("");
            if (setupPassword) {
              setReconcilePassword(true);
              return;
            }
            setNotice(t("reset.successTitle"));
            setRefresh((v) => v + 1);
          }, t("reset.error"));
        }}
      >
        {setupPassword ? (
          <FocusHeading id="password-heading" className="aivo-access-heading text-center font-heading text-3xl font-bold">{t("access.reset")}</FocusHeading>
        ) : (
          <h2 id="password-heading" className="font-heading text-xl font-bold">{t("access.reset")}</h2>
        )}
        {setupPassword && <p className="aivo-access-lede">{t("access.migrated")}</p>}
        {setupPassword && user.passwordEnabled && (
          <Button type="button" variant="secondary" onClick={() => setReconcilePassword(true)}>
            {t("exchange.retry")}
          </Button>
        )}
        {user.passwordEnabled && (
          <div>
            <Label htmlFor="current-secret">{t("password.passwordLabel")}</Label>
            <PasswordInput
              showLabel={t("access.showPassword")}
              hideLabel={t("access.hidePassword")}
              id="current-secret"
              name="current-password"
              containerClassName="aivo-access-field"
              required
              autoComplete="current-password"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
            />
          </div>
        )}
        <div>
          <Label htmlFor="updated-secret">{t("access.newPassword")}</Label>
          <PasswordInput
            showLabel={t("access.showPassword")}
            hideLabel={t("access.hidePassword")}
            id="updated-secret"
            name="new-password"
            containerClassName="aivo-access-field"
            required
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <Button type="submit" className="aivo-access-primary" fullWidth disabled={busy}>
          {t("access.savePassword")}
        </Button>
      </form>
      {!setupPassword && (
        <>
          <section className="space-y-3 border-t border-default pt-6" aria-labelledby="recovery-heading">
            <h2 id="recovery-heading" className="font-heading text-xl font-bold">{t("access.recoveryPhone")}</h2>
            {!contact && !error && <p className="text-muted" role="status">{states("loading")}</p>}
            <p id="recovery-hint" className="text-muted">{t("access.recoveryHint")}</p>
            {contact?.phone && <p dir="ltr">•••• {contact.phone.ending}</p>}
            {contact?.available && (
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  void perform(async () => {
                    const result = await updateContact(challenge ? "confirm" : "start");
                    if (challenge && result?.phone?.ending) {
                      setContact({ ...contact, phone: result.phone });
                      setChallenge(null);
                      setNumber("");
                      setCode("");
                      setNotice(t("access.phoneVerified"));
                    } else if (!challenge && result?.challengeId) {
                      setChallenge(result.challengeId);
                    } else {
                      setError(t("access.service"));
                    }
                  });
                }}
              >
                {challenge ? (
                  <OtpInput id="recovery-code" label={t("security.codeLabel")} value={code} onChange={setCode} />
                ) : (
                  <div>
                    <CountrySelect
                      value={country}
                      locale={
                        typeof document === "undefined" ? "en" : document.documentElement.lang || "en"
                      }
                      onChange={(selected) => {
                        const prefix = "+" + countryByCode(country).dial;
                        const entered = number.startsWith(prefix) ? number.slice(prefix.length) : number;
                        setCountry(selected);
                        setNumber(
                          entered.startsWith("+")
                            ? entered
                            : "+" + countryByCode(selected).dial + entered,
                        );
                      }}
                      listLabel={t("phone.countryList")}
                      searchLabel={t("phone.searchCountries")}
                    />
                    <Label htmlFor="recovery-phone">{t("access.phoneNumber")}</Label>
                    <Input
                      id="recovery-phone"
                      name="tel"
                      aria-describedby="recovery-hint"
                      containerClassName="aivo-access-field"
                      required
                      type="tel"
                      dir="ltr"
                      autoComplete="tel"
                      value={number}
                      onChange={(e) => setNumber(e.target.value)}
                    />
                  </div>
                )}
                <Button type="submit" className="aivo-access-primary" fullWidth disabled={busy || (challenge !== null && code.length !== 6)}>
                  {t(challenge ? "access.verify" : "access.sendVerification")}
                </Button>
              </form>
            )}
            {contact?.phone && (
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  if (confirmRemove !== "phone") {
                    setConfirmRemove("phone");
                    return;
                  }
                  void perform(async () => {
                    const removed = await updateContact("remove");
                    if (!removed || removed.phone !== null) throw Error("not-removed");
                    setChallenge(null);
                    setCode("");
                    setNumber("");
                    setConfirmRemove(null);
                    setContact({ ...contact, phone: null });
                    setNotice(t("access.phoneRemoved"));
                  });
                }}
              >
                {t(confirmRemove === "phone" ? "access.confirmRemoval" : "access.removePhone")}
              </Button>
            )}
            {contact?.phone && confirmRemove === "phone" && (
              <Button type="button" variant="ghost" disabled={busy} onClick={() => setConfirmRemove(null)}>
                {t("security.cancel")}
              </Button>
            )}
          </section>
          <section className="space-y-3 border-t border-default pt-6" aria-labelledby="sessions-heading">
            <h2 id="sessions-heading" className="font-heading text-xl font-bold">{t("access.sessions")}</h2>
            {!devices && !error && <p className="text-muted" role="status">{states("loading")}</p>}
            {devices?.map((device) => (
              <div
                key={device.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-input border border-default p-3"
              >
                <span className="min-w-0 break-words">
                  {device.id === sessionId
                    ? t("access.thisDevice")
                    : device.latestActivity.browserName ||
                      device.latestActivity.deviceType ||
                      t("access.otherDevice")}
                  {device.lastActiveAt && (
                    <time
                      className="block text-sm text-muted"
                      dateTime={device.lastActiveAt.toISOString()}
                    >
                      {device.lastActiveAt.toLocaleString(document.documentElement.lang || undefined, {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </time>
                  )}
                </span>
                {device.id === sessionId ? (
                  confirmRemove === device.id ? (
                    <form action={signOutAction} className="flex flex-wrap gap-2">
                      <p className="w-full">{t("access.deviceSignoutHint")}</p>
                      <Button variant="secondary" type="submit">
                        {t("exchange.signOut")}
                      </Button>
                      <Button type="button" variant="ghost" onClick={() => setConfirmRemove(null)}>
                        {t("access.stay")}
                      </Button>
                    </form>
                  ) : (
                    <Button type="button" variant="ghost" onClick={() => setConfirmRemove(device.id)}>
                      {t("exchange.signOut")}
                    </Button>
                  )
                ) : (
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => {
                      if (confirmRemove !== device.id) {
                        setConfirmRemove(device.id);
                        return;
                      }
                      void perform(async () => {
                        if (!(await endDevice(device))) return;
                        setConfirmRemove(null);
                        setRefresh((v) => v + 1);
                        setNotice(t("access.sessionRemoved"));
                      });
                    }}
                  >
                    {t(confirmRemove === device.id ? "access.confirmRemoval" : "access.signOutDevice")}
                  </Button>
                )}
                {device.id !== sessionId && confirmRemove === device.id && (
                  <Button type="button" variant="ghost" disabled={busy} onClick={() => setConfirmRemove(null)}>
                    {t("security.cancel")}
                  </Button>
                )}
              </div>
            ))}
          </section>
          {guardian && pairingPending && (
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() =>
                void perform(async () => {
                  const response = await fetch("/api/auth/learner-profiles", { method: "PATCH" });
                  if (!response.ok) throw Error("pairing");
                  setPairingPending(false);
                  setNotice(t("security.methodAdded"));
                })
              }
            >
              {t("access.pairProfiles")}
            </Button>
          )}
          {guardian && (
            <section className="space-y-3">
              <h2 className="font-heading text-xl font-bold">{t("access.removeProfiles")}</h2>
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  if (confirmRemove !== "profiles") {
                    setConfirmRemove("profiles");
                    return;
                  }
                  void perform(async () => {
                    const result = await fetch("/api/auth/learner-profiles", { method: "DELETE" });
                    if (!result.ok) throw Error("profiles");
                    setPairingPending(false);
                    setConfirmRemove(null);
                    setNotice(t("access.removedProfiles"));
                  });
                }}
              >
                {t(confirmRemove === "profiles" ? "access.confirmRemoval" : "access.removeProfiles")}
              </Button>
              {confirmRemove === "profiles" && (
                <Button variant="ghost" onClick={() => setConfirmRemove(null)}>
                  {t("security.cancel")}
                </Button>
              )}
            </section>
          )}
        </>
      )}
      {busy && <p role="status" className="aivo-access-status">{states("loading")}</p>}
      {notice && <Banner tone="success">{notice}</Banner>}
      {error && (
        <>
          <Banner tone="error">{error}</Banner>
          <Button
            variant="secondary"
            onClick={() => {
              setError("");
              setRefresh((v) => v + 1);
            }}
          >
            {t("exchange.retry")}
          </Button>
        </>
      )}
    </section>
  );
}
