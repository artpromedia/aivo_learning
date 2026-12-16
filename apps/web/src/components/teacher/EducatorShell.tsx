"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { CalendarDays, ClipboardCheck, FolderOpen, House, LogOut, MessagesSquare, Target, UserRound, Users } from "lucide-react";
import { initialsFrom } from "@aivo/identity-display";
import { webDestinations } from "@aivo/nav-registry";
import { SignOutForm } from "@/components/auth/SignOutForm";
import { AivoLogo } from "@/components/brand/AivoLogo";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { Avatar } from "@/components/primitives/Avatar";
import { Popover } from "@/components/primitives/Popover";
import { useNavBadges } from "@/components/shell/useNavBadges";
import { isValidLocale, localePath, stripLocalePrefix } from "@/i18n/config";
import { roleSettings } from "@/lib/auth/roles";
import labels from "./educator-labels.json";
import styles from "./EducatorShell.module.css";

type Educator = "teacher" | "therapist";
const classwork = ["assignments", "quizzes", "gradebook", "syllabus"];

// Group existing registry destinations. Keep every other web destination in the
// account menu. Mobile-only items (including the native calendar) stay out.
function navigation(role: Educator, words: typeof labels.en) {
  const routes = webDestinations(role);
  const entries = role === "teacher" ? [
    { id: "home", Icon: House, label: words.today },
    { id: "students", Icon: Users, label: words.myClass },
    { id: "assignments", Icon: FolderOpen, label: words.classwork },
    { id: "review-queue", Icon: ClipboardCheck, label: words.review },
    { id: "messages", Icon: MessagesSquare },
  ] : [
    { id: "home", Icon: House, label: words.today },
    { id: "caseload", Icon: Users },
    { id: "sessions", Icon: CalendarDays },
    { id: "goals", Icon: Target, label: words.goals },
    { id: "messages", Icon: MessagesSquare },
  ];
  const primary = entries.flatMap(entry => {
    const destination = routes.find(item => item.id === entry.id);
    return destination ? [{ ...entry, destination }] : [];
  });
  const other = routes.filter(item => !entries.some(entry => entry.id === item.id));
  return { primary, other, routes };
}

function currentSection(role: Educator, path: string) {
  const [, , page] = path.split("/");
  if (!page) return "home";
  if (role === "teacher") {
    if (classwork.includes(page)) return "assignments";
    if (page === "learners") return "students";
  } else {
    if (page === "clients") return "caseload";
    if (page === "notes") return "sessions";
  }
  return page;
}

/** These two panels per role already have separate, authorized URLs. Never
 * infer permission for plan, team or assessment reads from a learner ID. */
function RecordLinks({ role, path, label }: { role: Educator; path: string; label: string }) {
  const t = useTranslations();
  const locale = useLocale();
  const match = role === "teacher"
    ? /^(\/teacher\/students\/[^/]+)\/(work|adaptive)$/.exec(path)
    : /^(\/therapist\/clients\/[^/]+)\/(adaptive-care|adaptive)$/.exec(path);
  if (!match) return null;
  const panels = role === "teacher"
    ? [["adaptive", t("brain.teacher.title")], ["work", t("scratchPadReview.title")]]
    : [["adaptive-care", t("careAdaptive.page.overviewSectionTitle")], ["adaptive", t("brain.therapist.title")]];
  return (
    <nav className={styles.tabs} aria-label={label}>
      {panels.map(([slug, title]) => (
        <Link key={slug} href={localePath(locale, match[1] + "/" + slug)} prefetch={false}
          aria-current={slug === match[2] ? "page" : undefined}>{title}</Link>
      ))}
    </nav>
  );
}

export function EducatorShell({ role, name, avatarUrl, children }: {
  role: Educator;
  name: string;
  avatarUrl?: string;
  children: ReactNode;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const words = isValidLocale(locale) ? labels[locale] : labels.en;
  const { path } = stripLocalePrefix(usePathname() ?? "");
  const { primary, other, routes } = navigation(role, words);
  const active = currentSection(role, path);
  const badgeFor = useNavBadges(role);
  const initials = initialsFrom(name);
  const displayName = name || t("auth.shell.displayNameFallback");
  return (
    <div className={`theme-workspace ${styles.shell}`} data-aivo-workspace={role} data-educator-shell>
      <a href="#main" className={styles.skip}>{t("nav.skipToContent")}</a>
      <header className={styles.header}>
        <Link href={localePath(locale, "/" + role)} className={styles.brand}>
          <AivoLogo className={styles.logo} />
        </Link>
        <div className={styles.tools}>
          <LanguageSwitcher variant="ghost" compact="belowLg" />
          <Popover
            buttonAriaLabel={t("auth.shell.signedInAs", { name: displayName })}
            buttonClassName={styles.account}
            className={styles.menu}
            button={initials || avatarUrl ? (
              <Avatar src={avatarUrl} initials={initials} className={styles.avatar} background="var(--access-soft)" />
            ) : <UserRound aria-hidden />}
          >
            {({ close }) => (
              <>
                <div className={styles.identity}><bdi>{displayName}</bdi><span>{t("auth.roles." + role)}</span></div>
                {other.map(item => (
                  <Link key={item.id} href={localePath(locale, item.route)} role="menuitem" onClick={close}
                    aria-current={path === item.route ? "page" : undefined}>{t(item.labelKey)}</Link>
                ))}
                <Link role="menuitem" href={localePath(locale, roleSettings(role)) + "?tab=accessibility"} onClick={close}>
                  {t("nav.accessibilitySettings")}
                </Link>
                <a role="menuitem" href="https://help.aivolearning.com" target="_blank" rel="noopener noreferrer" onClick={close}>
                  {t("nav.support")}
                </a>
                <SignOutForm>
                  <button type="submit" role="menuitem"><LogOut aria-hidden size={18} />{t("auth.shell.signOut")}</button>
                </SignOutForm>
              </>
            )}
          </Popover>
        </div>
        <nav className={styles.primary} data-aivo-primary-rail aria-label={t("nav.primary")}>
          {primary.map(({ id, Icon, label, destination }) => {
            const count = badgeFor(destination.badgeSource);
            return (
              <Link key={id} href={localePath(locale, destination.route)} aria-current={active === id ? "page" : undefined}>
                <span className={styles.icon}>
                  <Icon size={21} aria-hidden />
                  {count && <span className={styles.badge} aria-label={t("nav.unreadCount", { count })}>{count}</span>}
                </span>
                <span>{label ?? t(destination.labelKey)}</span>
              </Link>
            );
          })}
        </nav>
      </header>
      <main id="main" tabIndex={-1} className={styles.main}>
        {role === "teacher" && active === "assignments" && (
          <nav className={styles.tabs} aria-label={words.classwork}>
            {classwork.map(id => {
              const tab = routes.find(item => item.id === id);
              return tab && (
                <Link key={id} href={localePath(locale, tab.route)}
                  aria-current={path === tab.route || path.startsWith(tab.route + "/") ? "page" : undefined}>
                  {t(tab.labelKey)}
                </Link>
              );
            })}
          </nav>
        )}
        <RecordLinks role={role} path={path} label={words.record} />
        {children}
      </main>
    </div>
  );
}
