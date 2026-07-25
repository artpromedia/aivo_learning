import * as React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations, getLocale } from "next-intl/server";
import {
  Sparkles, ShieldCheck, Check, ArrowRight, Star, BookOpen, PenLine, Calculator,
  GraduationCap, ClipboardList, BrainCircuit, LineChart, Eye, Target, Lock, KeyRound,
  Accessibility, Users, Database,
} from "lucide-react";
import { getCurrentUser } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/roles";
import { NewsletterForm } from "@/components/marketing/NewsletterForm";
import { WatchDemoButton } from "@/components/marketing/WatchDemoButton";
import { AppStoreBadges } from "@/components/marketing/AppStoreBadges";
import { JsonLd } from "@/components/marketing/JsonLd";
import { localizedTutors } from "@/lib/tutors-i18n";
import { SITE_URL, SITE_NAME, abs, organizationSchema, websiteSchema, softwareApplicationSchema, localizedAlternates } from "@/lib/seo";
import { ogLocale } from "@/i18n/config";

const STEP_ICONS = [ClipboardList, BrainCircuit, GraduationCap, LineChart];
const PILLAR_ICONS = [BrainCircuit, GraduationCap, Eye, Target, LineChart, ShieldCheck];
const ENT_ICONS = [ShieldCheck, Lock, KeyRound, Accessibility, Users, Database];
const STAT_ICONS = [GraduationCap, ClipboardList, Accessibility, ShieldCheck];
const PILLAR_TINTS = [
  "bg-[#F3EEFE] text-primary", "bg-[#E6F7F4] text-teal-600", "bg-[#FEF7E6] text-amber-600",
  "bg-[#FCE7F3] text-pink-600", "bg-[#E8F0FE] text-sky-600", "bg-[#EAF6EC] text-emerald-600",
];
const AVATARS = ["/assets/avatar-ava.png", "/assets/avatar-jay.png", "/assets/avatar-maya.png", "/assets/avatar-noah.png"];

/** A single "how it works" pillar tile (icon + title + body), keyed by pillar index. */
function PillarTile({ i, item }: Readonly<{ i: number; item: { title: string; body: string } }>) {
  const Icon = PILLAR_ICONS[i] ?? PILLAR_ICONS[0];
  return (
    <>
      <span className={`grid size-12 place-items-center rounded-2xl ${PILLAR_TINTS[i % PILLAR_TINTS.length]}`}><Icon className="size-6" aria-hidden /></span>
      <h3 className="mt-4 font-heading text-lg font-bold text-ink">{item.title}</h3>
      <p className="mt-2 text-[14px] leading-relaxed text-muted">{item.body}</p>
    </>
  );
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("marketing.homeMeta");
  const locale = await getLocale();
  const title = t("title");
  const description = t("description");
  return {
    title: { absolute: title },
    description,
    keywords: t("keywords"),
    alternates: await localizedAlternates("/"),
    openGraph: { type: "website", locale: ogLocale[locale as keyof typeof ogLocale] ?? "en_US", url: SITE_URL, siteName: SITE_NAME, title, description, images: [{ url: "/assets/aivo-logo-purple.png", width: 1200, height: 630, alt: SITE_NAME }] },
    twitter: { card: "summary_large_image", title, description, images: ["/assets/aivo-logo-purple.png"] },
  };
}

export default async function MarketingLandingPage() {
  const user = await getCurrentUser();
  if (user) redirect(roleHome(user.role));
  const t = await getTranslations("marketing");
  const tutors = await localizedTutors();

  const safeCards = t.raw("safeSpace.cards") as { emoji: string; title: string; body: string }[];
  const ecoCards = t.raw("ecosystem.cards") as { emoji: string; title: string; body: string; href: string }[];
  const testimonials = t.raw("testimonials.items") as { initial: string; name: string; role: string; quote: string }[];
  const features = t.raw("tutorsTeaser.features") as string[];
  const compliance = t.raw("hero.compliance") as string[];
  const tiles = t.raw("hero.chat.tiles") as string[];
  const stats = t.raw("how.stats") as { value: string; label: string }[];
  const howSteps = t.raw("how.steps.items") as { title: string; body: string }[];
  const pillars = t.raw("how.pillars") as { title: string; sub: string; items: { title: string; body: string }[] };
  const enterprise = t.raw("how.enterprise") as { eyebrow: string; title: string; sub: string; items: { title: string; body: string }[]; links: { label: string; href: string }[] };
  const chips = t.raw("how.hero.chips") as string[];
  const graph = [organizationSchema(), websiteSchema(), softwareApplicationSchema(), {
    "@type": "WebPage",
    "@id": `${SITE_URL}/#webpage`,
    url: SITE_URL,
    name: t("homeMeta.title"),
    description: t("homeMeta.description"),
    isPartOf: { "@id": `${SITE_URL}/#website` },
    about: { "@id": `${SITE_URL}/#organization` },
    primaryImageOfPage: abs("/assets/aivo-logo-purple.png"),
  }];
  const ECO_TINT = ["text-pink-500", "text-sky-500", "text-teal-600"];
  const TILE_META = [
    { Icon: BookOpen, tint: "bg-[#F3EEFE]", fg: "text-primary" },
    { Icon: PenLine, tint: "bg-[#E6F7F4]", fg: "text-teal-600" },
    { Icon: Calculator, tint: "bg-[#FEF7E6]", fg: "text-amber-600" },
    { Icon: GraduationCap, tint: "bg-[#FCE7F3]", fg: "text-pink-600" },
  ];

  return (
    <>
      <JsonLd graph={graph} />

      {/* HERO */}
      <section className="relative overflow-hidden bg-[radial-gradient(ellipse_80%_90%_at_85%_10%,#E5DBFB_0%,transparent_55%)]">
        <div aria-hidden className="pointer-events-none absolute inset-0 [background:radial-gradient(circle_at_12%_18%,#E3F5F0_0%,transparent_38%)]" />
        <div aria-hidden className="pointer-events-none absolute inset-0 [background-image:radial-gradient(#C9C2E8_1px,transparent_1px)] [background-size:24px_24px] [mask-image:radial-gradient(ellipse_55%_55%_at_50%_0%,#000_0%,transparent_72%)] opacity-60" />
        <div className="relative mx-auto grid max-w-[1200px] items-center gap-10 px-6 py-16 lg:grid-cols-[1.05fr_0.95fr] lg:py-20">
          <div>
            <span className="inline-flex items-center gap-2 rounded-pill bg-primary/10 px-3.5 py-1.5 text-[12.5px] font-extrabold text-primary-dark ring-1 ring-primary/10">
              <Sparkles className="size-3.5" aria-hidden /> {t("hero.badge")}
            </span>
            <h1 className="mt-4 font-heading text-[44px] font-bold leading-[1.08] tracking-[-0.5px] text-[#1C1733] sm:text-[58px]">
              {t("hero.headline")} <span className="text-primary">{t("hero.headlineAccent")}</span>
            </h1>
            <p className="mt-4 max-w-xl text-[17px] leading-relaxed text-[#5B5470]">{t("hero.sub")}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/signup" className="inline-flex items-center gap-2 rounded-pill bg-gradient-primary px-6 py-3.5 font-heading text-base font-semibold text-white shadow-purple transition hover:shadow-purple-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{t("hero.ctaPrimary")} <ArrowRight className="size-[18px]" aria-hidden /></Link>
              <WatchDemoButton />
            </div>
            {/* social proof */}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <div className="flex -space-x-2.5">
                {AVATARS.map((a) => <img key={a} src={a} alt="" aria-hidden className="size-8 rounded-full border-2 border-white object-cover shadow-sm" />)}
              </div>
              <div>
                <div className="flex gap-0.5">{[0, 1, 2, 3, 4].map((s) => <Star key={s} className="size-3.5 fill-amber-400 text-amber-400" aria-hidden />)}</div>
                <p className="text-[12.5px] font-semibold text-[#6B6383]">{t("landing.heroSocial")}</p>
              </div>
            </div>
            <p className="mt-5 flex items-start gap-2 text-[13px] text-[#8A82A0]"><ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden /> {t("hero.trust")}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {compliance.map((c) => <span key={c} className="rounded-pill bg-[#F4F1FB] px-2.5 py-1 text-[10.5px] font-extrabold tracking-wide text-[#6B5E9E]">{c}</span>)}
            </div>
          </div>

          {/* chat preview */}
          <div className="relative">
            {/* Cloud coach peeking from the top-right with a speech bubble. */}
            <div className="pointer-events-none absolute -right-2 -top-10 z-20 flex items-start gap-1.5 sm:-right-6">
              <div className="mt-1 max-w-[160px] rounded-[14px] rounded-br-sm border border-[#E6DFF6] bg-white px-3 py-2 text-[11px] font-semibold leading-snug text-muted shadow-[0_12px_26px_-14px_rgba(124,58,237,0.45)]">{t("hero.chat.bubble")}</div>
              <img src="/assets/cloud-coach.png" alt="" className="size-[72px] shrink-0 drop-shadow-[0_14px_22px_rgba(124,58,237,0.28)]" aria-hidden />
            </div>
            {/* floating product badges */}
            <div className="pointer-events-none absolute -left-5 top-14 z-20 hidden items-center gap-1.5 rounded-pill border border-[#EFEAF8] bg-white px-3 py-1.5 shadow-[0_12px_30px_-16px_rgba(124,58,237,0.5)] lg:flex">
              <span className="grid size-5 place-items-center rounded-full bg-[#E6F7F4]"><Eye className="size-3 text-teal-600" aria-hidden /></span>
              <span className="text-[11.5px] font-extrabold text-ink">{t("common.sensoryFriendly")}</span>
            </div>
            <div className="pointer-events-none absolute -left-3 bottom-12 z-20 hidden items-center gap-1.5 rounded-pill border border-[#EFEAF8] bg-white px-3 py-1.5 shadow-[0_12px_30px_-16px_rgba(124,58,237,0.5)] lg:flex">
              <span className="grid size-5 place-items-center rounded-full bg-[#F3EEFE]"><Target className="size-3 text-primary" aria-hidden /></span>
              <span className="text-[11.5px] font-extrabold text-ink">{t("common.iepAligned")}</span>
            </div>
            <div className="relative rounded-[26px] border border-[#EFE7DB] bg-white/95 p-6 shadow-[0_28px_70px_-30px_rgba(124,58,237,0.4)] backdrop-blur">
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
        <p className="relative mx-auto max-w-[1200px] px-6 pb-10 text-center text-[12.5px] text-[#8A82A0]">{t("hero.complianceNote")}</p>
      </section>

      {/* STAT BAND */}
      <section className="border-y border-[#ECE7F6] bg-[#FBFAFE]">
        <dl className="mx-auto grid max-w-[1100px] grid-cols-2 divide-x divide-[#ECE7F6] px-6 lg:grid-cols-4">
          {stats.map((s, i) => {
            const Icon = STAT_ICONS[i] ?? STAT_ICONS[0];
            return (
              <div key={s.label} className="flex flex-col items-center gap-2 px-4 py-7 text-center">
                <span className="grid size-9 place-items-center rounded-xl bg-white text-primary shadow-card"><Icon className="size-[18px]" aria-hidden /></span>
                <dt className="sr-only">{s.label}</dt>
                <dd>
                  <div className="font-heading text-[26px] font-bold leading-none text-primary">{s.value}</div>
                  <div className="mt-1.5 text-[12.5px] leading-snug text-[#5B5470]">{s.label}</div>
                </dd>
              </div>
            );
          })}
        </dl>
      </section>

      {/* PLATFORM BENTO */}
      <section aria-labelledby="home-platform" className="bg-white">
        <div className="mx-auto max-w-[1100px] px-6 py-16">
          <div className="text-center">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-primary">{t("landing.platformEyebrow")}</p>
            <h2 id="home-platform" className="mt-2 font-heading text-[34px] font-bold text-ink">{pillars.title}</h2>
            <p className="mx-auto mt-2 max-w-xl text-[16px] text-muted">{pillars.sub}</p>
          </div>
          <div className="mt-10 grid gap-4 lg:grid-cols-6">
            {/* Virtual Brain — featured */}
            <div className="rounded-[22px] border border-[#EFEAF8] bg-gradient-to-br from-white to-[#FBFAFE] p-7 shadow-card lg:col-span-4">
              <PillarTile i={0} item={pillars.items[0]} />
              <div className="mt-5 space-y-2.5">
                {([["Pace", "78%", "bg-primary"], ["Modality", "90%", "bg-teal-500"], ["Sensory", "64%", "bg-pink-500"]] as const).map(([label, w, c]) => (
                  <div key={label} className="flex items-center gap-3">
                    <span className="w-16 shrink-0 text-[11.5px] font-bold text-[#8A82A0]">{label}</span>
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-[#EFEAF8]"><span className={`block h-full rounded-full ${c}`} style={{ width: w }} /></span>
                  </div>
                ))}
              </div>
            </div>
            {/* 14 tutors */}
            <div className="rounded-[22px] border border-[#EFEAF8] bg-white p-7 shadow-card lg:col-span-2">
              <PillarTile i={1} item={pillars.items[1]} />
              <div className="mt-4 flex flex-wrap gap-1.5">
                {tutors.slice(0, 6).map((tu) => <span key={tu.slug} className="grid size-8 place-items-center rounded-lg text-base" style={{ background: tu.bg }} aria-hidden>{tu.emoji}</span>)}
                <span className="grid size-8 place-items-center rounded-lg bg-[#F4F1FB] text-[11px] font-extrabold text-[#6B5E9E]">+{tutors.length - 6}</span>
              </div>
            </div>
            {/* sensory + IEP */}
            <div className="rounded-[22px] border border-[#EFEAF8] bg-white p-7 shadow-card lg:col-span-2"><PillarTile i={2} item={pillars.items[2]} /></div>
            <div className="rounded-[22px] border border-[#EFEAF8] bg-white p-7 shadow-card lg:col-span-2"><PillarTile i={3} item={pillars.items[3]} /></div>
            {/* dashboards */}
            <div className="rounded-[22px] border border-[#EFEAF8] bg-white p-7 shadow-card lg:col-span-2">
              <PillarTile i={4} item={pillars.items[4]} />
              <div className="mt-4 flex h-14 items-end gap-1.5">
                {[40, 62, 52, 80, 68, 92].map((h) => <span key={h} className="flex-1 rounded-t-md bg-gradient-to-t from-primary/25 to-primary" style={{ height: `${h}%` }} />)}
              </div>
            </div>
            {/* privacy — full width */}
            <div className="flex flex-col gap-5 rounded-[22px] border border-[#EFEAF8] bg-gradient-to-br from-[#FBFAFE] to-[#F4F1FB] p-7 sm:flex-row sm:items-center sm:justify-between lg:col-span-6">
              <div className="flex max-w-xl items-start gap-4">
                <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white text-primary shadow-card"><ShieldCheck className="size-6" aria-hidden /></span>
                <div>
                  <h3 className="font-heading text-lg font-bold text-ink">{pillars.items[5].title}</h3>
                  <p className="mt-1.5 text-[14px] leading-relaxed text-muted">{pillars.items[5].body}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 sm:max-w-[320px] sm:justify-end">
                {chips.map((c) => <span key={c} className="rounded-pill bg-white px-3 py-1.5 text-[11px] font-extrabold text-[#6B5E9E] shadow-card">{c}</span>)}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* HOW AIVO WORKS (teaser of /how-it-works) */}
      <section aria-labelledby="home-how" className="bg-[#FBFAFE]">
        <div className="mx-auto max-w-[1100px] px-6 py-16">
          <div className="text-center">
            <h2 id="home-how" className="font-heading text-[34px] font-bold text-ink">{t("how.steps.title")}</h2>
            <p className="mx-auto mt-2 max-w-xl text-[16px] text-muted">{t("how.steps.sub")}</p>
          </div>
          <ol className="mt-9 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {howSteps.map((s, i) => {
              const Icon = STEP_ICONS[i] ?? STEP_ICONS[0];
              return (
                <li key={s.title} className="rounded-[20px] border border-subtle bg-white p-6 shadow-card">
                  <div className="flex items-center gap-3">
                    <span className="grid size-10 place-items-center rounded-xl bg-[#F3EEFE] text-primary"><Icon className="size-5" aria-hidden /></span>
                    <span className="font-heading text-sm font-extrabold text-[#A8A2BC]">0{i + 1}</span>
                  </div>
                  <h3 className="mt-3 font-heading text-[16px] font-bold text-ink">{s.title}</h3>
                  <p className="mt-2 text-[13.5px] leading-relaxed text-muted">{s.body}</p>
                </li>
              );
            })}
          </ol>
          <div className="mt-8 text-center">
            <Link href="/how-it-works" className="inline-flex items-center gap-1.5 rounded-pill border border-[#E3D9F7] bg-white px-5 py-2.5 text-sm font-extrabold text-primary transition hover:bg-primary/5">{t("common.seeHowItWorks")} <ArrowRight className="size-4" aria-hidden /></Link>
          </div>
        </div>
      </section>

      {/* SAFE SPACE */}
      <Section title={t("safeSpace.title")} sub={t("safeSpace.sub")}>
        <div className="grid gap-5 md:grid-cols-3">
          {safeCards.map((c, i) => (
            <div key={c.title} className={`rounded-[20px] border border-subtle p-7 ${["bg-pink-50/60", "bg-primary/5", "bg-teal-50/60"][i]}`}>
              <div className="grid size-12 place-items-center rounded-2xl bg-white text-2xl shadow-card">{c.emoji}</div>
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
            <img src="/assets/cloud-coach.png" alt="" className="mx-auto h-[200px] w-auto animate-floaty motion-reduce:animate-none" aria-hidden />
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

      {/* TUTOR DIRECTORY STRIP */}
      <section aria-labelledby="home-tutors" className="bg-white">
        <div className="mx-auto max-w-[1100px] px-6 py-16">
          <div className="text-center">
            <h2 id="home-tutors" className="font-heading text-[34px] font-bold text-ink">{t("tutorsPage.directory.title")}</h2>
            <p className="mx-auto mt-2 max-w-xl text-[16px] text-muted">{t("tutorsPage.directory.sub")}</p>
          </div>
          <div className="mt-8 flex flex-wrap justify-center gap-2.5">
            {tutors.map((tu) => (
              <Link key={tu.slug} href={`/tutors/${tu.slug}`} className="group inline-flex items-center gap-2 rounded-pill border border-subtle bg-white py-2 pl-2 pr-3.5 shadow-card transition hover:-translate-y-0.5 hover:shadow-purple">
                <span className="grid size-7 place-items-center rounded-full text-[15px]" style={{ background: tu.bg }} aria-hidden>{tu.emoji}</span>
                <span className="text-[13.5px] font-extrabold text-ink">{tu.name}</span>
                <span className="text-[11.5px] font-bold" style={{ color: tu.color }}>{tu.subject}</span>
              </Link>
            ))}
          </div>
          <div className="mt-8 text-center">
            <Link href="/tutors" className="inline-flex items-center gap-1.5 rounded-pill bg-gradient-primary px-5 py-2.5 text-sm font-semibold text-white shadow-purple">{t("tutorsTeaser.cta")} <ArrowRight className="size-4" aria-hidden /></Link>
          </div>
        </div>
      </section>

      {/* ECOSYSTEM */}
      <Section title={t("ecosystem.title")} sub={t("ecosystem.sub")}>
        <div className="grid gap-5 md:grid-cols-3">
          {ecoCards.map((c, i) => (
            <div key={c.title} className="rounded-[20px] border border-default bg-card p-7 shadow-card transition hover:-translate-y-0.5 hover:shadow-purple">
              <div className="grid size-12 place-items-center rounded-2xl bg-surface text-2xl">{c.emoji}</div>
              <div className="mt-4 font-heading text-lg font-bold text-ink">{c.title}</div>
              <p className="mt-2 text-[14px] leading-relaxed text-muted">{c.body}</p>
              <Link href={c.href} className={`mt-3 inline-flex items-center gap-1.5 text-sm font-extrabold ${ECO_TINT[i]} hover:underline`}>{t("ecosystem.learnMore")} <ArrowRight className="size-4" aria-hidden /></Link>
            </div>
          ))}
        </div>
      </Section>

      {/* ENTERPRISE / SECURITY BAND */}
      <section aria-labelledby="home-ent" className="bg-[#1C1733] text-white">
        <div className="mx-auto max-w-[1100px] px-6 py-16">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-[#C4B5FD]">{enterprise.eyebrow}</p>
            <h2 id="home-ent" className="mt-2 font-heading text-[30px] font-bold text-white sm:text-[34px]">{enterprise.title}</h2>
            <p className="mx-auto mt-3 max-w-xl text-[16px] leading-relaxed text-white/65">{enterprise.sub}</p>
          </div>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {enterprise.items.map((e, i) => {
              const Icon = ENT_ICONS[i] ?? ENT_ICONS[0];
              return (
                <div key={e.title} className="flex gap-3.5 rounded-[18px] border border-white/10 bg-white/[0.04] p-5">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/10 text-white"><Icon className="size-5" aria-hidden /></span>
                  <div>
                    <h3 className="font-heading text-[15.5px] font-bold text-white">{e.title}</h3>
                    <p className="mt-1.5 text-[13.5px] leading-relaxed text-white/65">{e.body}</p>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            {enterprise.links.map((l) => (
              <Link key={l.href} href={l.href} className="inline-flex items-center gap-1.5 rounded-pill border border-white/25 px-4 py-2 text-[13.5px] font-extrabold text-white transition hover:bg-white/10">{l.label} <ArrowRight className="size-4" aria-hidden /></Link>
            ))}
          </div>
        </div>
      </section>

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

      {/* AIVO PAD TEASER — dark band linking to /aivo-pad */}
      <section aria-labelledby="home-pad" className="bg-[#1C1733] text-white">
        <div className="mx-auto grid max-w-[1100px] items-center gap-10 px-6 py-16 lg:grid-cols-[1.1fr_0.9fr]">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-[#C4B5FD]">{t("aivoPad.teaser.eyebrow")}</p>
            <h2 id="home-pad" className="mt-2 font-heading text-[30px] font-bold text-white sm:text-[34px]">{t("aivoPad.teaser.title")}</h2>
            <p className="mt-3 max-w-xl text-[16px] leading-relaxed text-white/65">{t("aivoPad.teaser.sub")}</p>
            <ul className="mt-5 grid gap-2.5">
              {(["point1", "point2", "point3"] as const).map((k) => (
                <li key={k} className="flex items-start gap-2.5 text-[14px] font-bold text-white/85">
                  <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-white/10"><Lock className="size-3" aria-hidden /></span>
                  {t(`aivoPad.teaser.${k}`)}
                </li>
              ))}
            </ul>
            <Link href="/aivo-pad" className="mt-7 inline-flex items-center gap-2 rounded-pill bg-white px-6 py-3 font-heading text-[15px] font-semibold text-[#1C1733] transition hover:bg-white/90">
              {t("aivoPad.teaser.cta")} <ArrowRight className="size-[18px]" aria-hidden />
            </Link>
          </div>
          {/* mini Pad mock */}
          <div className="relative mx-auto w-full max-w-[360px]">
            <div className="absolute -right-2 -top-5 z-10 rounded-pill bg-white px-3 py-1.5 text-[11.5px] font-extrabold text-[#1C1733] shadow-lg">🔒 {t("aivoPad.hero.mock.lockPill")}</div>
            <div className="rounded-[26px] border-8 border-black/60 bg-black/60">
              <div className="rounded-[18px] bg-white p-5 text-[#1C1733]">
                <div className="font-heading text-[15px] font-bold">{t("aivoPad.hero.mock.greeting")}</div>
                <div className="mt-1 text-[12px] text-[#8A82A0]">{t("aivoPad.hero.mock.step")}</div>
                <div className="mt-4 space-y-2">
                  {(["80%", "55%"] as const).map((w, i) => (
                    <div key={w} className="h-2 overflow-hidden rounded-full bg-[#EFEAF8]">
                      <div className={`h-full rounded-full ${i === 0 ? "bg-primary" : "bg-teal-500"}`} style={{ width: w }} />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FINAL CTA */}
      <section className="relative overflow-hidden bg-gradient-to-br from-primary to-primary-dark">
        <div aria-hidden className="pointer-events-none absolute inset-0 [background-image:radial-gradient(#fff_1px,transparent_1px)] [background-size:26px_26px] opacity-[0.07]" />
        <div className="relative mx-auto max-w-[920px] px-6 py-20 text-center text-white">
          <h2 className="font-heading text-[36px] font-bold leading-tight text-white sm:text-[42px]">{t("finalCta.title")}</h2>
          <p className="mx-auto mt-3 max-w-xl text-[17px] leading-relaxed text-white/85">{t("finalCta.body")}</p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link href="/signup" className="inline-flex items-center gap-2 rounded-pill bg-white px-7 py-3.5 font-heading text-[17px] font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-primary">{t("finalCta.cta")} <ArrowRight className="size-[18px]" aria-hidden /></Link>
            <Link href="/contact" className="inline-flex items-center gap-2 rounded-pill border-[1.5px] border-white/40 px-7 py-3.5 font-heading text-[17px] font-semibold text-white hover:bg-white/10">{t("common.talkToTeam")}</Link>
          </div>
          <p className="mt-4 text-[13px] text-white/70">{t("finalCta.subtext")}</p>
          <AppStoreBadges />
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

function Section({ title, sub, children }: Readonly<{ title: string; sub: string; children: React.ReactNode }>) {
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
