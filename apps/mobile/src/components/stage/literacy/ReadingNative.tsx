import * as React from "react";
import { literacyTileStyle } from "./literacyTileStyle";
import { Pressable, View } from "react-native";
import { Text } from "../../ApprovedType";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { ClientSceneSpec } from "@aivo/content-pack/scene-client";
import type { SceneResponse } from "@aivo/content-pack/scene-answer";
import type { TutorShellIdentity } from "@aivo/lesson-shell/client";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import { isRtlLang, normalizeReadingSettings, type ReadingSettings } from "@aivo/lesson-shell/client";
import { useTranslations, type TFn } from "@mobile/i18n";
import { NATIVE_TOKENS } from "@aivo/design-tokens";
import { speakStageText } from "../stageSpeech";
import type { SupportLadder } from "@/components/learner/stage/band/useSupportLadderCore";
import { BandActionButton, BandStatusNative, useBandStatus } from "../band/bandNativeUi";

interface ReadingNativeProps {
  scene: ClientSceneSpec;
  tutor: TutorShellIdentity;
  awaitingNext: boolean;
  ladder: SupportLadder;
  register: AgeBand;
  singleSwitch?: boolean;
}

function ScanControls({ label, next, select, disabled, target, nextLabel }: { label: string; next: () => void; select: () => void; disabled: boolean; target: number; nextLabel?: string }) {
  const t = useTranslations("learner.lesson.stage.literacy") as TFn;
  return <View accessibilityLabel={label} style={{ flexDirection: "row", gap: 8 }}>
    <Pressable accessibilityRole="button" style={{ minHeight: target, justifyContent: "center" }} disabled={disabled} onPress={next}><Text>{nextLabel ?? t("scanNext")}</Text></Pressable>
    <Pressable accessibilityRole="button" style={{ minHeight: target, justifyContent: "center" }} disabled={disabled} onPress={select}><Text>{t("scanSelect")}</Text></Pressable>
  </View>;
}

function ReadingSettingsPanel({ settings, update, target }: { settings: ReadingSettings; update: (patch: Partial<ReadingSettings>) => void; target: number }) {
  const t = useTranslations("learner.lesson.stage.literacy") as TFn;
  const choices: ReadingSettings["fontFamily"][] = ["sans", "serif"];
  return <View accessibilityLabel={t("readerSettings")} style={{ gap: 8, padding: 8, borderWidth: 1 }}>
    <Text>{t("readerSettings")}</Text>
    <View style={{ flexDirection: "row", gap: 8 }}>{choices.map((font) => <Pressable key={font} style={{ minHeight: target, justifyContent: "center" }} accessibilityRole="button" accessibilityState={{ selected: settings.fontFamily === font }} onPress={() => update({ fontFamily: font })}><Text>{t(`font${font[0]!.toUpperCase()}${font.slice(1)}`)}</Text></Pressable>)}</View>
    <Pressable style={{ minHeight: target, justifyContent: "center" }} accessibilityRole="button" onPress={() => update({ fontFamily: "sans", letterSpacing: 0.1, wordSpacing: 0.3, lineHeight: 1.8 })}><Text>{t("easierReading")}</Text></Pressable>
    <View style={{ flexDirection: "row", gap: 8 }}>
      <Pressable style={{ minHeight: target, justifyContent: "center" }} accessibilityRole="button" onPress={() => update({ letterSpacing: Math.max(0, settings.letterSpacing - 0.05) })}><Text>− {t("letterSpacing")}</Text></Pressable>
      <Pressable style={{ minHeight: target, justifyContent: "center" }} accessibilityRole="button" onPress={() => update({ letterSpacing: Math.min(0.2, settings.letterSpacing + 0.05) })}><Text>+ {t("letterSpacing")}</Text></Pressable>
      <Pressable style={{ minHeight: target, justifyContent: "center" }} accessibilityRole="button" onPress={() => update({ wordSpacing: Math.max(0, settings.wordSpacing - 0.1) })}><Text>− {t("wordSpacing")}</Text></Pressable>
      <Pressable style={{ minHeight: target, justifyContent: "center" }} accessibilityRole="button" onPress={() => update({ wordSpacing: Math.min(1, settings.wordSpacing + 0.1) })}><Text>+ {t("wordSpacing")}</Text></Pressable>
    </View>
    <View style={{ flexDirection: "row", gap: 8 }}>
      <Pressable style={{ minHeight: target, justifyContent: "center" }} accessibilityRole="button" accessibilityState={{ selected: settings.lineFocus }} onPress={() => update({ lineFocus: !settings.lineFocus })}><Text>{t("lineFocus")}</Text></Pressable>
      <Pressable style={{ minHeight: target, justifyContent: "center" }} accessibilityRole="button" accessibilityState={{ selected: settings.readingRuler }} onPress={() => update({ readingRuler: !settings.readingRuler })}><Text>{t("readingRuler")}</Text></Pressable>
      <Pressable style={{ minHeight: target, justifyContent: "center" }} accessibilityRole="button" onPress={() => update({ lineHeight: Math.min(2.4, settings.lineHeight + 0.1) })}><Text>+ {t("lineHeight")}</Text></Pressable>
      <Pressable style={{ minHeight: target, justifyContent: "center" }} accessibilityRole="button" onPress={() => update({ lineHeight: Math.max(1.2, settings.lineHeight - 0.1) })}><Text>− {t("lineHeight")}</Text></Pressable>
    </View>
  </View>;
}

export function SoundboxNative({ scene, tutor, awaitingNext, ladder, register, singleSwitch }: ReadingNativeProps) {
  const t = useTranslations("learner.lesson.stage.literacy") as TFn;
  const bandT = useTranslations("learner.lesson.stage.band") as TFn;
  const activity = scene.bandActivity?.kind === "soundbox" ? scene.bandActivity : null;
  const [placed, setPlaced] = React.useState<string[]>([]);
  const [selected, setSelected] = React.useState("");
  const [beats, setBeats] = React.useState(0);
  const [scan, setScan] = React.useState(0);
  const [tried, setTried] = React.useState<string[]>([]);
  const state = useBandStatus(scene, ladder, bandT);
  const size = NATIVE_TOKENS.register[register];
  if (!activity) return null;
  const locked = awaitingNext || ladder.resolved || ladder.pending || state.checking;
  const open = Array.from({ length: activity.boxes }, (_, index) => placed[index] ?? "");
  const bank = activity.tiles.filter((tile) => !placed.includes(tile.id));
  const scanTargets = activity.mode === "syllables" ? ["beat"] : bank.map((tile) => tile.id);
  const selectTile = (id: string) => {
    setSelected(id);
    const tile = activity.tiles.find((item) => item.id === id);
    if (tile) speakStageText(tile.say ?? tile.text, { language: activity.lang ?? scene.targetVoice });
  };
  const place = (index: number) => {
    if (open[index]) setPlaced((current) => current.map((id, slot) => slot === index ? "" : id));
    else if (selected) setPlaced((current) => current.map((id, slot) => slot === index ? selected : id));
    setSelected("");
    setTried([]);
  };
  const submit = () => {
    const response: SceneResponse = activity.mode === "syllables"
      ? { value: beats }
      : activity.mode === "blend"
        ? { value: selected }
        : { sequence: open.filter(Boolean) };
    void state.check(response, scene.oops ?? t("keepWorking"), () => setTried(activity.mode === "blend" && selected ? [selected] : [...open.filter(Boolean)]));
  };
  return <View testID="literacy-soundbox" style={{ gap: size.gap, padding: size.pad }}>
    {activity.word ? <Text style={{ fontSize: size.typePrompt, writingDirection: isRtlLang(activity.lang ?? scene.targetVoice) ? "rtl" : "ltr" }}>{activity.word}</Text> : null}
    {activity.picture ? <Text>{activity.picture}</Text> : null}
    {activity.chain?.map((word, index) => <Text key={`${word}-${index}`}>{word}</Text>)}
    {activity.mode === "syllables" ? <View><Pressable accessibilityRole="button" style={{ ...literacyTileStyle(register), justifyContent: "center" }} disabled={locked} onPress={() => setBeats((n) => Math.min(8, n + 1))}><Text>{t("syllables")} · {beats}</Text></Pressable><Pressable accessibilityRole="button" style={{ ...literacyTileStyle(register), justifyContent: "center" }} disabled={locked || beats === 0} onPress={() => { setBeats(0); setTried([]); }}><Text>{t("startOver")}</Text></Pressable></View> : (
      <>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: size.gap }}>{(activity.mode === "blend" ? activity.tiles : bank).map((tile) => <Pressable key={tile.id} accessibilityRole="button" accessibilityState={{ selected: selected === tile.id }} disabled={locked} onPress={() => selectTile(tile.id)} style={{ ...literacyTileStyle(register), justifyContent: "center", paddingHorizontal: size.pad, opacity: tried.includes(tile.id) ? 0.55 : 1 }}><Text>{tile.text}{tried.includes(tile.id) ? ` — ${t("tried")}` : ""}</Text></Pressable>)}</View>
        {activity.mode !== "blend" ? <View><Text>{t("soundboxes")}</Text><View style={{ flexDirection: "row", flexWrap: "wrap", gap: size.gap }}>{open.map((id, index) => <Pressable key={index} accessibilityRole="button" disabled={locked} onPress={() => place(index)} style={{ ...literacyTileStyle(register), minWidth: size.target, justifyContent: "center", alignItems: "center", borderWidth: 1, borderStyle: "dashed" }}><Text>{activity.tiles.find((tile) => tile.id === id)?.text ?? t("emptySlot")}{id && tried.includes(id) ? ` — ${t("tried")}` : ""}</Text></Pressable>)}</View></View> : null}
      </>
    )}
    {singleSwitch ? <ScanControls label={t("singleSwitch")} disabled={locked || !scanTargets.length} target={size.target} next={() => setScan((index) => (index + 1) % Math.max(scanTargets.length, 1))} select={() => scanTargets[scan] === "beat" ? setBeats((n) => Math.min(8, n + 1)) : scanTargets[scan] && selectTile(scanTargets[scan]!)} /> : null}
    <BandStatusNative>{state.message}</BandStatusNative>
    <BandActionButton testID="band-check" label={t("check")} tutor={tutor} disabled={locked} onPress={submit} target={size.target} />
  </View>;
}

export function ReaderNative({ scene, tutor, awaitingNext, ladder, register, singleSwitch }: ReadingNativeProps) {
  const t = useTranslations("learner.lesson.stage.literacy") as TFn;
  const bandT = useTranslations("learner.lesson.stage.band") as TFn;
  const activity = scene.bandActivity?.kind === "reader" ? scene.bandActivity : null;
  const [settings, setSettings] = React.useState<ReadingSettings>(() => normalizeReadingSettings(undefined));
  const [loaded, setLoaded] = React.useState(false);
  const [settingsOpen, setSettingsOpen] = React.useState(false);
  const [selected, setSelected] = React.useState("");
  const [tried, setTried] = React.useState("");
  const [openNotes, setOpenNotes] = React.useState<string[]>([]);
  const [rereads, setRereads] = React.useState(0);
  const [line, setLine] = React.useState(0);
  const state = useBandStatus(scene, ladder, bandT);
  const size = NATIVE_TOKENS.register[register];
  React.useEffect(() => {
    let active = true;
    void AsyncStorage.getItem("aivo.readingSettings").then((raw) => {
      if (active) {
        try { setSettings(normalizeReadingSettings(raw ? JSON.parse(raw) : undefined)); } catch { setSettings(normalizeReadingSettings(undefined)); }
        setLoaded(true);
      }
    }).catch(() => {
      if (active) {
        setSettings(normalizeReadingSettings(undefined));
        setLoaded(true);
      }
    });
    return () => { active = false; };
  }, []);
  React.useEffect(() => {
    if (loaded) void AsyncStorage.setItem("aivo.readingSettings", JSON.stringify(settings));
  }, [loaded, settings]);
  if (!activity) return null;
  const rtl = isRtlLang(activity.lang ?? scene.targetVoice);
  const locked = awaitingNext || ladder.resolved || ladder.pending || state.checking;
  const update = (patch: Partial<ReadingSettings>) => setSettings((current) => normalizeReadingSettings({ ...current, ...patch }));
  const read = (word: (typeof activity.lines)[number][number]) => {
    setSelected(word.id);
    speakStageText(word.text, { language: activity.lang ?? scene.targetVoice });
    if (activity.mode === "print" || activity.mode === "hfw") void state.check({ value: word.id }, scene.oops ?? t("keepWorking"), () => setTried(word.id));
  };
  return <View testID="literacy-reader" style={{ gap: size.gap, padding: size.pad }}>
    {activity.title ? <Text style={{ color: NATIVE_TOKENS.workspace.ink, fontSize: size.typePrompt }}>{activity.title}</Text> : null}
    <Pressable style={{ ...literacyTileStyle(register), justifyContent: "center" }} accessibilityRole="button" accessibilityState={{ expanded: settingsOpen }} onPress={() => setSettingsOpen((open) => !open)}><Text>{t("readerSettings")}</Text></Pressable>
    {settingsOpen ? <ReadingSettingsPanel settings={settings} update={update} target={size.target} /> : null}
    {activity.mode === "pacing" ? <View><Text>{t("pacingGuide")}</Text><Text>{t("pacingGuideHelp")}</Text><Pressable style={{ ...literacyTileStyle(register), justifyContent: "center" }} accessibilityRole="button" disabled={line >= activity.lines.length - 1} onPress={() => setLine((current) => Math.min(activity.lines.length - 1, current + 1))}><Text>{t("nextPhrase")}</Text></Pressable></View> : null}
    {activity.lines.map((words, index) => <View key={index} style={{ flexDirection: "row", flexWrap: "wrap", gap: size.gap, opacity: settings.lineFocus && selected && words.every((word) => word.id !== selected) ? 0.45 : 1, borderWidth: settings.readingRuler && index === line ? 1 : 0 }}>
      {words.map((word, wordIndex) => <Pressable key={word.id} testID={`band-reader-word-${index}-${wordIndex}`} accessibilityRole="button" accessibilityLabel={`${word.text}${tried === word.id ? `, ${t("tried")}` : ""}`} disabled={locked} onPress={() => read(word)} style={{ ...literacyTileStyle(register), justifyContent: "center", opacity: tried === word.id ? 0.55 : 1 }}><Text style={{ color: NATIVE_TOKENS.workspace.ink, fontSize: size.typeBody * settings.lineHeight, writingDirection: rtl ? "rtl" : "ltr", letterSpacing: settings.letterSpacing }}>{word.text}{tried === word.id ? ` — ${t("tried")}` : ""}</Text></Pressable>)}
    </View>)}
    {activity.mode === "fluency" ? <View><Text>{t("rereadCount", { count: rereads })}</Text><Pressable style={{ ...literacyTileStyle(register), justifyContent: "center" }} accessibilityRole="button" disabled={locked || rereads >= (activity.rereads ?? 3)} onPress={() => setRereads((count) => count + 1)}><Text>{t("readAgain")}</Text></Pressable></View> : null}
    {activity.notes?.map((note) => {
      const expanded = openNotes.includes(note.id);
      return <View key={note.id}><Pressable style={{ ...literacyTileStyle(register), justifyContent: "center" }} accessibilityRole="button" onPress={() => setOpenNotes((current) => expanded ? current.filter((id) => id !== note.id) : [...current, note.id])}><Text>{note.title}</Text></Pressable>{expanded ? <Text>{note.body}</Text> : null}</View>;
    })}
    {singleSwitch ? <ScanControls label={t("singleSwitch")} disabled={locked} target={size.target} next={() => setSelected((current) => { const words = activity.lines.flat(); return words[(words.findIndex((word) => word.id === current) + 1) % words.length]?.id ?? ""; })} select={() => selected && read(activity.lines.flat().find((word) => word.id === selected)!)} /> : null}
    <BandStatusNative>{state.message}</BandStatusNative>
    {activity.mode === "print" || activity.mode === "hfw" ? <BandActionButton testID="band-check" label={t("check")} tutor={tutor} disabled={locked || !selected} onPress={() => void state.check({ value: selected }, scene.oops ?? t("keepWorking"), () => setTried(selected))} target={size.target} /> : null}
  </View>;
}

export function AnnotateNative({ scene, tutor, awaitingNext, ladder, register, singleSwitch }: ReadingNativeProps) {
  const t = useTranslations("learner.lesson.stage.literacy") as TFn;
  const bandT = useTranslations("learner.lesson.stage.band") as TFn;
  const activity = scene.bandActivity?.kind === "annotate" ? scene.bandActivity : null;
  const [selected, setSelected] = React.useState("");
  const [tag, setTag] = React.useState("");
  const [assignments, setAssignments] = React.useState<Record<string, string>>({});
  const [visible, setVisible] = React.useState<string[]>([]);
  const [tried, setTried] = React.useState<Record<string, string>>({});
  const [scan, setScan] = React.useState(0);
  const state = useBandStatus(scene, ladder, bandT);
  const size = NATIVE_TOKENS.register[register];
  if (!activity) return null;
  const locked = awaitingNext || ladder.resolved || ladder.pending || state.checking;
  const assign = (sentenceId: string, tagId: string) => {
    setAssignments((current) => ({ ...current, [sentenceId]: tagId }));
    setTried({});
    setSelected("");
  };
  const chooseSentence = (id: string) => tag ? assign(id, tag) : setSelected(id);
  const chooseTag = (id: string) => selected ? assign(selected, id) : setTag((current) => current === id ? "" : id);
  const submit = () => void state.check({ assignments: { ...assignments } }, scene.oops ?? t("keepWorking"), () => setTried({ ...assignments }));
  const sentenceIds = activity.passages.flatMap((passage) => passage.sentences.map((sentence) => sentence.id));
  const scanTargets = [...sentenceIds.map((id) => `sentence:${id}`), ...activity.tags.map((item) => `tag:${item.id}`)];
  return <View testID="literacy-annotate" style={{ gap: size.gap, padding: size.pad }}>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: size.gap }}>{activity.tags.map((item, index) => <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: tag === item.id }} disabled={locked} onPress={() => chooseTag(item.id)} style={{ ...literacyTileStyle(register), justifyContent: "center", paddingHorizontal: size.pad }}><Text>{["◆", "●", "▲", "■", "◇", "○"][index]} {item.label}{Object.values(tried).includes(item.id) ? ` — ${t("tried")}` : ""}</Text></Pressable>)}</View>
    {activity.layers ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: size.gap }}>{activity.tags.map((item, index) => {
      const shown = visible.includes(item.id);
      return <Pressable key={item.id} style={{ ...literacyTileStyle(register), justifyContent: "center", paddingHorizontal: size.pad }} accessibilityRole="button" accessibilityState={{ selected: shown }} onPress={() => setVisible((current) => shown ? current.filter((id) => id !== item.id) : [...current, item.id])}><Text>{shown ? t("hideLayers") : t("showLayers")} {["◆", "●", "▲", "■", "◇", "○"][index]} {item.label}</Text></Pressable>;
    })}</View> : null}
    <View style={{ gap: size.gap }}>
      {activity.passages.map((passage) => <View key={passage.id} style={{ gap: size.gap, padding: size.pad, borderWidth: 1, borderColor: NATIVE_TOKENS.workspace.border }}>
        {passage.title ? <Text>{passage.title}</Text> : null}{passage.source ? <Text>{passage.source}</Text> : null}
        {passage.sentences.map((sentence) => {
          const tagId = assignments[sentence.id];
          const label = activity.tags.find((item) => item.id === tagId)?.label;
          const shown = !activity.layers || visible.length === 0 || visible.includes(tagId ?? "");
          const triedThis = Boolean(tagId && tried[sentence.id] === tagId);
          return <Pressable key={sentence.id} accessibilityRole="button" accessibilityState={{ selected: selected === sentence.id }} disabled={locked} onPress={() => chooseSentence(sentence.id)} style={{ ...literacyTileStyle(register), justifyContent: "center", opacity: triedThis ? 0.55 : 1, borderLeftWidth: tagId && shown ? 3 : 0, borderLeftColor: NATIVE_TOKENS.workspace.primary }}>
            <Text>{sentence.text}{label && shown ? ` — ${label}${triedThis ? ` · ${t("tried")}` : ""}` : ""}</Text>
          </Pressable>;
        })}
      </View>)}
    </View>
    {singleSwitch ? <ScanControls label={t("singleSwitch")} disabled={locked || !scanTargets.length} target={size.target} next={() => setScan((current) => (current + 1) % scanTargets.length)} nextLabel={scanTargets[scan]?.startsWith("tag:") ? t("scanNextTag") : t("scanNextSentence")} select={() => { const target = scanTargets[scan]; if (target?.startsWith("tag:")) chooseTag(target.slice(4)); else if (target) chooseSentence(target.slice(9)); }} /> : null}
    <Text accessibilityLiveRegion="polite">{t("annotationState", { count: Object.keys(assignments).length, total: sentenceIds.length })}</Text>
    <BandStatusNative>{state.message}</BandStatusNative>
    <BandActionButton testID="band-check" label={t("check")} tutor={tutor} disabled={locked} onPress={submit} target={size.target} />
  </View>;
}

export function ListenNative({ scene, tutor, awaitingNext, ladder, register, singleSwitch }: ReadingNativeProps) {
  const t = useTranslations("learner.lesson.stage.literacy") as TFn;
  const bandT = useTranslations("learner.lesson.stage.band") as TFn;
  const activity = scene.bandActivity?.kind === "listen" ? scene.bandActivity : null;
  const [picked, setPicked] = React.useState("");
  const [leftPicked, setLeftPicked] = React.useState("");
  const [order, setOrder] = React.useState<string[]>([]);
  const [pairs, setPairs] = React.useState<Record<string, string>>({});
  const [showWords, setShowWords] = React.useState(false);
  const [tried, setTried] = React.useState<string[]>([]);
  const [scan, setScan] = React.useState(0);
  const state = useBandStatus(scene, ladder, bandT);
  const size = NATIVE_TOKENS.register[register];
  if (!activity) return null;
  const locked = awaitingNext || ladder.resolved || ladder.pending || state.checking;
  const left = activity.left ?? [];
  const say = (slower = false) => speakStageText(activity.say, { language: activity.lang ?? scene.targetVoice, rate: slower && activity.speeds ? 0.65 : undefined });
  const choose = (id: string) => {
    if (activity.mode === "directions") setOrder((current) => current.includes(id) ? current : [...current, id]);
    else if (activity.mode === "match") {
      if (leftPicked) {
        setPairs((current) => ({ ...current, [leftPicked]: id }));
        setLeftPicked("");
      } else setLeftPicked(id);
    } else setPicked(id);
  };
  const submit = () => {
    const response: SceneResponse = activity.mode === "directions" ? { sequence: [...order] } : activity.mode === "match" ? { assignments: { ...pairs } } : { value: picked };
    void state.check(response, scene.oops ?? t("keepWorking"), () => setTried(activity.mode === "directions" ? [...order] : [picked]));
  };
  const scanOptions = activity.mode === "match" ? left : activity.options;
  return <View testID="literacy-listen" style={{ gap: size.gap, padding: size.pad }}>
    <View style={{ flexDirection: "row", gap: size.gap }}>
      <Pressable style={{ ...literacyTileStyle(register), justifyContent: "center" }} accessibilityRole="button" disabled={locked} onPress={() => say()}><Text>{t("listen")}</Text></Pressable>
      {activity.speeds ? <Pressable style={{ ...literacyTileStyle(register), justifyContent: "center" }} accessibilityRole="button" disabled={locked} onPress={() => say(true)}><Text>{t("slower")}</Text></Pressable> : null}
    </View>
    <Pressable style={{ ...literacyTileStyle(register), justifyContent: "center" }} accessibilityRole="button" accessibilityState={{ selected: showWords }} onPress={() => setShowWords((shown) => !shown)}><Text>{showWords ? t("hideWords") : t("showWords")}</Text></Pressable>
    {showWords ? <Text style={{ writingDirection: isRtlLang(activity.lang ?? scene.targetVoice) ? "rtl" : "ltr" }}>{activity.say}</Text> : null}
    {activity.mode === "match" ? <View style={{ gap: size.gap }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: size.gap }}>{left.map((item) => <Pressable key={item.id} style={{ ...literacyTileStyle(register), justifyContent: "center", paddingHorizontal: size.pad }} accessibilityRole="button" accessibilityState={{ selected: leftPicked === item.id }} disabled={locked} onPress={() => setLeftPicked(item.id)}><Text>{item.glyph ? `${item.glyph} ` : ""}{item.label}</Text></Pressable>)}</View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: size.gap }}>{activity.options.map((item) => <Pressable key={item.id} style={{ ...literacyTileStyle(register), justifyContent: "center", paddingHorizontal: size.pad }} accessibilityRole="button" disabled={locked || !leftPicked} onPress={() => choose(item.id)}><Text>{item.glyph ? `${item.glyph} ` : ""}{item.label}</Text></Pressable>)}</View>
      <View>{Object.entries(pairs).map(([leftId, rightId]) => <Text key={leftId}>{left.find((item) => item.id === leftId)?.label} → {activity.options.find((item) => item.id === rightId)?.label}</Text>)}</View>
    </View> : <View style={{ flexDirection: "row", flexWrap: "wrap", gap: size.gap }}>
      {activity.options.map((item) => <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: activity.mode === "directions" ? order.includes(item.id) : picked === item.id }} disabled={locked} onPress={() => choose(item.id)} style={{ ...literacyTileStyle(register), justifyContent: "center", paddingHorizontal: size.pad, opacity: tried.includes(item.id) ? 0.55 : 1 }}><Text>{item.glyph ? `${item.glyph} ` : ""}{item.label}{tried.includes(item.id) ? ` — ${t("tried")}` : ""}</Text></Pressable>)}
    </View>}
    {activity.mode === "directions" ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: size.gap }}>{order.map((id) => <Pressable key={id} style={{ ...literacyTileStyle(register), justifyContent: "center", paddingHorizontal: size.pad }} accessibilityRole="button" disabled={locked} onPress={() => setOrder((current) => current.filter((item) => item !== id))}><Text>{activity.options.find((item) => item.id === id)?.label ?? id}</Text></Pressable>)}</View> : null}
    {activity.mode === "directions" ? <View style={{ flexDirection: "row", gap: size.gap }}><Pressable style={{ ...literacyTileStyle(register), justifyContent: "center" }} accessibilityRole="button" disabled={locked || !order.length} onPress={() => setOrder((current) => current.slice(0, -1))}><Text>{t("undo")}</Text></Pressable><Pressable style={{ ...literacyTileStyle(register), justifyContent: "center" }} accessibilityRole="button" disabled={locked || !order.length} onPress={() => setOrder([])}><Text>{t("startOver")}</Text></Pressable></View> : null}
    {singleSwitch ? <ScanControls label={t("singleSwitch")} disabled={locked} target={size.target} next={() => setScan((index) => (index + 1) % Math.max(scanOptions.length, 1))} select={() => scanOptions[scan]?.id && choose(scanOptions[scan]!.id)} /> : null}
    <BandStatusNative>{state.message}</BandStatusNative>
    <BandActionButton testID="band-check" label={t("check")} tutor={tutor} disabled={locked} onPress={submit} target={size.target} />
  </View>;
}
