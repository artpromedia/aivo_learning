import { redirect } from "next/navigation";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowRight } from "lucide-react";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { getCurrentUser } from "@/lib/auth/session";
import { HearMeButton } from "@/components/learner/HearMeButton";
import { LearnerHomeV2 } from "@/components/learner/LearnerHomeV2";

export default async function LearnerHomePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  // Role Home Framework W3 (design_handoff_home_experience board 1c): the
  // real-lesson-state learner home ships behind the wave flag; rollback =
  // flag off, which renders the legacy static composition below unchanged.
  if (resolveEnterpriseFlags().homeFrameworkW3) {
    return <LearnerHomeV2 userId={user.id} name={user.name} />;
  }
  const t = await getTranslations("learner.home");
  // Quiz strings live under learner.quizzes.* (pending catalog keys — the
  // messages/*.json catalogs are owned by the translation pipeline).
  const tq = await getTranslations("learner.quizzes");
  const name = user.name;

  const quick = [
    { emoji: "📚", title: t("tutors"), sub: t("tutorsBody"), href: "/learner/stages" },
    { emoji: "✏️", title: t("surfacesTitle"), sub: t("surfacesBody"), href: "/learner/surfaces" },
    { emoji: "📝", title: tq("homeTitle"), sub: tq("homeBody"), href: "/learner/quizzes" },
    { emoji: "🧩", title: t("supportTitle"), sub: t("supportBody"), href: "/learner/special-needs" },
    { emoji: "🏆", title: t("rewards"), sub: t("rewardsBody"), href: "/learner/rewards" },
    { emoji: "🫧", title: t("calmSpace"), sub: t("calmBody"), href: "/learner/calm" },
  ];

  return (
    <>
      <div className="mx-auto grid max-w-[1200px] items-start gap-6 px-6 pb-4 pt-2 sm:px-8 lg:grid-cols-[1.5fr_1fr]">
        <div>
          <div className="flex items-center justify-between gap-4">
            <div>
              <h1 className="font-heading text-[40px] font-bold text-ink">{t("greeting", { name })}</h1>
              <p className="mb-3 mt-1.5 text-base text-muted">{t("cloudIntro")}</p>
              <HearMeButton label={t("hearMe")} said={t("cloudIntro")} />
            </div>
            <img src="/assets/cloud-coach.png" alt="" className="h-[140px] w-auto shrink-0 animate-floaty" aria-hidden />
          </div>

          <div className="relative my-4 overflow-hidden rounded-3xl border border-[#E4DDF4] bg-gradient-to-br from-[#EEE9FB] to-[#F3EEFE] px-7 py-7">
            <div className="text-xs font-extrabold uppercase tracking-[0.1em] text-primary">{t("nextStepEyebrow")}</div>
            <h2 className="my-1.5 max-w-[60%] font-heading text-[34px] font-bold leading-tight text-ink">{t("nextStepTitle")}</h2>
            <p className="mb-4 max-w-[55%] text-[15px] text-muted">{t("nextStepBody")}</p>
            <Link
              href="/learner/stages"
              className="inline-flex items-center gap-2.5 rounded-pill bg-gradient-primary px-6 py-3.5 font-heading text-base font-semibold text-white shadow-purple"
            >
              {t("continueQuest")} <ArrowRight className="size-[18px]" aria-hidden />
            </Link>
            <div className="absolute right-7 top-1/2 -translate-y-1/2 text-[90px]">📖</div>
          </div>

          <Link
            href="/learner/homework"
            className="mb-3.5 flex items-center gap-4 rounded-[20px] border border-[#CDEBE4] bg-gradient-to-r from-[#E4F6F0] to-[#EAF4FE] px-[22px] py-[18px] shadow-card"
          >
            <span className="text-[34px]">📸</span>
            <span className="flex-1">
              <span className="block font-heading text-[19px] font-bold text-ink">{t("homeworkHelper")}</span>
              <span className="block text-[13.5px] text-muted">{t("homeworkBody")}</span>
            </span>
            <span className="grid size-[42px] place-items-center rounded-full bg-teal-600">
              <ArrowRight className="size-5 text-white" aria-hidden />
            </span>
          </Link>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            {quick.map((q) => (
              <Link
                key={q.href}
                href={q.href}
                className="flex items-center gap-3.5 rounded-[18px] border border-subtle bg-white p-[18px] shadow-card hover:border-primary-light"
              >
                <span className="text-[30px]">{q.emoji}</span>
                <span>
                  <span className="block font-heading text-base font-semibold text-ink">{q.title}</span>
                  <span className="block text-[12.5px] text-muted-faint">{q.sub}</span>
                </span>
              </Link>
            ))}
          </div>
        </div>

        {/* journey rail */}
        <div className="rounded-3xl border border-subtle bg-white p-6 shadow-[0_8px_24px_rgba(60,40,110,0.06)]">
          <div className="mb-1 flex items-center gap-2.5">
            <span className="text-primary">✦</span>
            <span className="font-heading text-lg font-bold text-ink">{t("journey")}</span>
          </div>
          <p className="mb-4 text-sm text-muted-faint">{t("journeyBody")}</p>
          {/* decorative only — real progress lives in /learner/rewards; never
              imply specific completed steps that aren't the learner's data */}
          <div className="mb-4 rounded-[18px] bg-gradient-to-b from-[#EAF7EF] to-[#E9F1FB] p-[22px] text-center">
            <span className="text-[46px]">🏔️</span>
          </div>
          <div className="flex items-center gap-3 rounded-[14px] bg-[#F8F7FD] p-3.5">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-teal-50 text-lg">⭐</span>
            <div>
              <div className="text-sm font-extrabold text-ink">{t("progressTitle")}</div>
              <div className="text-[12.5px] text-muted-faint">{t("progressBody")}</div>
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[1200px] px-6 pb-10 sm:px-8">
        <div className="flex items-center gap-3 rounded-[16px] border border-subtle bg-white px-5 py-3.5">
          <span className="grid size-[34px] shrink-0 place-items-center rounded-full bg-primary/10">💜</span>
          <span className="text-sm font-semibold text-muted">{t("affirmation")}</span>
        </div>
      </div>
    </>
  );
}
