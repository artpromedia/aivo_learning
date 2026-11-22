import * as React from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "../../../ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";

export interface RoutineState {
  title: string; steps: { id: string; label: string; needs: string[] }[]; done: string[];
  derived: { validOrder: string[]; firstStep: string; nextStep: string; blockedSteps: string[] };
}
export interface TimelineState {
  title: string; tasks: { id: string; label: string; minutes: number }[]; breaks?: { id: string; label: string; minutes: number }[];
  derived: { schedule: { id: string; label: string; startText: string; finishText: string }[]; startText: string; deadlineText: string; finishText?: string; bufferMinutes?: number; latestStartText?: string };
}
export interface MoneyState {
  title: string; note: string; items: { label: string; priceCents: number; qty: number; sizeUnits?: number }[];
  derived: { lines: { label: string; totalText: string; unitPriceText: string | null }[]; totalText: string; remainingText: string; changeText: string; budgetText: string; paidText: string };
}
export interface CheckState {
  title: string; criteria: { id: string; label: string }[]; candidates: { id: string; label: string; met: string[] }[]; predicted: number; observed: number;
  derived: { firstUnmet: string; meetsAll: string[]; predictionGap: number };
}
export interface SortState {
  title: string; rule: string; switchedRule: string; items: { id: string; label: string; attrs: Record<string, string> }[];
  derived: { groups: Record<string, string[]>; switchedGroups: Record<string, string[]> };
}
export interface SafeState {
  title: string; note: string; safetyRule: string; availableHelper: string;
  options: { id: string; label: string; pausesToCheck: boolean; asksTrustedHelp: boolean; sharesPrivate: boolean; followsRule: boolean }[];
  derived: { safestOption: string | null; rejectedOptions: { id: string; label: string; reasonText: string }[] };
}
export type CompassState = RoutineState | TimelineState | MoneyState | CheckState | SortState | SafeState;
export interface CompassTask { id: string; prompt: string; state: CompassState; choices: { label: string; feedback?: string }[]; correct: number; hints: string[]; right: string }
export interface CompassBeat { id: string; state: CompassState; caption: string; why?: string }
export interface CompassDisplayModel {
  kind: string; focus: string; construct: string; adultTransition?: boolean; spec?: { adultTransition?: boolean };
  beats: CompassBeat[]; guided: CompassTask;
  misconception: { id: string; prompt: string; state: CompassState; claimHolds: boolean; feedbackYes: string; feedbackNo: string; reteach: CompassBeat[]; fresh: CompassTask };
  apply: { prompt: string; options: { id: string; label: string; state: CompassState }[]; reflectionStems: string[] };
  themes?: { variant: string; label: string; nouns: Record<string, string> }[];
}

export function CompassStateView({ state, focus, task = false, large, text = value => value }: { state: CompassState; focus: string; task?: boolean; large: boolean; text?: (value: string) => string }) {
  const t = useTranslations("learner.lesson.teaching.domains.compass");
  const body = [styles.body, large && styles.large];
  const line = (label: string, value: string | number) => <Text style={body}><Text style={styles.bold}>{label}{": "}</Text>{value}</Text>;
  const list = (items: string[]) => items.map((item, i) => <Text key={i} style={body}>{text(item)}</Text>);
  const minutes = (n: number) => t("minutes", { n });
  return <View style={styles.frame} testID="compass-workspace">
    <Text style={[body, styles.bold]} accessibilityRole="header">{text(state.title)}</Text>
    {"steps" in state ? <View style={styles.stack} testID="compass-routine">
      {(task ? state.steps.map(step => step.label) : state.derived.validOrder).map(label => {
        const step = state.steps.find(item => item.label === label)!;
        const status = state.done.includes(step.id) ? "doneStep" : !task && state.derived.blockedSteps.includes(label) ? "blocked" : !task && state.derived.nextStep === label ? "ready" : null;
        return <View key={step.id} style={styles.card}><Text style={[body, styles.bold]}>{text(label)}</Text>{status && <Text style={body}>{t(status)}</Text>}{step.needs.length > 0 && <View><Text style={[body, styles.bold]}>{t("needs")}</Text>{list(step.needs.map(id => state.steps.find(item => item.id === id)!.label))}</View>}</View>;
      })}
    </View> : "tasks" in state ? <View style={styles.stack} testID="compass-timeline">
      {line(t("start"), state.derived.startText)}{line(t("deadline"), state.derived.deadlineText)}
      {(task ? [...state.tasks, ...(state.breaks ?? [])] : state.derived.schedule).map(part => <View key={part.id} style={styles.card}><Text style={[body, styles.bold]}>{text(part.label)}</Text>{task ? <Text style={body}>{minutes((part as TimelineState["tasks"][number]).minutes)}</Text> : <Text style={body}>{(part as TimelineState["derived"]["schedule"][number]).startText}{" → "}{(part as TimelineState["derived"]["schedule"][number]).finishText}</Text>}</View>)}
      {!task && <View testID="compass-facts">{state.derived.finishText !== undefined && line(t("finish"), state.derived.finishText)}{state.derived.bufferMinutes !== undefined && line(t(state.derived.bufferMinutes < 0 ? "lateBy" : "buffer"), minutes(Math.abs(state.derived.bufferMinutes)))}{state.derived.latestStartText !== undefined && line(t("latestStart"), state.derived.latestStartText)}</View>}
    </View> : "items" in state && "budgetText" in state.derived ? (() => {
      const money = state as MoneyState;
      return <View style={styles.stack} testID="compass-money"><Text style={body}>{text(money.note)}</Text>{focus !== "best_value" && <>{line(t("budget"), money.derived.budgetText)}{line(t("paid"), money.derived.paidText)}</>}
        {money.items.map(item => <View key={item.label} style={styles.card}><Text style={[body, styles.bold]}>{text(item.label)}</Text>{line(t("price"), t("cents", { n: item.priceCents }))}{line(t("quantity"), item.qty)}{item.sizeUnits !== undefined && line(t("units"), item.sizeUnits)}</View>)}
        {!task && <View style={styles.stack} testID="compass-facts">{money.derived.lines.map(item => <View key={item.label} style={styles.card}><Text style={[body, styles.bold]}>{text(item.label)}</Text>{focus !== "best_value" && line(t("lineTotal"), item.totalText)}{item.unitPriceText !== null && line(t("perUnit"), item.unitPriceText)}</View>)}{focus !== "best_value" && <>{line(t("total"), money.derived.totalText)}{line(t("remaining"), money.derived.remainingText)}{line(t("change"), money.derived.changeText)}</>}</View>}
      </View>;
    })() : "criteria" in state ? <View style={styles.stack} testID="compass-check">
      {focus === "prediction_gap" && <Text style={body}>{t("trial", { predicted: state.predicted, observed: state.observed })}</Text>}
      {state.candidates.map(candidate => <View key={candidate.id} style={styles.card}><Text style={[body, styles.bold]}>{text(candidate.label)}</Text>{state.criteria.map(criterion => <Text key={criterion.id} style={body}>{candidate.met.includes(criterion.id) ? "✓ " : "○ "}{text(criterion.label)}{" — "}{t(candidate.met.includes(criterion.id) ? "evidence" : "noEvidence")}</Text>)}</View>)}
      {!task && <View testID="compass-facts">{line(t("firstUnmet"), text(state.derived.firstUnmet))}<Text style={[body, styles.bold]}>{t("meetsAll")}</Text>{list(state.derived.meetsAll)}{focus === "prediction_gap" && line(t("difference"), minutes(state.derived.predictionGap))}</View>}
    </View> : "rule" in state ? <View style={styles.stack} testID="compass-sort">
      {line(t("rule"), text(state.rule))}{line(t("newRule"), text(state.switchedRule))}
      {task ? state.items.map(item => <View key={item.id} style={styles.card}><Text style={[body, styles.bold]}>{text(item.label)}</Text>{Object.entries(item.attrs).map(([key, value]) => <React.Fragment key={key}>{line(text(key), text(value))}</React.Fragment>)}</View>) : <View style={styles.stack} testID="compass-facts">{[[state.rule, state.derived.groups], [state.switchedRule, state.derived.switchedGroups]].map(([rule, groups], i) => <View key={i} style={styles.stack}><Text style={[body, styles.bold]}>{text(rule as string)}</Text>{Object.entries(groups as Record<string, string[]>).map(([label, items]) => <View key={label} style={styles.card}><Text style={[body, styles.bold]}>{text(label)}</Text>{list(items)}</View>)}</View>)}</View>}
    </View> : "options" in state ? <View style={styles.stack} testID="compass-safe">
      <Text style={body}>{text(state.note)}</Text><Text style={[body, styles.bold]}>{text(state.safetyRule)}</Text>{line(t("helper"), text(state.availableHelper))}
      {state.options.map(option => <View key={option.id} style={styles.card}><Text style={[body, styles.bold]}>{text(option.label)}</Text>{line(t("pauseCheck"), t(option.pausesToCheck ? "yes" : "no"))}{line(t("trustedHelp"), t(option.asksTrustedHelp ? "yes" : "no"))}{line(t("privateSharing"), t(option.sharesPrivate ? "yes" : "no"))}{line(t("followsRule"), t(option.followsRule ? "yes" : "no"))}</View>)}
      {!task && <View testID="compass-facts">{state.derived.safestOption && line(t("checkedPlan"), text(state.derived.safestOption))}{state.derived.rejectedOptions.map(option => <Text key={option.id} style={body}>{text(option.label)}{": "}{text(option.reasonText)}</Text>)}</View>}
    </View> : null}
  </View>;
}
const styles = StyleSheet.create({
  frame: { minWidth: 0, alignSelf: "stretch", gap: 12, padding: 12, borderWidth: 2, borderColor: C.border, borderRadius: RADIUS.md, backgroundColor: C.bg },
  stack: { minWidth: 0, gap: 8 },
  card: { minWidth: 0, gap: 6, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, padding: 12 },
  body: { flexShrink: 1, color: C.ink, fontFamily: FONT.body, fontSize: 16, lineHeight: 24 },
  large: { fontSize: 20, lineHeight: 30 },
  bold: { fontWeight: "700" },
});
