import * as React from "react";
import { Text } from "@mobile/components/ApprovedType";
import { AccessibilityInfo, View } from "react-native";
import {
  SUPPORT_OPTIONS,
  WHEN_OPTIONS,
  assessorRoleFor,
  formatAnswerLocalized,
  optSlug,
  questionCopy,
  roleLabelKey,
  sectionsFor,
  validateAnswers,
  visibleQuestions,
  type ConstructAnswer,
  type RoleAssessmentAnswers,
  type Task,
  type Translate,
} from "@aivo/prelearner";
import type { usePreparation } from "@aivo/prelearner/controller";
import { useTranslations } from "@mobile/i18n";
import { AssessmentFields } from "./AssessmentFields";
import {
  Body,
  Button,
  Card,
  Field,
  Fold,
  H2,
  Heading,
  Option,
  s,
} from "./Parts";

function evidenceText(tEco: Translate, a?: ConstructAnswer) {
  return [
    ...(a?.settings ?? []).map((v) => tEco("instrument.settings." + optSlug(v))),
    a?.when && WHEN_OPTIONS.some((o) => o.id === a.when)
      ? tEco("instrument.when." + a.when)
      : undefined,
    a?.support && SUPPORT_OPTIONS.some((o) => o.id === a.support)
      ? tEco("instrument.support." + a.support)
      : undefined,
    a?.example,
  ]
    .filter(Boolean)
    .join(" · ");
}
export type Flow = ReturnType<typeof usePreparation>;
export function DisplayAnswers({
  task,
  answers,
  edit,
}: {
  task: Pick<Task, "role" | "learnerName" | "ageBand">;
  answers: RoleAssessmentAnswers;
  edit?: (key: string) => void;
}) {
  const t = useTranslations("mobilePreparation.respondent");
  const tEco = useTranslations("assessmentEcosystem");
  const assessor = assessorRoleFor(task.role);
  const entries = visibleQuestions(
    task.role,
    task.learnerName,
    task.ageBand,
    answers,
  );
  return (
    <>
      {[...new Set(entries.map((x) => x.section.key))].map((k) => {
        const group = entries.filter((x) => x.section.key === k);
        return (
          <Fold
            key={k}
            label={tEco("instrument.sections." + assessor + "." + k + ".eyebrow", {
              name: task.learnerName,
            })}
            initial={
              !!edit &&
              group.some(
                (x) =>
                  !x.question.optional &&
                  !formatAnswerLocalized(tEco, x.question, answers[x.key]),
              )
            }
          >
            {group.map((x) => {
              const copy = questionCopy(tEco, task.role, k, x.question, task.learnerName);
              return (
                <View key={x.key} style={s.divider}>
                  <Text style={s.btnText}>{copy.label}</Text>
                  <Body>
                    {formatAnswerLocalized(tEco, x.question, answers[x.key]) ||
                      (x.question.optional ? t("skippedOptional") : t("needsAnswer"))}
                  </Body>
                  <Body small>{evidenceText(tEco, answers[x.key])}</Body>
                  {edit ? (
                    <Button
                      label={t("editQuestion", { question: copy.label })}
                      act={() => edit(x.key)}
                    />
                  ) : null}
                </View>
              );
            })}
          </Fold>
        );
      })}
    </>
  );
}
const saveKeys: Record<string, string> = {
  loading: "save.loading",
  ready: "save.ready",
  "saving-device": "save.savingDevice",
  "saved-device": "save.savedDevice",
  syncing: "save.syncing",
  synced: "save.synced",
  "device-error": "save.deviceError",
  "sync-error": "save.syncError",
  "auth-required": "save.authRequired",
  conflict: "save.conflict",
  revoked: "save.revoked",
};
function DraftState({ f }: { f: Flow }) {
  const t = useTranslations("mobilePreparation.respondent");
  const tEco = useTranslations("assessmentEcosystem");
  const d = f.draft;
  if (!d) return null;
  return (
    <Card>
      <Text accessibilityLiveRegion="polite" style={s.label}>
        {saveKeys[d.status] ? t(saveKeys[d.status]) : t("checkingSave")}
      </Text>
      {["sync-error", "device-error", "auth-required", "saved-device"].includes(
        d.status,
      ) ? (
        <Button label={t("retrySave")} act={() => void f.actions.retrySave()} />
      ) : null}
      {d.status === "conflict" ? (
        <>
          <H2>{t("conflictTitle")}</H2>
          <Body>{t("conflictBody")}</Body>
          {d.conflictKeys?.map((k) => {
            // Either device may have changed the answer that controls a
            // follow-up's visibility. Resolve its label from the whole instrument.
            const found =
              f.task &&
              sectionsFor(
                f.task.role,
                f.task.learnerName,
                f.task.ageBand,
              ).flatMap((section) =>
                section.questions
                  .filter((q) => section.key + "." + q.id === k)
                  .map((q) => ({ section, q })),
              )[0];
            const display = (cell?: ConstructAnswer) =>
              found
                ? formatAnswerLocalized(tEco, found.q, cell) || t("cleared")
                : t("responseUnavailable");
            const label =
              found && f.task
                ? questionCopy(tEco, f.task.role, found.section.key, found.q, f.task.learnerName)
                    .label
                : k;
            return (
              <View key={k} style={s.divider}>
                <H2>{label}</H2>
                <Body>
                  {t("thisDevice", { value: display(d.answers[k]) })}{" "}
                  {evidenceText(tEco, d.answers[k])}
                </Body>
                <Body>
                  {t("syncedVersion", { value: display(d.conflictRemote?.[k]) })}{" "}
                  {evidenceText(tEco, d.conflictRemote?.[k])}
                </Body>
              </View>
            );
          })}
          <Button
            label={t("keepDeviceEdits")}
            act={() => void f.actions.resolveConflict("local")}
          />
          <Button
            label={t("keepSyncedEdits")}
            act={() => void f.actions.resolveConflict("server")}
          />
        </>
      ) : null}
    </Card>
  );
}
export function Respondent({
  f,
  exit,
  authenticate,
}: {
  f: Flow;
  exit: () => void;
  authenticate: (create: boolean) => void;
}) {
  const { screen, task, draft, actions: a } = f;
  const tp = useTranslations("mobilePreparation");
  const t = useTranslations("mobilePreparation.respondent");
  const tActions = useTranslations("common.actions");
  const tEco = useTranslations("assessmentEcosystem");
  const [checked, check] = React.useState(false),
    [confirm, setConfirm] = React.useState(false),
    [note, setNote] = React.useState("");
  const consented = !!task?.consentedAt;
  const answers = draft?.answers ?? {};
  const list = task
    ? visibleQuestions(task.role, task.learnerName, task.ageBand, answers)
    : [];
  const index = Math.max(
    0,
    list.findIndex((i) => i.key === draft?.cursor),
  );
  const x = list[index];
  React.useEffect(() => {
    if (screen === "R3" && x && task)
      AccessibilityInfo.announceForAccessibility(
        questionCopy(tEco, task.role, x.section.key, x.question, task.learnerName).stem,
      );
    // Announce once per question, not on every poll: `task` is a fresh object
    // after each 30s revalidation and `x` after each keystroke.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, x?.key]);
  const source = task?.source ?? "family";
  const roleName = task ? tEco(roleLabelKey(task.role)) : "";
  if (screen === "R0")
    return (
      <>
        <Heading
          kicker={t("privateInvitation")}
          title={t("requestTitle")}
          description={t("requestDescription")}
        />
        <Card>
          <H2>AIVO Learning</H2>
          <Body>{t("introBody")}</Body>
          <Button
            label={t("openPrivateRequest")}
            primary
            act={() => void a.openLink()}
          />
          <Button label={tActions("back")} act={exit} />
        </Card>
      </>
    );
  if (screen === "R1") {
    const st = f.link?.status;
    const ok = st === "verified" || st === "used";
    const inactive =
      st &&
      ["expired", "revoked", "replaced", "declined", "unavailable"].includes(
        st,
      );
    const label =
      st === "wrong_account"
        ? t("link.wrongAccount")
        : inactive
          ? t(
              (
                {
                  expired: "link.expired",
                  revoked: "link.revoked",
                  replaced: "link.replaced",
                  declined: "link.declined",
                  unavailable: "link.unavailable",
                } as Record<string, string>
              )[st],
            )
          : ok
            ? t("link.verified")
            : t("link.verify");
    return (
      <>
        <Heading kicker={t("privateInvitation")} title={label} />
        <Card>
          <Body>
            {inactive
              ? t("link.inactiveBody")
              : ok
                ? t("link.continueBody")
                : t("link.signInBody")}
          </Body>
          {!inactive ? (
            <Button
              label={
                ok
                  ? t("link.continueWithAccount")
                  : st === "wrong_account"
                    ? t("link.switchAccount")
                    : t("link.signIn")
              }
              primary
              act={ok ? () => void a.openLink() : () => authenticate(false)}
            />
          ) : null}
          {!inactive && !ok && st !== "wrong_account" ? (
            <Button
              label={t("createAccount")}
              act={() => authenticate(true)}
            />
          ) : null}
          <Button label={tp("returnToWorkspace")} act={exit} />
        </Card>
      </>
    );
  }
  if (!task) return null;
  if (!task.collectionAuthorized)
    return (
      <Heading
        kicker={t("accountAccess")}
        title={t("collectionPaused")}
        description={t("collectionPausedBody")}
      />
    );
  if (screen === "R2")
    return (
      <>
        <Heading
          kicker={t("kickerInput", { source })}
          title={consented ? t("returnToAssessment") : t("beforeYouBegin")}
          description={task.learnerName + " · " + roleName}
        />
        <Card>
          {consented ? (
            <>
              <H2>
                {x
                  ? questionCopy(tEco, task.role, x.section.key, x.question, task.learnerName)
                      .label
                  : t("resumeTitle")}
              </H2>
              <Body>
                {x
                  ? t("resumeAt", { number: index + 1, total: list.length })
                  : t("readDraft")}
              </Body>
              <DraftState f={f} />
            </>
          ) : (
            <>
              <H2>{t("howUsedTitle")}</H2>
              <Body>{t("consentBody", { name: task.learnerName, source })}</Body>
              <Option
                label={t("consent")}
                checked={checked}
                act={() => check(!checked)}
              />
            </>
          )}
          <Button
            label={consented ? t("resumeAtThisQuestion") : t("beginAssessment")}
            primary
            disabled={(!consented && !checked) || f.loading}
            act={() => void (consented ? a.enter() : a.begin())}
          />
          {!task.self ? (
            <Button label={t("declineRequest")} act={() => setConfirm(true)} />
          ) : null}
          {confirm ? (
            <>
              <Body>{t("declineNote")}</Body>
              <Button
                label={t("confirmDecline")}
                danger
                act={() => void a.decline()}
              />
              <Button label={tp("keepRequest")} act={() => setConfirm(false)} />
            </>
          ) : null}
          <Button label={tp("returnToWorkspace")} act={exit} />
        </Card>
      </>
    );
  if (screen === "R3" && x)
    return (
      <>
        <Heading
          kicker={t("assessmentFor", { name: task.learnerName })}
          title={tEco(
            "instrument.sections." +
              assessorRoleFor(task.role) +
              "." +
              x.section.key +
              ".title",
            { name: task.learnerName },
          )}
          description={t("observationsDescription", { role: roleName, source })}
        />
        <DraftState f={f} />
        <Fold label={t("jumpToSection")}>
          {list
            .filter(
              (item, i) => !i || list[i - 1].section.key !== item.section.key,
            )
            .map((item) => (
              <Button
                key={item.key}
                label={tEco(
                  "instrument.sections." +
                    assessorRoleFor(task.role) +
                    "." +
                    item.section.key +
                    ".eyebrow",
                  { name: task.learnerName },
                )}
                act={() => void a.jump(item.key)}
              />
            ))}
        </Fold>
        <Button label={t("reviewAnswers")} act={() => void a.review()} />
        <Card>
          <Body small>
            {tEco(
              "instrument.sections." +
                assessorRoleFor(task.role) +
                "." +
                x.section.key +
                ".eyebrow",
              { name: task.learnerName },
            )}{" "}
            · {index + 1} / {list.length}
          </Body>
          <AssessmentFields
            key={x.key}
            task={task}
            sectionKey={x.section.key}
            mode={String(answers["educationContext.EDU-MODE"]?.v ?? "")}
            q={x.question}
            cell={answers[x.key] ?? {}}
            update={(v) => void a.edit(x.key, v)}
          />
          <View style={s.row}>
            <Button label={tActions("back")} act={() => void a.back()} />
            {x.question.optional ? (
              <Button
                label={t("skipOptional")}
                act={() => void a.next()}
              />
            ) : null}
            <Button
              label={index === list.length - 1 ? t("reviewAnswers") : t("next")}
              primary
              act={() => void a.next()}
            />
          </View>
          <Button label={t("saveAndExit")} act={() => void a.saveExit()} />
        </Card>
      </>
    );
  if (screen === "R4") {
    const result = validateAnswers(
      task.role,
      task.learnerName,
      task.ageBand,
      answers,
    );
    return (
      <>
        <Heading
          kicker={t("assessmentFor", { name: task.learnerName })}
          title={t("reviewTitle")}
          description={t("assessmentDescription", { role: roleName, source })}
        />
        <DraftState f={f} />
        <Card>
          <Body>
            {result.valid
              ? t("allAnswered")
              : t("missingCount", { count: result.missing.length })}
          </Body>
          <DisplayAnswers
            task={task}
            answers={answers}
            edit={(k) => void a.jump(k)}
          />
        </Card>
        <Card>
          <H2>{t("submitTitle")}</H2>
          <Body>{t("submitBody", { name: task.learnerName, source })}</Body>
          <Option
            label={t("attest")}
            checked={checked}
            act={() => check(!checked)}
          />
          <Button
            label={t("submit")}
            disabled={!checked || f.loading}
            primary
            act={() => void a.submit(checked)}
          />
          <Button label={t("saveAndExit")} act={() => void a.saveExit()} />
        </Card>
      </>
    );
  }
  const receipt = task.receipt;
  if (screen === "R5" && receipt)
    return (
      <>
        <Heading
          kicker={t("receiptKicker")}
          title={t("savedTitle")}
          description={t("receiptDescription", { name: task.learnerName, source })}
        />
        <Card>
          <H2>{t("received")}</H2>
          <Body>
            {receipt.respondentName} · {tEco(roleLabelKey(receipt.role))}
          </Body>
          <Body>
            {t("submittedAt", {
              when: new Date(receipt.submittedAt).toLocaleString(),
            })}
          </Body>
          <Body>
            {t("versionRequest", {
              version: receipt.revision,
              requestId: receipt.requestId,
            })}
          </Body>
          <Fold label={t("readSubmitted")}>
            <DisplayAnswers task={task} answers={receipt.answers} />
          </Fold>
        </Card>
        <Card>
          {task.started ? (
            <>
              <H2>{t("correctionNextTitle")}</H2>
              <Body>{t("correctionNextBody")}</Body>
              {task.history?.followUps.map((v, i) => (
                <Body key={i}>
                  {v.body} · {new Date(v.at).toLocaleString()}
                </Body>
              ))}
              <Field
                label={t("coordinatorNote")}
                multiline
                maxLength={1200}
                value={note}
                onChange={setNote}
              />
              <Button
                label={t("sendCorrection")}
                primary
                disabled={!note.trim() || f.loading}
                act={() => void a.followUp(note)}
              />
            </>
          ) : (
            <>
              <H2>{t("correctTitle")}</H2>
              <Body>{t("correctBody")}</Body>
              {confirm ? (
                <>
                  <Body>{t("reopenPrompt")}</Body>
                  <Button
                    label={t("reopen")}
                    primary
                    act={() => void a.correct()}
                  />
                  <Button
                    label={t("keepSubmitted")}
                    act={() => setConfirm(false)}
                  />
                </>
              ) : (
                <Button
                  label={t("startCorrection")}
                  act={() => setConfirm(true)}
                />
              )}
            </>
          )}
        </Card>
        <Button label={tp("returnToWorkspace")} act={exit} />
      </>
    );
  return (
    <Button label={t("retryOpening")} act={() => void a.reload()} />
  );
}
