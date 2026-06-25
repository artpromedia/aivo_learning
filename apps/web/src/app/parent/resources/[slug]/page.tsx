import { notFound } from "next/navigation";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ChevronLeft } from "lucide-react";

type Item = { title: string; desc: string; cat: string };

function slugify(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

export default async function ParentResourceDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const t = await getTranslations("parent.resources");
  const recommended = (t.raw("recommended") as Item[]) ?? [];
  const list = (t.raw("list") as Item[]) ?? [];
  const all = [...recommended, ...list];
  const item = all.find((r) => slugify(r.title) === slug);
  if (!item) notFound();

  const category = t(`categories.${item.cat as "all"}` as "categories.all");

  return (
    <div>
      <Link href="/parent/resources" className="inline-flex items-center gap-1.5 text-[13px] font-bold text-primary hover:underline">
        <ChevronLeft className="size-4" aria-hidden /> {t("title")}
      </Link>
      <h1 className="mt-3 font-heading text-[28px] font-bold text-ink">{item.title}</h1>
      <span className="mt-2 inline-block rounded-pill bg-primary/10 px-2.5 py-1 text-[11px] font-extrabold text-primary-dark">{category}</span>
      <article className="mt-5 max-w-[700px] rounded-[18px] border border-default bg-card p-6 shadow-card">
        <p className="text-[15px] leading-relaxed text-ink-2">{item.desc}</p>
      </article>
    </div>
  );
}
