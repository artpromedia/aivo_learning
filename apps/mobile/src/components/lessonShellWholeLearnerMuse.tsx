import * as React from "react";
import { View } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { InteractiveCanvasNative } from "./stage/kit/InteractiveCanvasNative";
import { RoutineSequence } from "./lessonShellWholeLearnerCompass";
import { Button, Choices, Describe, Save, Share, Text, TextField, theme, useWhole, type Payload, type Value } from "./lessonShellWholeLearnerShared";

export function StudioCanvas({ payload }: { payload: Payload<"MUSE-STUDIO@v1"> }) {
  const { t, variant, size } = useWhole();
  const [elements, setElements] = React.useState<Value<"MUSE-STUDIO@v1">["elements"]>([]);
  const [kind, setKind] = React.useState<"shape" | "line" | "collage">("shape");
  const [elementDescription, setElementDescription] = React.useState("");
  const [description, setDescription] = React.useState("");
  const rows = variant.register === "prek2" || variant.level !== "STANDARD" ? 2 : 4;
  const cellDescription = (row: number, column: number) => t("canvasCell", { row: row + 1, column: column + 1, value: elements.filter(e => e.x === column && e.y === row).map(e => `${t(e.kind)}: ${e.description}`).join("; ") || t("emptyCell") });
  return <><Text>{payload.prompt}</Text><Text>{t("studioHelp")}</Text>
    <Choices label={t("chooseTool")} options={["shape", "line", "collage"].map(id => ({ id, label: t(id) }))} selected={[kind]} onSelect={id => setKind(id as typeof kind)} />
    <TextField label={t("elementDescription")} value={elementDescription} onChange={setElementDescription} />
    <InteractiveCanvasNative register={variant.register} rows={rows} columns={rows} describeState={cellDescription} renderCell={(row, column) => <View accessible={false}>{elements.filter(e => e.x === column && e.y === row).map((e, i) => <Svg key={i} accessible={false} width={size.target} height={size.target} viewBox="0 0 40 40">{e.kind === "shape" ? <Circle cx={20} cy={20} r={14} fill={theme.panelStrong} stroke={theme.ink} /> : e.kind === "line" ? <Path d="M5 35 L35 5" stroke={theme.ink} strokeWidth={2} /> : <><Rect x={4} y={4} width={24} height={24} fill={theme.panelStrong} stroke={theme.ink} /><Rect x={12} y={12} width={24} height={24} fill={theme.card} stroke={theme.ink} strokeDasharray="3 2" /></>}</Svg>)}</View>} onCellSelect={(row, column) => setElements(e => [...e, { kind, x: column, y: row, description: elementDescription.trim() || t(kind) }])} />
    <View accessibilityLabel={t("artElements")}>{elements.map((e, i) => <View key={i}><Text>{t("placedElement", { kind: t(e.kind), value: e.description, row: e.y + 1, column: e.x + 1 })}</Text><Button accessibilityLabel={t("removeElement", { n: i + 1 })} onPress={() => setElements(a => a.filter((_, index) => index !== i))}>{t("remove")}</Button></View>)}</View>
    <TextField label={t("artDescription")} value={description} onChange={setDescription} multiline /><Describe>{t("studioState", { count: elements.length })} {description}</Describe><Save value={{ elements, description }} />
  </>;
}
export function ColorWheel({ payload }: { payload: Payload<"MUSE-COLOR@v1"> }) {
  const { t } = useWhole();
  const [selected, setSelected] = React.useState("");
  const [groupName, setGroupName] = React.useState("");
  const [groups, setGroups] = React.useState<Record<string, string[]>>({});
  const [reflection, setReflection] = React.useState("");
  const groupNames = Object.keys(groups);
  const move = (name: string) => {
    if (!selected) return;
    setGroups(g => Object.fromEntries([...new Set([...Object.keys(g), name])].map(key => [key, [...(Object.hasOwn(g, key) ? g[key] : []).filter(id => id !== selected), ...(key === name ? [selected] : [])]])));
  };
  return <><Text>{t("colorHelp")}</Text><Choices label={t("swatches")} options={payload.swatches.map(s => ({ id: s.id, label: `${s.name} · ${s.pattern}` }))} selected={[selected]} onSelect={setSelected} />
    <TextField label={t("newGroup")} value={groupName} onChange={setGroupName} /><Button disabled={!groupName.trim()} onPress={() => { const name = groupName.trim(); setGroups(g => ({ ...g, [name]: Object.hasOwn(g, name) ? g[name] : [] })); setGroupName(""); }}>{t("createGroup")}</Button>
    <Choices label={t("placeGroup")} options={groupNames.map(id => ({ id, label: id }))} selected={[]} disabled={!selected} onSelect={move} />
    <Describe>{groupNames.map(name => `${name}: ${groups[name].map(id => payload.swatches.find(s => s.id === id)?.name).join(", ") || t("none")}`).join("; ") || t("none")}</Describe>
    <TextField label={t("reflectionOptional")} value={reflection} onChange={setReflection} multiline /><Save value={{ groups, reflection }} />
  </>;
}
export function CritiqueCompare({ payload }: { payload: Payload<"MUSE-CRIT@v1"> }) {
  const { t } = useWhole();
  const [describe, setDescribe] = React.useState("");
  const [analyze, setAnalyze] = React.useState("");
  const [interpret, setInterpret] = React.useState("");
  const [judge, setJudge] = React.useState("");
  const [provenance, setProvenance] = React.useState<string[]>([]);
  const [shareWithAdult, setShare] = React.useState(false);
  const sources = [...new Set(payload.works.flatMap(w => w.provenance))];
  return <><View>{payload.works.map((w, i) => <View key={w.id}><Text accessibilityRole="header">{t("work", { n: i + 1 })}</Text><Text>{w.description}</Text><Text accessibilityLabel={t("provenance")}>{w.provenance.join("; ")}</Text></View>)}</View>
    {payload.prompts.map(p => <Text key={p}>{p}</Text>)}
    <TextField label={t("describe")} value={describe} onChange={setDescribe} multiline /><TextField label={t("analyze")} value={analyze} onChange={setAnalyze} multiline /><TextField label={t("interpret")} value={interpret} onChange={setInterpret} multiline /><TextField label={t("judge")} value={judge} onChange={setJudge} multiline />
    <Choices label={t("sourcesUsed")} options={sources.map(id => ({ id, label: id }))} multiple selected={provenance} onSelect={id => setProvenance(p => p.includes(id) ? p.filter(v => v !== id) : [...p, id])} />
    {provenance.length ? <><Text>{t("sourceOrder")}</Text><RoutineSequence items={sources.map(id => ({ id, label: id }))} order={provenance} onOrderChange={setProvenance} /></> : null}
    <Share checked={shareWithAdult} onChange={setShare} /><Describe>{t(shareWithAdult ? "sharingOn" : "sharingOff")} {t("sourcesState", { count: provenance.length })}</Describe><Save value={{ describe, analyze, interpret, judge, provenance, shareWithAdult }} />
  </>;
}
