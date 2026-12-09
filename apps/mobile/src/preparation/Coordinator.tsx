import * as React from "react";
import { OfficialRecordPanel } from "@mobile/components/onboarding/OfficialRecordPanel";
import { View } from "react-native";
import { Text } from "@mobile/components/ApprovedType";
import { C } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";
import {
  canStart,
  formatAnswerLocalized,
  optSlug,
  questionCopy,
  roleLabelKey,
  statusLabelKey,
  visibleQuestions,
  countCompleted,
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
  const tEco = useTranslations("assessmentEcosystem");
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
            {tEco(roleLabelKey(r.role))} · {tEco(statusLabelKey(r.status))}
            {r.accessLost ? " · " + t("accessEnded") : ""}
          </Body>
        </View>
      </View>
      <Button
        label={
          r.self
            ? r.status === "submitted"
              ? t("viewReceipt")
              : r.status === "draft"
                ? t("resume")
                : t("start")
            : t("details")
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
  const tEco = useTranslations("assessmentEcosystem");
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
          kicker={t("kickerDiscovery", { source: b.sourceName })}
          title={tp("prepareDiscovery")}
          description={t("collectDescription", { name: b.learnerName })}
        />
        <Card hero>
          <View style={s.row}>
            <View style={{ flex: 1, minWidth: 145 }}>
              <Body small>{tp("discoveryPreparation")}</Body>
              <H2>
                {b.started
                  ? t("startedTitle")
                  : !b.collectionAuthorized
                    ? t("decisionPendingShort")
                    : ready
                      ? t("readyTitle")
                      : t("collectingTitle")}
              </H2>
            </View>
            <CountRing done={done} total={all.length} />
          </View>
          <Body>
            {!b.collectionAuthorized
              ? t("authorizeBody")
              : b.started
                ? t("startedBody")
                : ready
                  ? t("readyBody")
                  : all.length === 1
                    ? t("beginOwnBody")
                    : t("outstandingBody", {
                        remaining: all.length - done,
                        total: all.length,
                      })}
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
                  label={ready ? t("addRespondents") : t("chooseRespondents")}
                  act={() => void a.choose()}
                />
              ) : null}
            </>
          )}
        </Card>
        {ready && (
          <OfficialRecordPanel
            key={JSON.stringify([b.tenantId, b.cycleId, b.learnerId, b.coordinatorId])}
            learnerId={b.learnerId}
            name={b.learnerName}
          />
        )}
        <Card>
          <H2>{t("assessments")}</H2>
          <Body small>{t("everyActive")}</Body>
          {all.map((r) => (
            <Row r={r} key={r.requestId} f={f} />
          ))}
        </Card>
        {b.requests.some((r) => r.status === "revoked") ? (
          <Card>
            <H2>{t("withdrawnRequests")}</H2>
            {b.requests
              .filter((r) => r.status === "revoked")
              .map((r) => (
                <Row r={r} key={r.requestId} f={f} />
              ))}
          </Card>
        ) : null}
        <Card>
          <H2>{t("shapesTitle")}</H2>
          <Body>{t("shapesBody")}</Body>
          <Button
            label={t("seeDiscoveryPlan")}
            disabled={!b.collectionAuthorized}
            act={() => void a.showPlan()}
          />
        </Card>
        <Card>
          <H2>{t("selectedRecord")}</H2>
          <Body>{selection}</Body>
          <Body small>
            {[
              b.gradeLabel,
              b.source === "family"
                ? t("familyPreparation")
                : t("schoolPreparation"),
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
        kicker={t("accountAccess")}
        title={t("decisionPending")}
        description={t("returnAfterDecision")}
      />
    );
  if (screen === "CO2")
    return (
      <>
        <Heading
          kicker={t("prepareKicker")}
          title={t("chooseRespondents")}
          description={t("requestFrom", {
            name: b.learnerName,
            source: b.source,
          })}
        />
        <Card>
          <H2>{b.source === "family" ? t("familyTeam") : t("schoolSupportTeam")}</H2>
          <Body small>{selection}</Body>
          {b.eligible.length === 0 ? <Body>{t("noEligible")}</Body> : null}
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
                  tEco(roleLabelKey(p.role)),
                  p.email,
                  used ? t("alreadyRequested") : null,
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
          {b.source === "district" ? t("districtNote") : t("familyNote")}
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
    const resendable = r.status !== "declined";
    return (
      <>
        <Heading
          kicker={t("prepareKicker")}
          title={t("requestActivity")}
          description={selection}
        />
        <Card>
          <H2>{r.person.name}</H2>
          <Body>
            {tEco(roleLabelKey(r.role))} · {tEco(statusLabelKey(r.status))}
          </Body>
          <Body>
            {r.status === "submitted"
              ? t("submittedBody")
              : r.status === "expired"
                ? t("expiredBody")
                : r.status === "declined"
                  ? t("declinedBody")
                  : r.status === "revoked"
                    ? t("revokedBody")
                    : t("requiredBody")}
          </Body>
          {open && confirmation ? (
            <>
              <H2>{t("withdrawPrompt")}</H2>
              <Body>
                {t("withdrawDetail", { name: r.person.name, selection })}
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
              {resendable ? (
                <Button
                  label={r.status === "expired" ? t("sendNewLink") : t("resendRequest")}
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
              <H2>{t("corrections")}</H2>
              {h.priorSubmissions.map((v) => (
                <Body key={v.revision}>
                  {t("earlierVersion", {
                    revision: v.revision,
                    name: v.respondentName,
                    when: new Date(v.submittedAt).toLocaleString(),
                  })}
                </Body>
              ))}
              {h.followUps.map((v, i) => (
                <Body key={i}>
                  {t("nextCollection", {
                    body: v.body,
                    when: new Date(v.at).toLocaleString(),
                  })}
                </Body>
              ))}
            </Card>
          ))}
        <Card>
          <H2>{t("deliveryAndStatus")}</H2>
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
          (p.frozenAt ? t("planSaved") : t("planPreview"))
        }
      />
      <Card hero>
        <H2>
          {!p.reports.length
            ? t("waitingFirstReport")
            : p.disagreements.length
              ? t("keepBoth")
              : t("planOpening")}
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
                        {report.respondentName} · {tEco(roleLabelKey(o.role))}
                      </Text>
                      <Body>
                        {
                          questionCopy(
                            tEco,
                            report.role,
                            row.section.key,
                            row.question,
                            b.learnerName,
                          ).stem
                        }
                        : {formatAnswerLocalized(tEco, row.question, o.answer)}
                      </Body>
                      {o.answer.settings?.length ? (
                        <Body small>
                          {o.answer.settings
                            .map((v) => tEco("instrument.settings." + optSlug(v)))
                            .join(" · ")}
                        </Body>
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
          <H2>{t("submittedInputTitle", { name: selected.respondentName })}</H2>
          <Body>
            {selection} · {tEco(roleLabelKey(selected.role))} ·{" "}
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
                {t("correctionForNext", {
                  body: u.body,
                  when: new Date(u.at).toLocaleString(),
                })}
              </Body>
            ))}
          <Button label={t("closeResponse")} act={() => void a.closeReport()} />
        </Card>
      ) : null}
      <Card>
        <H2>{t("submittedObservations")}</H2>
        {!p.reports.length ? (
          <Body>{t("draftPrivate")}</Body>
        ) : (
          p.reports.map((r) => (
            <View key={r.submissionId} style={s.divider}>
              <Text style={s.btnText}>{r.respondentName}</Text>
              <Body>
                {tEco(roleLabelKey(r.role))} ·{" "}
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
        <H2>{t("learnerExperience")}</H2>
        <Body>
          {p.reports.length
            ? t("openingActivity", { title: p.activityTitle })
            : t("openingAfterReports")}
        </Body>
        <Body>{p.supports.join(" · ")}</Body>
        <Body>{t("discoveryChecks")}</Body>
      </Card>
      <Button label={t("backToBoard")} act={() => void a.home()} />
    </>
  );
}
