import Image from "next/image";
import Link from "next/link";
import { ArrowRight, BookOpen, GraduationCap, School, Play } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { localePath } from "@/i18n/config";
import { homeCopy } from "./PublicSite";
import s from "./PublicSite.module.css";

export async function PublicHome({ locale }: { locale: string }) {
  const copy = homeCopy(locale);
  const nav = await getTranslations("marketing.nav");
  const destinations = [
    { href: "/families", Icon: BookOpen, label: nav("groups.families"), detail: copy.family },
    { href: "/institutions/schools-districts", Icon: School, label: nav("items.schoolsDistricts"), detail: copy.school },
    { href: "/institutions/special-education", Icon: GraduationCap, label: nav("items.specialEducation"), detail: copy.support },
  ];
  return (
    <div className={s.home}>
      <section className={s.hero}>
        <div className={s.intro}>
          <strong>{copy.topic}</strong>
          <h1>{copy.title}</h1>
          <p>{copy.description}</p>
          <div className={s.actions}>
            <Link href={localePath(locale, "/platform/tour#preview")} className={s.action}>
              <Play size={18} aria-hidden />{copy.lesson}
            </Link>
            <Link href={localePath(locale, "/tutors")}>{copy.explore}</Link>
          </div>
        </div>
        <Image src="/gate3/elementary.webp" className={s.photo} alt={copy.photo}
          width={1000} height={667} priority unoptimized />
      </section>
      <h2>{copy.paths}</h2>
      <div className={s.paths}>
        {destinations.map(({ Icon, href, label, detail }) => (
          <Link key={href} className={s.tile} href={localePath(locale, href)}>
            <span className={s.symbol}><Icon size={26} aria-hidden /></span>
            <span><strong>{label}</strong>{detail}</span>
            <ArrowRight size={20} aria-hidden />
          </Link>
        ))}
      </div>
    </div>
  );
}
