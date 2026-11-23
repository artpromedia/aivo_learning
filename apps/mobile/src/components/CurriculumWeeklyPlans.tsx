import * as React from "react";
import { View, Pressable } from "react-native";
import { Text, TextInput } from "./ApprovedType";
import { api } from "@mobile/shared";
import {
  correctWeeklyPlan,
  createWeeklyPlan,
  listWeeklyPlansWithAccess,
  resolveWeeklyPlanConflict,
  retryWeeklyPlanRead,
  weeklyPlanRevisionConflict,
  withdrawWeeklyPlan,
} from "@/lib/api/weekly-plans";
import type { WeeklyPlan, WeeklyPlanListing } from "@/lib/api/weekly-plans";
import type { Result } from "@/lib/contracts/types";
import { useData } from "@mobile/useData";
import { Card } from "@mobile/components/ui";
import { useLocale, useTranslations } from "@mobile/i18n";
import { capturePlanPhoto } from "@mobile/components/curriculumPlanCapture";
import { PlanButton, PlanNotice, StatusChip, p, parseDay, shortDate, todayDay } from "@mobile/components/curriculumPlanUi";
import type { ChipTone } from "@mobile/components/curriculumPlanUi";

/**
 * Handoff 5e — parent weekly-plan recovery and conflict (contract §5).
 *
 * The section lists what the server holds and lets a permitted adult answer
 * exactly what a plan is waiting on. Nothing here decides which plan is
 * served: "In use" is the server's `inUse`, never inferred from `status`,
 * and a conflict is resolved only by an explicit choice that carries BOTH
 * plan ids and the revision of each that the adult compared.
 *
 * An unreadable document has `objectives: []`; this component renders no
 * objective for it and never turns a file name into curriculum text. Every
 * write is bound to the revision on screen — a 409 `revision_conflict`
 * reloads and asks the adult to look again instead of retrying for them.
 * A viewer the server marks read-only sees the same facts and no controls.
 */
type TFn = (key: string, vals?: Record<string, string | number>) => string;

const HIDDEN_STATUSES: ReadonlySet<string> = new Set(["expired", "superseded", "withdrawn"]);
const ATTENTION_STATUSES: ReadonlySet<string> = new Set(["needs_correction", "conflict"]);
const STATUS_TONE: Record<string, ChipTone> = {
  processing: "neutral",
  needs_correction: "warn",
  conflict: "warn",
  ready: "neutral",
  active: "primary",
  scheduled: "primary",
};

type Need = "unreadable" | "week" | "goals" | "other";

/** What a `needs_correction` plan is waiting on, from the server's fields. */
function needOf(plan: WeeklyPlan): Need {
  const reason = plan.needsCorrection?.reason;
  const missing = Array.isArray(plan.needsCorrection?.missing) ? plan.needsCorrection.missing : [];
  if (reason === "extraction_failed") return "unreadable";
  if (missing.includes("objectives")) return "goals";
  if (reason === "missing_week" || missing.includes("weekOf")) return "week";
  return "other";
}

const lines = (text: string) =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

const deviceTimezone = (): string | undefined => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
};

export function CurriculumWeeklyPlans({
  learnerId,
  name,
  hubReadOnly,
  subjects,
  subjectLabel,
  open,
  onOpenChange,
  addSubject,
  onAddSubjectChange,
  onChanged,
}: {
  learnerId: string;
  name: string;
  hubReadOnly: boolean;
  subjects: string[];
  subjectLabel: (subject: string) => string;
  /** null = the adult has not chosen; the section opens itself only when a plan is waiting on them. */
  open: boolean | null;
  onOpenChange: (open: boolean) => void;
  /** The subject "Add this week's plan" was pressed for; null = no new-plan composer. */
  addSubject: string | null;
  onAddSubjectChange: (subject: string | null) => void;
  /** A write landed: the effective-source cards must re-read. */
  onChanged: () => void;
}) {
  const t = useTranslations("mobile.pages.parentCurriculum.weekly");
  const tp = useTranslations("parent.curriculum.sourcesPanel");
  const { locale } = useLocale();
  const listing = useData<WeeklyPlanListing | null>(
    () => listWeeklyPlansWithAccess("LEARNER", learnerId),
    [learnerId],
    null,
  );
  const [busy, setBusy] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<{ text: string; warn?: boolean } | null>(null);
  const [composerFor, setComposerFor] = React.useState<string | null>(null);
  const [removeArmed, setRemoveArmed] = React.useState<string | null>(null);
  const [fileNames, setFileNames] = React.useState<Record<string, string>>({});

  const plans = listing.status === "success" && listing.data ? listing.data.plans : null;
  const visible = React.useMemo(() => (plans ?? []).filter((plan) => !HIDDEN_STATUSES.has(plan.status)), [plans]);
  const readOnly =
    hubReadOnly || (listing.status === "success" && listing.data ? listing.data.readOnly === true : true);
  const attention = visible.filter((plan) => ATTENTION_STATUSES.has(plan.status)).length;
  const isOpen = open ?? (attention > 0 || addSubject !== null);

  // The card names the unreadable file from the adult's own document list
  // (an existing read). When the name cannot be found the copy says "the
  // file" — a name is never guessed, and never used as content.
  const unreadableDocs = visible
    .filter((plan) => plan.status === "needs_correction" && needOf(plan) === "unreadable" && plan.documentId)
    .map((plan) => plan.documentId as string)
    .filter((id) => !(id in fileNames))
    .join(",");
  React.useEffect(() => {
    if (!unreadableDocs) return;
    let live = true;
    void api.listCurriculumDocuments().then((res) => {
      if (!live || res.status !== "success" || !Array.isArray(res.data)) return;
      const next: Record<string, string> = {};
      for (const doc of res.data) if (doc?.id && typeof doc.fileName === "string") next[doc.id] = doc.fileName;
      setFileNames((prev) => ({ ...prev, ...next }));
    });
    return () => {
      live = false;
    };
  }, [unreadableDocs]);

  const settle = (res: Result<unknown>, okText: string): boolean => {
    if (res.status === "success" && res.data) {
      setNotice({ text: okText });
      listing.reload();
      onChanged();
      return true;
    }
    if (weeklyPlanRevisionConflict(res)) {
      // Fail closed: the plan moved on. Show the latest and let the adult
      // decide again — never resend against the new revision for them.
      setNotice({ text: t("stale"), warn: true });
      listing.reload();
      onChanged();
      return false;
    }
    setNotice({ text: t("failed"), warn: true });
    return false;
  };

  const run = async (key: string, op: () => Promise<Result<unknown>>, okText: string): Promise<boolean> => {
    if (busy) return false;
    setBusy(key);
    setNotice(null);
    let res: Result<unknown>;
    try {
      res = await op();
    } catch {
      res = { status: "error", error: { code: "client_exception", message: "" } } as Result<unknown>;
    }
    setBusy(null);
    return settle(res, okText);
  };

  /** Capture → upload → hand the document to `next`. Reports its own failures. */
  const captureAndUpload = async (
    key: string,
    subject: string,
    next: (documentId: string) => Promise<Result<unknown>>,
    okText: string,
  ): Promise<boolean> => {
    if (busy) return false;
    setNotice(null);
    const photo = await capturePlanPhoto(subject);
    if (photo.status === "cancelled") return false;
    if (photo.status === "denied") {
      setNotice({ text: t("photo.denied"), warn: true });
      return false;
    }
    if (photo.status === "failed") {
      setNotice({ text: t("photo.failed"), warn: true });
      return false;
    }
    return run(
      key,
      async () => {
        const uploaded = await api.uploadCurriculumDocument({
          filename: photo.filename,
          contentBase64: photo.contentBase64,
          contentType: photo.contentType,
          subject,
        });
        if (uploaded.status !== "success" || !uploaded.data) return uploaded;
        return next(uploaded.data.document.id);
      },
      okText,
    );
  };

  const remove = (plan: WeeklyPlan) => {
    if (removeArmed !== plan.id) {
      setRemoveArmed(plan.id);
      return;
    }
    setRemoveArmed(null);
    void run(`remove:${plan.id}`, () => withdrawWeeklyPlan(plan.id, plan.revision), t("removed"));
  };

  const range = (plan: WeeklyPlan): string | null => {
    const start = shortDate(locale, plan.weekStart);
    const end = shortDate(locale, plan.weekEnd);
    return start && end ? tp("weekRange", { start, end }) : null;
  };

  const chipFor = (plan: WeeklyPlan): { tone: ChipTone; label: string } => {
    // "In use" / "Waiting" are the server's `inUse`, never read off `status`.
    if (plan.inUse === true) return { tone: "success", label: t("status.inUse") };
    const settled = plan.status === "ready" || plan.status === "scheduled" || plan.status === "active";
    // A read-only viewer gets the two-word fact for every plan; an adult who
    // can act keeps the status that tells them what the plan is waiting on.
    if (plan.inUse === false && (readOnly || settled)) return { tone: "neutral", label: t("status.waiting") };
    const tone = STATUS_TONE[plan.status];
    return tone ? { tone, label: t(`status.${plan.status}`) } : { tone: "neutral", label: t("status.unknown") };
  };

  const shared = { t, busy, readOnly, subjectLabel, range, chipFor, removeArmed, onRemove: remove };

  return (
    <Card testID="weekly-plans">
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: isOpen }}
        accessibilityLabel={t("title")}
        onPress={() => onOpenChange(!isOpen)}
        style={p.row}
        testID="weekly-plans-toggle"
      >
        <View style={{ flex: 1 }}>
          <Text style={p.title}>{t("title")}</Text>
          {plans ? (
            <Text style={p.meta}>
              {attention > 0 ? t("rowAttention", { count: attention }) : t("rowMeta", { count: visible.length })}
            </Text>
          ) : null}
        </View>
        <Text style={[p.btnLabel, p.btnLabelText]}>{isOpen ? t("hide") : t("show")}</Text>
      </Pressable>

      {isOpen ? (
        <View style={{ gap: 12, marginTop: 8 }}>
          {notice ? (
            <PlanNotice text={notice.text} warn={notice.warn} blocking={notice.warn} testID="weekly-plans-notice" />
          ) : null}

          {listing.status === "loading" ? (
            <Text style={p.meta} accessibilityLiveRegion="polite">{t("loading")}</Text>
          ) : !plans ? (
            // A failed read — or a 200 without a `plans` array — is
            // "unavailable", never "no plans".
            <View style={{ gap: 8 }} testID="weekly-plans-unavailable">
              <PlanNotice warn text={tp("unavailable")} />
              <PlanButton variant="text" label={t("processing.check")} onPress={listing.reload} />
            </View>
          ) : (
            <>
              {readOnly ? <Text style={p.meta} testID="weekly-plans-readonly">{t("readOnlyNote")}</Text> : null}
              {visible.length === 0 && !addSubject ? <Text style={p.meta}>{t("empty", { name })}</Text> : null}
              {visible.map((plan) => {
                const key = plan.id;
                if (readOnly) return <PlanFacts key={key} plan={plan} {...shared} />;
                if (composerFor === plan.id) {
                  return (
                    <GoalsComposer
                      key={key}
                      t={t}
                      title={t("composer.title", { subject: subjectLabel(plan.subject) })}
                      askWeek={!plan.weekStart}
                      busy={busy === `goals:${plan.id}`}
                      onCancel={() => setComposerFor(null)}
                      onSave={async (objectives, weekOf) => {
                        const ok = await run(
                          `goals:${plan.id}`,
                          () =>
                            correctWeeklyPlan(plan.id, {
                              objectives,
                              ...(weekOf ? { weekOf } : {}),
                              expectedRevision: plan.revision,
                            }),
                          t("saved"),
                        );
                        if (ok) setComposerFor(null);
                      }}
                    />
                  );
                }
                if (plan.status === "needs_correction") {
                  const need = needOf(plan);
                  if (need === "unreadable") {
                    return (
                      <UnreadableCard
                        key={key}
                        plan={plan}
                        fileName={plan.documentId ? fileNames[plan.documentId] ?? null : null}
                        onType={() => setComposerFor(plan.id)}
                        onPhoto={() =>
                          void captureAndUpload(
                            `photo:${plan.id}`,
                            plan.subject,
                            (documentId) =>
                              retryWeeklyPlanRead(plan.id, { expectedRevision: plan.revision, documentId }),
                            t("photo.sent"),
                          )
                        }
                        onRetry={() =>
                          void run(
                            `retry:${plan.id}`,
                            () => retryWeeklyPlanRead(plan.id, { expectedRevision: plan.revision }),
                            t("retrySent"),
                          )
                        }
                        {...shared}
                      />
                    );
                  }
                  if (need === "week") {
                    return (
                      <MissingWeekCard
                        key={key}
                        plan={plan}
                        onUse={(weekOf) =>
                          void run(
                            `week:${plan.id}`,
                            () => correctWeeklyPlan(plan.id, { weekOf, expectedRevision: plan.revision }),
                            t("saved"),
                          )
                        }
                        {...shared}
                      />
                    );
                  }
                  return (
                    <NeedsGoalsCard
                      key={key}
                      plan={plan}
                      canType={need === "goals"}
                      onType={() => setComposerFor(plan.id)}
                      {...shared}
                    />
                  );
                }
                if (plan.status === "processing") {
                  return <ProcessingCard key={key} plan={plan} onCheck={listing.reload} checking={listing.isFetching} {...shared} />;
                }
                if (plan.status === "conflict") {
                  const current = plan.conflictWithId
                    ? (plans.find((other) => other.id === plan.conflictWithId) ?? null)
                    : null;
                  return (
                    <ConflictCard
                      key={key}
                      plan={plan}
                      current={current}
                      name={name}
                      locale={locale}
                      onCheck={listing.reload}
                      onChoose={(keep) => {
                        if (!current) return;
                        void run(
                          `resolve:${plan.id}`,
                          () =>
                            resolveWeeklyPlanConflict(plan.id, keep, {
                              otherPlanId: current.id,
                              expectedRevisions: { [plan.id]: plan.revision, [current.id]: current.revision },
                            }),
                          t("resolved"),
                        );
                      }}
                      {...shared}
                    />
                  );
                }
                return <PlanFacts key={key} plan={plan} {...shared} />;
              })}

              {readOnly ? null : addSubject !== null ? (
                <GoalsComposer
                  t={t}
                  title={tp("addTitle")}
                  askWeek
                  defaultWeekOf={todayDay()}
                  subjects={subjects}
                  subject={addSubject}
                  subjectLabel={subjectLabel}
                  onSubject={onAddSubjectChange}
                  busy={busy === "add" || busy === "add-photo"}
                  onCancel={() => onAddSubjectChange(null)}
                  onPhoto={(weekOf) =>
                    void captureAndUpload(
                      "add-photo",
                      addSubject,
                      (documentId) =>
                        createWeeklyPlan({
                          contextType: "LEARNER",
                          contextId: learnerId,
                          subject: addSubject,
                          documentId,
                          ...(weekOf ? { weekOf } : {}),
                          ...(deviceTimezone() ? { timezone: deviceTimezone() } : {}),
                        }),
                      t("photo.sent"),
                    ).then((ok) => {
                      if (ok) onAddSubjectChange(null);
                    })
                  }
                  onSave={async (objectives, weekOf) => {
                    const ok = await run(
                      "add",
                      () =>
                        createWeeklyPlan({
                          contextType: "LEARNER",
                          contextId: learnerId,
                          subject: addSubject,
                          objectives,
                          ...(weekOf ? { weekOf } : {}),
                          ...(deviceTimezone() ? { timezone: deviceTimezone() } : {}),
                        }),
                      t("saved"),
                    );
                    if (ok) onAddSubjectChange(null);
                  }}
                />
              ) : subjects.length > 0 ? (
                <PlanButton
                  variant="secondary"
                  label={tp("addTitle")}
                  onPress={() => onAddSubjectChange(subjects[0])}
                  testID="weekly-plans-add"
                />
              ) : null}
            </>
          )}
        </View>
      ) : null}
    </Card>
  );
}

type SharedProps = {
  t: TFn;
  busy: string | null;
  readOnly: boolean;
  subjectLabel: (subject: string) => string;
  range: (plan: WeeklyPlan) => string | null;
  chipFor: (plan: WeeklyPlan) => { tone: ChipTone; label: string };
  removeArmed: string | null;
  onRemove: (plan: WeeklyPlan) => void;
};

function PlanHead({ plan, subjectLabel, range, chipFor, t }: { plan: WeeklyPlan } & SharedProps) {
  const chip = chipFor(plan);
  return (
    <>
      <View style={p.headRow}>
        <Text style={p.subjName}>{subjectLabel(plan.subject)}</Text>
        <StatusChip tone={chip.tone} label={chip.label} testID={`weekly-plan-chip-${plan.id}`} />
      </View>
      <Text style={p.meta}>{range(plan) ?? t("weekUnknown")}</Text>
    </>
  );
}

function RemoveAction({
  plan,
  label,
  t,
  busy,
  removeArmed,
  onRemove,
}: { plan: WeeklyPlan; label: string } & SharedProps) {
  const armed = removeArmed === plan.id;
  return (
    <PlanButton
      variant="text"
      label={armed ? t("removeConfirm") : label}
      busy={busy === `remove:${plan.id}`}
      disabled={busy !== null}
      onPress={() => onRemove(plan)}
      testID={`weekly-plan-remove-${plan.id}`}
    />
  );
}

/** Facts only: the row every read-only viewer gets, and the row a settled plan gets. */
function PlanFacts(props: { plan: WeeklyPlan } & SharedProps) {
  const { plan, t, readOnly } = props;
  const first = plan.objectives?.[0]?.text;
  const waitingOn =
    plan.status === "needs_correction"
      ? needOf(plan) === "unreadable"
        ? t("facts.unreadable")
        : needOf(plan) === "week"
          ? t("facts.week")
          : t("facts.needsAnswer")
      : plan.status === "conflict"
        ? t("facts.conflict")
        : plan.status === "processing"
          ? t("facts.processing")
          : null;
  return (
    <View testID={`weekly-plan-${plan.id}`}>
      <PlanHead {...props} />
      {waitingOn ? <Text style={p.body}>{waitingOn}</Text> : null}
      {first ? <Text style={p.body}>{t("firstGoal", { text: first })}</Text> : null}
      {readOnly ? null : <RemoveAction label={t("missingWeek.remove")} {...props} />}
    </View>
  );
}

function UnreadableCard(
  props: {
    plan: WeeklyPlan;
    fileName: string | null;
    onType: () => void;
    onPhoto: () => void;
    onRetry: () => void;
  } & SharedProps,
) {
  const { plan, fileName, onType, onPhoto, onRetry, t, busy } = props;
  const tp = useTranslations("parent.curriculum.sourcesPanel");
  return (
    <Card style={p.warnCard} testID={`weekly-plan-${plan.id}`}>
      <PlanHead {...props} />
      <Text style={[p.title, { marginTop: 8 }]} accessibilityRole="header">{tp("cantReadTitle")}</Text>
      <Text style={p.body}>
        {fileName ? t("unreadable.bodyNamed", { file: fileName }) : t("unreadable.bodyUnnamed")}
      </Text>
      <View style={p.actions}>
        <PlanButton label={t("unreadable.typeGoals")} onPress={onType} disabled={busy !== null} testID={`weekly-plan-type-${plan.id}`} />
        <PlanButton
          variant="secondary"
          label={t("unreadable.takePhoto")}
          onPress={onPhoto}
          busy={busy === `photo:${plan.id}`}
          disabled={busy !== null}
          testID={`weekly-plan-photo-${plan.id}`}
        />
        <View style={p.textActions}>
          <PlanButton
            variant="text"
            label={t("unreadable.retry")}
            onPress={onRetry}
            busy={busy === `retry:${plan.id}`}
            disabled={busy !== null}
            testID={`weekly-plan-retry-${plan.id}`}
          />
          <RemoveAction label={t("unreadable.remove")} {...props} />
        </View>
      </View>
    </Card>
  );
}

function MissingWeekCard(props: { plan: WeeklyPlan; onUse: (weekOf: string) => void } & SharedProps) {
  const { plan, onUse, t, busy } = props;
  const [value, setValue] = React.useState("");
  const [error, setError] = React.useState(false);
  const submit = () => {
    const day = parseDay(value);
    setError(!day);
    if (day) onUse(day);
  };
  return (
    <Card style={p.warnCard} testID={`weekly-plan-${plan.id}`}>
      <PlanHead {...props} />
      <Text style={[p.title, { marginTop: 8 }]} accessibilityRole="header">{t("missingWeek.title")}</Text>
      <Text style={p.body}>{t("missingWeek.body")}</Text>
      <Text style={p.fieldLabel}>{t("composer.weekLabel")}</Text>
      <Text style={p.fieldHint}>{t("composer.weekHint")}</Text>
      <TextInput
        value={value}
        onChangeText={(next) => {
          setValue(next);
          setError(false);
        }}
        placeholder={t("composer.weekPlaceholder")}
        accessibilityLabel={t("composer.weekLabel")}
        accessibilityHint={t("composer.weekHint")}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="numbers-and-punctuation"
        style={p.input}
        testID={`weekly-plan-week-${plan.id}`}
      />
      {error ? <Text style={p.fieldError} accessibilityRole="alert">{t("composer.badDate")}</Text> : null}
      <View style={p.actions}>
        <PlanButton
          label={t("missingWeek.use")}
          onPress={submit}
          busy={busy === `week:${plan.id}`}
          disabled={busy !== null}
          testID={`weekly-plan-use-${plan.id}`}
        />
        <RemoveAction label={t("missingWeek.remove")} {...props} />
      </View>
    </Card>
  );
}

/** `needs_correction` for a reason other than an unreadable file or a missing week. */
function NeedsGoalsCard(props: { plan: WeeklyPlan; canType: boolean; onType: () => void } & SharedProps) {
  const { plan, canType, onType, t, busy } = props;
  return (
    <Card style={p.warnCard} testID={`weekly-plan-${plan.id}`}>
      <PlanHead {...props} />
      <Text style={[p.title, { marginTop: 8 }]} accessibilityRole="header">
        {canType ? t("needsGoals.title") : t("needsOther.title")}
      </Text>
      <Text style={p.body}>{canType ? t("needsGoals.body") : t("needsOther.body")}</Text>
      <View style={p.actions}>
        {canType ? (
          <PlanButton label={t("unreadable.typeGoals")} onPress={onType} disabled={busy !== null} testID={`weekly-plan-type-${plan.id}`} />
        ) : null}
        <RemoveAction label={t("missingWeek.remove")} {...props} />
      </View>
    </Card>
  );
}

function ProcessingCard(props: { plan: WeeklyPlan; onCheck: () => void; checking: boolean } & SharedProps) {
  const { plan, onCheck, checking, t } = props;
  return (
    <Card testID={`weekly-plan-${plan.id}`}>
      <PlanHead {...props} />
      <Text style={p.body} accessibilityLiveRegion="polite">
        {plan.documentId ? t("processing.stageReading") : t("processing.stagePreparing")}
      </Text>
      <Text style={p.meta}>{t("processing.safe")}</Text>
      <View style={p.actions}>
        <PlanButton
          variant="secondary"
          label={t("processing.check")}
          onPress={onCheck}
          busy={checking}
          testID={`weekly-plan-check-${plan.id}`}
        />
      </View>
    </Card>
  );
}

function ConflictCard(
  props: {
    plan: WeeklyPlan;
    current: WeeklyPlan | null;
    name: string;
    locale: string;
    onChoose: (keep: "this" | "existing") => void;
    onCheck: () => void;
  } & SharedProps,
) {
  const { plan, current, name, locale, onChoose, onCheck, t, busy, subjectLabel, range } = props;
  const subject = subjectLabel(plan.subject);
  const covered = range(plan);
  const option = (side: WeeklyPlan, keep: "this" | "existing", action: string) => {
    const goal = side.objectives?.[0]?.text ?? t("noGoals");
    // "Added" only from a creation timestamp. A server that sends none gets
    // the honest "Last changed" from `updatedAt`, not a guessed added date.
    const createdAt = shortDate(locale, (side as { createdAt?: string | null }).createdAt);
    const updatedAt = createdAt ? null : shortDate(locale, side.updatedAt);
    const added = createdAt
      ? t("conflict.added", { date: createdAt })
      : updatedAt
        ? t("conflict.changed", { date: updatedAt })
        : null;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[action, goal, added].filter(Boolean).join(". ")}
        accessibilityState={{ disabled: busy !== null, busy: busy === `resolve:${plan.id}` }}
        disabled={busy !== null}
        onPress={() => onChoose(keep)}
        style={({ pressed }) => [p.option, pressed && p.pressed, busy !== null && p.disabled]}
        testID={`weekly-plan-${keep === "this" ? "use-new" : "keep-current"}-${plan.id}`}
      >
        <Text style={p.optionTitle}>{action}</Text>
        <Text style={p.body}>{goal}</Text>
        {added ? <Text style={p.meta}>{added}</Text> : null}
      </Pressable>
    );
  };
  return (
    <Card style={p.warnBorderCard} testID={`weekly-plan-${plan.id}`}>
      <Text style={p.title} accessibilityRole="header">
        {covered ? t("conflict.title", { subject, range: covered }) : t("conflict.titleNoRange", { subject })}
      </Text>
      <Text style={p.body}>{t("conflict.keeps", { name })}</Text>
      {current ? (
        <View style={p.actions}>
          {option(plan, "this", t("conflict.useNew"))}
          {option(current, "existing", t("conflict.keepCurrent"))}
        </View>
      ) : (
        // Without the other plan there is no revision to bind the choice to,
        // so no choice is offered.
        <View style={p.actions}>
          <Text style={p.body} accessibilityRole="alert">{t("conflict.otherMissing")}</Text>
          <PlanButton variant="secondary" label={t("processing.check")} onPress={onCheck} />
        </View>
      )}
    </Card>
  );
}

function GoalsComposer({
  t,
  title,
  askWeek,
  defaultWeekOf,
  subjects,
  subject,
  subjectLabel,
  onSubject,
  busy,
  onCancel,
  onSave,
  onPhoto,
}: {
  t: TFn;
  title: string;
  askWeek: boolean;
  defaultWeekOf?: string;
  subjects?: string[];
  subject?: string;
  subjectLabel?: (subject: string) => string;
  onSubject?: (subject: string) => void;
  busy: boolean;
  onCancel: () => void;
  onSave: (objectives: string[], weekOf: string | null) => void | Promise<void>;
  onPhoto?: (weekOf: string | null) => void | Promise<void>;
}) {
  const tc = useTranslations("common");
  const [goals, setGoals] = React.useState("");
  const [week, setWeek] = React.useState(defaultWeekOf ?? "");
  const [error, setError] = React.useState<"goals" | "date" | null>(null);

  const weekValue = (): string | null | false => {
    if (!askWeek) return null;
    const day = parseDay(week);
    if (!day) {
      setError("date");
      return false;
    }
    return day;
  };
  const save = () => {
    const objectives = lines(goals);
    if (objectives.length === 0) {
      setError("goals");
      return;
    }
    const day = weekValue();
    if (day === false) return;
    setError(null);
    void onSave(objectives, day);
  };
  const photo = () => {
    const day = weekValue();
    if (day === false) return;
    setError(null);
    void onPhoto?.(day);
  };

  return (
    <Card testID="weekly-plan-composer">
      <Text style={p.title} accessibilityRole="header">{title}</Text>
      {subjects && subject && onSubject && subjectLabel && subjects.length > 1 ? (
        <View style={[p.headRow, { marginTop: 8 }]}>
          {subjects.map((key) => {
            const active = key === subject;
            return (
              <Pressable
                key={key}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => onSubject(key)}
                style={[p.subjectChip, active && p.subjectChipActive]}
              >
                <Text style={[p.subjectChipText, active && p.subjectChipTextActive]}>{subjectLabel(key)}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      <Text style={p.fieldLabel}>{t("composer.goalsLabel")}</Text>
      <TextInput
        value={goals}
        onChangeText={(next) => {
          setGoals(next);
          setError(null);
        }}
        multiline
        accessibilityLabel={t("composer.goalsLabel")}
        style={[p.input, p.multiline]}
        testID="weekly-plan-composer-goals"
      />
      {error === "goals" ? <Text style={p.fieldError} accessibilityRole="alert">{t("composer.needGoals")}</Text> : null}
      {askWeek ? (
        <>
          <Text style={p.fieldLabel}>{t("composer.weekLabel")}</Text>
          <Text style={p.fieldHint}>{t("composer.weekHint")}</Text>
          <TextInput
            value={week}
            onChangeText={(next) => {
              setWeek(next);
              setError(null);
            }}
            placeholder={t("composer.weekPlaceholder")}
            accessibilityLabel={t("composer.weekLabel")}
            accessibilityHint={t("composer.weekHint")}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="numbers-and-punctuation"
            style={p.input}
            testID="weekly-plan-composer-week"
          />
          {error === "date" ? <Text style={p.fieldError} accessibilityRole="alert">{t("composer.badDate")}</Text> : null}
        </>
      ) : null}
      <View style={p.actions}>
        <PlanButton label={t("composer.save")} onPress={save} busy={busy} testID="weekly-plan-composer-save" />
        {onPhoto ? (
          <PlanButton
            variant="secondary"
            label={t("composer.photo")}
            onPress={photo}
            disabled={busy}
            testID="weekly-plan-composer-photo"
          />
        ) : null}
        <PlanButton variant="text" label={tc("actions.cancel")} onPress={onCancel} disabled={busy} testID="weekly-plan-composer-cancel" />
      </View>
    </Card>
  );
}
