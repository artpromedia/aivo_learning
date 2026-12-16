"use client";

import type { ReactNode } from "react";
import { useParams, usePathname } from "next/navigation";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  ChartNoAxesColumn,
  House,
  Languages,
  LogOut,
  MessagesSquare,
  NotebookText,
  UserRound,
  Users,
} from "lucide-react";
import { AivoLogo } from "@/components/brand/AivoLogo";
import { SignOutForm } from "@/components/auth/SignOutForm";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { Popover } from "@/components/primitives/Popover";
import { useCaregiverScope } from "@/components/caregiver/CaregiverScope";
import { ParentAccessFrame, RevokedNotice } from "@/components/parent/ParentShell";
import { ParentLearnerProvider, useParentLearners } from "@/components/parent/ParentLearnerContext";
import { useFocusRollout } from "@/components/parent/focus/FocusRolloutContext";
import { ThirdPartyAiConsentPrompt } from "@/components/parent/privacy/ThirdPartyAiConsentPrompt";
import { useNavBadges } from "@/components/shell/useNavBadges";
import { hasPermission } from "@/lib/contracts/learner-permissions";
import type { User } from "@/lib/contracts/types";
import { applySensory, readSensory, SENSORY_MODES } from "@/lib/sensory";
import styles from "./FamilyWorkspace.module.css";

type Adult = { user: User; children: ReactNode };
type Account = Pick<User, "name" | "initials">;
type Destination = "home" | "progress" | "plan" | "messages";
type Links = { home: string } & Partial<Record<Exclude<Destination, "home">, string>>;
type Item = { href: string; label: string };
const icons = { home: House, progress: ChartNoAxesColumn, plan: NotebookText, messages: MessagesSquare };
const destinations = ["home", "progress", "plan", "messages"] as const;

function segment(id?: string) {
  return id && !/[/\\?#\u0000-\u001f]/.test(id) && id !== "." && id !== ".." ? encodeURIComponent(id) : null;
}

function Frame({
  account,
  links,
  items,
  picker,
  children,
  messages,
  area,
}: {
  account: Account;
  links: Links;
  items: Item[];
  picker?: ReactNode;
  children: ReactNode;
  messages?: string | null;
  area: "parent" | "caregiver" | "family";
}) {
  const t = useTranslations();
  const path = (usePathname() ?? "").replace(/\/$/, "");
  const names = {
    home: t("parent.nav.home"),
    progress: t("parent.nav.progress"),
    plan: t("familyIep.decide.consent.change.plan"),
    messages: t("parent.nav.messages"),
  };
  const current =
    destinations.find((key) => links[key] && (path === links[key] || path.endsWith(links[key]!))) ??
    (area === "family" || path.endsWith("/iep")
      ? "plan"
      : path.endsWith("/notifications")
        ? "messages"
        : undefined);
  const name = account.name || t("auth.shell.displayNameFallback");
  return (
    <div
      data-aivo-workspace={area === "caregiver" ? "caregiver" : "parent"}
      className={`theme-workspace ${styles.frame}`}
    >
      <a href="#main" className={styles.skip}>
        {t("nav.skipToContent")}
      </a>
      <header className={styles.header}>
        <div className={styles.bar}>
          <Link href={links.home} prefetch={false} className={styles.brand}>
            <AivoLogo className={styles.logo} />
          </Link>
          <nav aria-label={t("nav.primary")} className={styles.primary}>
            {destinations.map((key) => {
              const href = links[key];
              if (!href) return null;
              const Icon = icons[key];
              return (
                <Link
                  key={key}
                  href={href}
                  prefetch={false}
                  aria-current={key === current ? "page" : undefined}
                >
                  <Icon size={21} aria-hidden />
                  <span>{names[key]}</span>
                  {key === "messages" && messages && <span className={styles.count}>{messages}</span>}
                </Link>
              );
            })}
          </nav>
          <div className={styles.tools}>
            {/* Standalone plan pages have no preference read. Reuse the account panel there. */}
            {area === "family" ? (
              <Link
                href="/parent/settings?tab=account"
                prefetch={false}
                aria-label={t("parent.shell.language")}
              >
                <Languages size={21} aria-hidden />
              </Link>
            ) : (
              <LanguageSwitcher compact="belowLg" />
            )}
            <Popover
              buttonAriaLabel={t("auth.shell.signedInAs", { name })}
              buttonClassName={styles.trigger}
              button={
                <span className={styles.initials} aria-hidden>
                  {account.initials || <UserRound size={20} />}
                </span>
              }
              className={styles.menu}
            >
              {({ close }) => (
                <>
                  <strong className={styles.name}>
                    <bdi>{name}</bdi>
                  </strong>
                  {items.map((item) => (
                    <Link key={item.href} role="menuitem" href={item.href} prefetch={false} onClick={close}>
                      {item.label}
                    </Link>
                  ))}
                  {area === "parent" && (
                    <>
                      <strong className={styles.name}>{t("parent.shell.sensoryMode")}</strong>
                      {SENSORY_MODES.map((id) => (
                        <button
                          key={id}
                          type="button"
                          role="menuitemradio"
                          aria-checked={readSensory() === id}
                          onClick={() => {
                            applySensory(id);
                            close();
                          }}
                        >
                          {t(`parent.shell.sensoryOptions.${id}`)}
                        </button>
                      ))}
                    </>
                  )}
                  <SignOutForm>
                    <button type="submit" role="menuitem">
                      <LogOut size={18} aria-hidden />
                      {t("auth.shell.signOut")}
                    </button>
                  </SignOutForm>
                </>
              )}
            </Popover>
          </div>
        </div>
      </header>
      {area === "family" ? (
        <div id="main" tabIndex={-1} className={styles.content}>
          {children}
        </div>
      ) : (
        <main id="main" tabIndex={-1} className={styles.content}>
          {picker}
          {area === "parent" && /\/parent\/(messages|notifications)$/.test(path) && (
            <nav className={styles.inbox} aria-label={t("parent.nav.messages")}>
              {(["messages", "notifications"] as const).map((key) => {
                const href = key === "messages" ? "/parent/messages" : "/parent/notifications";
                return (
                  <Link
                    href={href}
                    key={key}
                    prefetch={false}
                    aria-current={path.endsWith(href) ? "page" : undefined}
                  >
                    {t(`parent.nav.${key}`)}
                  </Link>
                );
              })}
            </nav>
          )}
          {children}
        </main>
      )}
    </div>
  );
}

function useParentItems(): Item[] {
  const t = useTranslations();
  return [
    { href: "/parent/settings", label: t("parent.nav.settings") },
    { href: "/parent/settings?tab=accessibility", label: t("parent.shell.accessibility") },
    { href: "/parent/billing", label: t("parent.settings.tabs.billing") },
    { href: "/parent/privacy", label: t("parent.nav.privacy") },
    { href: "/parent/team", label: t("parent.home.qa.careTeam") },
    { href: "/parent/notifications", label: t("parent.nav.notifications") },
    { href: "/parent/learners", label: t("parent.shell.manageLearners") },
    { href: "/onboarding/learner/new", label: t("parent.shell.addLearner") },
    { href: "/parent/calendar", label: t("parent.nav.calendar") },
    { href: "/parent/sessions", label: t("parent.nav.sessions") },
    { href: "/parent/reports", label: t("parent.nav.reports") },
    { href: "/parent/resources", label: t("parent.nav.resources") },
  ];
}

export function ParentWorkspace({ user, accessV2, children }: Adult & { accessV2: boolean }) {
  const shell = (
    <ParentLearnerProvider parentId={user.id}>
      <ParentView user={user}>
        <RevokedNotice />
        <ThirdPartyAiConsentPrompt />
        {children}
      </ParentView>
    </ParentLearnerProvider>
  );
  return accessV2 ? <ParentAccessFrame shell={shell}>{children}</ParentAccessFrame> : shell;
}

function ParentView({ user, children }: Adult) {
  const t = useTranslations();
  const items = useParentItems();
  const badges = useNavBadges("parent");
  const { focusSessions } = useFocusRollout();
  const { activeLearner, learners, setActiveLearnerId, status } = useParentLearners();
  const { learnerId } = useParams<{ learnerId?: string }>();
  // A deep-linked record is pinned to its own authorized learner. Never
  // propose a different child's plan while that record is open.
  const current = learnerId ? learners.find((l) => l.id === learnerId) : activeLearner;
  const id = status === "success" ? segment(current?.id) : null;
  if (focusSessions) items.push({ href: "/parent/focus", label: t("parent.nav.focus") });
  const links: Links = { home: "/parent/home", messages: "/parent/messages" };
  if (id) {
    links.progress = learnerId ? `/parent/learners/${id}/progress` : "/parent/progress";
    links.plan = `/parent/learners/${id}/iep`;
  }
  const picker = !learnerId && id && (
    <label className={styles.picker}>
      <Users size={19} aria-hidden />
      {t("parent.shell.switchLearner")}
      <select value={activeLearner?.id} onChange={(e) => setActiveLearnerId(e.target.value)}>
        {learners.map((l) => (
          <option key={l.id} value={l.id}>
            {[l.firstName, l.lastName].filter(Boolean).join(" ").trim() || t("common.aLearner")}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <Frame
      area="parent"
      account={user}
      items={items}
      links={links}
      picker={picker}
      messages={badges("messages.unread")}
    >
      {children}
    </Frame>
  );
}

export function FamilyPlanWorkspace({
  learnerId,
  children,
  ...account
}: Account & { learnerId: string; children: ReactNode }) {
  const id = segment(learnerId);
  const items = useParentItems();
  const links: Links = { home: "/parent/home", messages: "/parent/messages" };
  if (id) {
    links.plan = `/family/${id}/iep`;
    links.progress = `/family/${id}/progress`;
  }
  return (
    <Frame area="family" account={account} items={items} links={links}>
      {children}
    </Frame>
  );
}

export function CaregiverWorkspace({ user, children }: Adult) {
  const t = useTranslations();
  const scope = useCaregiverScope();
  const { activeLearnerId, activeLearner, learners, status, effective, revoked, suspended } = scope;
  // The current server snapshot may belong to the previous learner during a switch.
  const grants =
    status === "ready" &&
    !suspended &&
    !revoked &&
    activeLearnerId &&
    activeLearner?.learnerId === activeLearnerId
      ? (effective?.grants.filter(
          (g) => g.relationship === "caregiver" && g.learnerId === activeLearnerId && g.userId === user.id,
        ) ?? [])
      : [];
  const can = (key: string) => hasPermission({ grants }, key);
  const links: Links = { home: "/caregiver" };
  if (can("caregiver.progress.view")) links.progress = "/caregiver/progress";
  // Advisory only. Never send a caregiver to a guardian decision route.
  if (can("caregiver.goals.view")) links.plan = "/caregiver/goals";
  if (can("caregiver.message.teacher") || can("caregiver.message.therapist"))
    links.messages = "/caregiver/messages";
  const items = [
    { href: "/caregiver/settings", label: t("caregiver.nav.settings") },
    { href: "/caregiver/access", label: t("caregiver.nav.access") },
    { href: "/caregiver/learners", label: t("caregiver.nav.learners") },
  ];
  if (can("caregiver.resources.view"))
    items.push({ href: "/caregiver/resources", label: t("caregiver.nav.resources") });
  if (can("caregiver.notifications.receive"))
    items.push({ href: "/caregiver/notifications", label: t("caregiver.nav.notifications") });
  if (can("caregiver.assignments.view"))
    items.push({ href: "/caregiver/assignments", label: t("caregiver.nav.assignments") });
  if (can("caregiver.schedule.view")) {
    items.push({ href: "/caregiver/calendar", label: t("caregiver.nav.calendar") });
    items.push({ href: "/caregiver/sessions", label: t("caregiver.nav.sessions") });
  }
  if (can("caregiver.reports.view"))
    items.push({ href: "/caregiver/reports", label: t("caregiver.nav.reports") });
  const picker = learners.length > 1 && (
    <label className={styles.picker}>
      <Users size={19} aria-hidden />
      {t("caregiver.learnersPicker.title")}
      <select value={activeLearnerId ?? ""} onChange={(e) => scope.setActiveLearnerId(e.target.value)}>
        <option disabled value="">
          {t("parent.team.selectLearner")}
        </option>
        {learners.map((l) => (
          <option key={l.learnerId} value={l.learnerId}>
            {scope.nameFor(l.learnerId) ?? t("caregiver.learnersPicker.nameUnavailable")}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <Frame area="caregiver" account={user} items={items} links={links} picker={picker}>
      {children}
    </Frame>
  );
}
