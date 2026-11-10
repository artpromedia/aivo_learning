import * as React from "react";
import { AccessibilityInfo, Pressable, StyleSheet, Text, View } from "react-native";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";
import type { TeachingStudioNativeProps } from "../../../TeachingStudioNative";
import type { LinguaSceneModel } from "./types";
import { LinguaSceneView } from "./LinguaSceneView";

const LINGUA_MODEL_KINDS = ["lingua_listening_timeline", "lingua_register_roleplay"] as const;

type Stage = "model" | "guided" | "misconception" | "reteach" | "fresh" | "done";
type Cursor = { stage: Stage; beat: number };
const CURSORS = new Map<string, Cursor>();
export function LinguaTeachingStudio(props: TeachingStudioNativeProps) {
  return (LINGUA_MODEL_KINDS as readonly string[]).includes((props.segment.model as { kind: string }).kind) ? <LinguaPlayer {...props} /> : null;
}
function LinguaPlayer({ segment, interestSlug, large, awaitingNext, cursorKey, onDone }: TeachingStudioNativeProps) {
  const t = useTranslations("learner.lesson.teaching");
  const e = useTranslations("learner.lesson.teaching.domains.lingua");
  const model = segment.model as unknown as LinguaSceneModel;
  const [cursor, setCursor] = React.useState<Cursor>(() => cursorKey && CURSORS.get(cursorKey) || { stage: "model", beat: 0 });
  const [choice, setChoice] = React.useState<number | null>(null);
  const [claim, setClaim] = React.useState<boolean | null>(null);
  const [all, setAll] = React.useState(false);
  const [playing, setPlaying] = React.useState(false);
  const [reduced, setReduced] = React.useState(true);
  const [plain, setPlain] = React.useState(false);
  const acknowledged = React.useRef(false);
  const player = cursor.stage === "model" || cursor.stage === "reteach";
  const beats = cursor.stage === "reteach" ? model.misconception.reteach : model.beats;
  const index = Math.min(cursor.beat, beats.length - 1);
  const beat = beats[index]!;
  const guided = cursor.stage === "fresh" ? model.misconception.fresh : model.guided;
  const bridge = !plain && model.bridges?.find(b => b.interest === interestSlug);
  const move = (stage: Stage, beat = 0) => { setCursor({ stage, beat }); setChoice(null); setClaim(null); setPlaying(false); };
  const next = () => index < beats.length - 1 ? move(cursor.stage, index + 1) : move(cursor.stage === "reteach" ? "fresh" : "guided");
  React.useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (active) setReduced(value); });
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduced);
    return () => { active = false; sub.remove(); };
  }, []);
  React.useEffect(() => { if (cursorKey) CURSORS.set(cursorKey, cursor); }, [cursorKey, cursor]);
  React.useEffect(() => {
    if (!playing || !player || all || reduced) return;
    const timer = setTimeout(() => index < beats.length - 1 ? setCursor({ ...cursor, beat: index + 1 }) : next(), 5000);
    return () => clearTimeout(timer);
  });
  const body = [s.text, large && s.large];
  const button = (label: string, action: () => void, id?: string, disabled = false) => <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} testID={id} onPress={action} style={s.button}><Text style={body}>{label}</Text></Pressable>;
  return <View style={s.root} testID="lingua-studio">
    <Text style={body}>{e("practiceOnly")}</Text><Text style={body}>{e("simulation")}</Text><Text style={body}>{e("unavailable")}</Text>
    {bridge && <View><Text style={body}>{bridge.caption}</Text>{button(e("plain"), () => setPlain(true))}</View>}
    {button(t(all ? "backToPlayer" : "allSteps"), () => setAll(!all))}
    {all ? model.beats.map(b => <View key={b.id}><Text style={body}>{b.caption}</Text>{b.why && <Text style={body}>{t("why")}: {b.why}</Text>}<LinguaSceneView state={b.state} caption={b.caption} large={large} /></View>) : <>
      {player && <><Text style={body} accessibilityLiveRegion="polite">{beat.caption}</Text>{beat.why && <Text style={body}>{t("why")}: {beat.why}</Text>}<LinguaSceneView state={beat.state} caption={beat.caption} large={large} />
        <View style={s.buttons}>{button(t("replay"), () => move(cursor.stage, 0))}{button(t("back"), () => move(cursor.stage, index - 1), undefined, index === 0)}{button(t("next"), next, "lingua-next")}{!reduced && button(t(playing ? "pause" : "play"), () => setPlaying(!playing))}</View>
      </>}
      {(cursor.stage === "guided" || cursor.stage === "fresh") && <View style={s.root}><Text style={body}>{t("yourTurn")}</Text><Text style={body}>{guided.prompt}</Text><LinguaSceneView state={guided.state} caption={guided.prompt} large={large} />
        {guided.choices.map((c, i) => <React.Fragment key={i}>{button(c.label, () => setChoice(i), `lingua-choice-${i}`)}</React.Fragment>)}
        {choice !== null && <Text style={body} accessibilityLiveRegion="polite">{choice === guided.correct ? guided.right : guided.hints[0]}</Text>}
        {choice !== null && <View testID="lingua-response"><LinguaSceneView state={guided.choices[choice]!.state} caption={guided.prompt} large={large} /></View>}
        {choice === guided.correct && button(t("next"), () => move(cursor.stage === "fresh" ? "done" : "misconception"), "lingua-guided-next")}
        {button(t("skipTogether"), () => move(cursor.stage === "fresh" ? "done" : "misconception"))}
      </View>}
      {cursor.stage === "misconception" && <View style={s.root}><Text style={body}>{model.misconception.prompt}</Text><LinguaSceneView state={model.misconception.state} caption={model.misconception.prompt} large={large} />{button(t("yesItIs"), () => setClaim(true))}{button(t("noItIsNot"), () => setClaim(false))}
        {claim !== null && <><Text style={body} accessibilityLiveRegion="polite">{claim ? model.misconception.feedbackYes : model.misconception.feedbackNo}</Text>{button(t("showWhy"), () => move("reteach"))}</>}
      </View>}
      {cursor.stage === "done" && <><Text style={body}>{t("doneNote")}</Text>{button(t("readyToPractice"), () => { if (!acknowledged.current) { acknowledged.current = true; onDone(); } }, undefined, awaitingNext)}</>}
      {!player && button(t("watchAgain"), () => move("model"))}
    </>}
  </View>;
}

const s = StyleSheet.create({ root: { gap: 12, minWidth: 0 }, text: { fontFamily: FONT.body, fontSize: 16, lineHeight: 24, color: C.ink }, large: { fontSize: 22, lineHeight: 32 }, buttons: { flexDirection: "row", flexWrap: "wrap", gap: 8 }, button: { minHeight: 48, padding: 12, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, backgroundColor: C.bg } });

export const linguaTeachingDomain = {
  kinds: LINGUA_MODEL_KINDS as readonly string[],
  Studio: LinguaTeachingStudio,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioNativeProps> };
