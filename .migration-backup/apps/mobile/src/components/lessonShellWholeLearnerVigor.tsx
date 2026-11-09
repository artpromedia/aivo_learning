import * as React from "react";
import { View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { Allocator } from "./lessonShellWholeLearnerCompass";
import { Button, Choices, Describe, Save, Text, theme, useWhole, type Payload, type Value } from "./lessonShellWholeLearnerShared";

export function MoveCounter({ payload }: { payload: Payload<"VIG-MOVE@v1"> }) {
  const { t } = useWhole();
  const [movementId, setMovement] = React.useState(payload.movements[0].id);
  const [variant, setVariant] = React.useState<"seated" | "standing">("seated");
  const [reps, setReps] = React.useState(0);
  const [stoppedForPain, setStopped] = React.useState(false);
  const stopped = React.useRef(false);
  const movement = payload.movements.find(m => m.id === movementId)!;
  return <><Text>{t("movementSafety")}</Text>
    <Button testID="pain-stop" selected={stoppedForPain} onPress={() => { stopped.current = true; setStopped(true); }}>{t("painStop")}</Button>
    <Choices disabled={stoppedForPain} options={payload.movements} selected={[movementId]} label={t("chooseMovement")} onSelect={id => { if (!stopped.current) { setMovement(id); setReps(0); } }} />
    <Choices disabled={stoppedForPain} options={[{ id: "seated", label: t("seated") }, { id: "standing", label: t("standing") }]} selected={[variant]} label={t("movementVariant")} onSelect={id => { if (!stopped.current) setVariant(id as typeof variant); }} />
    <Text>{variant === "seated" ? movement.seatedAlternative : movement.label}</Text>
    <Button testID="move-count" disabled={stoppedForPain} onPress={() => { if (!stopped.current) setReps(n => n + 1); }}>{t("countMovement")}</Button>
    <Describe>{stoppedForPain ? t("painStopped") : t("movementState", { value: variant === "seated" ? movement.seatedAlternative : movement.label, reps, variant: t(variant) })}</Describe>
    <Save value={{ movementId, variant, reps, stoppedForPain } satisfies Value<"VIG-MOVE@v1">} />
  </>;
}
export function BodyMap({ payload }: { payload: Payload<"VIG-BODY@v1"> }) {
  const { t, size } = useWhole();
  const [regionId, setRegion] = React.useState("");
  return <><View accessibilityRole="image" accessibilityLabel={t("bodyOutline")}><Svg viewBox="0 0 100 160" width={size.target * 2} height={size.target * 3}><Circle cx={50} cy={20} r={15} fill={theme.card} stroke={theme.ink} /><Path d="M50 35 L50 95 M15 65 L50 45 L85 65 M25 150 L50 95 L75 150" fill="none" stroke={theme.ink} strokeWidth={4} /></Svg></View>
    <Choices options={payload.regions} selected={[regionId]} onSelect={setRegion} label={t("bodyRegions")} />
    <Describe>{t("selection", { value: payload.regions.find(r => r.id === regionId)?.label ?? t("none") })}</Describe><Save disabled={!regionId} value={{ regionId }} />
  </>;
}
export function VigorPlan({ payload }: { payload: Payload<"VIG-PLAN@v1"> }) {
  return payload.mode === "plate" ? <Allocator payload={payload} /> : <TrainingPlan payload={payload} />;
}
function TrainingPlan({ payload }: { payload: Extract<Payload<"VIG-PLAN@v1">, { mode: "training" }> }) {
  const { t } = useWhole();
  const [days, setDays] = React.useState<Extract<Value<"VIG-PLAN@v1">, { days: unknown }>["days"]>(() => Array.from({ length: payload.days }, () => ({ intensity: "rest" })));
  const [activeDay, setActiveDay] = React.useState(0);
  const update = (patch: Partial<(typeof days)[number]>) => setDays(d => d.map((day, i) => i === activeDay ? { ...day, ...patch } : day));
  return <><Text>{t("trainingConstraints", { rest: payload.minRestDays, variety: payload.minActivityTypes })}</Text>
    <Choices options={days.map((_, i) => ({ id: String(i), label: t("day", { n: i + 1 }) }))} selected={[String(activeDay)]} onSelect={id => setActiveDay(Number(id))} label={t("chooseDay")} />
    <Choices options={payload.activityTypes.map(id => ({ id, label: id }))} selected={days[activeDay].activityType ? [days[activeDay].activityType!] : []} onSelect={id => update({ activityType: id })} label={t("activityType")} />
    <Choices options={["rest", "easy", "hard"].map(id => ({ id, label: t(id) }))} selected={[days[activeDay].intensity]} onSelect={id => update({ intensity: id as "rest" | "easy" | "hard" })} label={t("effort")} />
    <Describe>{days.map((day, i) => `${t("day", { n: i + 1 })}: ${day.activityType ?? t("none")}, ${t(day.intensity)}`).join("; ")}</Describe><Save value={{ days }} />
  </>;
}
export function UnavailableCard() {
  const { t } = useWhole();
  const [alternate, setAlternate] = React.useState(false);
  return <View testID="whole-unavailable"><Text accessibilityRole="header">{t("approvalNeeded")}</Text><Describe>{t("approvalBody")}</Describe><Button onPress={() => setAlternate(true)}>{t("safeAlternative")}</Button>{alternate ? <Describe>{t("alternateContent")}</Describe> : null}</View>;
}
export function InfoCardQuiz({ payload }: { payload: Payload<"VIG-LIT@v1"> }) {
  const { t } = useWhole();
  const [answerId, setAnswer] = React.useState("");
  if (payload.sensitivity === "sensitive" && payload.districtApproved !== true) return <UnavailableCard />;
  return <><Text accessibilityRole="header">{payload.topic}</Text><Text>{payload.info}</Text>
    <Choices options={payload.options} selected={[answerId]} onSelect={setAnswer} label={t("infoQuestion")} />
    <Describe>{t("selection", { value: payload.options.find(o => o.id === answerId)?.label ?? t("none") })}</Describe><Save disabled={!answerId} value={{ answerId }} />
  </>;
}
