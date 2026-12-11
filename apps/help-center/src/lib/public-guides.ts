import { getCategoryById, getCategory, listPublicArticles } from "@/content/source";
import { search } from "@/lib/search";
import { publicRole, queryText } from "@/lib/public-filters";

type Params = { q?: unknown; category?: unknown; audience?: unknown };

/** Keep requests for other UI languages usable while the guide catalog is English. */
export function publicScope(params: Params, locale: string) {
  const category = typeof params.category === "string" ? getCategory(params.category) : undefined;
  const audience = publicRole(params.audience);
  const language = listPublicArticles().some((a) => a.locale === locale) ? locale : "en";
  return { category, audience, language };
}

export function findGuides(params: Params, locale: string) {
  const query = queryText(params.q);
  const { category, audience, language } = publicScope(params, locale);
  const results = query
    ? search(query, { locale: language, audience, categoryId: category?.id, limit: 30 })
    : (audience || category) ? listPublicArticles().filter((a) =>
        a.locale === language && (!category || a.categoryId === category.id) &&
        (!audience || a.audiences.includes(audience) || a.audiences.includes("public"))
      ).map((a) => ({
        slug: a.slug, title: a.title, summary: a.summary, updatedAt: a.updatedAt,
        categoryTitle: getCategoryById(a.categoryId)?.title ?? "",
      })) : [];
  return { query, category, audience, language, results };
}
