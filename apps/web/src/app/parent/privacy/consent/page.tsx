"use client";

import { ParentPageSurface } from "@/components/parent/ParentPageSurface";
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ChevronLeft, ShieldCheck } from "lucide-react";
import * as api from "@/lib/api";
import { learnerGradeText } from "@/lib/family/learner-placement-text";
import { useParentLearners } from "@/components/parent/ParentLearnerContext";
import { useToast } from "@/components/primitives/Toast";
import { AiProcessingConsentControl } from "@/components/parent/privacy/AiProcessingConsentControl";
import { WholeLearnerConsentSection } from "@/components/parent/privacy/WholeLearnerConsentSection";
import { SpeechCaptureConsentSection } from "./SpeechCaptureConsentSection";

export default function PrivacyConsentPage() {
  const t = useTranslations("parent.privacy");
  const tc = useTranslations("common");
  const tMeta = useTranslations("mobile.components.learnerMeta");
  const { toast } = useToast();
  const { learners, activeLearner } = useParentLearners();
  const [busy, setBusy] = React.useState<string | null>(null);
  // Bumped after a base grant/revoke so the AI-processing control re-reads the ledger.
  const [consentEpoch, setConsentEpoch] = React.useState(0);
  const list = learners.length > 0 ? learners : activeLearner ? [activeLearner] : [];

  const onRevoke = async (learnerId: string) => {
    if (busy) return;
    setBusy(learnerId);
    const r = await api.revokeConsent(learnerId);
    setBusy(null);
    if (r.status === "success") { toast(t("consentSaved"), { tone: "success" }); setConsentEpoch((n) => n + 1); }
    else toast(tc("states.errorTitle"), { tone: "error" });
  };
  const onGrant = async (learnerId: string) => {
    if (busy) return;
    setBusy(learnerId);
    // guardianId intentionally omitted — the server records the signed-in
    // parent as the consenting guardian (passing learnerId here credited the
    // learner as their own guardian).
    // Honest method: this is the signed-in guardian's on-screen attestation,
    // recorded as exactly that with its surface as evidence (M06).
    const r = await api.grantConsent(learnerId, undefined, "in_app_attestation", {
      evidenceRef: "web/parent/privacy/consent#grant",
    });
    setBusy(null);
    if (r.status === "success") { toast(t("consentSaved"), { tone: "success" }); setConsentEpoch((n) => n + 1); }
    else toast(tc("states.errorTitle"), { tone: "error" });
  };

  return (
    <ParentPageSurface><div>
      <Link href="/parent/privacy" className="inline-flex items-center gap-1.5 text-sm font-bold text-action hover:underline">
        <ChevronLeft className="size-4" aria-hidden /> {t("title")}
      </Link>
      <div className="mt-3 flex items-center gap-3">
        <span className="grid size-11 place-items-center rounded-lg bg-action/10 text-action"><ShieldCheck className="size-5" aria-hidden /></span>
        <h1 className="font-heading text-2xl font-bold text-ink">{t("cards.consentTitle")}</h1>
      </div>
      <p className="mt-2 max-w-[880px] text-sm leading-relaxed text-muted">{t("cards.consentBody")}</p>

      <ul className="mt-5 flex max-w-[880px] flex-col gap-3">
        {list.map((l) => {
          const name = `${l.firstName}${l.lastName ? ` ${l.lastName}` : ""}`;
          return (
            <li key={l.id} className="rounded-lg border border-default bg-card p-4">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex-1">
                  <div className="text-sm font-bold text-ink">{name}</div>
                  {/* The band is worded through the grade vocabulary, never printed as "3-5". */}
                  <div className="text-xs text-muted">{learnerGradeText(tMeta, l) ?? ""}</div>
                </div>
                <button type="button" disabled={busy === l.id} onClick={() => void onRevoke(l.id)} className="rounded-md border border-default bg-surface px-3 py-1.5 text-sm font-bold text-ink enabled:hover:bg-card disabled:opacity-50">{t("revoke")}</button>
                <button type="button" disabled={busy === l.id} onClick={() => void onGrant(l.id)} className="rounded-md bg-action px-3 py-1.5 text-sm font-extrabold text-white enabled:hover:bg-action-hover disabled:opacity-50">{t("grant")}</button>
              </div>
              <AiProcessingConsentControl
                key={`${l.id}:${consentEpoch}`}
                learnerId={l.id}
                learnerName={name}
                onError={() => toast(tc("states.errorTitle"), { tone: "error" })}
              />
              <SpeechCaptureConsentSection
                key={`speech:${l.id}:${consentEpoch}`}
                learnerId={l.id}
                learnerName={name}
                onError={() => toast(tc("states.errorTitle"), { tone: "error" })}
              />
              <WholeLearnerConsentSection learnerId={l.id} learnerName={name} />
            </li>
          );
        })}
        {list.length === 0 && (
          <li className="rounded-lg border border-subtle bg-card p-4 text-sm text-muted">{t("noLearners")}</li>
        )}
      </ul>
    </div></ParentPageSurface>
  );
}
