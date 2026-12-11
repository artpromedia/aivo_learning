/**
 * Full-text help search over the published catalog.
 *
 * Self-contained (no external search dependency): an in-memory inverted-ish index
 * with field weighting, synonym expansion, phrase matching, typo tolerance
 * (bounded edit distance), relevance ranking, locale + audience filtering, and
 * match highlighting. PostgreSQL FTS is the documented production upgrade path
 * (see packages/db help_articles tsvector migration); the public contract here
 * stays the same.
 */
import { articleBodyText, stripInline, type HelpArticle, type HelpAudience } from "@/content/types";
import { CATEGORIES, getCategoryById } from "@/content/categories";
import { listPublicArticles, listVisibleArticles, type Viewer, PUBLIC_VIEWER } from "@/content/source";
import { expandQuery } from "./synonyms";

export interface SearchResult {
  slug: string;
  title: string;
  summary: string;
  categoryId: string;
  categoryTitle: string;
  categorySlug: string;
  audiences: HelpAudience[];
  updatedAt?: string;
  score: number;
  /** Best matching excerpt with the matched terms wrapped in <mark>…</mark>. */
  highlight: string;
}

export interface SearchOptions {
  locale?: string;
  /** Restrict to a single category (scoped category search). */
  categoryId?: string;
  /** Restrict to articles relevant to an audience/role. */
  audience?: HelpAudience;
  viewer?: Viewer;
  limit?: number;
}

const FIELD_WEIGHTS = { title: 8, tags: 6, summary: 4, category: 3, audience: 2, body: 1 };

export function normalize(s: string): string {
  return s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");
}

export function tokenize(s: string): string[] {
  return normalize(s).split(/[^a-z0-9]+/).filter((t) => t.length > 1);
}

/** Bounded Levenshtein distance (early-exits beyond `max`). */
export function editDistance(a: string, b: string, max = 1): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const curr = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const v = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      curr.push(v);
      if (v < best) best = v;
    }
    if (best > max) return max + 1;
    prev = curr;
  }
  return prev[b.length];
}

interface IndexedDoc {
  article: HelpArticle;
  titleTokens: string[];
  tagTokens: string[];
  summaryTokens: string[];
  categoryTokens: string[];
  audienceTokens: string[];
  bodyTokens: string[];
  vocab: Set<string>;
  bodyText: string;
}

let CACHE: { docs: IndexedDoc[]; signature: string } | null = null;

function buildIndex(articles: HelpArticle[]): IndexedDoc[] {
  return articles.map((article) => {
    const category = getCategoryById(article.categoryId);
    const bodyText = articleBodyText(article);
    const titleTokens = tokenize(article.title);
    const tagTokens = article.tags.flatMap(tokenize);
    const summaryTokens = tokenize(article.summary);
    const categoryTokens = tokenize(category?.title ?? "");
    const audienceTokens = article.audiences.flatMap((a) => tokenize(a));
    const bodyTokens = tokenize(bodyText);
    const vocab = new Set<string>([...titleTokens, ...tagTokens, ...summaryTokens, ...categoryTokens, ...audienceTokens, ...bodyTokens]);
    return { article, titleTokens, tagTokens, summaryTokens, categoryTokens, audienceTokens, bodyTokens, vocab, bodyText };
  });
}

function getIndex(viewer: Viewer): IndexedDoc[] {
  const articles = viewer === PUBLIC_VIEWER ? listPublicArticles() : listVisibleArticles(viewer);
  const signature = `${viewer.authenticated}|${viewer.internal}|${articles.length}`;
  if (!CACHE || CACHE.signature !== signature) {
    CACHE = { docs: buildIndex(articles), signature };
  }
  return CACHE.docs;
}

function countMatches(tokens: string[], terms: Set<string>): number {
  let n = 0;
  for (const t of tokens) if (terms.has(t)) n++;
  return n;
}

/** Fuzzy match count: tokens within edit distance 1 of any query term (len ≥ 4). */
function fuzzyMatches(tokens: string[], queryTokens: string[]): number {
  let n = 0;
  for (const qt of queryTokens) {
    if (qt.length < 4) continue;
    for (const t of tokens) {
      if (t === qt) continue;
      if (Math.abs(t.length - qt.length) <= 1 && editDistance(t, qt, 1) <= 1) { n++; break; }
    }
  }
  return n;
}

export function search(query: string, options: SearchOptions = {}): SearchResult[] {
  const viewer = options.viewer ?? PUBLIC_VIEWER;
  const limit = options.limit ?? 20;
  const queryTokens = tokenize(query);
  if (queryTokens.length === 0) return [];

  const expanded = expandQuery(queryTokens, query);
  const phrase = normalize(query).trim();
  const docs = getIndex(viewer);

  const scored: SearchResult[] = [];
  for (const doc of docs) {
    const a = doc.article;
    if (options.locale && a.locale !== options.locale) continue;
    if (options.categoryId && a.categoryId !== options.categoryId) continue;
    if (options.audience && !a.audiences.includes(options.audience) && !a.audiences.includes("public")) continue;

    let score = 0;
    score += FIELD_WEIGHTS.title * countMatches(doc.titleTokens, expanded);
    score += FIELD_WEIGHTS.tags * countMatches(doc.tagTokens, expanded);
    score += FIELD_WEIGHTS.summary * countMatches(doc.summaryTokens, expanded);
    score += FIELD_WEIGHTS.category * countMatches(doc.categoryTokens, expanded);
    score += FIELD_WEIGHTS.audience * countMatches(doc.audienceTokens, expanded);
    score += FIELD_WEIGHTS.body * Math.min(countMatches(doc.bodyTokens, expanded), 6);

    // Phrase boosts.
    if (phrase.length >= 4) {
      if (normalize(a.title).includes(phrase)) score += 20;
      else if (normalize(a.summary).includes(phrase)) score += 8;
      else if (doc.bodyText && normalize(doc.bodyText).includes(phrase)) score += 4;
    }

    // Exact title match wins decisively.
    if (normalize(a.title) === phrase) score += 40;

    // Typo tolerance — only when there were no direct hits, to keep precision.
    if (score === 0) {
      const fuzz = fuzzyMatches([...doc.titleTokens, ...doc.tagTokens, ...doc.summaryTokens], queryTokens);
      if (fuzz > 0) score += 2 * fuzz;
    }

    if (score > 0) {
      const category = getCategoryById(a.categoryId);
      scored.push({
        slug: a.slug,
        title: a.title,
        summary: a.summary,
        categoryId: a.categoryId,
        categoryTitle: category?.title ?? "",
        categorySlug: category?.slug ?? "",
        audiences: a.audiences,
        updatedAt: a.updatedAt,
        score,
        highlight: highlight(doc, expanded, phrase),
      });
    }
  }

  scored.sort((x, y) => y.score - x.score || (y.updatedAt ?? "").localeCompare(x.updatedAt ?? ""));
  return scored.slice(0, limit);
}

/** Build a highlighted excerpt around the first matched term. */
function highlight(doc: IndexedDoc, terms: Set<string>, phrase: string): string {
  const source = stripInline(doc.article.summary) || stripInline(doc.bodyText);
  const text = source.replace(/\s+/g, " ").trim();
  const lower = text.toLowerCase();

  let idx = phrase.length >= 4 ? lower.indexOf(phrase) : -1;
  if (idx === -1) {
    for (const term of terms) {
      const i = lower.indexOf(term);
      if (i !== -1) { idx = i; break; }
    }
  }
  const start = idx === -1 ? 0 : Math.max(0, idx - 40);
  const excerpt = text.slice(start, start + 180).trim();
  const prefix = start > 0 ? "…" : "";
  const suffix = start + 180 < text.length ? "…" : "";
  return prefix + markTerms(excerpt, terms) + suffix;
}

/** Wrap whole-word term matches in <mark>. Escapes HTML first (XSS-safe). */
export function markTerms(text: string, terms: Set<string>): string {
  const escaped = text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
  const sorted = Array.from(terms).filter((t) => t.length > 1).sort((a, b) => b.length - a.length);
  if (sorted.length === 0) return escaped;
  const pattern = sorted.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  try {
    return escaped.replace(new RegExp(`\\b(${pattern})\\b`, "gi"), "<mark>$1</mark>");
  } catch {
    return escaped;
  }
}

/** Title/question suggestions for the as-you-type box. */
export function suggest(query: string, viewer: Viewer = PUBLIC_VIEWER, limit = 6, scope: Pick<SearchOptions, "audience" | "categoryId" | "locale"> = {}): { slug: string; title: string; categorySlug: string }[] {
  const q = normalize(query).trim();
  if (q.length < 2) return [];
  const docs = getIndex(viewer);
  const expanded = expandQuery(tokenize(query), query);
  const starts: typeof docs = [];
  const contains: typeof docs = [];
  const fuzzy: typeof docs = [];
  for (const d of docs) {
    if (scope.locale && d.article.locale !== scope.locale) continue;
    if (scope.categoryId && d.article.categoryId !== scope.categoryId) continue;
    if (scope.audience && !d.article.audiences.includes(scope.audience) && !d.article.audiences.includes("public")) continue;
    const t = normalize(d.article.title);
    if (t.startsWith(q)) starts.push(d);
    else if (t.includes(q) || countMatches([...d.titleTokens, ...d.tagTokens], expanded) > 0) contains.push(d);
    else if (fuzzyMatches(d.titleTokens, tokenize(query)) > 0) fuzzy.push(d);
  }
  return [...starts, ...contains, ...fuzzy].slice(0, limit).map((d) => ({
    slug: d.article.slug,
    title: d.article.title,
    categorySlug: getCategoryById(d.article.categoryId)?.slug ?? "",
  }));
}

/** For an empty/failed search, suggest categories whose title/desc match best. */
export function suggestedCategories(query: string, limit = 4) {
  const tokens = tokenize(query);
  const expanded = expandQuery(tokens, query);
  return CATEGORIES.map((c) => {
    const hay = tokenize(`${c.title} ${c.description} ${c.shortTitle ?? ""}`);
    const score = countMatches(hay, expanded);
    return { category: c, score };
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.category);
}

/** Reset the in-memory index (called by the admin on publish/cache invalidation). */
export function invalidateSearchIndex(): void {
  CACHE = null;
}
