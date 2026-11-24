import * as React from "react";
import { Text } from "@mobile/components/ApprovedType";
import { AccessibilityInfo, View } from "react-native";
import {
  SUPPORT_OPTIONS,
  WHEN_OPTIONS,
  formatAnswer,
  roleLabels,
  sectionsFor,
  validateAnswers,
  visibleQuestions,
  type ConstructAnswer,
  type RoleAssessmentAnswers,
  type Task,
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

function evidenceText(a?: ConstructAnswer) {
  return [
    ...(a?.settings ?? []),
    WHEN_OPTIONS.find((o) => o.id === a?.when)?.label,
    SUPPORT_OPTIONS.find((o) => o.id === a?.support)?.label,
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
            label={group[0].section.eyebrow}
            initial={
              !!edit &&
              group.some(
                (x) =>
                  !x.question.optional &&
                  !formatAnswer(x.question, answers[x.key]),
              )
            }
          >
            {group.map((x) => (
              <View key={x.key} style={s.divider}>
                <Text style={s.btnText}>{x.question.label}</Text>
                <Body>
                  {formatAnswer(x.question, answers[x.key]) ||
                    (x.question.optional
                      ? "Skipped (optional)"
                      : "Needs an answer")}
                </Body>
                <Body small>{evidenceText(answers[x.key])}</Body>
                {edit ? (
                  <Button
                    label={t("editQuestion", { question: x.question.label })}
                    act={() => edit(x.key)}
                  />
                ) : null}
              </View>
            ))}
          </Fold>
        );
      })}
    </>
  );
}
const saveCopy: Record<string, string> = {
  loading: "Opening your draft…",
  ready: "Ready to begin",
  "saving-device": "Saving on this device…",
  "saved-device": "Saved on this device. Waiting to sync.",
  syncing: "Syncing your changes…",
  synced: "Saved and synced",
  "device-error": "Device save failed. Keep this screen open and retry.",
  "sync-error": "Saved on this device. Sync failed.",
  "auth-required": "Sign in again to sync this draft.",
  conflict: "Review overlapping edits",
  revoked: "Access to this request has ended.",
};
function DraftState({ f }: { f: Flow }) {
  const t = useTranslations("mobilePreparation.respondent");
  const d = f.draft;
  if (!d) return null;
  return (
    <Card>
      <Text accessibilityLiveRegion="polite" style={s.label}>
        {saveCopy[d.status] || t("checkingSave")}
      </Text>
      {["sync-error", "device-error", "auth-required", "saved-device"].includes(
        d.status,
      ) ? (
        <Button label={t("retrySave")} act={() => void f.actions.retrySave()} />
      ) : null}
      {d.status === "conflict" ? (
        <>
          <H2>Review overlapping edits</H2>
          <Body>
            These questions changed on both devices. Other edits will be
            combined.
          </Body>
          {d.conflictKeys?.map((k) => {
            // Either device may have changed the answer that controls a
            // follow-up's visibility. Resolve its label from the whole instrument.
            const question =
              f.task &&
              sectionsFor(
                f.task.role,
                f.task.learnerName,
                f.task.ageBand,
              ).flatMap((section) =>
                section.questions.filter((q) => section.key + "." + q.id === k),
              )[0];
            const display = (cell?: ConstructAnswer) =>
              question
                ? formatAnswer(question, cell) || "Cleared"
                : "Response unavailable";
            return (
              <View key={k} style={s.divider}>
                <H2>{question?.label ?? k}</H2>
                <Body>
                  This device · {display(d.answers[k])}{" "}
                  {evidenceText(d.answers[k])}
                </Body>
                <Body>
                  Synced version · {display(d.conflictRemote?.[k])}{" "}
                  {evidenceText(d.conflictRemote?.[k])}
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
    if (screen === "R3" && x)
      AccessibilityInfo.announceForAccessibility(x.question.stem);
  }, [screen, x?.key]);
  const source = task?.source === "district" ? "School" : "Family";
  if (screen === "R0")
    return (
      <>
        <Heading
          kicker="Private invitation"
          title={t("requestTitle")}
          description="An adult coordinator has requested your observations. Open the request to check your account."
        />
        <Card>
          <H2>AIVO Learning</H2>
          <Body>
            We are collecting observations before a learner begins discovery.
            Sign in to see your request. Keep this link private.
          </Body>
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
        ? "Use the invited account"
        : inactive
          ? (
              {
                expired: "This request link has expired",
                revoked: "Access to this request has ended",
                replaced: "Use your latest invitation",
                declined: "You declined this request",
                unavailable: "Request unavailable",
              } as Record<string, string>
            )[st]
          : ok
            ? "Your account is verified"
            : "Verify your account";
    return (
      <>
        <Heading kicker="Private invitation" title={label} />
        <Card>
          <Body>
            {inactive
              ? "Open the latest message or contact your coordinator."
              : ok
                ? "Continue to your request."
                : "Sign in with the account that received this message, or create an account and verify the invited address."}
          </Body>
          {!inactive ? (
            <Button
              label={
                ok
                  ? "Continue with my account"
                  : st === "wrong_account"
                    ? "Switch account"
                    : "Sign in"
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
        kicker="Account access"
        title={t("collectionPaused")}
        description="This assessment can open after the authorized collection decision is in place."
      />
    );
  if (screen === "R2")
    return (
      <>
        <Heading
          kicker={source + " input"}
          title={consented ? "Return to your assessment" : "Before you begin"}
          description={task.learnerName + " · " + roleLabels[task.role]}
        />
        <Card>
          {consented ? (
            <>
              <H2>{x?.question.label ?? "Resume your assessment"}</H2>
              <Body>
                {x
                  ? "Resume at question " +
                    (index + 1) +
                    " of " +
                    list.length +
                    "."
                  : "Read your saved draft to return to the exact question."}
              </Body>
              <DraftState f={f} />
            </>
          ) : (
            <>
              <H2>How your observations will be used</H2>
              <Body>
                You are answering about {task.learnerName} for this{" "}
                {source.toLowerCase()} discovery round. Your submission includes
                your name, role and time of submission. The coordinator can
                review it and AIVO can use it to plan discovery. Other
                respondents and the learner do not see your individual responses
                here.
              </Body>
              <Option
                label={t("consent")}
                checked={checked}
                act={() => check(!checked)}
              />
            </>
          )}
          <Button
            label={consented ? "Resume at this question" : "Begin assessment"}
            primary
            disabled={(!consented && !checked) || f.loading}
            act={() => void (consented ? a.enter() : a.begin())}
          />
          {!task.self ? (
            <Button label={t("declineRequest")} act={() => setConfirm(true)} />
          ) : null}
          {confirm ? (
            <>
              <Body>
                Declining leaves this request on the coordinator’s board. They
                can remove or replace it.
              </Body>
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
          kicker={"Assessment for " + task.learnerName}
          title={x.section.title}
          description={roleLabels[task.role] + " · " + source + " observations"}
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
                label={item.section.eyebrow}
                act={() => void a.jump(item.key)}
              />
            ))}
        </Fold>
        <Button label={t("reviewAnswers")} act={() => void a.review()} />
        <Card>
          <Body small>
            {x.section.eyebrow} · {index + 1} / {list.length}
          </Body>
          <AssessmentFields
            key={x.key}
            task={task}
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
              label={index === list.length - 1 ? "Review answers" : "Next"}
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
          kicker={"Assessment for " + task.learnerName}
          title={t("reviewTitle")}
          description={roleLabels[task.role] + " · " + source + " assessment"}
        />
        <DraftState f={f} />
        <Card>
          <Body>
            {result.valid
              ? "Every required question has a response."
              : result.missing.length + " required answers need attention."}
          </Body>
          <DisplayAnswers
            task={task}
            answers={answers}
            edit={(k) => void a.jump(k)}
          />
        </Card>
        <Card>
          <H2>Submit this assessment</H2>
          <Body>
            Your signed response will be attached to {task.learnerName}’s{" "}
            {source.toLowerCase()} record. You can reopen it for a correction
            until discovery starts.
          </Body>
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
          kicker="Submission receipt"
          title={t("savedTitle")}
          description={task.learnerName + " · " + source + " discovery round"}
        />
        <Card>
          <H2>Assessment received</H2>
          <Body>
            {receipt.respondentName} · {roleLabels[receipt.role]}
          </Body>
          <Body>
            Submitted {new Date(receipt.submittedAt).toLocaleString()}
          </Body>
          <Body>
            Version {receipt.revision} · Request {receipt.requestId}
          </Body>
          <Fold label={t("readSubmitted")}>
            <DisplayAnswers task={task} answers={receipt.answers} />
          </Fold>
        </Card>
        <Card>
          {task.started ? (
            <>
              <H2>Correction for the next collection</H2>
              <Body>
                Discovery has already started with this version. Record a
                correction for the coordinator to consider in the next
                collection.
              </Body>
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
              <H2>Correct my assessment</H2>
              <Body>
                Reopening makes this assessment required again until you review
                and resubmit.
              </Body>
              {confirm ? (
                <>
                  <Body>
                    Reopen this version for editing? Your earlier submission
                    will stay on file.
                  </Body>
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
