"use client";

import type { FormEvent } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { CalendarCheck, House, UserRound, Users } from "lucide-react";
import { AivoLogo } from "@/components/brand/AivoLogo";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { Popover } from "@/components/primitives/Popover";
import { Modal } from "@/components/primitives/Modal";
import { isValidLocale } from "@/i18n/config";
import type { FacilitatorCheckinItem, FacilitatorWorkspaceData } from "./FacilitatorWorkspace";
import labels from "./facilitator-labels.json";
import shell from "../teacher/EducatorShell.module.css";
import styles from "./FacilitatorShell.module.css";

type Mode = FacilitatorCheckinItem["mode"];
const modes: Mode[] = ["in_person_lab", "assisted_homework", "device_handoff"];

interface Props {
  initialName: string;
  data: FacilitatorWorkspaceData | null;
  loading: boolean;
  failed: boolean;
  retry: () => void;
  openCheckin: (id?: string) => void;
  open: boolean;
  close: () => void;
  learner: string;
  setLearner: (id: string) => void;
  mode: Mode;
  setMode: (mode: Mode) => void;
  note: string;
  setNote: (note: string) => void;
  calm: boolean;
  setCalm: (value: boolean) => void;
  submit: (event: FormEvent) => void;
  submitting: boolean;
  saveFailed: boolean;
  savedLearner: string | null;
}

export function FacilitatorShell(props: Props) {
  const t = useTranslations();
  const locale = useLocale();
  const text = isValidLocale(locale) ? labels[locale] : labels.en;
  const data = !props.loading && !props.failed ? props.data : null;
  const name = data?.facilitatorName || props.initialName || t("auth.roles.community_facilitator");
  const number = new Intl.NumberFormat(locale);
  return (
    <div className={`theme-workspace ${shell.shell}`} data-aivo-workspace="community_facilitator">
      <a href="#main-content" className={shell.skip}>{t("nav.skipToContent")}</a>
      <header className={shell.header}>
        <AivoLogo className={shell.logo} />
        <div className={shell.tools}>
          <LanguageSwitcher variant="ghost" compact="belowLg" />
          <Popover button={<UserRound aria-hidden />} buttonClassName={shell.account} className={shell.menu}
            buttonAriaLabel={t("auth.shell.signedInAs", { name })}>
            <div className={shell.identity}><bdi>{name}</bdi><span>{t("auth.roles.community_facilitator")}</span></div>
            <Link role="menuitem" href="/signin/learner">{text.device_handoff}</Link>
            <Link role="menuitem" href="/signout" prefetch={false}>{t("auth.shell.signOut")}</Link>
          </Popover>
        </div>
        {data && (
          <nav aria-label={t("nav.primary")} className={`${shell.primary} ${styles.anchors}`}>
            <a href="#today"><House size={20} aria-hidden />{text.today}</a>
            <a href="#learners"><Users size={20} aria-hidden />{text.learners}</a>
            <a href="#checkins"><CalendarCheck size={20} aria-hidden />{text.checkins}</a>
          </nav>
        )}
      </header>
      <main id="main-content" tabIndex={-1} className={`${shell.main} ${styles.stack}`}>
        {props.loading && <p role="status">{t("common.states.loading")}</p>}
        {props.failed && (
          <div role="alert" className={styles.panel}>
            <p>{t("common.states.errorBody")}</p>
            <button type="button" className={styles.action} onClick={props.retry}>{t("common.actions.tryAgain")}</button>
          </div>
        )}
        {data && (
          <>
            <section id="today" className={styles.panel} tabIndex={-1}>
              <p><bdi>{data.orgName}</bdi> · {t("auth.roles.community_facilitator")}</p>
              <div className={styles.row}>
                <h1>{text.today}</h1>
                <button className={styles.action} disabled={!data.roster.length} type="button"
                  onClick={() => props.openCheckin()}>{text.checkin}</button>
              </div>
              {data.cohorts.length ? (
                <p>{text.groups} · {data.cohorts.map(cohort => (
                  <bdi key={cohort.id} className={styles.cohort}>{cohort.name}{cohort.siteLabel && " · " + cohort.siteLabel}</bdi>
                ))}</p>
              ) : <p>{text.noGroup}</p>}
              <dl className={styles.counts}>
                <div><dt>{text.learners}</dt><dd>{number.format(data.summary.assignedLearners)}</dd></div>
                <div><dt>{text.checkins} · {text.week}</dt><dd>{number.format(data.summary.checkinsThisWeek)}</dd></div>
                <div><dt>{text.calm}</dt><dd>{number.format(data.summary.learnersNeedingCalmSupport)}</dd></div>
              </dl>
              {props.savedLearner && <p role="status">{text.saved} · <bdi>{props.savedLearner}</bdi></p>}
              {props.saveFailed && !props.open && <p role="alert">{t("common.states.errorTitle")}</p>}
            </section>
            <section id="learners" className={styles.panel} tabIndex={-1}>
              <h2 id="roster-heading">{text.learners}</h2>
              <p>{text.limited}</p>
              {data.roster.length ? (
                <table aria-labelledby="roster-heading">
                  <thead><tr>
                    <th scope="col">{text.learner}</th><th scope="col">{text.grade}</th>
                    <th scope="col">{text.checkins} · {text.week}</th><th scope="col">{text.cue}</th>
                    <th scope="col">{text.checkin}</th>
                  </tr></thead>
                  <tbody>{data.roster.map(row => (
                    <tr key={row.cohortId + ":" + row.learnerId}>
                      <th scope="row"><bdi>{row.displayName}</bdi></th>
                      <td data-label={text.grade}><bdi>{row.gradeBand} {row.gradeLevel && "(" + row.gradeLevel + ")"}</bdi></td>
                      <td data-label={text.week}><span>{number.format(row.weeklyCheckins)}{row.needsCalmSupport && " · " + text.calm}</span></td>
                      <td data-label={text.cue}>{row.approvedSupportCue}</td>
                      <td><button type="button" className={styles.secondary}
                        onClick={() => props.openCheckin(row.learnerId)}>{text.checkin}</button></td>
                    </tr>
                  ))}</tbody>
                </table>
              ) : <p>{text.empty}</p>}
            </section>
            <section id="checkins" className={styles.panel} tabIndex={-1}>
              <h2>{text.checkins}</h2>
              {data.recentCheckins.length ? (
                <ul>{data.recentCheckins.map(item => (
                  <li key={item.id}>
                    <div className={styles.row}>
                      <strong><bdi>{item.learnerDisplayName}</bdi> · {text[item.mode]}</strong>
                      <time dateTime={item.createdAt} suppressHydrationWarning>
                        {new Date(item.createdAt).toLocaleString(locale, { dateStyle: "medium", timeStyle: "long" })}
                      </time>
                    </div>
                    {item.note && <p dir="auto">{item.note}</p>}
                  </li>
                ))}</ul>
              ) : <p>{text.none}</p>}
            </section>
            <Modal open={props.open && data.roster.length > 0} onClose={props.close} title={text.checkin}
              description={text.privacy} closeLabel={t("common.actions.close")}>
              <form onSubmit={props.submit} className={styles.form}>
                <label>{text.learner}
                  <select value={props.learner} onChange={event => props.setLearner(event.currentTarget.value)}>
                    {data.roster.map(row => (
                      <option key={row.learnerId} value={row.learnerId}>{row.displayName} ({row.gradeBand})</option>
                    ))}
                  </select>
                </label>
                <label>{text.mode}
                  <select value={props.mode} onChange={event => props.setMode(event.currentTarget.value as Mode)}>
                    {modes.map(mode => <option key={mode} value={mode}>{text[mode]}</option>)}
                  </select>
                </label>
                <label>{text.note}
                  <textarea rows={2} value={props.note} onChange={event => props.setNote(event.currentTarget.value)} />
                </label>
                <label className={styles.check}>
                  <input type="checkbox" checked={props.calm} onChange={event => props.setCalm(event.currentTarget.checked)} />
                  {text.calm} · {text.week}
                </label>
                {props.saveFailed && <p role="alert">{t("common.states.errorTitle")}</p>}
                <button className={styles.action} type="submit" disabled={props.submitting}>
                  {props.submitting ? t("common.states.loading") : t("common.actions.save")}
                </button>
              </form>
            </Modal>
          </>
        )}
      </main>
    </div>
  );
}
