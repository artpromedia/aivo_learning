"use client";

import * as React from "react";
import Image from "next/image";
import { createTranslator } from "next-intl";
import { ArrowLeft, Bell, Check, FileText, ShieldCheck } from "lucide-react";
import { RecoveryState, type RecoveryKind } from "@/components/states/RecoveryState";
import { catalogs, localeNames, type GalleryLocale } from "./catalogs";
import { fixture, mayDecide, roles, screens, states, suggestionTypes, type Role, type Screen, type State, type SuggestionType } from "./specimens";
import styles from "./gallery.module.css";

export interface GalleryInitial {
  screen?: Screen; state?: State; type?: SuggestionType; role?: Role;
  delegation?: boolean; locale?: GalleryLocale; low?: boolean;
  confirm?: "approve" | "decline" | "notNow" | "undo";
}
export default function AdaptiveApprovalsGallery(initial: GalleryInitial) {
  const [locale, setLocale] = React.useState<GalleryLocale>(initial.locale ?? "en");
  return <Gallery {...initial} locale={locale} setLocale={setLocale} />;
}

const recovery: Partial<Record<State, RecoveryKind>> = {
  loading: "processing", unavailable: "upstream-unavailable", denied: "forbidden",
  offline: "offline", stale: "conflict", submitting: "processing", failed: "server-error",
  uncertain: "reconciliation-delayed", expired: "expired", elsewhere: "cross-device-conflict",
  iep: "processing", consent: "forbidden", reminderFailed: "server-error",
};

function Gallery({ locale, setLocale, ...initial }: GalleryInitial & { locale: GalleryLocale; setLocale: (value: GalleryLocale) => void }) {
  const t = React.useMemo(() => createTranslator({ locale, messages: catalogs[locale], namespace: "demo.adaptiveApprovals" }), [locale]);
  const [screen, setScreen] = React.useState<Screen>(initial.screen ?? "list");
  const [state, setState] = React.useState<State>(initial.state ?? "pending");
  const [type, setType] = React.useState<SuggestionType>(initial.type ?? "accommodation_add");
  const [role, setRole] = React.useState<Role>(initial.role ?? "parent");
  const [delegation, setDelegation] = React.useState(initial.delegation ?? false);
  const [low, setLow] = React.useState(initial.low ?? false);
  const [decision, setDecision] = React.useState<"approve" | "amend" | "decline" | "notNow" | "undo" | null>(initial.confirm ?? (initial.state === "amendment" ? "amend" : null));
  const [amendment, setAmendment] = React.useState("");
  const [reminder, setReminder] = React.useState("tomorrow");
  const [policyConfirm, setPolicyConfirm] = React.useState(false);
  const [teacherRecorded, setTeacherRecorded] = React.useState(false);
  const [comment, setComment] = React.useState("");
  const [contribution, setContribution] = React.useState<"recommend" | "observation">("recommend");
  const [handoff, setHandoff] = React.useState(false);
  const confirmRef = React.useRef<HTMLButtonElement>(null);
  const panelRef = React.useRef<HTMLElement>(null);
  const triggerRef = React.useRef<typeof decision>(decision);
  const returnFocusRef = React.useRef<typeof decision>(null);
  const item = fixture(type, state, delegation);
  const allowed = mayDecide(role, delegation, state, type);
  React.useEffect(() => {
    if (decision) confirmRef.current?.focus();
    else if (returnFocusRef.current) {
      panelRef.current?.querySelector<HTMLButtonElement>(`[data-decision-trigger="${returnFocusRef.current}"]`)?.focus();
      returnFocusRef.current = null;
    }
  }, [decision]);
  function openDecision(value: NonNullable<typeof decision>) {
    triggerRef.current = value; setDecision(value);
  }
  function closeDecision() { returnFocusRef.current = triggerRef.current; setDecision(null); }
  function submit(event: React.FormEvent) {
    event.preventDefault();
    const result: State = decision === "approve" ? (delegation && (role === "parent" || state !== "multiparty") ? "multiparty" : "approved")
      : decision === "amend" ? "amended" : decision === "decline" ? "declined" : decision === "undo" ? "undone" : "deferred";
    setTeacherRecorded(decision === "approve" && role === "teacher"); setDecision(null); setState(result);
  }
  function reset(next: State) { setState(next); setDecision(null); setPolicyConfirm(false); setTeacherRecorded(false); }
  const recoveryKind = recovery[state];
  const confirmed = ["approved", "applied", "amended", "declined", "deferred", "undone", "reminderSaved"].includes(state);
  const receipt = <section className={styles.receipt} role="status">
    <Check size={20} aria-hidden /><div><h3>{t("receipt")}</h3><p>{t(`states.${state}`)}</p>
      <code>fixture-audit-01</code>{state === "applied" && <p>{t("nextLesson")}</p>}
    </div>
  </section>;
  const multipartyCopy = teacherRecorded ? t("parentPending") + " · " + t("teacherApproved") : t("states.multiparty");
  const statusBlock = recoveryKind ? <RecoveryState kind={recoveryKind} title={t(screen)} body={t(`states.${state}`)}
    actions={[{ label: t(["iep", "consent"].includes(state) ? "back" : "retry"), onPress: () => { setScreen("list"); reset("pending"); } }]}
    className={styles.recovery} /> : confirmed ? receipt : <div className={styles.notice} role="status">{state === "multiparty" ? multipartyCopy : t(`states.${state}`)}</div>;
  const select = <T extends string,>(id: string, label: string, value: T, values: readonly T[], labelFor: (v: T) => string, change: (v: T) => void) =>
    <label className={styles.field} htmlFor={id}>{label}<select id={id} value={value} onChange={event => change(event.target.value as T)}>
      {values.map(v => <option key={v} value={v}>{labelFor(v)}</option>)}</select></label>;
  return <main className={styles.root} lang={locale} dir={locale === "ar" ? "rtl" : "ltr"} data-low={low} data-gallery-state={state}>
    <div className={styles.shell}>
      <header className={styles.header}>
        <Image src="/assets/aivo-logo-purple.png" alt="Aivo" width={105} height={42} style={{ objectFit: "contain" }} priority />
        <span className={styles.fixture}>{t("prototype")}</span>
      </header>
      <div className={styles.pageTitle}><ShieldCheck aria-hidden size={28} /><div><h1>{t("title")}</h1><p>{t("purpose")}</p></div></div>
      <details className={styles.controls} open>
        <summary>{t("prototype")}</summary>
        <div className={styles.grid}>
          {select("gallery-locale", t("locale"), locale, Object.keys(catalogs) as GalleryLocale[], v => localeNames[v], setLocale)}
          {select("gallery-state", t("state"), state, states, v => t(`states.${v}`), reset)}
          {select("gallery-type", t("type"), type, suggestionTypes, v => t(`types.${v}.title`), setType)}
          {select("gallery-role", t("role"), role, roles, v => t(v), setRole)}
          <label className={styles.check}><input type="checkbox" checked={delegation} onChange={event => setDelegation(event.target.checked)} />{t("delegation")}</label>
          <label className={styles.check}><input type="checkbox" checked={low} onChange={event => setLow(event.target.checked)} />{t("low")}</label>
        </div>
      </details>
      <nav className={styles.nav} aria-label={t("title")}>{screens.map(v =>
        <button key={v} type="button" aria-current={screen === v ? "page" : undefined} onClick={() => { setScreen(v); setDecision(null); }}>
          {t(v)}
        </button>)}</nav>
      <article ref={panelRef} className={styles.panel} data-testid="approval-screen" data-contract={item.contract}>
        <div className={styles.sectionHead}><div><p className={styles.eyebrow}>{t(role)} · {t("syntheticLearner")}</p><h2>{t(screen)}</h2></div>
          {screen === "detail" && <button type="button" onClick={() => { setScreen("list"); reset("pending"); }}><ArrowLeft size={16} aria-hidden />{t("back")}</button>}
        </div>
        {screen === "careTeam" ? <>
          {["denied", "offline", "submitting"].includes(state) ? statusBlock : <>
            <p>{t("approvalRule")}</p>
            {state === "contributionSaved" ? <section className={styles.receipt} role="status"><h3>{t("receipt")}</h3><p>{t("contributionSaved")}</p><code>fixture-note-01</code></section> : <form onSubmit={event => { event.preventDefault(); reset("contributionSaved"); }}>
              {state === "contributionFailed" && <p role="alert">{t("contributionFailed")}</p>}
              {select("contribution", t("careTeam"), contribution, ["recommend", "observation"] as const, v => t(v), setContribution)}
              <label className={styles.field} htmlFor="care-comment">{t("comment")}<textarea id="care-comment" value={comment} onChange={event => setComment(event.target.value)} required /></label>
              <button type="submit" className={styles.primary}>{t("send")}</button>
            </form>}
          </>}
        </> : screen === "policy" ? <>
          <p>{t("policyOnly")}</p><p>{t("policyNeed")}</p>
          {role === "district" ? <><label className={styles.check}><input type="checkbox" checked={delegation} onChange={event => { setDelegation(event.target.checked); setPolicyConfirm(false); }} />{t("delegation")}</label>
            <button type="button" className={styles.primary} onClick={() => setPolicyConfirm(true)}>{t("review")}</button>
            {policyConfirm && <RecoveryState kind="verify-delay" title={t("policy")} body={t("policyNeed")} actions={[{ label: t("cancel"), onPress: () => setPolicyConfirm(false) }]} className={styles.recovery} />}</>
            : <RecoveryState kind="forbidden" title={t("policy")} body={t("policyOnly")} actions={[{ label: t("back"), onPress: () => setScreen("list") }]} className={styles.recovery} />}
        </> : <>
          {statusBlock}
          {!["loading", "empty", "unavailable", "denied", "offline"].includes(state) && screen === "list" &&
            <button type="button" className={styles.suggestion} onClick={() => setScreen("detail")}>
              <div><h3>{t(`types.${type}.title`)}</h3><p>{t(`types.${type}.change`)}</p><span>{t("review")}</span></div><FileText aria-hidden size={22} />
            </button>}
          {screen === "detail" && !["loading", "unavailable", "denied", "offline", "empty"].includes(state) && <>
            <h3 className={styles.typeTitle}>{t(`types.${type}.title`)}</h3>
            {state === "iep" && <><button type="button" onClick={() => setHandoff(!handoff)}>{t("handoff")}</button>{handoff && <p role="status">{t("handoffNeed")}</p>}</>}
            <div className={styles.evidence}><h4>{t("change")}</h4><p>{t(`types.${type}.change`)}</p>
              <h4>{t("why")}</h4><p>{t(`types.${type}.why`)}</p></div>
            <p>{t("noChange")}</p><div className={styles.rule}><ShieldCheck aria-hidden size={20} /><p>{t("approvalRule")}</p></div>
            <section className={styles.parties}><h4>{t("parties")}</h4><p>{t((state === "multiparty" && !teacherRecorded) || ["approved", "applied"].includes(state) ? "parentApproved" : "parentPending")}</p>
              {delegation && <p>{t(teacherRecorded || ["approved", "applied"].includes(state) ? "teacherApproved" : "teacherPending")}</p>}</section>
            {!allowed && ["pending", "multiparty"].includes(state) && <div className={styles.notice}><p>{t("recommendOnly")}</p><button type="button" onClick={() => { setScreen("careTeam"); reset("pending"); }}>{t("recommend")}</button></div>}
            {allowed && !decision && <div className={styles.actions}>
              {(["approve", "amend", "decline", "notNow"] as const).map(action => <button key={action} type="button"
                data-decision-trigger={action} className={action === "approve" ? styles.primary : undefined} onClick={() => openDecision(action)}>{t(action)}</button>)}
            </div>}
            {state === "approved" && role === "parent" && !decision && <><p>{t("undoWindow")}</p><button data-decision-trigger="undo" type="button" onClick={() => openDecision("undo")}>{t("undo")}</button></>}
            {["reminderDue", "reminderFailed"].includes(state) && <div className={styles.actions}>
              {select("reminder", t("chooseReminder"), reminder, ["tomorrow", "nextWeek"], v => t(v), setReminder)}
              <button className={styles.primary} type="button" onClick={() => reset("reminderSaved")}>{t("setReminder")}</button></div>}
            {decision && <form className={styles.confirm} onSubmit={submit} aria-label={t("confirm")}>
              <h3>{t(decision)}</h3><p>{t("prototype")}</p>
              {decision === "amend" && <label className={styles.field} htmlFor="amendment">{t("amendLabel")}
                <textarea id="amendment" value={amendment} onChange={event => setAmendment(event.target.value)} required aria-describedby="amend-help" />
              </label>}
              {decision === "amend" && <p id="amend-help">{t("amendHelp")}</p>}
              <div className={styles.actions}><button ref={confirmRef} className={styles.primary} type="submit">{t("confirm")}</button><button type="button" onClick={closeDecision}>{t("cancel")}</button></div>
            </form>}
          </>}
          {screen === "history" && state === "pending" && <section className={styles.evidence}><h3>{t("historyEntry")}</h3><code>fixture-audit-01</code><p>{t("states.applied")}</p><p>{t("nextLesson")}</p></section>}
          {screen === "notifications" && !["empty", "unavailable", "loading", "denied", "offline"].includes(state) &&
            <ul className={styles.notifications}>{(["newSuggestion", "reminder", "someoneElse"] as const).map((key, i) => <li key={key}>
              <Bell aria-hidden size={20} /><div><h3>{t(key)}</h3><p>{t("syntheticLearner")}</p>
                <button type="button" onClick={() => { setScreen("detail"); reset(i === 2 ? "elsewhere" : i === 1 ? "reminderDue" : "pending"); }}>{t("review")}</button></div>
            </li>)}</ul>}
        </>}
      </article>
      <aside className={styles.automatic}>{t("automatic")}</aside>
      <footer><p>{t("entry")}</p><code>aivo://parent/learners/learner-synthetic-01#recommendations</code>
        <button type="button" onClick={() => { setScreen("detail"); reset("pending"); }}>{t("linkEntry")}</button></footer>
    </div>
  </main>;
}
