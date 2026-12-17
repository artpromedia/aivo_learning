import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeft, ArrowRight, CalendarDays, Clock } from "lucide-react";
import { dirForLocale, localePath } from "@/i18n/config";
import styles from "./BlogPages.module.css";

const PATH = "/blog";
const PHOTOS = ["elementary", "middle", "early-primary", "high-school", "preschool"] as const;

export interface PublicBlogPostSummary {
  id: string;
  slug: string;
  tag: string;
  title: string;
  excerpt: string;
  authorName: string;
  readMinutes: number;
  publishedAt: Date | string | null;
  createdAt?: Date | string | null;
}

const fmtDate = (d: Date | string | null | undefined) =>
  d ? new Date(d).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }) : "";

export async function BlogIndex({
  posts,
  topics,
  topic,
}: {
  posts: PublicBlogPostSummary[];
  topics: string[];
  topic: string;
}) {
  const locale = await getLocale();
  const dir = dirForLocale(locale);
  const t = await getTranslations("marketing.pages.blog");
  const tc = await getTranslations("marketing.common");
  const hero = t.raw("hero") as { eyebrow: string; title: string; sub: string };
  const [featured, ...rest] = topic ? posts.filter((p) => p.tag === topic) : posts;

  return (
    <div className={styles.page} lang={locale} dir={dir}>
      <div className={styles.container}>
        <section className={styles.hero}>
          <nav aria-label="Breadcrumb" className={styles.breadcrumb}>
            <Link href={localePath(locale, "/")}>{tc("home")}</Link>
            <span aria-hidden>/</span>
            <span aria-current="page">{t("breadcrumb")}</span>
          </nav>
          <p className={styles.eyebrow}>{hero.eyebrow}</p>
          <h1>{hero.title}</h1>
          <p>{hero.sub}</p>
        </section>

        {topics.length > 1 && (
          <nav aria-label={t("breadcrumb")} className={styles.topics}>
            {["", ...topics].map((tag) => (
              <Link
                key={tag}
                className={styles.topicLink}
                href={tag ? `${localePath(locale, PATH)}?topic=${encodeURIComponent(tag)}` : localePath(locale, PATH)}
                aria-current={topic === tag ? "page" : undefined}
              >
                {tag || t("breadcrumb")}
              </Link>
            ))}
          </nav>
        )}

        {posts.length === 0 ? (
          <div className={styles.empty}>{tc("noPostsYet")}</div>
        ) : (
          <>
            {featured && (
              <Link href={localePath(locale, `${PATH}/${featured.slug}`)} className={styles.featured}>
                <Image
                  src={`/gate3/${PHOTOS[0]}.webp`}
                  alt=""
                  width={1000}
                  height={700}
                  className={styles.featuredImg}
                  unoptimized
                />
                <div className={styles.featuredBody}>
                  <span className={styles.tag}>{featured.tag}</span>
                  <h2>{featured.title}</h2>
                  <p className={styles.excerpt}>{featured.excerpt}</p>
                  <span className={styles.meta}>
                    {fmtDate(featured.publishedAt)} · {t("readTime", { n: featured.readMinutes })}{" "}
                    <ArrowRight size={16} aria-hidden />
                  </span>
                </div>
              </Link>
            )}

            <div className={styles.grid}>
              {rest.map((post, index) => (
                <Link key={post.id} href={localePath(locale, `${PATH}/${post.slug}`)} className={styles.postCard}>
                  <Image
                    src={`/gate3/${PHOTOS[(index + 1) % PHOTOS.length]}.webp`}
                    alt=""
                    width={1000}
                    height={700}
                    className={styles.cardImg}
                    unoptimized
                  />
                  <div className={styles.cardBody}>
                    <span className={styles.tag}>{post.tag}</span>
                    <h3>{post.title}</h3>
                    <p className={styles.excerpt}>{post.excerpt}</p>
                    <div className={styles.meta}>
                      {fmtDate(post.publishedAt)} · {t("readTime", { n: post.readMinutes })}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function sanitizeArticleBody(node: React.ReactNode): React.ReactNode {
  if (Array.isArray(node)) return node.map(sanitizeArticleBody);
  if (!React.isValidElement(node)) return node;
  const props = node.props as { className?: string; children?: React.ReactNode };
  const nextClass =
    typeof props.className === "string"
      ? props.className.replace(/\S*\[#[0-9a-f]{3,8}\]\S*/gi, "").replace(/\s+/g, " ").trim()
      : props.className;
  const nextChildren = props.children !== undefined ? sanitizeArticleBody(props.children) : props.children;
  if (nextClass === props.className && nextChildren === props.children) return node;
  return React.cloneElement(node as React.ReactElement<{ className?: string }>, { className: nextClass }, nextChildren);
}

export async function BlogArticle({
  post,
  body,
}: {
  post: PublicBlogPostSummary;
  body: React.ReactNode;
}) {
  const locale = await getLocale();
  const dir = dirForLocale(locale);
  const t = await getTranslations("marketing.pages.blog");
  const tc = await getTranslations("marketing.common");
  const published = post.publishedAt ?? post.createdAt;

  return (
    <div className={styles.page} lang={locale} dir={dir}>
      <div className={styles.articleContainer}>
        <section className={styles.hero}>
          <nav aria-label="Breadcrumb" className={styles.breadcrumb}>
            <Link href={localePath(locale, "/")}>{tc("home")}</Link>
            <span aria-hidden>/</span>
            <Link href={localePath(locale, PATH)}>{t("breadcrumb")}</Link>
            <span aria-hidden>/</span>
            <span aria-current="page">{post.tag}</span>
          </nav>
          <p className={styles.eyebrow}>{post.tag}</p>
          <h1>{post.title}</h1>
          {post.excerpt ? <p>{post.excerpt}</p> : null}
          <div className={styles.meta}>
            <span>{post.authorName}</span>
            <span className={styles.metaItem}>
              <CalendarDays size={15} aria-hidden /> {fmtDate(published)}
            </span>
            <span className={styles.metaItem}>
              <Clock size={15} aria-hidden /> {t("readTime", { n: post.readMinutes })}
            </span>
          </div>
        </section>

        <article className={styles.articleCard}>
          {sanitizeArticleBody(body)}
          <div className={styles.backBar}>
            <Link href={localePath(locale, PATH)} className={styles.backLink}>
              <ArrowLeft size={16} aria-hidden /> {t("breadcrumb")}
            </Link>
          </div>
        </article>
      </div>
    </div>
  );
}
