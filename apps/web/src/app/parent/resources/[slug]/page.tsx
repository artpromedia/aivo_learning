import { ParentPageSurface } from "@/components/parent/ParentPageSurface";
import { notFound } from "next/navigation";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ChevronLeft } from "lucide-react";
import {
  LIBRARY_GUIDE_KEYS,
  RECOMMENDED_GUIDE_KEYS,
  resolveGuide,
  withStableKeys,
  type GuideArticle,
} from "@/lib/parent-resource-guides";
import { PrintGuideButton } from "@/components/parent/views/PrintGuideButton";

type Item = { title: string; desc: string; cat: string };

export default async function ParentResourceDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const t = await getTranslations("parent.resources");
  const recommended = withStableKeys((t.raw("recommended") as Item[]) ?? [], RECOMMENDED_GUIDE_KEYS);
  const list = withStableKeys((t.raw("list") as Item[]) ?? [], LIBRARY_GUIDE_KEYS);
  const item = resolveGuide(slug, [...recommended, ...list]);
  if (!item) notFound();

  const category = t(`categories.${item.cat as "all"}` as "categories.all");
  // The written guide body. Missing article (a locale gap or an item added to
  // the catalog before its article) degrades to the one-line description
  // rather than a 500 — the page must never be worse than the old stub.
  let article: GuideArticle | null = null;
  try {
    const raw = t.raw(`articles.${item.key}` as "articles") as unknown as GuideArticle;
    if (raw && typeof raw === "object" && Array.isArray(raw.sections)) article = raw;
  } catch {
    article = null;
  }

  return (
    <ParentPageSurface><div>
      <Link
        href="/parent/resources"
        className="inline-flex items-center gap-1.5 text-sm font-bold text-action hover:underline print:hidden"
      >
        <ChevronLeft className="size-4" aria-hidden /> {t("title")}
      </Link>
      <h1 className="mt-3 font-heading text-2xl font-bold text-ink">{item.title}</h1>
      <div className="mt-2 flex items-center gap-3">
        <span className="inline-block rounded-sm bg-action/10 px-2.5 py-1 text-xs font-extrabold text-action">
          {category}
        </span>
        {item.cat === "downloads" ? <PrintGuideButton label={t("printGuide")} /> : null}
      </div>
      <article className="mt-6 max-w-[880px] rounded-lg border border-default bg-card p-6 shadow-none print:border-0 print:p-0 print:shadow-none">
        {article ? (
          <>
            <p className="text-base leading-relaxed text-ink-2">{article.intro}</p>
            {article.sections.map((s) => (
              <section key={s.heading} className="mt-5">
                <h2 className="font-heading text-lg font-bold text-ink">{s.heading}</h2>
                <p className="mt-1.5 text-base leading-relaxed text-ink-2">{s.body}</p>
              </section>
            ))}
            <aside className="mt-6 rounded-lg border border-action/20 bg-action/5 p-4">
              <div className="text-xs font-extrabold uppercase tracking-wide text-action">
                {t("articleTakeaway")}
              </div>
              <p className="mt-1 text-sm font-bold leading-relaxed text-ink">{article.takeaway}</p>
            </aside>
          </>
        ) : (
          <p className="text-base leading-relaxed text-ink-2">{item.desc}</p>
        )}
      </article>
    </div></ParentPageSurface>
  );
}
