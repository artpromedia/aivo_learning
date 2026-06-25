import { notFound } from "next/navigation";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ChevronLeft } from "lucide-react";

type Card = { emoji: string; title: string; body: string; cta: string };

function slugify(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

export default async function CaregiverResourceDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const t = await getTranslations("caregiver.resources");
  const cards = (t.raw("cards") as Card[]) ?? [];
  const item = cards.find((c) => slugify(c.title) === slug);
  if (!item) notFound();

  return (
    <div>
      <Link href="/caregiver/resources" className="inline-flex items-center gap-1.5 text-[13px] font-bold text-primary hover:underline">
        <ChevronLeft className="size-4" aria-hidden /> {t("title")}
      </Link>
      <div className="mt-3 flex items-center gap-3">
        <span className="grid size-11 place-items-center rounded-[12px] bg-white text-xl shadow-card">{item.emoji}</span>
        <h1 className="font-heading text-[26px] font-bold text-ink">{item.title}</h1>
      </div>
      <article className="mt-5 max-w-[700px] rounded-[18px] border border-default bg-card p-6 shadow-card">
        <p className="text-[15px] leading-relaxed text-ink-2">{item.body.replace(/\{learner\}/g, "your learner")}</p>
      </article>
    </div>
  );
}
