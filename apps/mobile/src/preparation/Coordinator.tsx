import * as React from "react";
import { View } from "react-native";
import { Text } from "@mobile/components/ApprovedType";
import { C } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";
import {
  canStart,
  formatAnswer,
  visibleQuestions,
  countCompleted,
  roleLabels,
  statusLabels,
  type RequestRow,
} from "@aivo/prelearner";
import {
  Body,
  Button,
  Card,
  CountRing,
  Fold,
  H2,
  Heading,
  Option,
  s,
} from "./Parts";
import { DisplayAnswers, type Flow } from "./Respondent";

function Row({ r, f }: { r: RequestRow; f: Flow }) {
  const t = useTranslations("mobilePreparation.coordinator");
  return (
    <View style={s.divider}>
      <View style={s.row}>
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{
            width: 38,
            minHeight: 38,
            borderRadius: 19,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor:
              r.role === "teacher" || r.role === "support"
                ? C.tealWash
                : C.primaryWash,
          }}
        >
          <Text style={s.btnText}>
            {r.person.name
              .trim()
              .split(/\s+/)
              .slice(0, 2)
              .map((part) => part[0])
              .join("")}
          </Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.btnText}>
            {r.person.name}
            {r.self ? ` · ${t("you")}` : ""}
          </Text>
          <Body small>
            {roleLabels[r.role]} · {statusLabels[r.status]}
            {r.accessLost ? " · access ended" : ""}
          </Body>
        </View>
      </View>
      <Button
        label={
          r.self
            ? r.status === "submitted"
              ? "View receipt"
              : r.status === "draft"
                ? "Resume"
                : "Start"
            : "Details"
        }
        act={() =>
          void (r.self ? f.actions.own() : f.actions.details(r.requestId))
        }
      />
    </View>
  );
}
export function Coordinator({ f }: { f: Flow }) {
  const { board: b, screen, actions: a } = f;
  const tp = useTranslations("mobilePreparation");
  const t = useTranslations("mobilePreparation.coordinator");
  const [ids, setIds] = React.useState<string[]>([]),
    [confirmation, setConfirmation] = React.useState(false);
  if (!b) return null;
  const selection = b.learnerName + " · " + b.sourceName;
  const all = b.requests.filter((x) => x.status !== "revoked"),
    done = countCompleted(b);
  const ready = canStart(b);
  if (screen === "CO1")
    return (
      <>
        <Heading
          kicker={b.sourceName + " / Discovery"}
          title={tp("prepareDiscovery")}
          description={
            "Collect observations for " +
            b.learnerName +
            " before their first discovery session."
          }
        />
        <Card hero>
          <View style={s.row}>
            <View style={{ flex: 1, minWidth: 145 }}>
              <Body small>Discovery preparation</Body>
              <H2>
                {b.started
                  ? "Discovery has started"
                  : !b.collectionAuthorized
                    ? "Collection decision pending"
                    : ready
                      ? "Ready for discovery"
                      : "Collecting observations"}
              </H2>
            </View>
            <CountRing done={done} total={all.length} />
          </View>
          <Body>
            {!b.collectionAuthorized
              ? "An authorized guardian or school privacy process must record the collection decision."
              : b.started
                ? "The discovery plan uses the submitted reports recorded at the start."
                : ready
                  ? "Every requested assessment is in. The learner can begin when they are ready."
                  : all.length === 1
                    ? "Begin with your own assessment. Choose the other adults whose observations you need."
                    : all.length -
                      done +
                      " of " +
                      all.length +
                      " requested assessments still need a submission."}
          </Body>
          {!b.collectionAuthorized ? (
            <Button label={t("checkDecision")} act={() => void a.reload()} />
          ) : (
            <>
              {ready || b.started ? (
                <Button
                  primary
                  label={t("seeDiscoveryPlan")}
                  act={() => void a.showPlan()}
                />
              ) : null}
              {!b.started ? (
                <Button
                  primary={!ready}
                  label={ready ? "Add respondents" : "Choose respondents"}
                  act={() => void a.choose()}
                />
              ) : null}
            </>
          )}
        </Card>
        <Card>
          <H2>Assessments</H2>
          <Body small>Every active request counts toward readiness.</Body>
          {all.map((r) => (
            <Row r={r} key={r.requestId} f={f} />
          ))}
        </Card>
        {b.requests.some((r) => r.status === "revoked") ? (
          <Card>
            <H2>Withdrawn requests</H2>
            {b.requests
              .filter((r) => r.status === "revoked")
              .map((r) => (
                <Row r={r} key={r.requestId} f={f} />
              ))}
          </Card>
        ) : null}
        <Card>
          <H2>What shapes discovery?</H2>
          <Body>
            See which observations are ready and which supports they suggest for
            this learner.
          </Body>
          <Button
            label={t("seeDiscoveryPlan")}
            disabled={!b.collectionAuthorized}
            act={() => void a.showPlan()}
          />
        </Card>
        <Card>
          <H2>Selected record</H2>
          <Body>{selection}</Body>
          <Body small>
            {[
              b.gradeLabel,
              b.source === "family"
                ? "Family preparation"
                : "School preparation",
            ]
              .filter(Boolean)
              .join(" · ")}
          </Body>
        </Card>
      </>
    );
  if (!b.collectionAuthorized)
    return (
      <Heading
        kicker="Account access"
        title={t("decisionPending")}
        description="Return here after the authorized data collection decision is recorded."
      />
    );
  if (screen === "CO2")
    return (
      <>
        <Heading
          kicker="Prepare discovery"
          title={t("chooseRespondents")}
          description={
            "Request an assessment about " +
            b.learnerName +
            " from an adult with current access in this " +
            (b.source === "family" ? "family." : "school.")
          }
        />
        <Card>
          <H2>
            {b.source === "family" ? "Family team" : "In-school support team"}
          </H2>
          <Body small>{selection}</Body>
          {b.eligible.length === 0 ? (
            <Body>No eligible respondents are available for this learner.</Body>
          ) : null}
          {b.eligible.map((p) => {
            const used = b.requests.some(
              (r) =>
                r.person.id === p.id &&
                (r.status !== "revoked" || r.accessLost),
            );
            return (
              <Option
                key={p.id}
                checked={ids.includes(p.id)}
                disabled={used || b.started}
                label={[
                  p.name,
                  roleLabels[p.role],
                  p.email,
                  used ? "Already requested or access ended" : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
                act={() =>
                  setIds((items) =>
                    items.includes(p.id)
                      ? items.filter((x) => x !== p.id)
                      : [...items, p.id],
                  )
                }
              />
            );
          })}
          <Button
            label={t("sendRequests")}
            primary
            disabled={!ids.length || b.started || f.loading}
            act={() => void a.send(ids)}
          />
          <Button label={t("backToBoard")} act={() => void a.home()} />
        </Card>
        <Body small>
          {b.source === "district"
            ? "The assigned teacher provisions staff in the learner’s in-school support team. An assessment request reaches an existing member for this learner and school."
            : "Each request belongs to one person, one learner and this preparation cycle."}
        </Body>
      </>
    );
  if (screen === "CO3") {
    const r = b.requests.find((x) => x.requestId === f.selectedRequestId);
    if (!r)
      return <Button label={t("backToBoard")} act={() => void a.home()} />;
    const open =
      !r.self &&
      !r.accessLost &&
      !b.started &&
      !["submitted", "revoked"].includes(r.status);
    return (
      <>
        <Heading
          kicker="Prepare discovery"
          title={t("requestActivity")}
          description={selection}
        />
        <Card>
          <H2>{r.person.name}</H2>
          <Body>
            {roleLabels[r.role]} · {statusLabels[r.status]}
          </Body>
          <Body>
            {r.status === "submitted"
              ? "The submission is filed with this learner and cycle."
              : r.status === "expired"
                ? "The link has expired. Resend it or withdraw the outstanding request."
                : r.status === "declined"
                  ? "This request still blocks discovery. Review the decline and decide whether to withdraw it."
                  : r.status === "revoked"
                    ? "This request is closed. Its link cannot submit answers."
                    : "This assessment is required before discovery starts."}
          </Body>
          {open && confirmation ? (
            <>
              <H2>Withdraw this request?</H2>
              <Body>
                This closes {r.person.name}’s request for {selection}. Their
                unfinished answers will no longer count toward readiness.
              </Body>
              <Button
                danger
                label={t("withdrawThisRequest")}
                act={() => void a.manage("withdraw")}
              />
              <Button
                label={tp("keepRequest")}
                act={() => setConfirmation(false)}
              />
            </>
          ) : open ? (
            <>
              {r.status !== "declined" ? (
                <Button
                  label={
                    r.status === "expired" ? "Send new link" : "Resend request"
                  }
                  act={() => void a.manage("resend")}
                />
              ) : null}
              {["draft", "requested"].includes(r.status) ? (
                <Button
                  label={t("sendReminder")}
                  act={() => void a.manage("remind")}
                />
              ) : null}
              <Button
                label={t("withdrawRequest")}
                danger
                act={() => setConfirmation(true)}
              />
            </>
          ) : null}
          {r.status === "submitted" ? (
            <Button
              primary
              label={t("viewSubmittedInput")}
              act={() => void a.showPlan(r.requestId)}
            />
          ) : null}
          <Button label={t("backToBoard")} act={() => void a.home()} />
        </Card>
        {f.plan?.histories
          ?.filter((h) => h.requestId === r.requestId)
          .map((h) => (
            <Card key={h.requestId}>
              <H2>Corrections</H2>
              {h.priorSubmissions.map((v) => (
                <Body key={v.revision}>
                  Earlier version {v.revision} · {v.respondentName} ·{" "}
                  {new Date(v.submittedAt).toLocaleString()}
                </Body>
              ))}
              {h.followUps.map((v, i) => (
                <Body key={i}>
                  Next collection · {v.body} · {new Date(v.at).toLocaleString()}
                </Body>
              ))}
            </Card>
          ))}
        <Card>
          <H2>Delivery and status</H2>
          {r.events.map((e, i) => (
            <Body key={i}>
              {e.text} · {new Date(e.at).toLocaleString()}
            </Body>
          ))}
        </Card>
      </>
    );
  }
  const p = f.plan;
  if (!p) return null;
  const selected = p.reports.find(
    (r) => r.requestId === f.reportId || r.submissionId === f.reportId,
  );
  return (
    <>
      <Heading
        kicker={b.sourceName}
        title={t("planTitle")}
        description={
          b.learnerName +
          " · " +
          (p.frozenAt ? "Plan saved when discovery started" : "Plan preview")
        }
      />
      <Card hero>
        <H2>
          {!p.reports.length
            ? "Waiting for the first report"
            : p.disagreements.length
              ? "Keep both perspectives"
              : "Plan the opening activity"}
        </H2>
        <Body>{p.summary}</Body>
      </Card>
      {p.disagreements.length ? (
        <Card>
          <Fold label={t("differences")}>
            {p.disagreements.map((group) => (
              <View key={group.key} style={s.divider}>
                {group.observations.map((o) => {
                  const report = p.reports.find(
                    (r) =>
                      r.submissionId === o.submissionId &&
                      r.respondentId === o.respondentId,
                  );
                  if (!report) return null;
                  const row = visibleQuestions(
                    report.role,
                    b.learnerName,
                    b.ageBand,
                    report.answers,
                  ).find((q) => q.key === o.key || q.question.id === o.key);
                  if (!row) return null;
                  return (
                    <View key={report.submissionId} style={{ gap: 3 }}>
                      <Text style={s.btnText}>
                        {report.respondentName} · {roleLabels[o.role]}
                      </Text>
                      <Body>
                        {row.question.stem}:{" "}
                        {formatAnswer(row.question, o.answer)}
                      </Body>
                      {o.answer.settings?.length ? (
                        <Body small>{o.answer.settings.join(" · ")}</Body>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            ))}
          </Fold>
        </Card>
      ) : null}
      {selected ? (
        <Card>
          <H2>{selected.respondentName}’s submitted input</H2>
          <Body>
            {selection} · {roleLabels[selected.role]} ·{" "}
            {new Date(selected.submittedAt).toLocaleString()}
          </Body>
          <DisplayAnswers
            task={{ ...b, role: selected.role }}
            answers={selected.answers}
          />
          {p.histories
            ?.find((h) => h.requestId === selected.requestId)
            ?.followUps.map((u, i) => (
              <Body key={i}>
                Correction for next collection · {u.body} ·{" "}
                {new Date(u.at).toLocaleString()}
              </Body>
            ))}
          <Button label={t("closeResponse")} act={() => void a.closeReport()} />
        </Card>
      ) : null}
      <Card>
        <H2>Submitted observations</H2>
        {!p.reports.length ? (
          <Body>An adult’s draft stays private until they submit.</Body>
        ) : (
          p.reports.map((r) => (
            <View key={r.submissionId} style={s.divider}>
              <Text style={s.btnText}>{r.respondentName}</Text>
              <Body>
                {roleLabels[r.role]} ·{" "}
                {new Date(r.submittedAt).toLocaleString()}
              </Body>
              <Button
                label={t("viewAnswers")}
                act={() => void a.showPlan(r.requestId)}
              />
            </View>
          ))
        )}
      </Card>
      <Card>
        <H2>What the learner will experience</H2>
        <Body>
          {p.reports.length
            ? "Opening activity: " + p.activityTitle
            : "The opening activity will appear after reports are submitted."}
        </Body>
        <Body>{p.supports.join(" · ")}</Body>
        <Body>
          Discovery checks the learner’s response directly. Adult observations
          guide how to present it.
        </Body>
      </Card>
      <Button label={t("backToBoard")} act={() => void a.home()} />
    </>
  );
}
