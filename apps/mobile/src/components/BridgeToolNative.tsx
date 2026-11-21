/**
 * Cross-domain bridge tool — native parity with the web BridgeToolView.
 *
 * A short, UNSCORED try-it of a routine the learner already used in another
 * subject, set in THIS subject's own terms (the server's reviewed
 * `step.bridgeTool`):
 *
 *   evidence_highlighter — tap the sentences that support the claim;
 *   given_unknown_sorter — put each statement under what we know / what is
 *                          asked / not needed;
 *   observation_table    — choose the recorded row that backs the claim.
 *
 * "Check my thinking" reveals the reviewed model answer and why. Nothing is
 * sent to the server and nothing is scored: the lesson's own items stay the
 * evidence. Every choice is a button with a checked/selected state, the
 * explanation is announced politely, and every control is a switch-scan
 * target.
 */
import * as React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "./ApprovedType";
import type { ClientStep, TutorShellIdentity } from "@aivo/lesson-shell/client";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";
import { ScanTarget } from "@mobile/components/SwitchScan";

export type BridgeTool = NonNullable<ClientStep["bridgeTool"]>;
type BridgeRole = "given" | "asked" | "extra";
const ROLES: readonly BridgeRole[] = ["given", "asked", "extra"];
const ROLE_KEY: Record<BridgeRole, string> = { given: "bridgeGiven", asked: "bridgeAsked", extra: "bridgeExtra" };

export function BridgeToolNative({ tool, tutor, largeText }: { tool: BridgeTool; tutor: Pick<TutorShellIdentity, "color" | "border">; largeText: boolean }) {
  const t = useTranslations("learner.lesson");
  const [checked, setChecked] = React.useState(false);
  const [picked, setPicked] = React.useState<number[]>([]);
  const [sorted, setSorted] = React.useState<Record<number, BridgeRole>>({});
  const body = [st.body, largeText && st.large];
  const toggle = (i: number, single = false) => setPicked((p) => (single ? [i] : p.includes(i) ? p.filter((x) => x !== i) : [...p, i]));
  const reset = () => {
    setChecked(false);
    setPicked([]);
    setSorted({});
  };
  const chip = (on: boolean, model: boolean) => [st.chip, on && { borderColor: tutor.color, backgroundColor: C.card }, model && st.model];
  const chipText = (on: boolean) => [st.chipText, largeText && st.large, on && { color: tutor.color }];

  return (
    <View style={st.wrap} testID="bridge-tool" accessibilityLabel={t("bridgeTryIt")}>
      <Text style={st.head} accessibilityRole="header">{t("bridgeTryIt")}</Text>
      <Text style={body}>{tool.instruction}</Text>

      {tool.kind === "evidence_highlighter" ? (
        <>
          <Text style={[body, st.claim]}>
            <Text style={st.claimLabel}>{t("bridgeClaim")}: </Text>
            {tool.claim}
          </Text>
          {tool.sentences.map((sentence, i) => {
            const on = picked.includes(i);
            const proof = checked && tool.supportingIndexes.includes(i);
            return (
              <ScanTarget key={i} onActivate={() => toggle(i)} label={sentence} radius={RADIUS.md}>
                <Pressable
                  testID={`bridge-sentence-${i}`}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityHint={proof ? t("bridgeCheck") : undefined}
                  onPress={() => toggle(i)}
                  style={chip(on, proof)}
                >
                  <Text style={[chipText(on), proof && st.modelText]}>{sentence}</Text>
                </Pressable>
              </ScanTarget>
            );
          })}
        </>
      ) : null}

      {tool.kind === "given_unknown_sorter"
        ? tool.statements.map((statement, i) => (
            <View key={i} style={st.statement}>
              <Text style={body}>{statement.text}</Text>
              <View style={st.row} accessibilityRole="radiogroup" accessibilityLabel={statement.text}>
                {ROLES.map((role) => {
                  const on = sorted[i] === role;
                  const model = checked && statement.role === role;
                  const choose = () => setSorted((s) => ({ ...s, [i]: role }));
                  return (
                    <ScanTarget key={role} onActivate={choose} label={t(ROLE_KEY[role])} radius={RADIUS.md}>
                      <Pressable testID={`bridge-sort-${i}-${role}`} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={choose} style={chip(on, model)}>
                        <Text style={[chipText(on), model && st.modelText]}>{t(ROLE_KEY[role])}</Text>
                      </Pressable>
                    </ScanTarget>
                  );
                })}
              </View>
            </View>
          ))
        : null}

      {tool.kind === "observation_table" ? (
        <>
          <Text style={[body, st.claim]}>
            <Text style={st.claimLabel}>{t("bridgeClaim")}: </Text>
            {tool.claim}
          </Text>
          {tool.rows.map((row, i) => {
            const on = picked.includes(i);
            const proof = checked && tool.supportingRowIndex === i;
            const label = row.map((cell, j) => `${tool.columns[j]}: ${cell}`).join(", ");
            return (
              <ScanTarget key={i} onActivate={() => toggle(i, true)} label={label} radius={RADIUS.md}>
                <Pressable testID={`bridge-row-${i}`} accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ selected: on }} onPress={() => toggle(i, true)} style={chip(on, proof)}>
                  {row.map((cell, j) => (
                    <Text key={j} style={[chipText(on), proof && st.modelText]}>
                      <Text style={st.colLabel}>{tool.columns[j]}: </Text>
                      {cell}
                    </Text>
                  ))}
                  <Text style={st.pickState}>{on ? t("bridgePicked") : t("bridgeChoose")}</Text>
                </Pressable>
              </ScanTarget>
            );
          })}
        </>
      ) : null}

      <View accessibilityLiveRegion="polite">
        {checked ? (
          <Text style={body} testID="bridge-explanation">
            {tool.explanation}
          </Text>
        ) : null}
      </View>
      <ScanTarget onActivate={checked ? reset : () => setChecked(true)} label={checked ? t("bridgeAgain") : t("bridgeCheck")} radius={RADIUS.md}>
        <Pressable
          testID={checked ? "bridge-again" : "bridge-check"}
          accessibilityRole="button"
          onPress={checked ? reset : () => setChecked(true)}
          style={[st.action, { borderColor: tutor.border }]}
        >
          <Text style={[st.actionText, { color: tutor.color }]}>{checked ? t("bridgeAgain") : t("bridgeCheck")}</Text>
        </Pressable>
      </ScanTarget>
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, padding: 14, marginTop: 10, marginBottom: 10, gap: 8 },
  head: { fontSize: 15, fontWeight: "800", color: C.ink, fontFamily: FONT.body },
  body: { fontSize: 15, color: C.ink2, fontFamily: FONT.body, lineHeight: 21 },
  large: { fontSize: 18, lineHeight: 25 },
  claim: { fontStyle: "italic" },
  claimLabel: { fontWeight: "800", fontStyle: "normal" },
  statement: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, padding: 10, gap: 6 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { minHeight: 44, borderWidth: 2, borderColor: C.border, borderRadius: RADIUS.md, paddingHorizontal: 12, paddingVertical: 8, justifyContent: "center" },
  chipText: { fontSize: 15, fontWeight: "600", color: C.ink2, fontFamily: FONT.body },
  colLabel: { fontWeight: "800" },
  pickState: { marginTop: 4, fontSize: 12.5, fontWeight: "800", color: C.muted },
  // The model answer is marked by an underline AND weight, never colour alone.
  model: { borderStyle: "dashed" },
  modelText: { textDecorationLine: "underline", fontWeight: "800" },
  action: { minHeight: 44, borderWidth: 2, borderRadius: RADIUS.md, paddingHorizontal: 16, alignItems: "center", justifyContent: "center", alignSelf: "flex-start" },
  actionText: { fontSize: 14, fontWeight: "800" },
});
