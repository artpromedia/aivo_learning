/**
 * D03 mobile tutor domain surfaces — parity with web
 * components/learner/lesson-shell/domain/surfaces.tsx. Each submits
 * answer.domainResponse {schema, value}; unscored renders "not marked wrong";
 * everything is Pressable/TextInput (switch + keyboard, no drag-only).
 */
import * as React from "react";
import { AccessibilityInfo, Platform, View, StyleSheet } from "react-native";
import type { DomainTaskCtx } from "./lessonShellDomain";
import { C as TC, TARGET } from "@mobile/theme";
import {
  ChoiceTiles,
  ChunkPager,
  DomainPressable,
  DomainText as Text,
  DomainTextArea,
  DomainTextField,
  DomainTextInput as TextInput,
  HearButton,
  ScanControls,
  TypeInstead,
} from "./lessonShellDomainKit";
import { DataTableChartNative, LocaleNumberInputNative, SequencerNative } from "./stage/kit";
import { useLocale } from "@mobile/i18n";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { minTarget } from "@mobile/lib/minTarget";
import { ScanTarget } from "@mobile/components/SwitchScan";
import { NATIVE_TOKENS } from "@aivo/design-tokens";
import {
  EMPTY_ATLAS_ITINERARY,
  reduceAtlasItinerary,
  sortAtlasStops,
} from "@/components/learner/lesson-shell/domain/atlasItinerary";
import { registerFallbackForContentBand } from "@aivo/learner-ui/presentation";

function Pressable({
  style,
  onPress,
  disabled,
  accessibilityLabel,
  ...props
}: React.ComponentProps<typeof DomainPressable>) {
  const { a11y } = useLearnerProfile();
  const floor = minTarget(a11y);
  const activate = React.useCallback(() => {
    if (!disabled) onPress?.({} as never);
  }, [disabled, onPress]);
  return (
    <ScanTarget
      asChild
      onActivate={activate}
      label={accessibilityLabel}
      enabled={!disabled && Boolean(onPress)}
      radius={12}
    >
      <DomainPressable
        {...props}
        disabled={disabled}
        onPress={onPress}
        accessibilityLabel={accessibilityLabel}
        style={[{ minHeight: floor, justifyContent: "center" }, style]}
      />
    </ScanTarget>
  );
}

type T = (k: string, v?: Record<string, string | number>) => string;
type Props = DomainTaskCtx & { t: T };

const C = { ink: TC.warmInk, soft: TC.warmInkSoft, slate: TC.slateInkMid, emerald: TC.successInk, emeraldBg: TC.successWash, sky: TC.infoInkOcean, skyBg: TC.infoWashSky, pink: TC.dangerInkPink, pinkBg: TC.dangerWashPink };

function UnscoredNote({ t }: { t: T }) {
  return <Text testID="domain-unscored" accessibilityRole="text" style={s.note}>{t("domain.unscoredNote")}</Text>;
}

export function RatioTableSurface({ step, onRespond, submissionPending, t, variant }: Props) {
  const p = step.domainTask!.payload as { rows: { cells: (string | number | null)[] }[]; prompt?: string };
  const [cells, setCells] = React.useState<Record<string, string>>({});
  const { locale } = useLocale();
  const register = variant?.register ?? registerFallbackForContentBand("k5");
  return (
    <View testID="nova-ratio" style={s.card}>
      {p.prompt ? <Text style={s.prompt}>{p.prompt}</Text> : null}
      {p.rows.map((row, ri) => (
        <View key={ri} style={s.rowWrap}>
          {row.cells.map((c, ci) => (
            c == null ? (
              <View key={ci} style={{ flex: 1 }}>
                <LocaleNumberInputNative
                  register={register}
                  locale={locale}
                  label={t("domain.cellAria", { row: ri + 1, col: ci + 1 })}
                  value={cells[`${ri}:${ci}`] ?? ""}
                  onChange={(value) => setCells((x) => ({ ...x, [`${ri}:${ci}`]: value }))}
                />
              </View>
            ) : (
              <View key={ci} style={s.word}><Text style={s.wordTxt}>{String(c)}</Text></View>
            )
          ))}
        </View>
      ))}
      <Pressable accessibilityRole="button" disabled={submissionPending} style={s.btn} onPress={() => onRespond({ cells })}>
        <Text style={s.btnTxt}>{t("domain.check")}</Text>
      </Pressable>
    </View>
  );
}

export function SageSurface({ step, onRespond, submissionPending, t, variant, readAloud }: Props) {
  const dt = step.domainTask!;
  const p = dt.payload as Record<string, unknown>;
  const activeVariant = variant!;
  const key = dt.schema === "SAGE-DEC@v1" ? "decoding" : dt.schema === "SAGE-FLU@v1" ? "fluency" : dt.schema === "SAGE-COMP@v1" ? "comprehension" : "writing";
  const [text, setText] = React.useState("");
  const [selectedWord, setSelectedWord] = React.useState("");
  const [picked, setPicked] = React.useState<Record<string, string>>({});
  const questions = (p.questions as { id?: string; q: string; choices?: string[] }[] | undefined) ?? [];
  const words = Array.isArray(p.words) ? p.words as string[] : [];
  const target = typeof p.target === "string" ? p.target : "";
  const audioDecoding = dt.schema === "SAGE-DEC@v1" && activeVariant.audioFirst;
  const tileDecoding = dt.schema === "SAGE-DEC@v1" && (activeVariant.audioFirst || activeVariant.typingDefault === "behindToggle");
  const targetIsListedWord = audioDecoding && words.includes(target);
  return (
    <View testID={`sage-${key}`} style={s.card}>
      <View style={s.chipWrap}><Text testID="sage-construct" style={s.chip}>{t(`domain.sage.construct.${key}`)}</Text></View>
      {target && !targetIsListedWord && <Text style={s.prompt}>{target}</Text>}
      {dt.schema === "SAGE-DEC@v1" && tileDecoding && words.length ? (
        <>
          {audioDecoding ? <HearButton readAloud={readAloud} text={target} label={t("learningPatterns.domain.hearWord")} testID="sage-hear-word" /> : null}
          <ChoiceTiles
            variant={activeVariant}
            legend={t("learningPatterns.domain.wordsAria")}
            options={words.map((word) => ({ value: word, label: word }))}
            value={selectedWord}
            testIDPrefix="sage-word"
            onChange={(value) => setSelectedWord(typeof value === "string" ? value : "")}
          />
          {audioDecoding ? <HearButton readAloud={readAloud} text={selectedWord} scope="choices" label={t("learningPatterns.domain.hearMyChoice")} testID="sage-hear-my-choice" /> : null}
          <TypeInstead defaultShown={false}>
            <TextInput testID="sage-answer" value={text} onChangeText={setText} accessibilityLabel={t("domain.sage.answerAria")} />
          </TypeInstead>
        </>
      ) : Array.isArray(p.words) && (
        <View style={s.rowWrap}>
          {(p.words as string[]).map((w) => <View key={w} style={s.word}><Text style={s.wordTxt}>{w}</Text></View>)}
        </View>
      )}
      {typeof p.passage === "string" && <Text style={s.passage}>{p.passage}</Text>}
      {typeof p.prompt === "string" && <Text style={s.prompt}>{p.prompt}</Text>}
      {dt.schema === "SAGE-COMP@v1" && questions.length ? (
        <ChunkPager
          variant={activeVariant}
          count={questions.length}
          partLabel={(index) => questions[index]?.q ?? ""}
          renderPart={(index) => {
            const question = questions[index]!;
            const questionId = question.id || String(index);
            return (
              <View style={s.q}>
                <Text style={s.qTxt}>{question.q}</Text>
                {question.choices?.length ? (
                  <ChoiceTiles
                    variant={variant}
                    legend={question.q}
                    options={question.choices.map((choice) => ({ value: choice, label: choice }))}
                    value={picked[questionId] ?? ""}
                    testIDPrefix={`sage-comp-choice-${index}`}
                    onChange={(value) => setPicked((current) => ({ ...current, [questionId]: typeof value === "string" ? value : "" }))}
                  />
                ) : (
                  <TextInput value={picked[questionId] ?? ""} onChangeText={(value) => setPicked((current) => ({ ...current, [questionId]: value }))} accessibilityLabel={question.q} />
                )}
              </View>
            );
          }}
        />
      ) : questions.map((question, index) => (
        <View key={index} style={s.q}>
          <Text style={s.qTxt}>{question.q}</Text>
          {question.choices?.length ? (
            <ChoiceTiles
              variant={activeVariant}
              legend={question.q}
              options={question.choices.map((choice) => ({ value: choice, label: choice }))}
              value={picked[index] ?? ""}
              testIDPrefix={`sage-choice-${index}`}
              onChange={(value) => setPicked((current) => ({ ...current, [index]: typeof value === "string" ? value : "" }))}
            />
          ) : (
            <TextInput value={picked[index] ?? ""} onChangeText={(value) => setPicked((current) => ({ ...current, [index]: value }))} accessibilityLabel={question.q} />
          )}
        </View>
      ))}
      {(questions.length === 0 || dt.schema !== "SAGE-COMP@v1") && !tileDecoding && (
        <TextInput testID="sage-answer" value={text} onChangeText={setText} accessibilityLabel={t("domain.sage.answerAria")} multiline style={s.ta} />
      )}
      {!dt.scored && <UnscoredNote t={t} />}
      <Pressable accessibilityRole="button" disabled={submissionPending} style={s.btn} onPress={() => onRespond({ construct: dt.construct, answers: dt.schema === "SAGE-COMP@v1" ? Object.fromEntries(questions.map((question, index) => {
        const id = question.id || String(index);
        return [id, picked[id] ?? ""];
      })) : { ...picked, text: text || selectedWord } })}>
        <Text style={s.btnTxt}>{t("domain.check")}</Text>
      </Pressable>
    </View>
  );
}

export function EchoCommSurface({ step, onRespond, submissionPending, t, variant, readAloud }: Props) {
  const p = step.domainTask!.payload as { prompt?: string; choices?: string[]; aacBoard?: string[]; mode?: string };
  const symbols = p.aacBoard ?? p.choices ?? [];
  const [picked, setPicked] = React.useState<string[]>([]);
  const [choiceId, setChoiceId] = React.useState("");
  const [typedMessage, setTypedMessage] = React.useState("");
  const activeVariant = variant!;
  const submitDisabled = Boolean(submissionPending || (picked.length === 0 && !typedMessage.trim()));
  if (p.mode === "comprehension") {
    return (
      <View testID="echo-comm" style={s.card}>
        {p.prompt && <Text style={s.prompt}>{p.prompt}</Text>}
        <ChoiceTiles
          variant={activeVariant}
          legend={t("domain.echo.boardAria")}
          options={(p.choices ?? []).map((choice) => ({ value: choice, label: choice }))}
          value={choiceId}
          testIDPrefix="echo-comprehension-choice"
          onChange={(value) => { if (typeof value === "string") setChoiceId(value); }}
        />
        <HearButton
          readAloud={readAloud}
          text={p.prompt ?? step.prompt ?? ""}
          label={t("learningPatterns.domain.hearMessage")}
          testID="echo-hear-prompt"
        />
        <Pressable accessibilityRole="button" disabled={submissionPending || !choiceId} onPress={() => onRespond({ choiceId })} style={[s.btn, (submissionPending || !choiceId) && s.dim]}>
          <Text style={s.btnTxt}>{t("domain.check")}</Text>
        </Pressable>
      </View>
    );
  }
  return (
    <View testID="echo-comm" style={s.card}>
      {p.prompt && <Text style={s.prompt}>{p.prompt}</Text>}
      <ChoiceTiles
        variant={activeVariant}
        legend={t("domain.echo.boardAria")}
        visuallyHiddenLegend
        options={symbols.map((symbol) => ({ value: symbol, label: symbol }))}
        value={picked}
        multiple
        testIDPrefix="echo-choice"
        onChange={(value) => setPicked(Array.isArray(value) ? value : [value])}
      />
      <Text accessibilityLiveRegion="polite" style={s.note}>{picked.join(" ")}</Text>
      <HearButton readAloud={readAloud} text={picked.join(" ") || p.prompt || ""} label={t("learningPatterns.domain.hearMessage")} testID="echo-hear-message" />
      <Text style={s.label}>{t("redteamD02.echo.typeLabel")}</Text>
      <TextInput
        testID="echo-typed-message"
        value={typedMessage}
        onChangeText={setTypedMessage}
        accessibilityLabel={t("redteamD02.echo.typeLabel")}
        style={s.input}
      />
      {!step.domainTask!.scored && <UnscoredNote t={t} />}
      <Pressable testID="d02-submit-button" accessibilityRole="button" accessibilityState={{ disabled: submitDisabled }} disabled={submitDisabled} onPress={() => onRespond({ message: typedMessage.trim() ? typedMessage : picked.join(" ") })} style={[s.btn, submitDisabled && s.dim]}>
        <Text style={s.btnTxt}>{t("domain.send")}</Text>
      </Pressable>
    </View>
  );
}

export function PixelCodeSurface({ step, onRespond, submissionPending, t }: Props) {
  const p = step.domainTask!.payload as { program?: string; goal?: string; execution?: { status?: string; stdout?: string; error?: string } };
  const program = p.program ?? "";
  const [code, setCode] = React.useState(program);
  const execution = typeof p.program === "string" ? p.execution : undefined;
  const output = execution?.stdout || execution?.error || "";
  const stale = Boolean(execution && code !== program);
  const wasStale = React.useRef(false);
  React.useEffect(() => {
    if (stale && !wasStale.current && Platform.OS === "ios") {
      AccessibilityInfo.announceForAccessibility?.(t("domain.pixel.outputStale"));
    }
    wasStale.current = stale;
  }, [stale, t]);
  const runLabel = execution?.status === "ok"
    ? t("redteamD02.pixel.itRan")
    : execution?.status === "error"
      ? t("redteamD02.pixel.itError")
      : execution?.status === "timeout"
        ? t("redteamD02.pixel.itStopped")
        : null;
  return (
    <View testID="pixel-code" style={s.card}>
      {p.goal && <Text style={s.prompt}>{p.goal}</Text>}
      <TextInput testID="pixel-editor" value={code} onChangeText={setCode} accessibilityLabel={t("domain.pixel.codeAria")} multiline style={[s.input, s.ta, s.mono]} />
      {execution ? (
        <View>
          <Text style={s.note}>{t("domain.pixel.exampleRun")}</Text>
          <Text testID="pixel-example-program" style={s.mono}>{program}</Text>
          {stale ? <Text testID="pixel-run-stale" accessibilityLiveRegion="polite" style={s.note}>{t("domain.pixel.outputStale")}</Text> : null}
          {runLabel ? <Text testID="pixel-run-state" accessibilityLiveRegion="polite" style={s.note}>{runLabel}</Text> : null}
          <View testID="pixel-run-result" style={[s.out, execution.status === "error" && s.outErr]}>
            <Text style={s.mono}>{output.slice(0, 4000)}</Text>
          </View>
          {output.length > 4000 ? (
            <Text testID="pixel-output-truncated" style={s.note}>{t("redteamD02.pixel.outputCutShort")}</Text>
          ) : null}
        </View>
      ) : (
        <Text testID="pixel-run-unavailable" style={s.note}>{t("domain.pixel.runUnavailable")}</Text>
      )}
      {!step.domainTask!.scored && <UnscoredNote t={t} />}
      <Pressable accessibilityRole="button" disabled={submissionPending} style={s.btn} onPress={() => onRespond({ program: code })}>
        <Text style={s.btnTxt}>{t("domain.check")}</Text>
      </Pressable>
    </View>
  );
}

export function MuseProcessSurface({ step, onRespond, submissionPending, t }: Props) {
  const p = step.domainTask!.payload as { medium?: string; prompt: string; unscoredReflection?: boolean };
  const [work, setWork] = React.useState("");
  const [reflection, setReflection] = React.useState("");
  return (
    <View testID="muse-proc" style={s.card}>
      {p.medium && <View style={s.chipWrap}><Text style={s.chip}>{p.medium}</Text></View>}
      <Text style={s.prompt}>{p.prompt}</Text>
      <DomainTextArea testID="muse-work" label={t("domain.muse.workLabel")} value={work} onChangeText={setWork} />
      <DomainTextArea testID="muse-reflection" label={t("domain.muse.reflectLabel")} value={reflection} onChangeText={setReflection} />
      <UnscoredNote t={t} />
      <Pressable accessibilityRole="button" disabled={submissionPending} style={s.btn} onPress={() => onRespond({ work, reflection })}>
        <Text style={s.btnTxt}>{t("domain.share")}</Text>
      </Pressable>
    </View>
  );
}

export function SparkPoeSurface({ step, onRespond, submissionPending, t, variant }: Props) {
  const p = step.domainTask!.payload as { prediction?: string; observationRows?: Record<string, unknown>[]; explanation?: string };
  const rows = p.observationRows ?? [];
  const [prediction, setPrediction] = React.useState(p.prediction ?? "");
  const [obs, setObs] = React.useState<Record<number, string>>({});
  const [explanation, setExplanation] = React.useState(p.explanation ?? "");
  const register = variant?.register ?? registerFallbackForContentBand("k5");
  return (
    <View testID="spark-poe" style={s.card}>
      <Text style={s.label}>{t("domain.spark.predict")}</Text>
      <TextInput testID="spark-prediction" value={prediction} onChangeText={setPrediction} style={s.input} />
      {rows.length > 0 && <Text style={s.label}>{t("redteamD02.spark.whatISaw")}</Text>}
      {rows.length > 0 ? <DataTableChartNative register={register} rows={rows.map((row, index) => ({ label: String(row.label ?? row.name ?? `Row ${index + 1}`), value: Number(row.value ?? row.count ?? 0) }))} /> : null}
      {rows.map((r, i) => (
        <View key={i} style={s.obsRow}>
          <Text style={s.obsTxt}>{Object.values(r).map(String).join(" · ")}</Text>
          <TextInput value={obs[i] ?? ""} onChangeText={(v) => setObs((x) => ({ ...x, [i]: v }))} accessibilityLabel={t("domain.spark.obsAria", { row: i + 1 })} style={s.input} />
        </View>
      ))}
      <Text style={s.label}>{t("redteamD02.spark.inference")}</Text>
      <TextInput testID="spark-explanation" value={explanation} onChangeText={setExplanation} multiline style={[s.input, s.ta]} />
      {!step.domainTask!.scored && <UnscoredNote t={t} />}
      <Pressable accessibilityRole="button" disabled={submissionPending} style={s.btn} onPress={() => onRespond({ prediction, observations: obs, explanation })}>
        <Text style={s.btnTxt}>{t("domain.check")}</Text>
      </Pressable>
    </View>
  );
}

export function ChronoSequenceSurface({ step, onRespond, submissionPending, t, variant }: Props) {
  const { events } = step.domainTask!.payload as { events: string[] };
  const items = events.map((label, index) => ({ id: `${index}:${label}`, label }));
  const [order, setOrder] = React.useState<string[]>(items.map((item) => item.id));
  return (
    <View testID="chrono-seq" style={s.card}>
      <Text style={s.note}>{t("domain.chrono.seqHint")}</Text>
      <SequencerNative
        register={variant?.register ?? registerFallbackForContentBand("k5")}
        items={items}
        order={order}
        onOrderChange={setOrder}
        singleSwitch={variant?.singleSwitch}
      />
      <Pressable accessibilityRole="button" disabled={submissionPending} style={s.btn} onPress={() => onRespond({ order: order.map((id) => events[Number(id.split(":")[0])] ?? id) })}>
        <Text style={s.btnTxt}>{t("domain.check")}</Text>
      </Pressable>
    </View>
  );
}

export function ChronoSourceSurface({ step, onRespond, submissionPending, t }: Props) {
  const { sources = [] } = step.domainTask!.payload as { sources?: { id: string; title: string; snippet?: string }[] };
  const [note, setNote] = React.useState("");
  if (sources.length === 0) {
    return (
      <View testID="chrono-src" style={s.card}>
        <Text testID="chrono-src-unavailable" accessibilityLiveRegion="polite" style={s.note}>
          {t("redteamD02.chrono.unavailable")}
        </Text>
        <Pressable accessibilityRole="button" disabled style={[s.btn, s.dim]}>
          <Text style={s.btnTxt}>{t("domain.check")}</Text>
        </Pressable>
      </View>
    );
  }
  return (
    <View testID="chrono-src" style={s.card}>
      {sources.map((src) => (
        <View key={src.id} testID={`chrono-src-${src.id}`} style={s.src}>
          <Text style={s.srcTitle}>{src.title}</Text>
          {src.snippet ? (
            <Text style={s.srcSnip}>{src.snippet}</Text>
          ) : (
            <Text style={s.note}>{t("redteamD02.chrono.excerptUnavailable")}</Text>
          )}
        </View>
      ))}
      <Text style={s.label}>{t("domain.chrono.compareLabel")}</Text>
      <TextInput testID="chrono-src-note" value={note} onChangeText={setNote} multiline style={[s.input, s.ta]} />
      {!step.domainTask!.scored && <UnscoredNote t={t} />}
      <Pressable accessibilityRole="button" disabled={submissionPending} style={s.btn} onPress={() => onRespond({ comparison: note, sourceIds: sources.map((x) => x.id) })}>
        <Text style={s.btnTxt}>{t("domain.check")}</Text>
      </Pressable>
    </View>
  );
}

export function AtlasMapSurface({ step, onRespond, submissionPending, t, variant, task }: Props) {
  const p = step.domainTask!.payload as { routeNodes?: { id: string; label: string }[]; textSteps?: string[] };
  const nodes = p.routeNodes ?? [];
  const savedRoute = task?.resume?.drafts[step.id]?.draft.route;
  const restoredRoute = Array.isArray(savedRoute)
    ? Array.from(new Set(savedRoute.filter((id): id is string => typeof id === "string" && nodes.some((node) => node.id === id))))
    : [];
  const [itinerary, dispatch] = React.useReducer(reduceAtlasItinerary, { ...EMPTY_ATLAS_ITINERARY, route: restoredRoute });
  const [scanAnchor, setScanAnchor] = React.useState<number | null>(null);
  const order = itinerary.route;
  const sortedNodes = sortAtlasStops(nodes);
  const availableStops = sortedNodes.filter((node) => !order.includes(node.id));
  return (
    <View testID="atlas-map" style={s.card}>
      {nodes.length > 0 ? (
        <>
          <Text style={s.label}>{t("domain.atlas.availableStops")}</Text>
          {availableStops.map((node) => (
            <View key={node.id} style={s.rowWrap}>
              <Text style={s.seqTxt}>{node.label}</Text>
              <Pressable testID={`atlas-add-${node.id}`} accessibilityRole="button" accessibilityLabel={t("domain.atlas.addStop", { label: node.label })} onPress={() => dispatch({ type: "add", id: node.id })}><Text>{t("domain.atlas.add")}</Text></Pressable>
            </View>
          ))}
          {variant?.singleSwitch && availableStops.length ? (
            <ScanControls
              register={variant.register}
              testID="atlas-add-scan"
              labels={availableStops.map((node) => node.label)}
              onSelect={(index) => {
                const stop = availableStops[index];
                if (stop) dispatch({ type: "add", id: stop.id });
              }}
            />
          ) : null}
          <Text style={s.label}>{t("domain.atlas.itinerary")}</Text>
          {order.length === 0 ? <Text style={s.note}>{t("domain.atlas.emptyItinerary")}</Text> : order.map((id, index) => {
            const stop = nodes.find((node) => node.id === id);
            return stop ? <View key={id} style={s.rowWrap}>
              <Text style={s.seqTxt}>{stop.label}</Text>
              <Pressable testID={`atlas-remove-${id}`} accessibilityRole="button" accessibilityLabel={t("domain.atlas.removeStop", { label: stop.label })} onPress={() => dispatch({ type: "remove", id })}><Text>{t("domain.atlas.remove")}</Text></Pressable>
              <Pressable testID={`atlas-move-up-${id}`} accessibilityRole="button" accessibilityLabel={t("domain.atlas.moveStopUp", { label: stop.label })} disabled={index === 0} onPress={() => dispatch({ type: "move", from: index, to: index - 1 })}><Text>{t("domain.atlas.moveUp")}</Text></Pressable>
              <Pressable testID={`atlas-move-down-${id}`} accessibilityRole="button" accessibilityLabel={t("domain.atlas.moveStopDown", { label: stop.label })} disabled={index === order.length - 1} onPress={() => dispatch({ type: "move", from: index, to: index + 1 })}><Text>{t("domain.atlas.moveDown")}</Text></Pressable>
            </View> : null;
          })}
          <View style={s.rowWrap}>
            <Pressable testID="atlas-clear" accessibilityRole="button" disabled={!order.length} onPress={() => dispatch({ type: "clear" })}><Text>{t("domain.atlas.clear")}</Text></Pressable>
            <Pressable testID="atlas-undo" accessibilityRole="button" disabled={!itinerary.undoRoute} onPress={() => dispatch({ type: "undo" })}><Text>{t("domain.atlas.undo")}</Text></Pressable>
          </View>
          {variant?.singleSwitch && order.length ? (
            <ScanControls
              register={variant.register}
              testID="atlas-map-scan"
              labels={order.map((id) => nodes.find((node) => node.id === id)?.label ?? id)}
              onSelect={(index) => {
                if (scanAnchor === null) setScanAnchor(index);
                else {
                  dispatch({ type: "move", from: scanAnchor, to: index });
                  setScanAnchor(null);
                }
              }}
            />
          ) : null}
        </>
      ) : null}
      {p.textSteps && p.textSteps.length > 0 && (p.textSteps.length !== nodes.length || p.textSteps.some((text, index) => text !== nodes[index]?.label)) && (
        <View testID="atlas-text-steps">
          <Text style={s.note}>{t("domain.atlas.textAlt")}</Text>
          {p.textSteps.map((x, i) => <Text key={x} style={s.seqTxt}>{i + 1}. {x}</Text>)}
        </View>
      )}
      <Pressable accessibilityRole="button" accessibilityState={{ disabled: submissionPending || (nodes.length > 0 && !order.length) }} disabled={submissionPending || (nodes.length > 0 && !order.length)} style={s.btn} onPress={() => onRespond({ route: order })}>
        <Text style={s.btnTxt}>{t("domain.check")}</Text>
      </Pressable>
    </View>
  );
}

export function CadenceBeatSurface({ step, onRespond, submissionPending, t, variant }: Props) {
  const { beats, bpm } = step.domainTask!.payload as { beats: number; bpm?: number };
  const [taps, setTaps] = React.useState<number[]>([]);
  const target = NATIVE_TOKENS.register[variant?.register ?? registerFallbackForContentBand("k5")].target;
  return (
    <View testID="cadence-beat" style={s.card}>
      <Text style={s.prompt}>{t("domain.cadence.beatPrompt", { count: beats })}</Text>
      {bpm ? <Text style={s.note}>{t("domain.cadence.bpm", { bpm })}</Text> : null}
      <Pressable
        testID="cadence-tap"
        accessibilityRole="button"
        disabled={taps.length >= beats}
        onPress={() => setTaps((x) => [...x, Date.now()])}
        style={[s.tapBtn, { minHeight: target, minWidth: target }]}
      >
        <Text style={s.tapTxt}>{t("domain.cadence.tap")}</Text>
      </Pressable>
      <Text accessibilityLiveRegion="polite" style={s.note}>{t("domain.cadence.tapCount", { done: taps.length, total: beats })}</Text>
      <Pressable accessibilityRole="button" disabled={submissionPending || taps.length < beats} onPress={() => onRespond({ tapOffsetsMs: taps.map((t0, i) => (i === 0 ? 0 : t0 - taps[0])), latencyMs: null })} style={[s.btn, (submissionPending || taps.length < beats) && s.dim]}>
        <Text style={s.btnTxt}>{t("domain.check")}</Text>
      </Pressable>
    </View>
  );
}

export function CadenceNoteSurface({ step, onRespond, submissionPending, t, variant }: Props) {
  const { notes } = step.domainTask!.payload as { notes: string[] };
  const [picked, setPicked] = React.useState("");
  const selectNote = (value: string | string[]) => setPicked(Array.isArray(value) ? value[0] ?? "" : value);
  return (
    <View testID="cadence-note" style={s.card}>
      <Text style={s.prompt}>{t("domain.cadence.notePrompt")}</Text>
      <ChoiceTiles
        variant={variant!}
        legend={t("domain.cadence.noteAria")}
        options={notes.map((note) => ({ value: note, label: note }))}
        value={picked}
        testIDPrefix="cadence-note-choice"
        onChange={selectNote}
      />
      <Pressable accessibilityRole="button" disabled={submissionPending || !picked} onPress={() => onRespond({ noteId: picked })} style={[s.btn, (submissionPending || !picked) && s.dim]}>
        <Text style={s.btnTxt}>{t("domain.check")}</Text>
      </Pressable>
    </View>
  );
}

export function VigorHealthSurface({ step, onRespond, submissionPending, t, variant }: Props) {
  const p = step.domainTask!.payload as { topic?: string; choices?: string[]; unscoredParticipation?: boolean };
  const [choice, setChoice] = React.useState<string | null>(null);
  const [note, setNote] = React.useState("");
  return (
    <View testID="vigor-health" style={s.card}>
      {p.topic && <Text style={s.prompt}>{p.topic}</Text>}
      <ChoiceTiles
        variant={variant!}
        legend={t("domain.vigor.choiceAria")}
        options={(p.choices ?? []).map((value) => ({ value, label: value }))}
        value={choice ?? ""}
        testIDPrefix="vigor-choice"
        onChange={(value) => setChoice(typeof value === "string" ? value : "")}
      />
      <DomainTextArea testID="vigor-note" label={t("domain.vigor.noteLabel")} value={note} onChangeText={setNote} />
      <UnscoredNote t={t} />
      <Pressable accessibilityRole="button" disabled={submissionPending} style={s.btn} onPress={() => onRespond({ choice, note, participation: true })}>
        <Text style={s.btnTxt}>{t("domain.share")}</Text>
      </Pressable>
    </View>
  );
}

export function ForgeSurface({ step, onRespond, submissionPending, t }: Props) {
  const p = step.domainTask!.payload as { sections?: string[]; steps?: string[] };
  const items = p.sections ?? p.steps ?? [];
  const isOutline = step.domainTask!.schema === "FRG-OUT@v1";
  const [build, setBuild] = React.useState<Record<string, string>>({});
  const [testNote, setTestNote] = React.useState("");
  const [revise, setRevise] = React.useState("");
  return (
    <View testID="forge" style={s.card}>
      <Text style={s.label}>{isOutline ? t("domain.forge.outlineLabel") : t("domain.forge.buildLabel")}</Text>
      {items.map((it) => (
        <DomainTextField key={it} testID={`forge-build-${it}`} label={it} value={build[it] ?? ""} onChangeText={(value) => setBuild((current) => ({ ...current, [it]: value }))} />
      ))}
      <Text style={s.label}>{t("domain.forge.testLabel")}</Text>
      <TextInput testID="forge-test" value={testNote} onChangeText={setTestNote} multiline style={[s.input, s.ta]} />
      <Text style={s.label}>{t("domain.forge.reviseLabel")}</Text>
      <TextInput testID="forge-revise" value={revise} onChangeText={setRevise} multiline style={[s.input, s.ta]} />
      {!step.domainTask!.scored && <UnscoredNote t={t} />}
      <Pressable accessibilityRole="button" disabled={submissionPending} style={s.btn} onPress={() => onRespond({ build, testNote, revise })}>
        <Text style={s.btnTxt}>{t("domain.check")}</Text>
      </Pressable>
    </View>
  );
}

export function CompassSeqSurface({ step, onRespond, submissionPending, t, variant }: Props) {
  const { steps } = step.domainTask!.payload as { steps: string[] };
  const items = steps.map((label, index) => ({ id: `${index}:${label}`, label }));
  const [placed, setPlaced] = React.useState<string[]>(items.map((item) => item.id));
  return (
    <View testID="compass-seq" style={s.card}>
      <Text style={s.note}>{t("domain.compass.hint")}</Text>
      <SequencerNative
        register={variant?.register ?? registerFallbackForContentBand("k5")}
        items={items}
        order={placed}
        onOrderChange={setPlaced}
        singleSwitch={variant?.singleSwitch}
        initiallySelected={false}
      />
      <View style={s.rowWrap}>
        <Pressable testID="compass-undo" accessibilityRole="button" disabled={placed.length === 0} onPress={() => setPlaced(items.map((item) => item.id))} style={[s.btnSm, placed.length === 0 && s.dim]}>
          <Text style={s.btnSmTxt}>{t("domain.undo")}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" disabled={submissionPending} onPress={() => onRespond({ order: placed.map((id) => steps[Number(id.split(":")[0])] ?? id) })} style={[s.btn, submissionPending && s.dim]}>
          <Text style={s.btnTxt}>{t("domain.check")}</Text>
        </Pressable>
      </View>
    </View>
  );
}

export function HarmonyFeelingsSurface({ step, onRespond, submissionPending, t, variant }: Props) {
  const { items } = step.domainTask!.payload as { items: { id: string; label: string }[]; multiAnswer: true; shareSkippable: true };
  const [picked, setPicked] = React.useState<string[]>([]);
  return (
    <View testID="harmony-feelings" style={s.card}>
      <Text style={s.prompt}>{t("domain.harmony.prompt")}</Text>
      <ChoiceTiles
        variant={variant!}
        legend={t("domain.harmony.itemsAria")}
        options={items.map((item) => ({ value: item.id, label: item.label }))}
        value={picked}
        multiple
        testIDPrefix="harmony-choice"
        onChange={(value) => setPicked(Array.isArray(value) ? value : [value])}
      />
      <Text style={s.note}>{t("domain.harmony.shareSkip")}</Text>
      <View style={s.rowWrap}>
        {/* Share is optional and opens the existing safety flow (calm screen). */}
        <Pressable testID="harmony-share" accessibilityRole="button" disabled={submissionPending} onPress={() => onRespond({ shareRequested: true, selected: picked })} style={s.btnSm}>
          <Text style={s.btnSmTxt}>{t("domain.harmony.share")}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" disabled={submissionPending || picked.length === 0} onPress={() => onRespond({ ids: picked })} style={[s.btn, (submissionPending || picked.length === 0) && s.dim]}>
          <Text style={s.btnTxt}>{t("domain.check")}</Text>
        </Pressable>
      </View>
      {!step.domainTask!.scored && <UnscoredNote t={t} />}
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: 12, borderWidth: 1, borderColor: TC.slateBorder, backgroundColor: TC.slateSurface, padding: 14 },
  prompt: { fontWeight: "800", color: C.ink, marginTop: 6 },
  passage: { lineHeight: 22, color: TC.slateInk2, marginTop: 6 },
  note: { fontWeight: "700", color: C.soft, marginTop: 6 },
  label: { fontWeight: "700", color: C.soft, marginTop: 10 },
  input: { marginTop: 6, borderWidth: 1, borderColor: TC.slateBorderStrong, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: TC.card, color: C.ink },
  ta: { textAlignVertical: "top" },
  mono: { fontFamily: "monospace", },
  btn: { marginTop: 10, alignSelf: "flex-start", minHeight: TARGET.min, justifyContent: "center", borderRadius: 999, backgroundColor: C.slate, paddingHorizontal: 16, paddingVertical: 9 },
  btnTxt: { color: TC.white, fontWeight: "800", },
  btnSm: { marginTop: 10, minHeight: TARGET.min, justifyContent: "center", borderRadius: 999, borderWidth: 1, borderColor: TC.slateBorderStrong, paddingHorizontal: 14, paddingVertical: 6 },
  btnSmTxt: { fontWeight: "700", color: C.slate },
  dim: { opacity: 0.45 },
  rowWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
  chipWrap: { flexDirection: "row" },
  chip: { borderRadius: 999, backgroundColor: TC.primaryWashDeep, color: TC.primaryDeep, paddingHorizontal: 8, paddingVertical: 2, fontWeight: "800" },
  word: { minHeight: TARGET.min, justifyContent: "center", borderRadius: 8, backgroundColor: TC.card, paddingHorizontal: 12, paddingVertical: 6 },
  wordTxt: { fontWeight: "700", color: C.ink },
  q: { marginTop: 10 },
  qTxt: { fontWeight: "700", color: TC.slateInk2 },
  choice: { marginTop: 4, minHeight: TARGET.min, justifyContent: "center", borderRadius: 8, borderWidth: 1, borderColor: TC.slateBorderStrong, backgroundColor: TC.card, paddingHorizontal: 10, paddingVertical: 7 },
  choiceOn: { borderColor: C.sky, backgroundColor: C.skyBg },
  choiceTxt: { fontWeight: "700", color: TC.slateInk2 },
  symbol: { minHeight: TARGET.min, justifyContent: "center", borderRadius: 10, borderWidth: 2, borderColor: TC.infoBorderBright, backgroundColor: TC.card, paddingHorizontal: 14, paddingVertical: 10 },
  symbolOn: { borderColor: C.sky, backgroundColor: C.skyBg },
  symbolOnPink: { borderColor: C.pink, backgroundColor: C.pinkBg },
  symbolTxt: { fontWeight: "700", color: C.sky },
  out: { marginTop: 8, borderRadius: 8, backgroundColor: C.emeraldBg, padding: 10 },
  outErr: { backgroundColor: TC.dangerWashRoseLight },
  obsRow: { marginTop: 6 },
  obsTxt: { fontWeight: "700", color: TC.slateInk2 },
  seqRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 6, borderRadius: 8, backgroundColor: TC.card, paddingHorizontal: 8, paddingVertical: 6 },
  seqNum: { width: 18, textAlign: "center", fontWeight: "800", color: C.soft },
  seqTxt: { flex: 1, fontWeight: "700", color: C.ink },
  seqBtn: { minWidth: TARGET.min, minHeight: TARGET.min, alignItems: "center", justifyContent: "center", padding: 6 },
  src: { marginTop: 8, borderRadius: 8, backgroundColor: TC.card, padding: 10 },
  srcTitle: { fontWeight: "800", color: C.ink },
  srcSnip: { marginTop: 4, lineHeight: 19, color: TC.slateInk2 },
  tapBtn: { marginTop: 12, height: 64, width: 64, borderRadius: 32, backgroundColor: TC.dangerInkRose, alignItems: "center", justifyContent: "center" },
  tapTxt: { color: TC.white, fontWeight: "800" },
  placed: { marginTop: 8, minHeight: 34, borderRadius: 8, backgroundColor: TC.card, padding: 8 },
  placedTxt: { fontWeight: "800", color: C.emerald },
  cardChip: { borderRadius: 10, borderWidth: 2, borderColor: TC.warnBorder, backgroundColor: TC.card, paddingHorizontal: 14, paddingVertical: 10 },
  cardChipTxt: { fontWeight: "700", color: TC.warnInk },
});
