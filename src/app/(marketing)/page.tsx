import * as React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Sparkles, ShieldCheck, Check, Play, ArrowRight, Star, BookOpen, PenLine, Calculator, GraduationCap } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/roles";
import { NewsletterForm } from "@/components/marketing/NewsletterForm";

export default async function MarketingLandingPage() {
  const user = await getCurrentUser();
  if (user) redirect(roleHome(user.role));
  const t = await getTranslations("marketing");

  const safeCards = t.raw("safeSpace.cards") as { emoji: string; title: string; body: string }[];
  const ecoCards = t.raw("ecosystem.cards") as { emoji: string; title: string; body: string; href: string }[];
  const testimonials = t.raw("testimonials.items") as { initial: string; name: string; role: string; quote: string }[];
  const features = t.raw("tutorsTeaser.features") as string[];
  const compliance = t.raw("hero.compliance") as string[];
  const tiles = t.raw("hero.chat.tiles") as string[];
  const ECO_TINT = ["text-pink-500", "text-sky-500", "text-teal-600"];
  // Icons for the hero chat tiles (matches the reference design: Reading / Writing / Math / Study Skills).
  const TILE_META = [
    { Icon: BookOpen, tint: "bg-[#F3EEFE]", fg: "text-primary" },
    { Icon: PenLine, tint: "bg-[#E6F7F4]", fg: "text-teal-600" },
    { Icon: Calculator, tint: "bg-[#FEF7E6]", fg: "text-amber-600" },
    { Icon: GraduationCap, tint: "bg-[#FCE7F3]", fg: "text-pink-600" },
  ];

  return (
    <>
      {/* HERO */}
      <section className="bg-[radial-gradient(ellipse_80%_90%_at_85%_10%,#E5DBFB_0%,transparent_55%)]">
        <div className="mx-auto grid max-w-[1200px] items-center gap-10 px-6 py-16 lg:grid-cols-[1.05fr_0.95fr] lg:py-20">
          <div>
            <span className="inline-flex items-center gap-2 rounded-pill bg-primary/10 px-3.5 py-1.5 text-[12.5px] font-extrabold text-primary-dark">
              <Sparkles className="size-3.5" aria-hidden /> {t("hero.badge")}
            </span>
            <h1 className="mt-4 font-heading text-[44px] font-bold leading-[1.08] text-[#1C1733] sm:text-[58px]">
              {t("hero.headline")} <span className="text-primary">{t("hero.headlineAccent")}</span>
            </h1>
            <p className="mt-4 max-w-xl text-[17px] leading-relaxed text-[#5B5470]">{t("hero.sub")}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/signup" className="inline-flex items-center gap-2 rounded-pill bg-gradient-primary px-6 py-3.5 font-heading text-base font-semibold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{t("hero.ctaPrimary")}</Link>
              <Link href="/how-it-works" className="inline-flex items-center gap-2 rounded-pill border-[1.5px] border-[#E3D9F7] bg-white px-6 py-3.5 font-heading text-base font-semibold text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><Play className="size-[18px]" aria-hidden /> {t("hero.ctaSecondary")}</Link>
            </div>
            <p className="mt-5 flex items-start gap-2 text-[13px] text-[#8A82A0]"><ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden /> {t("hero.trust")}</p>
            <div className="mt-5 flex flex-wrap gap-2">
              {compliance.map((c) => <span key={c} className="rounded-pill bg-[#F4F1FB] px-2.5 py-1 text-[10.5px] font-extrabold tracking-wide text-[#6B5E9E]">{c}</span>)}
            </div>
          </div>

          {/* chat preview */}
          <div className="relative">
            {/* Cloud coach peeking from the top-right with a speech bubble (per the reference design). */}
            <div className="pointer-events-none absolute -right-2 -top-10 z-10 flex items-start gap-1.5 sm:-right-6">
              <div className="mt-1 max-w-[160px] rounded-[14px] rounded-br-sm border border-[#E6DFF6] bg-white px-3 py-2 text-[11px] font-semibold leading-snug text-muted shadow-[0_12px_26px_-14px_rgba(124,58,237,0.45)]">{t("hero.chat.bubble")}</div>
              <img src="/assets/mascot-coach.png" alt="" className="size-[72px] shrink-0 drop-shadow-[0_14px_22px_rgba(124,58,237,0.28)]" aria-hidden />
            </div>
            <div className="rounded-[26px] border border-[#EFE7DB] bg-white/95 p-6 shadow-[0_24px_60px_-28px_rgba(124,58,237,0.34)] backdrop-blur">
              <div className="flex items-center gap-3">
                <div className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/12 font-heading text-base font-bold text-primary" aria-hidden>J</div>
                <div><div className="font-heading text-base font-bold text-ink">{t("hero.chat.greeting")}</div><div className="text-[12.5px] text-muted">{t("hero.chat.tagline")}</div></div>
              </div>
              <div className="mt-4 text-sm font-bold text-ink">{t("hero.chat.prompt")}</div>
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                {tiles.map((tile, i) => {
                  const { Icon, tint, fg } = TILE_META[i] ?? TILE_META[0];
                  return (
                    <div key={tile} className="flex items-center gap-2.5 rounded-xl border border-subtle bg-white px-3 py-2.5">
                      <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${tint}`}><Icon className={`size-[18px] ${fg}`} aria-hidden /></span>
                      <span className="text-[13px] font-extrabold text-ink">{tile}</span>
                    </div>
                  );
                })}
              </div>
              <div className="mt-3.5 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4">
                <div className="flex items-center justify-between">
                  <div className="text-[13px] font-extrabold text-ink">{t("hero.chat.progressTitle")}</div>
                  <span className="rounded-pill bg-emerald-100 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-700">{t("hero.chat.onTrack")}</span>
                </div>
                <div className="mt-2.5 flex items-center gap-4">
                  <div className="relative size-16 shrink-0">
                    <svg viewBox="0 0 36 36" className="size-16 -rotate-90" aria-hidden>
                      <circle cx="18" cy="18" r="15.5" fill="none" stroke="#D9F2E8" strokeWidth="4" />
                      <circle cx="18" cy="18" r="15.5" fill="none" stroke="#0D9488" strokeWidth="4" strokeLinecap="round" strokeDasharray="97.4" strokeDashoffset="27.3" />
                    </svg>
                    <span className="absolute inset-0 grid place-items-center font-heading text-[15px] font-bold text-ink">72%</span>
                  </div>
                  <p className="text-[12.5px] leading-relaxed text-teal-800">{t("hero.chat.progressNote")}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
        <p className="mx-auto max-w-[1200px] px-6 pb-10 text-center text-[12.5px] text-[#8A82A0]">{t("hero.complianceNote")}</p>
      </section>

      {/* SAFE SPACE */}
      <Section title={t("safeSpace.title")} sub={t("safeSpace.sub")}>
        <div className="grid gap-5 md:grid-cols-3">
          {safeCards.map((c, i) => (
            <div key={c.title} className={`rounded-[20px] border border-subtle p-7 ${["bg-pink-50/60", "bg-primary/5", "bg-teal-50/60"][i]}`}>
              <div className="grid size-12 place-items-center rounded-2xl bg-white text-2xl">{c.emoji}</div>
              <div className="mt-4 font-heading text-lg font-bold text-ink">{c.title}</div>
              <p className="mt-2 text-[14px] leading-relaxed text-muted">{c.body}</p>
            </div>
          ))}
        </div>
      </Section>

      {/* TUTORS TEASER */}
      <section className="bg-[#FBFAFE]">
        <div className="mx-auto grid max-w-[1100px] items-center gap-10 px-6 py-16 lg:grid-cols-[0.8fr_1.2fr]">
          <div className="text-center">
            <img src="/assets/mascot-coach.png" alt="" className="mx-auto h-[200px] w-auto animate-floaty motion-reduce:animate-none" aria-hidden />
            <div className="mx-auto mt-2 max-w-[240px] rounded-[16px_16px_16px_2px] border border-subtle bg-white px-4 py-2.5 text-[13px] font-semibold text-muted">{t("tutorsTeaser.bubble")}</div>
          </div>
          <div>
            <span className="inline-flex rounded-pill bg-teal-50 px-3 py-1.5 text-[12px] font-extrabold text-teal-700">{t("tutorsTeaser.badge")}</span>
            <h2 className="mt-3 font-heading text-[34px] font-bold leading-tight text-ink">{t("tutorsTeaser.title")}</h2>
            <p className="mt-3 text-[16px] leading-relaxed text-muted">{t("tutorsTeaser.body")}</p>
            <ul className="mt-4 flex flex-col gap-2.5">
              {features.map((f) => (
                <li key={f} className="flex items-start gap-2.5 text-[14.5px] text-ink-2"><span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-emerald-100"><Check className="size-3 text-emerald-600" strokeWidth={2.6} aria-hidden /></span>{f}</li>
              ))}
            </ul>
            <Link href="/tutors" className="mt-5 inline-flex items-center gap-1.5 text-sm font-extrabold text-primary hover:underline">{t("tutorsTeaser.cta")} <ArrowRight className="size-4" aria-hidden /></Link>
          </div>
        </div>
      </section>

      {/* ECOSYSTEM */}
      <Section title={t("ecosystem.title")} sub={t("ecosystem.sub")}>
        <div className="grid gap-5 md:grid-cols-3">
          {ecoCards.map((c, i) => (
            <div key={c.title} className="rounded-[20px] border border-default bg-card p-7 shadow-card">
              <div className="grid size-12 place-items-center rounded-2xl bg-surface text-2xl">{c.emoji}</div>
              <div className="mt-4 font-heading text-lg font-bold text-ink">{c.title}</div>
              <p className="mt-2 text-[14px] leading-relaxed text-muted">{c.body}</p>
              <Link href={c.href} className={`mt-3 inline-flex items-center gap-1.5 text-sm font-extrabold ${ECO_TINT[i]} hover:underline`}>{t("ecosystem.learnMore")} <ArrowRight className="size-4" aria-hidden /></Link>
            </div>
          ))}
        </div>
      </Section>

      {/* TESTIMONIALS */}
      <section className="bg-[#F4F1FB]">
        <div className="mx-auto max-w-[1100px] px-6 py-16">
          <div className="text-center">
            <h2 className="font-heading text-[34px] font-bold text-ink">{t("testimonials.title")}</h2>
            <p className="mx-auto mt-2 max-w-xl text-[16px] text-muted">{t("testimonials.sub")}</p>
          </div>
          <div className="mt-8 grid gap-5 md:grid-cols-2">
            {testimonials.map((x, i) => (
              <div key={x.name} className="rounded-[20px] border border-default bg-white p-7 shadow-card">
                <div className="mb-2 flex gap-1">{[0, 1, 2, 3, 4].map((s) => <Star key={s} className="size-4 fill-amber-400 text-amber-400" aria-hidden />)}</div>
                <p className="text-[15px] leading-relaxed text-ink-2">“{x.quote}”</p>
                <div className="mt-4 flex items-center gap-3">
                  <span className={`grid size-10 place-items-center rounded-full font-extrabold text-white ${i === 0 ? "bg-pink-500" : "bg-teal-600"}`}>{x.initial}</span>
                  <div><div className="text-[13.5px] font-extrabold text-ink">{x.name}</div><div className="text-xs text-muted">{x.role}</div></div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FINAL CTA */}
      <section className="bg-gradient-to-r from-primary to-primary-dark">
        <div className="mx-auto max-w-[900px] px-6 py-16 text-center text-white">
          <h2 className="font-heading text-[36px] font-bold leading-tight">{t("finalCta.title")}</h2>
          <p className="mx-auto mt-3 max-w-xl text-[17px] leading-relaxed text-white/85">{t("finalCta.body")}</p>
          <Link href="/signup" className="mt-6 inline-flex rounded-pill bg-white px-7 py-3.5 font-heading text-[17px] font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-primary">{t("finalCta.cta")}</Link>
          <p className="mt-3 text-[13px] text-white/70">{t("finalCta.subtext")}</p>
        </div>
      </section>

      {/* NEWSLETTER */}
      <section className="bg-white">
        <div className="mx-auto max-w-[760px] px-6 py-16">
          <div className="rounded-[24px] bg-[#F4F1FB] p-8 text-center sm:p-10">
            <span className="inline-flex rounded-pill bg-teal-50 px-3 py-1.5 text-[12px] font-extrabold text-teal-700">✉️ {t("newsletter.badge")}</span>
            <h2 className="mt-3 font-heading text-[28px] font-bold text-ink">{t("newsletter.title")}</h2>
            <p className="mx-auto mb-5 mt-2 max-w-md text-[15px] leading-relaxed text-muted">{t("newsletter.body")}</p>
            <div className="mx-auto max-w-md text-left"><NewsletterForm /></div>
          </div>
        </div>
      </section>
    </>
  );
}

function Section({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <section className="bg-white">
      <div className="mx-auto max-w-[1100px] px-6 py-16">
        <div className="mb-8 text-center">
          <h2 className="font-heading text-[34px] font-bold text-ink">{title}</h2>
          <p className="mx-auto mt-2 max-w-xl text-[16px] text-muted">{sub}</p>
        </div>
        {children}
      </div>
    </section>
  );
}
