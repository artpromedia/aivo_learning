"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { inviteParent } from "@/lib/api";

export function ParentPlacementConsent({ learnerId, canInvite }: { learnerId: string; canInvite: boolean }) {
  const t = useTranslations("difficultyReview");
  const ti = useTranslations("mobile.pages.learnerDetail");
  const emailId = useId();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ message: string; failed: boolean } | null>(null);
  const inFlight = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || !canInvite) return;
    const recipient = email.trim();
    setNotice(null);
    inFlight.current = true;
    setBusy(true);
    try {
      const response = await inviteParent({ learnerId, parentEmail: recipient });
      if (response.status !== "success" || !response.data?.sent) {
        setNotice({ message: ti("inviteFailed"), failed: true });
        return;
      }
      setNotice({
        message: response.data.emailDelivery === "sent" ? ti("inviteSent", { email: recipient }) : t("inviteDeliveryUnconfirmed"),
        failed: false,
      });
      setEmail("");
      setOpen(false);
    } catch {
      setNotice({ message: ti("inviteFailed"), failed: true });
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 space-y-2" data-testid="placement-parent-consent" data-learner-id={learnerId}>
      <p className="text-sm font-extrabold text-ink">{t("parentConsentNeeded")}</p>
      <p className="text-sm text-muted-strong">{t("parentConsentPlacement")}</p>
      {notice ? <p role={notice.failed ? "alert" : "status"}>{notice.message}</p> : null}
      {canInvite ? open ? (
        <form onSubmit={submit} className="space-y-2">
          <label className="block text-sm font-semibold" htmlFor={emailId}>{ti("parentEmailLabel")}</label>
          <input id={emailId} type="email" autoComplete="email" required value={email} disabled={busy}
            onChange={(event) => setEmail(event.target.value)} className="block w-full rounded-md border border-default px-3 py-2" />
          <button type="submit" disabled={busy} className="rounded-md bg-action px-4 py-2 font-semibold text-action-fg disabled:opacity-60">
            {busy ? ti("sending") : ti("sendInvitation")}
          </button>
          <button type="button" disabled={busy} onClick={() => { setOpen(false); setNotice(null); }} className="ml-3 underline">
            {ti("cancel")}
          </button>
        </form>
      ) : (
        <button type="button" className="rounded-md bg-action px-4 py-2 font-semibold text-action-fg"
          onClick={() => { setOpen(true); setNotice(null); }}>
          {ti("inviteParent")}
        </button>
      ) : null}
    </div>
  );
}
