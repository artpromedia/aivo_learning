import * as React from "react";
import { StyleSheet, Text, View, type TextProps } from "react-native";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";
import type { HarmonySceneModel } from "../../../../../../../packages/lesson-shell/src/teaching/domains/harmony-model";

type Kind = HarmonySceneModel["kind"];
type State = HarmonySceneModel["guided"]["state"];
type Workspace = { [K in Kind]: { kind: K; state: Extract<HarmonySceneModel, { kind: K }>["guided"]["state"] } }[Kind];

const Large = React.createContext(false);
function Body({ style, ...props }: TextProps) {
  const large = React.useContext(Large);
  return <Text {...props} style={[styles.text, large && styles.large, style]} />;
}
function Title({ style, ...props }: TextProps) { return <Body {...props} accessibilityRole="header" style={[styles.title, style]} />; }

function List({ label, items }: { label: string; items: readonly string[] }) {
  return <View style={styles.group}><Title>{label}</Title><View style={styles.group}>{items.map((item, i) => <Body key={i}>{item}</Body>)}</View></View>;
}

export function HarmonySceneView({ kind, state, reveal = false, large }: { kind: Kind; state: State; reveal?: boolean; large: boolean }) {
  const t = useTranslations("learner.lesson.teaching.domains.harmony");
  const p = { kind, state } as Workspace;
  const yesNo = (value: boolean) => t(value ? "yes" : "no");
  const date = (day: number) => `${[t("monday"), t("tuesday"), t("wednesday"), t("thursday"), t("friday"), t("saturday"), t("sunday")][day % 7]} · ${t("week", { value: Math.floor(day / 7) + 1 })}`;
  let content: React.ReactNode;
  switch (p.kind) {
    case "feeling_explorer": {
      const s = p.state;
      content = <><List label={t("clues")} items={s.clues.map(c => c.text)} /><List label={t("candidates")} items={s.candidates.map(c => c.word)} />
        {reveal && <><List label={t("plausible")} items={s.plausibleWords} />{s.candidates.map(c => <View style={styles.group} key={c.word}><Title>{c.word}</Title><List label={t("supports")} items={c.supportedBy.map(id => s.clues.find(x => x.id === id)!.text)} /><List label={t("contradicts")} items={c.contradictedBy.map(id => s.clues.find(x => x.id === id)!.text)} /></View>)}</>}
        <Body>{s.clarifyingQuestion}</Body>{s.intensity && <Body>{t("intensity")}: {t(s.intensity)}</Body>}</>;
      break;
    }
    case "support_menu": {
      const s = p.state;
      content = <><Body>{t("need")}: {s.need}</Body><List label={t("available")} items={s.allowances.map(a => t(a))} /><List label={t("options")} items={s.strategies.map(o => o.label)} />
        {reveal && <List label={t("fitting")} items={s.fittingIds.map(id => s.strategies.find(o => o.id === id)!.label)} />}<Body>{s.optOut}</Body><Body>{s.helpRoute}</Body></>;
      break;
    }
    case "strength_evidence": {
      const s = p.state;
      content = <><List label={t("evidence")} items={s.evidence.map(e => e.text)} /><List label={t("statements")} items={s.statements.map(c => c.text)} />{reveal && <List label={t("supported")} items={s.supportedIds.map(id => s.statements.find(c => c.id === id)!.text)} />}</>;
      break;
    }
    case "goal_plan": {
      const s = p.state;
      content = <><Body>{t("goal")}: {s.goal}</Body><Body>{t("measure")}: {s.measure.target} {s.measure.unit}</Body><Body>{t("deadline")}: {date(s.deadline)}</Body>
        {reveal && <><View style={styles.group} accessibilityLabel={t("timeline")}><Title>{t("timeline")}</Title>{s.plan.steps.map((step, i) => <Body key={i}>{date(step.day)}: {step.action}</Body>)}</View><Body>{t("review")}: {s.plan.checkpoint === null ? t("notSet") : date(s.plan.checkpoint)}</Body><List label={t("recovery")} items={s.plan.recoveryDays.map(date)} /><Body>{s.plan.support}</Body><Body>{t("workable")}: {yesNo(s.planWorks)}</Body><List label={t("reviewNotes")} items={s.planIssues} /></>}</>;
      break;
    }
    case "consent_check": {
      const s = p.state;
      content = <><Body>{t("request")}: {s.ask}</Body><Body>{t("answer")}: {t(s.answer === "none" ? "noAnswer" : s.answer)}</Body><Body>{t("pressure")}: {yesNo(s.pressure)}</Body><Body>{t("harm")}: {yesNo(s.harm)}</Body>{reveal && <List label={t("safeRoutes")} items={s.validActions.map(a => t(a))} />}</>;
      break;
    }
    case "conversation_repair": {
      const s = p.state;
      content = <><View style={styles.group} accessibilityLabel={t("transcript")}><Title>{t("transcript")}</Title>{s.turns.map(turn => <Body key={turn.id}><Body>{turn.speaker}</Body> ({t(turn.modality === "AAC" ? "aac" : turn.modality)}): {turn.text}</Body>)}</View><Body>{t("intended")}: {s.intended}</Body><Body>{t("understood")}: {s.understood}</Body><Body>{t("mismatch")}: {s.mismatch}</Body>{reveal && <List label={t("clarifying")} items={s.clarifyingIds.map(id => s.repairs.find(r => r.id === id)!.text)} />}</>;
      break;
    }
    case "perspective_board": {
      const s = p.state, records = [...s.facts, ...s.assumptions];
      content = <><Body>{s.people.find(person => person.id === s.focusPerson)!.name}</Body><List label={t("statements")} items={records.map(r => r.text)} />{reveal && <View style={styles.group}><List label={t("known")} items={s.knownIds.map(id => records.find(r => r.id === id)!.text)} /><List label={t("unknown")} items={s.unknownIds.map(id => records.find(r => r.id === id)!.text)} /><List label={t("assumed")} items={s.assumedIds.map(id => records.find(r => r.id === id)!.text)} /></View>}</>;
      break;
    }
    case "negotiation_table": {
      const s = p.state;
      content = <>{s.parties.map(person => <List key={person.id} label={person.name} items={person.needs.map(n => n.text)} />)}<List label={t("options")} items={s.options.map(o => o.label)} /><Body>{t("unsafe")}: {yesNo(s.unsafe)}</Body><Body>{t("unequalPower")}: {yesNo(s.powerImbalance)}</Body>{reveal && <><List label={t("fitting")} items={s.fittingIds.map(id => s.options.find(o => o.id === id)!.label)} /><List label={t("repair")} items={s.options.flatMap(o => o.repairAction ? [o.repairAction] : [])} /></>}</>;
      break;
    }
    case "decision_board": {
      const s = p.state;
      content = <><View style={styles.group}><Title>{t("criteria")}</Title><View><View style={styles.row}><Title style={styles.cell}>{t("condition")}</Title><Title style={styles.cell}>{t("priority")}</Title></View></View><View style={styles.group}>{s.criteria.map(c => <View style={styles.row} key={c.id}><Body style={styles.cell}>{c.text}</Body><Body style={styles.cell}>{t(c.priority)}</Body></View>)}</View></View>
        {s.options.map(o => <View style={styles.group} key={o.id}><Title>{o.label}</Title><Body>{t("shortTerm")}: {o.shortTerm}</Body><Body>{t("longTerm")}: {o.longTerm}</Body><List label={t("affected")} items={o.affected} />{reveal && <Body>{t("matched")}: {s.matchedCounts.find(c => c.optionId === o.id)!.count}</Body>}</View>)}
        {s.phase === "after" && s.evidence && <Body>{t("newEvidence")}: {s.evidence.text}</Body>}{reveal && <><List label={t("feasible")} items={s.feasibleIds.map(id => s.options.find(o => o.id === id)!.label)} /><List label={t("preferred")} items={s.preferredIds.map(id => s.options.find(o => o.id === id)!.label)} /></>}</>;
      break;
    }
    case "request_composer": {
      const s = p.state;
      content = <><Body>{t("need")}: {s.need}</Body><View style={styles.group} accessibilityLabel={t("helperMap")}><Title>{t("helperMap")}</Title>{s.helpers.map(h => <View style={styles.group} key={h.id}><Body>{h.role}</Body><Body>{t("available")}: {yesNo(h.available)}</Body><List label={t("canHelp")} items={h.canHelpWith} /></View>)}</View>{reveal && <><Body>{t("request")}: {s.parts.ask}</Body><Body>{t("when")}: {s.parts.when}</Body><Body>{t("complete")}: {yesNo(s.complete)}</Body><List label={t("capable")} items={s.capableIds.map(id => s.helpers.find(h => h.id === id)!.role)} /></>}<Body>{t("alternative")}: {s.helpers.find(h => h.id === s.alternativeId)!.role}</Body><Body>{s.escalation}</Body></>;
      break;
    }
    case "share_check": {
      const s = p.state;
      content = <><Body>{t("fictionalOnly")}</Body><Body>{t("audience")}: {s.audience}</Body><View style={styles.group} accessibilityLabel={t("checklist")}><Title>{t("checklist")}</Title><Body>{t("harm")}: {yesNo(s.harmful)}</Body>{s.items.map(i => <Body key={i.id}>{i.label} · {t("private")}: {yesNo(i.private)}</Body>)}{s.people.map(person => <Body key={person.id}>{person.name} · {t("permission")}: {t(person.consent)}</Body>)}</View>{s.context && <><Body>{t("selectedMoment")}: {s.context.selected}</Body><Body>{t("fullerAccount")}: {s.context.fuller}</Body></>}{reveal && <><Body>{t("nextAction")}: {t(s.requiredAction)}</Body><List label={t("privateDetails")} items={s.privateIds.map(id => s.items.find(i => i.id === id)!.label)} /><List label={t("missingPermission")} items={s.missingConsentIds.map(id => s.people.find(person => person.id === id)!.name)} /></>}</>;
      break;
    }
    case "setting_guide": {
      const s = p.state;
      content = <><Body>{s.setting}</Body><View style={styles.group} accessibilityLabel={t("expectations")}><Title>{t("expectations")}</Title>{s.expectations.map(e => <View style={styles.group} key={e.id}><Body>{e.text}</Body><Body>{t(e.source)} · {t("verified")}: {yesNo(e.verified)}</Body></View>)}</View><List label={t("options")} items={s.actions.map(a => a.label)} />{reveal && <List label={t("fitting")} items={s.fittingIds.map(id => s.actions.find(a => a.id === id)!.label)} />}</>;
      break;
    }
  }
  return <Large.Provider value={large}><View style={styles.panel} testID="harmony-scene" accessibilityLabel={t("workspace")}><Title>{t("workspace")}</Title><Body>{state.scene}</Body>{content}</View></Large.Provider>;
}

const styles = StyleSheet.create({
  group: { gap: 8, minWidth: 0 },
  panel: { gap: 12, minWidth: 0, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, padding: 12, backgroundColor: C.bg },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  cell: { flex: 1, flexShrink: 1 },
  text: { fontFamily: FONT.body, fontSize: 16, lineHeight: 24, color: C.ink, flexShrink: 1 },
  large: { fontSize: 22, lineHeight: 32 },
  title: { fontWeight: "700" },
});
