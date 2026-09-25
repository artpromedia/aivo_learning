"use client";

/**
 * CommunicationProfileCard — the measured Speech & language section (D01 16 /
 * 1b). Speech is NEVER academic: this card has no grade, score or level field
 * by type (`CommunicationProfile` carries none), and it renders a
 * `gradeEquivalent` only when the measure itself declares one.
 *
 * With no governed communication measure in production today, the family view
 * serves `communicationProfile: null`, so this card renders the typed PENDING
 * body chosen by the area's coverage state — never simulated data. The measured
 * body (dimensions, access mode, evidence) renders only from a real profile.
 *
 * Accessibility (24): facts are a `dl`; the access-mode row is visible text on
 * a tinted pill (never colour alone); the resume control is a real button.
 */
import { useTranslations, useFormatter } from "next-intl";
import { MicOff } from "lucide-react";
import type { CommunicationProfile, CoverageState } from "@aivo/aivo-intelligence-contracts";

/** Coverage state → the pending body it justifies. A counted/unknown state
 *  with no profile (a version skew) falls back to the neutral not-started
 *  body — never a fabricated measured body. */
const PENDING_BODY: Record<string, "not_started" | "assessing" | "inaccessible" | "unsupported" | "deferred"> = {
  not_started: "not_started",
  assessing: "assessing",
  insufficient: "assessing",
  inaccessible: "inaccessible",
  unsupported: "unsupported",
  deferred: "deferred",
  sufficient: "not_started",
  provisional: "not_started",
};

function Header() {
  const t = useTranslations("parent.learningProfile.speech");
  return (
    <div className="flex items-center gap-2">
      <span className="size-2.5 shrink-0 rounded-full bg-tutor-echo" aria-hidden />
      <div>
        <div className="text-[14px] font-extrabold text-ink">{t("title")}</div>
        <div className="text-[11.5px] text-muted-faint">{t("badge")}</div>
      </div>
    </div>
  );
}

export function CommunicationProfileCard({
  profile,
  coverage,
  learnerName,
}: {
  profile: CommunicationProfile | null;
  /** The Speech area's served coverage state; null when not reported. */
  coverage: CoverageState | null;
  learnerName: string;
}) {
  const t = useTranslations("parent.learningProfile.speech");
  const format = useFormatter();

  if (!profile) {
    const key = PENDING_BODY[coverage ?? "not_started"] ?? "not_started";
    return (
      <div data-area="speech" data-speech-state={key} className="rounded-[16px] border border-default bg-card p-4 shadow-card">
        <Header />
        <div className="mt-3 rounded-[12px] border border-dashed border-subtle bg-surface p-3.5">
          <div className="flex items-center gap-2 text-[13px] font-extrabold text-ink">
            <MicOff className="size-4 text-muted-strong" aria-hidden />
            {t(`pending.${key}.title`)}
          </div>
          <p className="mt-1 text-[12px] leading-relaxed text-muted">
            {t(`pending.${key}.body`, { name: learnerName })}
          </p>
          {key === "deferred" && (
            <p className="mt-2 text-[12px] leading-relaxed text-muted">
              <span className="font-extrabold text-ink-2">{t("nextLabel")} </span>
              {t("deferredNext")}
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div data-area="speech" data-speech-state="measured" className="rounded-[16px] border border-default bg-card p-4 shadow-card">
      <Header />
      <dl className="mt-2.5 flex flex-col gap-1.5">
        {profile.dimensions.map((d) => (
          <div key={d.key} className="flex items-baseline justify-between gap-3">
            <dt className="text-[12px] font-bold text-muted">{t(`dimensions.${d.key}`)}</dt>
            <dd className="text-right text-[13px] font-extrabold text-ink">
              {d.level}
              <span className="ml-1 text-[10.5px] font-bold text-muted-faint">
                {d.independent ? t("dimIndependent") : t("dimSupported")}
              </span>
            </dd>
          </div>
        ))}
      </dl>
      <div className="mt-2.5 flex items-center justify-between gap-3 rounded-[10px] bg-pink-50 px-3 py-2 text-pink-700">
        <span className="text-[12px] font-bold">{t("accessMode")}</span>
        <span className="text-[13px] font-extrabold">{profile.accessMode}</span>
      </div>
      {profile.gradeEquivalent && (
        <p className="mt-2 text-[12px] text-ink-2">{profile.gradeEquivalent.value}</p>
      )}
      <p className="mt-2.5 text-[11.5px] text-muted">
        {t("evidenceLine", {
          count: profile.evidence.taskCount,
          sources: profile.evidence.sources.map((s) => t(`sourceLabels.${s}`)).join(", "),
        })}
        {" · "}
        {format.dateTime(new Date(profile.evidence.assessedAt), { dateStyle: "medium" })}
      </p>
      <p className="mt-2 text-[11.5px] leading-relaxed text-muted-faint">{t("note", { name: learnerName })}</p>
    </div>
  );
}
