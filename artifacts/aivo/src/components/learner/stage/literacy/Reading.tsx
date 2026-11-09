"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import type { ClientSceneSpec, SceneResponse } from "@aivo/content-pack/client";
import { normalizeReadingSettings, type ReadingSettings, isRtlLang } from "@aivo/lesson-shell/client";
import { primaryButtonStyle, tileStyle } from "../kit/kitStyles";
import type { LiteracyProps } from "./Compose";
import type { SupportLadder } from "../band/useSupportLadder";

type Speech = (text: string, options?: { lang?: string }) => void | Promise<unknown>;
type ReadingProps = LiteracyProps & { speak?: Speech };

function useLiteracyCheck(scene: ClientSceneSpec, ladder: SupportLadder, t: (key: string) => string) {
  const [status, setStatus] = React.useState(() => scene.greet ?? scene.prompt);
  const [checking, setChecking] = React.useState(false);
  const hostLandingSeq = ladder.hostLanding?.seq ?? 0;
  const hostLandingMessage = ladder.hostLanding?.message;
  React.useEffect(() => {
    if (hostLandingMessage) setStatus(hostLandingMessage);
  }, [hostLandingSeq, hostLandingMessage]);
  const check = async (response: SceneResponse, onWrong?: () => void) => {
    const before = status;
    setChecking(true);
    setStatus(t("checking"));
    try {
      const landing = await ladder.landed(response, { wrongMessage: scene.oops ?? t("keepWorking") });
      if (landing === "dropped") setStatus(before);
      else if (landing === "right") setStatus(ladder.serverFeedback() ?? scene.prompt);
      else if (landing === "unverified") setStatus(ladder.unverifiedMessage);
      else {
        onWrong?.();
        setStatus(scene.oops ?? t("keepWorking"));
      }
      return landing;
    } finally {
      setChecking(false);
    }
  };
  return { message: status, checking, check };
}

export function Soundbox(props: ReadingProps) {
  const { scene, ladder, register, singleSwitch } = props;
  const t = useTranslations("learner.lesson.stage.literacy");
  const activity = scene.bandActivity?.kind === "soundbox" ? scene.bandActivity : null;
  const [placed, setPlaced] = React.useState<string[]>([]);
  const [selected, setSelected] = React.useState<string | null>(null);
  const [beats, setBeats] = React.useState(0);
  const [scanIndex, setScanIndex] = React.useState(0);
  const [tried, setTried] = React.useState<string[]>([]);
  const checkState = useLiteracyCheck(scene, ladder, t);
  if (!activity) return null;
  const locked = ladder.resolved || props.awaitingNext || ladder.pending || checkState.checking;
  const open = Array.from({ length: activity.boxes }, (_, index) => placed[index] ?? "");
  const bank = activity.tiles.filter((tile) => !placed.includes(tile.id));
  const targetStyle = tileStyle(register);
  const selectTile = (id: string) => {
    setTried([]);
    setSelected((current) => current === id ? null : id);
    props.speak?.(activity.tiles.find((tile) => tile.id === id)?.say ?? activity.tiles.find((tile) => tile.id === id)?.text ?? id, { lang: activity.lang ?? scene.targetVoice });
  };
  const placeAt = (index: number) => {
    if (open[index]) {
      const removed = open[index]!;
      setPlaced((current) => current.map((id, slot) => slot === index ? "" : id));
      setSelected(null);
      setTried([]);
    } else if (selected) {
      setPlaced((current) => current.map((id, slot) => slot === index ? selected : id));
      setSelected(null);
      setTried([]);
    }
  };
  const submit = () => {
    const response = activity.mode === "syllables"
      ? { value: beats }
      : activity.mode === "blend"
        ? { value: selected ?? "" }
        : { sequence: open.filter(Boolean) };
    void checkState.check(response, () => setTried(activity.mode === "blend" && selected ? [selected] : [...open.filter(Boolean)]));
  };
  const scanTargets = activity.mode === "syllables" ? ["beat"] : bank.map((tile) => tile.id);
  return (
    <section data-testid="literacy-soundbox" data-register={register} style={{ display: "grid", gap: `var(--register-${register}-gap)`, color: "var(--ink)" }}>
      {activity.word ? <h3 dir={isRtlLang(activity.lang) ? "rtl" : undefined}>{activity.word}</h3> : null}
      {activity.picture ? <p aria-label={activity.picture}>{activity.picture}</p> : null}
      {activity.chain?.length ? <ol aria-label={t("sequenceTray")}>{activity.chain.map((word, index) => <li key={`${word}-${index}`}>{word}</li>)}</ol> : null}
      {activity.mode === "syllables" ? (
        <div role="group" aria-label={t("soundbox")}>
          <button type="button" disabled={locked} onClick={() => setBeats((count) => Math.min(8, count + 1))} style={targetStyle}>{t("syllables")} · {beats}</button>
          <button type="button" disabled={locked || beats === 0} onClick={() => { setBeats(0); setTried([]); }} style={targetStyle}>{t("startOver")}</button>
        </div>
      ) : activity.mode === "blend" ? (
        <div role="group" aria-label={t("soundbox")}>
          {activity.tiles.map((tile) => <button key={tile.id} type="button" disabled={locked} aria-pressed={selected === tile.id} onClick={() => selectTile(tile.id)} style={tileStyle(register, { pressed: selected === tile.id, tried: tried.includes(tile.id) })}>{tile.text}{tried.includes(tile.id) ? <small> {t("tried")}</small> : null}</button>)}
        </div>
      ) : (
        <>
          <div role="group" aria-label={t("availableTokens")} style={{ display: "flex", flexWrap: "wrap", gap: `var(--register-${register}-gap)` }}>
            {bank.map((tile) => <button key={tile.id} type="button" disabled={locked} aria-pressed={selected === tile.id} onClick={() => selectTile(tile.id)} style={tileStyle(register, { pressed: selected === tile.id, tried: tried.includes(tile.id) })}>{tile.text}{tried.includes(tile.id) ? <small> {t("tried")}</small> : null}</button>)}
          </div>
          <h4>{t("soundboxes")}</h4>
          <div className="literacy-soundbox-grid" role="group" aria-label={t("soundboxes")} style={{ "--soundbox-columns": activity.boxes, "--soundbox-gap": `var(--register-${register}-gap)` } as React.CSSProperties}>
            {open.map((id, index) => <button key={index} type="button" disabled={locked} aria-label={t("soundboxNumber", { n: index + 1 })} onClick={() => placeAt(index)} style={{ ...tileStyle(register, { tried: Boolean(id && tried.includes(id)) }), borderStyle: "dashed" }}>{activity.tiles.find((tile) => tile.id === id)?.text ?? t("emptySlot")}{id && tried.includes(id) ? <small> {t("tried")}</small> : null}</button>)}
          </div>
        </>
      )}
      {activity.mode === "chain" ? <p>{t("chainPrompt")}</p> : null}
      {singleSwitch ? <div role="group" aria-label={t("singleSwitch")}>
        <button type="button" disabled={locked || !scanTargets.length} onClick={() => setScanIndex((index) => (index + 1) % Math.max(scanTargets.length, 1))} style={targetStyle}>{t("scanNext")}</button>
        <button type="button" disabled={locked || !scanTargets.length} onClick={() => scanTargets[scanIndex] && (scanTargets[scanIndex] === "beat" ? setBeats((count) => Math.min(8, count + 1)) : selectTile(scanTargets[scanIndex]!))} style={targetStyle}>{t("scanSelect")}</button>
      </div> : null}
      <p role="status" aria-live="polite">{checkState.message}</p>
      <button type="button" disabled={locked} onClick={submit} style={primaryButtonStyle(register)}>{t("check")}</button>
    </section>
  );
}

export function Reader({ scene, ladder, register, speak, awaitingNext, singleSwitch }: ReadingProps) {
  const t = useTranslations("learner.lesson.stage.literacy");
  const activity = scene.bandActivity?.kind === "reader" ? scene.bandActivity : null;
  const [settings, setSettings] = React.useState<ReadingSettings>(() => normalizeReadingSettings(undefined));
  const [settingsReady, setSettingsReady] = React.useState(false);
  const [settingsOpen, setSettingsOpen] = React.useState(false);
  const [selected, setSelected] = React.useState("");
  const [tried, setTried] = React.useState("");
  const [notesOpen, setNotesOpen] = React.useState<string[]>([]);
  const [rereads, setRereads] = React.useState(0);
  const [line, setLine] = React.useState(0);
  const [scanIndex, setScanIndex] = React.useState(0);
  const checkState = useLiteracyCheck(scene, ladder, t);
  const targetStyle = tileStyle(register);
  React.useEffect(() => {
    try {
      setSettings(normalizeReadingSettings(window.localStorage.getItem("aivo.readingSettings") ? JSON.parse(window.localStorage.getItem("aivo.readingSettings")!) : undefined));
    } catch {
      setSettings(normalizeReadingSettings(undefined));
    }
    setSettingsReady(true);
  }, []);
  React.useEffect(() => {
    if (settingsReady) window.localStorage.setItem("aivo.readingSettings", JSON.stringify(settings));
  }, [settings, settingsReady]);
  if (!activity) return null;
  const locked = ladder.resolved || awaitingNext || ladder.pending || checkState.checking;
  const words = activity.lines.flat();
  const rtl = isRtlLang(activity.lang ?? scene.targetVoice);
  const update = (patch: Partial<ReadingSettings>) => setSettings((current) => normalizeReadingSettings({ ...current, ...patch }));
  const read = (word: (typeof words)[number]) => {
    setSelected(word.id);
    speak?.(word.text, { lang: activity.lang ?? scene.targetVoice });
    if (activity.mode === "print" || activity.mode === "hfw") void checkState.check({ value: word.id }, () => setTried(word.id));
  };
  return (
    <section data-testid="literacy-reader" data-register={register} style={{ display: "grid", gap: `var(--register-${register}-gap)`, color: "var(--ink)" }}>
      {activity.title ? <h3>{activity.title}</h3> : null}
      <button type="button" aria-expanded={settingsOpen} onClick={() => setSettingsOpen((open) => !open)} style={targetStyle}>{t("readerSettings")}</button>
      {settingsOpen ? <fieldset>
        <legend>{t("readerSettings")}</legend>
        <label style={targetStyle}>{t("fontFamily")} <select style={targetStyle} value={settings.fontFamily} onChange={(event) => update({ fontFamily: event.currentTarget.value as ReadingSettings["fontFamily"] })}><option value="sans">{t("fontSans")}</option><option value="serif">{t("fontSerif")}</option></select></label>
        <button type="button" onClick={() => update({ fontFamily: "sans", letterSpacing: 0.1, wordSpacing: 0.3, lineHeight: 1.8 })} style={targetStyle}>{t("easierReading")}</button>
        <label style={targetStyle}>{t("letterSpacing")} <input style={targetStyle} type="range" min="0" max="0.2" step="0.05" value={settings.letterSpacing} onChange={(event) => update({ letterSpacing: Number(event.currentTarget.value) })} /></label>
        <label style={targetStyle}>{t("wordSpacing")} <input style={targetStyle} type="range" min="0" max="1" step="0.1" value={settings.wordSpacing} onChange={(event) => update({ wordSpacing: Number(event.currentTarget.value) })} /></label>
        <label style={targetStyle}>{t("lineHeight")} <input style={targetStyle} type="range" min="1.2" max="2.4" step="0.1" value={settings.lineHeight} onChange={(event) => update({ lineHeight: Number(event.currentTarget.value) })} /></label>
        <label style={targetStyle}><input style={targetStyle} type="checkbox" checked={settings.lineFocus} onChange={(event) => update({ lineFocus: event.currentTarget.checked })} />{t("lineFocus")}</label>
        <label style={targetStyle}><input style={targetStyle} type="checkbox" checked={settings.readingRuler} onChange={(event) => update({ readingRuler: event.currentTarget.checked })} />{t("readingRuler")}</label>
      </fieldset> : null}
      {activity.mode === "pacing" ? <aside><h4>{t("pacingGuide")}</h4><p>{t("pacingGuideHelp")}</p><button type="button" style={targetStyle} disabled={line >= activity.lines.length - 1} onClick={() => setLine((current) => Math.min(activity.lines.length - 1, current + 1))}>{t("nextPhrase")}</button></aside> : null}
      <div style={{ display: "grid", gap: "var(--space-2)", fontFamily: settings.fontFamily === "serif" ? "serif" : "sans-serif", letterSpacing: `${settings.letterSpacing}em`, wordSpacing: `${settings.wordSpacing}em`, lineHeight: settings.lineHeight, borderInlineStart: settings.readingRuler ? "2px solid var(--brand-600)" : undefined }}>
        {activity.lines.map((wordsInLine, index) => <p key={index} dir={rtl ? "rtl" : undefined} style={{ opacity: settings.lineFocus && selected && wordsInLine.every((word) => word.id !== selected) ? 0.45 : 1, background: settings.readingRuler && index === line ? "var(--brand-wash)" : undefined }}>
          {wordsInLine.map((word) => <button key={word.id} type="button" disabled={locked} aria-label={`${word.text}${tried === word.id ? `, ${t("tried")}` : ""}`} onClick={() => read(word)} style={tileStyle(register, { tried: tried === word.id })}>{word.text}{tried === word.id ? <small> {t("tried")}</small> : null}</button>)}
        </p>)}
      </div>
      {activity.mode === "fluency" ? <div><p>{t("rereadCount", { count: rereads })}</p><button type="button" style={targetStyle} disabled={locked || rereads >= (activity.rereads ?? 3)} onClick={() => setRereads((count) => count + 1)}>{t("readAgain")}</button></div> : null}
      {activity.notes?.map((note) => {
        const expanded = notesOpen.includes(note.id);
        return <article key={note.id}><button type="button" style={targetStyle} aria-expanded={expanded} onClick={() => setNotesOpen((current) => expanded ? current.filter((id) => id !== note.id) : [...current, note.id])}>{note.title}</button>{expanded ? <p>{note.body}</p> : null}</article>;
      })}
      {singleSwitch ? <div role="group" aria-label={t("singleSwitch")}><button type="button" style={targetStyle} disabled={locked || !words.length} onClick={() => setScanIndex((current) => (current + 1) % Math.max(words.length, 1))}>{t("scanNext")}</button><button type="button" style={targetStyle} disabled={locked || !words.length} onClick={() => words[scanIndex] && read(words[scanIndex]!)}>{t("scanSelect")}</button><span aria-live="polite">{words[scanIndex]?.text}</span></div> : null}
      <p role="status" aria-live="polite">{checkState.message}</p>
      {activity.mode === "print" || activity.mode === "hfw" ? <button type="button" disabled={locked || !selected} onClick={() => void checkState.check({ value: selected }, () => setTried(selected))} style={{ ...targetStyle, ...primaryButtonStyle(register) }}>{t("check")}</button> : null}
    </section>
  );
}

export function Annotate({ scene, ladder, register, awaitingNext, singleSwitch }: LiteracyProps) {
  const t = useTranslations("learner.lesson.stage.literacy");
  const activity = scene.bandActivity?.kind === "annotate" ? scene.bandActivity : null;
  const [selected, setSelected] = React.useState("");
  const [tag, setTag] = React.useState("");
  const [assignments, setAssignments] = React.useState<Record<string, string>>({});
  const [visible, setVisible] = React.useState<string[]>([]);
  const [tried, setTried] = React.useState<Record<string, string>>({});
  const [scanIndex, setScanIndex] = React.useState(0);
  const checkState = useLiteracyCheck(scene, ladder, t);
  if (!activity) return null;
  const locked = ladder.resolved || awaitingNext || ladder.pending || checkState.checking;
  const rtl = isRtlLang(activity.lang ?? scene.targetVoice);
  const targetStyle = tileStyle(register);
  const assign = (sentenceId: string, tagId: string) => {
    setAssignments((current) => ({ ...current, [sentenceId]: tagId }));
    setTried({});
    setSelected("");
  };
  const chooseSentence = (id: string) => tag ? assign(id, tag) : setSelected(id);
  const chooseTag = (id: string) => selected ? assign(selected, id) : setTag((current) => current === id ? "" : id);
  const toggleLayer = (id: string) => setVisible((current) => current.includes(id) ? current.filter((tagId) => tagId !== id) : [...current, id]);
  const tagFor = (id: string) => {
    const current = assignments[id];
    return current && (!activity.layers || visible.length === 0 || visible.includes(current)) ? activity.tags.find((item) => item.id === current)?.label : undefined;
  };
  const sentenceIds = activity.passages.flatMap((passage) => passage.sentences.map((sentence) => sentence.id));
  const scanTargets = [...sentenceIds.map((id) => `sentence:${id}`), ...activity.tags.map((item) => `tag:${item.id}`)];
  const submit = () => void checkState.check({ assignments: { ...assignments } }, () => setTried({ ...assignments }));
  return (
    <section data-testid="literacy-annotate" data-register={register} style={{ display: "grid", gap: `var(--register-${register}-gap)`, color: "var(--ink)" }}>
      <div role="group" aria-label={t("tagPalette")} style={{ display: "flex", flexWrap: "wrap", gap: `var(--register-${register}-gap)` }}>
        {activity.tags.map((item, index) => <button key={item.id} type="button" aria-pressed={tag === item.id} disabled={locked} onClick={() => chooseTag(item.id)} style={{ ...targetStyle, opacity: Object.values(tried).includes(item.id) ? 0.55 : 1 }}>{["◆", "●", "▲", "■", "◇", "○"][index]} {item.label}{Object.values(tried).includes(item.id) ? <small> {t("tried")}</small> : null}</button>)}
      </div>
      {activity.layers ? <div role="group" aria-label={t("layers")}>{activity.tags.map((item, index) => <button key={item.id} type="button" style={targetStyle} aria-pressed={visible.includes(item.id)} onClick={() => toggleLayer(item.id)}>{visible.includes(item.id) ? t("hideLayers") : t("showLayers")} {["◆", "●", "▲", "■", "◇", "○"][index]} {item.label}</button>)}</div> : null}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 22rem), 1fr))", gap: `var(--register-${register}-gap)` }}>
        {activity.passages.map((passage) => <article key={passage.id} style={{ border: "1px solid var(--border-default)", padding: "var(--space-3)" }}>
          {passage.title ? <h3>{passage.title}</h3> : null}{passage.source ? <p>{passage.source}</p> : null}
          {passage.sentences.map((sentence) => {
            const assigned = assignments[sentence.id];
            const triedThis = Boolean(assigned && tried[sentence.id] === assigned);
            return <button key={sentence.id} type="button" dir={rtl ? "rtl" : undefined} aria-pressed={selected === sentence.id} disabled={locked} onClick={() => chooseSentence(sentence.id)} style={{ ...tileStyle(register, { pressed: selected === sentence.id, tried: triedThis }), display: "block", width: "100%", textAlign: rtl ? "right" : "left", borderInlineStart: assigned ? "3px solid var(--brand-600)" : undefined }}>
              {sentence.text}{tagFor(sentence.id) ? <small> — {tagFor(sentence.id)}{triedThis ? ` · ${t("tried")}` : ""}</small> : null}
            </button>;
          })}
        </article>)}
      </div>
      {singleSwitch ? <div role="group" aria-label={t("singleSwitch")}><button type="button" style={targetStyle} disabled={locked || !scanTargets.length} onClick={() => setScanIndex((current) => (current + 1) % scanTargets.length)}>{scanTargets[scanIndex]?.startsWith("tag:") ? t("scanNextTag") : t("scanNextSentence")}</button><button type="button" style={targetStyle} disabled={locked || !scanTargets.length} onClick={() => { const target = scanTargets[scanIndex]; if (target?.startsWith("tag:")) chooseTag(target.slice(4)); else if (target) chooseSentence(target.slice(9)); }}>{t("scanSelect")}</button></div> : null}
      <p aria-live="polite">{t("annotationState", { count: Object.keys(assignments).length, total: sentenceIds.length })}</p>
      <p role="status" aria-live="polite">{checkState.message}</p>
      <button type="button" disabled={locked} onClick={submit} style={{ ...targetStyle, ...primaryButtonStyle(register) }}>{t("check")}</button>
    </section>
  );
}

export function Listen({ scene, ladder, register, speak, awaitingNext, singleSwitch }: ReadingProps) {
  const t = useTranslations("learner.lesson.stage.literacy");
  const activity = scene.bandActivity?.kind === "listen" ? scene.bandActivity : null;
  const [picked, setPicked] = React.useState("");
  const [leftPicked, setLeftPicked] = React.useState("");
  const [order, setOrder] = React.useState<string[]>([]);
  const [pairs, setPairs] = React.useState<Record<string, string>>({});
  const [showWords, setShowWords] = React.useState(false);
  const [tried, setTried] = React.useState<string[]>([]);
  const [scanIndex, setScanIndex] = React.useState(0);
  const slowTimers = React.useRef<number[]>([]);
  const slowRun = React.useRef(0);
  const checkState = useLiteracyCheck(scene, ladder, t);
  const clearSlowTimers = React.useCallback(() => {
    slowRun.current += 1;
    slowTimers.current.forEach((timer) => window.clearTimeout(timer));
    slowTimers.current = [];
  }, []);
  React.useEffect(() => () => clearSlowTimers(), [clearSlowTimers]);
  if (!activity) return null;
  const locked = ladder.resolved || awaitingNext || ladder.pending || checkState.checking;
  const targetStyle = tileStyle(register);
  const allOptions = activity.mode === "match" ? activity.left ?? [] : activity.options;
  const say = (slow = false) => {
    clearSlowTimers();
    const lang = activity.lang ?? scene.targetVoice;
    if (!speak) return;
    if (!slow || !activity.speeds) {
      void speak(activity.say, { lang });
      return;
    }
    const words = activity.say.split(/\s+/).filter(Boolean);
    const run = slowRun.current;
    const playWord = (index: number) => {
      if (slowRun.current !== run || index >= words.length) return;
      const result = speak(words[index]!, { lang });
      const next = () => {
        if (slowRun.current === run && index + 1 < words.length) playWord(index + 1);
      };
      if (result && typeof (result as PromiseLike<unknown>).then === "function") {
        void Promise.resolve(result).then(next, () => {
          if (slowRun.current === run && index + 1 < words.length) {
            slowTimers.current.push(window.setTimeout(next, 300 + 60 * words[index]!.length));
          }
        });
      } else if (index + 1 < words.length) {
        slowTimers.current.push(window.setTimeout(next, 300 + 60 * words[index]!.length));
      }
    };
    playWord(0);
  };
  const choose = (id: string) => {
    clearSlowTimers();
    if (activity.mode === "directions") setOrder((current) => current.includes(id) ? current : [...current, id]);
    else if (activity.mode === "match") {
      if (leftPicked) {
        setPairs((current) => ({ ...current, [leftPicked]: id }));
        setLeftPicked("");
      } else setLeftPicked(id);
    } else setPicked(id);
  };
  const submit = () => {
    const response = activity.mode === "directions" ? { sequence: [...order] } : activity.mode === "match" ? { assignments: { ...pairs } } : { value: picked };
    void checkState.check(response, () => setTried(activity.mode === "directions" ? [...order] : [picked]));
  };
  return (
    <section data-testid="literacy-listen" data-register={register} style={{ display: "grid", gap: `var(--register-${register}-gap)`, color: "var(--ink)" }}>
      <div role="group" aria-label={t("listenControls")}>
        <button type="button" disabled={locked} onClick={() => say()} style={targetStyle}>{t("listen")}</button>
        {activity.speeds ? <button type="button" disabled={locked} onClick={() => say(true)} style={targetStyle}>{t("slower")}</button> : null}
      </div>
      <button type="button" style={targetStyle} aria-pressed={showWords} onClick={() => setShowWords((shown) => !shown)}>{showWords ? t("hideWords") : t("showWords")}</button>
      {showWords ? <p lang={activity.lang ?? scene.targetVoice}>{activity.say}</p> : null}
      {activity.mode === "match" ? <div role="group" aria-label={t("matchPairs")}>
        <div>{(activity.left ?? []).map((item) => <button key={item.id} type="button" style={tileStyle(register, { pressed: leftPicked === item.id })} aria-pressed={leftPicked === item.id} disabled={locked} onClick={() => setLeftPicked(item.id)}>{item.glyph ? `${item.glyph} ` : ""}{item.label}</button>)}</div>
        <div>{activity.options.map((item) => <button key={item.id} type="button" style={tileStyle(register, { pressed: Object.values(pairs).includes(item.id) })} aria-pressed={Object.values(pairs).includes(item.id)} disabled={locked || !leftPicked} onClick={() => choose(item.id)}>{item.glyph ? `${item.glyph} ` : ""}{item.label}</button>)}</div>
        <ul>{(activity.left ?? []).map((item) => <li key={item.id}><div style={{ minHeight: `var(--register-${register}-target)`, minWidth: `var(--register-${register}-target)`, border: "1px dashed var(--border-default)", padding: "var(--space-2) var(--space-3)" }}>{activity.options.find((option) => option.id === pairs[item.id])?.label ?? t("emptySlot")}</div></li>)}</ul>
      </div> : (
        <div role="group" aria-label={t("listenChoices")} style={{ display: "flex", flexWrap: "wrap", gap: `var(--register-${register}-gap)` }}>
          {activity.options.map((item) => <button key={item.id} type="button" aria-pressed={activity.mode === "directions" ? order.includes(item.id) : picked === item.id} disabled={locked} onClick={() => choose(item.id)} style={{ ...targetStyle, opacity: tried.includes(item.id) ? 0.55 : 1 }}>{item.glyph ? `${item.glyph} ` : ""}{item.label}{tried.includes(item.id) ? <small> {t("tried")}</small> : null}</button>)}
        </div>
      )}
      {activity.mode === "directions" ? <div role="group" aria-label={t("orderedDirections")}><button type="button" style={targetStyle} disabled={locked || !order.length} onClick={() => setOrder((current) => current.slice(0, -1))}>{t("undo")}</button><button type="button" style={targetStyle} disabled={locked || !order.length} onClick={() => setOrder([])}>{t("startOver")}</button></div> : null}
      {singleSwitch ? <div role="group" aria-label={t("singleSwitch")}><button type="button" style={targetStyle} disabled={locked} onClick={() => setScanIndex((index) => (index + 1) % Math.max(allOptions.length, 1))}>{t("scanNext")}</button><button type="button" style={targetStyle} disabled={locked || !allOptions.length} onClick={() => allOptions[scanIndex] && choose(allOptions[scanIndex]!.id)}>{t("scanSelect")}</button><span aria-live="polite">{allOptions[scanIndex]?.label}</span></div> : null}
      <ol>{order.map((id) => <li key={id}><button type="button" style={targetStyle} disabled={locked} onClick={() => setOrder((current) => current.filter((item) => item !== id))}>{activity.options.find((item) => item.id === id)?.label}</button></li>)}</ol>
      <p role="status" aria-live="polite">{checkState.message}</p>
      <button type="button" disabled={locked} onClick={submit} style={{ ...targetStyle, ...primaryButtonStyle(register) }}>{t("check")}</button>
    </section>
  );
}
