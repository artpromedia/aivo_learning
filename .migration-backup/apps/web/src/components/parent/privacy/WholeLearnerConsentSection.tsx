"use client";

/**
 * Parent → Privacy → consent: per-topic choices for sensitive health & SEL
 * topics (docs/redesign/whole-learner-district-policy.md §4, §7.2).
 * The server says which topics the learner's school offers, the consent mode
 * its reviewed policy requires and the current decision; this control only
 * records the parent's choice against the policy version it was shown.
 * Until the routes ship (WHOLE_LEARNER_POLICY_API_SHIPPED) or whenever the
 * API answers not-live, the section renders nothing: the topics stay off.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  WHOLE_LEARNER_POLICY_API_SHIPPED,
  getWholeLearnerConsents,
  isWholeLearnerPolicyNotLive,
  setWholeLearnerConsent,
  type WholeLearnerTopicConsent,
} from "@/lib/api/whole-learner-policy";

type Load = { kind: "loading" } | { kind: "notLive" } | { kind: "error" } | { kind: "ready"; topics: WholeLearnerTopicConsent[] };

const CONSENT_STATE_KEYS: Record<string, string> = {
  granted: "state.granted",
  not_granted: "state.not_granted",
  included_unless_opted_out: "state.included_unless_opted_out",
  opted_out: "state.opted_out",
  rights_transferred: "state.rights_transferred",
};

export function WholeLearnerConsentSection(props: { learnerId: string; learnerName: string }) {
  return WHOLE_LEARNER_POLICY_API_SHIPPED ? <WholeLearnerConsentControls {...props} /> : null;
}

function WholeLearnerConsentControls({ learnerId, learnerName }: { learnerId: string; learnerName: string }) {
  const t = useTranslations("parent.privacy.wholeLearner");
  const [state, setState] = React.useState<Load>({ kind: "loading" });
  const [busy, setBusy] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    const r = await getWholeLearnerConsents(learnerId);
    if (isWholeLearnerPolicyNotLive(r)) setState({ kind: "notLive" });
    else if (r.status === "success") setState({ kind: "ready", topics: r.data ?? [] });
    else setState({ kind: "error" });
  }, [learnerId]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const decide = async (c: WholeLearnerTopicConsent, granted: boolean) => {
    if (busy || !c.policyVersion) return;
    setBusy(c.topic);
    setNotice(null);
    const r = await setWholeLearnerConsent(learnerId, c.topic, granted, c.policyVersion);
    setBusy(null);
    setNotice(r.status === "success" ? t("saved") : t("saveFailed"));
    if (r.status === "success") void load();
  };

  const offered = state.kind === "ready" ? state.topics.filter((c) => c.offered) : [];
  const notOffered = state.kind === "ready" ? state.topics.filter((c) => !c.offered) : [];

  if (state.kind === "notLive") return null;
  return (
    <section className="mt-3 rounded-lg border border-subtle bg-surface p-3" aria-labelledby={`wl-${learnerId}`} data-testid={`wl-consent-${learnerId}`}>
      <h3 id={`wl-${learnerId}`} className="text-sm font-bold text-ink">
        {t("title")}
      </h3>
      <p className="mt-0.5 text-xs leading-relaxed text-muted">{t("intro", { name: learnerName })}</p>
      {state.kind === "loading" ? <p className="mt-2 text-xs text-muted">{t("loading")}</p> : null}
      {state.kind === "error" ? (
        <p className="mt-2 text-xs text-ink-2">
          {t("error")}{" "}
          <button type="button" onClick={() => void load()} className="min-h-[44px] font-bold text-action hover:underline">
            {t("retry")}
          </button>
        </p>
      ) : null}
      {state.kind === "ready" && offered.length === 0 ? <p className="mt-2 text-xs text-ink-2">{t("noneOffered", { name: learnerName })}</p> : null}
      {offered.length > 0 ? (
        <ul className="mt-2 divide-y divide-subtle">
          {offered.map((c) => {
            const optIn = c.consentMode === "parent_opt_in_written" || c.consentMode === "parent_opt_in_separate";
            const on = c.state === "granted" || c.state === "included_unless_opted_out";
            const stateKey = (c.state && CONSENT_STATE_KEYS[c.state]) || "state.unknown";
            return (
              <li key={c.topic} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-ink">{t(`topic.${c.topic}`)}</p>
                  <p className="text-xs text-muted">{t(stateKey, { name: learnerName })}</p>
                  {c.materialsHref ? (
                    <Link href={c.materialsHref} className="text-xs font-bold text-action hover:underline">
                      {t("materials", { name: learnerName })}
                    </Link>
                  ) : null}
                </div>
                {c.state === "rights_transferred" || !c.policyVersion ? null : (
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => void decide(c, !on)}
                    className="min-h-[44px] rounded-sm border border-default bg-card px-3 text-sm font-bold text-ink hover:bg-surface-hover disabled:opacity-50"
                  >
                    {on ? (optIn ? t("withdraw") : t("optOut")) : optIn ? t("allow") : t("optBackIn")}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}
      {notOffered.length > 0 ? (
        <p className="mt-2 text-xs text-muted">
          {t("notOffered", { name: learnerName, topics: notOffered.map((c) => t(`topic.${c.topic}`)).join(", ") })}
        </p>
      ) : null}
      {notice ? (
        <p role="status" aria-live="polite" className="mt-1 text-xs font-bold text-ink">
          {notice}
        </p>
      ) : null}
    </section>
  );
}
