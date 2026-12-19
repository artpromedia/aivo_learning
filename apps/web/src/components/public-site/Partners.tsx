import Image from "next/image";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowRight, BookOpen, HeartHandshake, Landmark, MessageCircle, Users } from "lucide-react";
import { dirForLocale, localePath } from "@/i18n/config";
import { partners } from "@/components/gate3/institutionsContent";
import { IntakeForm } from "@/components/marketing/intake/IntakeForm";
import styles from "./Partners.module.css";

const PARTNER_EMAIL = "hello@aivolearning.com";

const PARTNER_ICONS = {
  "heart-handshake": HeartHandshake,
  users: Users,
  landmark: Landmark,
  "book-open": BookOpen,
  "message-circle": MessageCircle,
} as const;

const CANONICAL_PARTNER_ANCHORS = [
  "providers",
  "foundations",
  "government",
  "referral",
  "research",
] as const;

function anchorForRoleHref(href: string, index: number): string | undefined {
  const lower = href.toLowerCase();
  for (const anchor of CANONICAL_PARTNER_ANCHORS) {
    if (lower.includes(anchor)) return anchor;
  }
  return CANONICAL_PARTNER_ANCHORS[index];
}

export async function PartnersHub() {
  const locale = await getLocale();
  const dir = dirForLocale(locale);

  if (locale === "en") {
    return (
      <div className={styles.page} lang="en" dir="ltr">
        <section className={styles.hero}>
          <div className={styles.intro}>
            <p className={styles.eyebrow}>Partners</p>
            <h1>What could we do together?</h1>
            <p>
              Tell us about the families you work with and the question you want to explore. Choose
              the conversation closest to your work.
            </p>
            <div className={styles.links}>
              <a href="#paths" className={styles.primary}>
                Explore partnerships
              </a>
              <Link href="/partners/enquiry">Make an enquiry</Link>
            </div>
          </div>
          <Image
            src="/gate3/middle.webp"
            alt="A middle-school student comparing colored tiles on a desk."
            width={1000}
            height={667}
            priority
            unoptimized
          />
        </section>

        <div className={styles.sections}>
          <section id="paths">
            <h2>Find your starting point</h2>
            <div className={styles.directory}>
              <nav className={styles.dirNav} aria-label="Partnership types">
                {partners.map(({ id, label, icon }) => {
                  const Icon = PARTNER_ICONS[icon];
                  return (
                    <a href={`#${id}`} key={id}>
                      <Icon aria-hidden size={20} />
                      <span>{label}</span>
                    </a>
                  );
                })}
              </nav>
              <div className={styles.topics}>
                {partners.map(({ id, label, title, body }) => (
                  <article key={id} id={id} className={styles.topicCard}>
                    <p className={styles.topicLabel}>{label}</p>
                    <h3>{title}</h3>
                    <p>{body}</p>
                    <Link
                      className={styles.cardLink}
                      href={`/partners/enquiry?topic=${id}#intake`}
                      aria-label={`Start this conversation about ${label.toLowerCase()}`}
                    >
                      Start this conversation <ArrowRight size={20} aria-hidden />
                    </Link>
                  </article>
                ))}
              </div>
            </div>
          </section>

          <section className={styles.card}>
            <h2>Planning a school pilot instead?</h2>
            <div className={styles.links}>
              <Link href="/institutions/schools-districts" className={styles.primary}>
                Explore school planning
              </Link>
              <Link href="/trust/evidence">Review the evidence</Link>
            </div>
          </section>
        </div>
      </div>
    );
  }

  const t = await getTranslations("marketing.gtm.partners");
  const roles = t.raw("roles") as { title: string; body: string; href: string }[];
  const assignedAnchors = new Set<string>();

  return (
    <div className={styles.page} lang={locale} dir={dir}>
      <section className={`${styles.hero} ${styles.heroSingle}`}>
        <div className={styles.intro}>
          <p className={styles.eyebrow}>{t("hero.eyebrow")}</p>
          <h1>{t("hero.title")}</h1>
          <p>{t("hero.lede")}</p>
          <div className={styles.links}>
            <Link href={localePath(locale, "/partners/enquiry")} className={styles.primary}>
              {t("close.title")}
            </Link>
          </div>
        </div>
      </section>

      <div className={styles.sections}>
        <section id="paths">
          <div className={styles.roleGrid}>
            {roles.map((role, idx) => {
              const candidate = anchorForRoleHref(role.href, idx);
              const id = candidate && !assignedAnchors.has(candidate) ? candidate : undefined;
              if (id) assignedAnchors.add(id);
              return (
                <article key={role.title} id={id} className={styles.topicCard}>
                  <h3>{role.title}</h3>
                  <p>{role.body}</p>
                  <Link href={localePath(locale, role.href)} className={styles.cardLink}>
                    {role.title} <ArrowRight size={18} aria-hidden />
                  </Link>
                </article>
              );
            })}
          </div>
          {CANONICAL_PARTNER_ANCHORS.filter((a) => !assignedAnchors.has(a)).map((missing) => (
            <span key={missing} id={missing} aria-hidden="true" />
          ))}
        </section>
      </div>
    </div>
  );
}

export async function PartnersEnquiry() {
  const locale = await getLocale();
  const dir = dirForLocale(locale);
  const t = await getTranslations("marketing.gtm.enquiry");

  if (locale === "en") {
    return (
      <div className={styles.page} lang="en" dir="ltr">
        <section className={`${styles.hero} ${styles.heroSingle}`}>
          <div className={styles.intro}>
            <p className={styles.eyebrow}>Partner enquiry</p>
            <h1>Tell us about your project.</h1>
            <p>
              Describe your organization and the collaboration you have in mind. Aivo will review
              your request before any partnership is agreed.
            </p>
          </div>
        </section>

        <div className={styles.sections}>
          <section id="intake" className={styles.intakeGrid}>
            <aside className={styles.card}>
              <p className={styles.topicLabel}>Before you start</p>
              <h2>What to bring to a conversation</h2>
              <ul className={styles.list}>
                <li>The community your organization serves</li>
                <li>What you hope to contribute</li>
                <li>Who would review a proposal</li>
              </ul>
              <div className={styles.links}>
                <Link href="/partners">Compare partnership types</Link>
              </div>
            </aside>
            <div className={styles.intakeWrap}>
              <h2>Organization details</h2>
              <IntakeForm kind="partner" fallbackEmail={PARTNER_EMAIL} subjectLine={t("emailSubject")} />
            </div>
          </section>
        </div>
      </div>
    );
  }

  const ti = await getTranslations("marketing.gtm.enquiry.intake");
  const tc = await getTranslations("marketing.cta");
  const fields = t.raw("fields") as string[];

  return (
    <div className={styles.page} lang={locale} dir={dir}>
      <section className={`${styles.hero} ${styles.heroSingle}`}>
        <div className={styles.intro}>
          <p className={styles.eyebrow}>{t("hero.eyebrow")}</p>
          <h1>{t("hero.title")}</h1>
          <p>{t("hero.lede")}</p>
          <div className={styles.links}>
            <a href="#intake" className={styles.primary}>
              {tc("explorePartnership")}
            </a>
          </div>
        </div>
      </section>

      <div className={styles.sections}>
        <section id="intake" className={styles.intakeGrid}>
          <aside className={styles.card}>
            <p className={styles.topicLabel}>{ti("eyebrow")}</p>
            <h2>{ti("title")}</h2>
            <p>{ti("body")}</p>
            <h3>{t("fieldsTitle")}</h3>
            <ul className={styles.list}>
              {fields.map((field) => (
                <li key={field}>{field}</li>
              ))}
            </ul>
            <p className={styles.note}>{t("confirmationNote")}</p>
          </aside>
          <div className={styles.intakeWrap}>
            <IntakeForm kind="partner" fallbackEmail={PARTNER_EMAIL} subjectLine={t("emailSubject")} />
          </div>
        </section>

        <section className={styles.card}>
          <h2>{t("close.title")}</h2>
          <p>{t("close.body")}</p>
          <div className={styles.links}>
            <a href="#intake" className={styles.primary}>
              {tc("explorePartnership")}
            </a>
          </div>
        </section>
      </div>
    </div>
  );
}
