"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { DataTableChart } from "../../stage/kit/DataTableChart";
import { Sequencer } from "../../stage/kit/Sequencer";
import type { SequenceItem } from "../../stage/kit/Sequencer";
import { controlStyle, targetStyle } from "../../stage/kit/kitStyles";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import type { DomainTaskCtx } from "./index";
import { buildSageCompResponse, sageCompQuestionId } from "./sageCompAnswers";
import { EMPTY_ATLAS_ITINERARY, reduceAtlasItinerary, sortAtlasStops } from "./atlasItinerary";
import {
  ChoiceTiles,
  ChunkPager,
  DomainFrame,
  DomainTextArea,
  DomainTextField,
  HearButton,
  ScanControls,
  TypeInstead,
  useDomainVariant,
} from "./domainKit";

const panelStyle: React.CSSProperties = {
  display: "grid",
  gap: "var(--space-3)",
  color: "var(--ink)",
};

const actionStyle = (register: AgeBand) => ({
  ...targetStyle(register),
  ...controlStyle,
});

function swapAt(values: string[], first: number, second: number) {
  if (first === second || first < 0 || second < 0 || first >= values.length || second >= values.length) return values;
  const next = [...values];
  [next[first], next[second]] = [next[second], next[first]];
  return next;
}

function UnscoredNote() {
  const t = useTranslations("domain");
  return <p data-testid="domain-unscored" role="status">{t("unscoredNote")}</p>;
}

function SubmitButton({
  register,
  children,
  onClick,
  disabled = false,
  testId,
}: {
  register: AgeBand;
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  testId?: string;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      data-register-target={register}
      style={{ ...actionStyle(register), fontWeight: 700 }}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function SurfacePrompt({ children, register }: { children: React.ReactNode; register: AgeBand }) {
  return <p style={{ margin: 0, fontSize: `var(--register-${register}-type-body)` }}>{children}</p>;
}

/* Sage decoding, fluency, comprehension, and writing share a construct frame,
   but each keeps its own answer contract and response mode. */
export function SageSurface(ctx: DomainTaskCtx) {
  const t = useTranslations("domain");
  const td = useTranslations("learningPatterns.domain");
  const variant = useDomainVariant(ctx);
  const dt = ctx.step.domainTask!;
  const p = dt.payload as Record<string, unknown>;
  const constructKey = dt.schema.slice(5, 8);
  const [answers, setAnswers] = React.useState<Record<string, string>>({});
  const [selectedWord, setSelectedWord] = React.useState("");
  const questions = (p.questions as { id?: string; q: string; choices?: string[] }[] | undefined) ?? [];
  const words = Array.isArray(p.words) ? (p.words as string[]) : [];
  const target = typeof p.target === "string" ? p.target : ctx.step.prompt ?? "";
  const passage = typeof p.passage === "string" ? p.passage : "";
  const prompt = typeof p.prompt === "string" ? p.prompt : ctx.step.prompt ?? "";
  const isDecoding = dt.schema === "SAGE-DEC@v1";
  const isFluency = dt.schema === "SAGE-FLU@v1";
  const isComprehension = dt.schema === "SAGE-COMP@v1";
  const isWriting = dt.schema === "SAGE-WRI@v1";
  const targetIsWord = words.includes(target);
  const decodingPrompt = variant.audioFirst && targetIsWord ? td("listenThenTapWord") : target;
  const constructName = isDecoding ? "decoding" : isComprehension ? "comp" : constructKey.toLowerCase();
  const constructSlug = isComprehension ? "comp" : constructKey.toLowerCase();
  const constructLabel = t(`sage.construct.${constructName}`);
  const sentences = passage.match(/[^.!?]+[.!?]?/g)?.map((sentence) => sentence.trim()).filter(Boolean) ?? [];
  const textAnswer = (
    <DomainTextArea
      register={variant.register}
      label={t("sage.answerAria")}
      value={answers.text ?? ""}
      onChange={(text) => setAnswers((state) => ({ ...state, text }))}
      minRows={4}
    />
  );

  return (
    <DomainFrame
      variant={variant}
      title={constructLabel}
      titleTestId={isDecoding ? "sage-construct" : undefined}
      prompt={isDecoding ? decodingPrompt : isFluency ? passage || prompt : prompt}
      shortPrompt={isDecoding ? decodingPrompt : prompt}
      testId={`sage-${constructSlug}`}
    >
      <div style={panelStyle}>
        {isDecoding ? (
          <>
            {variant.audioFirst ? (
              <HearButton
                readAloud={ctx.readAloud}
                text={target}
                label={td("hearWord")}
                register={variant.register}
                testId="sage-hear-word"
              />
            ) : null}
            {variant.audioFirst || variant.typingDefault === "behindToggle" ? (
              <ChoiceTiles
                variant={variant}
                legend={t("sage.answerAria")}
                options={words.map((word) => ({ value: word, label: word }))}
                value={selectedWord}
                testIdPrefix="sage-word"
                onChange={(value) => {
                  if (typeof value !== "string") return;
                  setSelectedWord(value);
                  setAnswers((state) => ({ ...state, text: value }));
                }}
              />
            ) : (
              <div role="list" aria-label={t("sage.answerAria")} style={{ display: "flex", flexWrap: "wrap", gap: `var(--register-${variant.register}-gap)` }}>
                {words.map((word) => (
                  <span key={word} role="listitem" data-testid="sage-word-chip" style={{ padding: "var(--space-2) var(--space-3)", border: "1px solid var(--border-default)", borderRadius: "var(--radius-row)", background: "var(--card)", fontSize: `var(--register-${variant.register}-type-body)` }}>
                    {word}
                  </span>
                ))}
              </div>
            )}
            {variant.audioFirst ? (
              <HearButton
                readAloud={ctx.readAloud}
                text={selectedWord}
                scope="choices"
                label={td("hearMyChoice")}
                register={variant.register}
                testId="sage-hear-my-choice"
              />
            ) : null}
            {variant.typingDefault === "behindToggle" ? (
              <TypeInstead defaultShown={false} register={variant.register}>{textAnswer}</TypeInstead>
            ) : textAnswer}
          </>
        ) : null}
        {isFluency ? (
          <>
            {variant.audioFirst
              ? sentences.map((sentence, index) => (
                  <HearButton
                    key={`${index}-${sentence}`}
                    readAloud={ctx.readAloud}
                    text={sentence}
                    label={td("hearSentence", { n: index + 1 })}
                    register={variant.register}
                    testId={`sage-hear-sentence-${index}`}
                  />
                ))
              : null}
            {variant.typingDefault === "behindToggle" ? (
              <TypeInstead defaultShown={false} register={variant.register}>{textAnswer}</TypeInstead>
            ) : textAnswer}
          </>
        ) : null}
        {isComprehension ? (
          <ChunkPager
            variant={variant}
            count={questions.length}
            partLabel={(index) => questions[index]?.q ?? ""}
            renderPart={(index) => {
              const question = questions[index];
              if (!question) return null;
              const questionId = sageCompQuestionId(question, index);
              return (
                <div data-testid={`sage-question-${index}`} style={panelStyle}>
                  <SurfacePrompt register={variant.register}>{question.q}</SurfacePrompt>
                  {question.choices ? (
                    <ChoiceTiles
                      variant={variant}
                      legend={question.q}
                      options={question.choices.map((choice) => ({ value: choice, label: choice }))}
                      value={answers[questionId] ?? ""}
                      testIdPrefix={`sage-answer-${index}`}
                      onChange={(value) => {
                        if (typeof value === "string") {
                          setAnswers((state) => ({ ...state, [questionId]: value }));
                        }
                      }}
                    />
                  ) : (
                    <DomainTextField
                      register={variant.register}
                      label={question.q}
                      value={answers[questionId] ?? ""}
                      onChange={(value) => setAnswers((state) => ({ ...state, [questionId]: value }))}
                    />
                  )}
                </div>
              );
            }}
          />
        ) : null}
        {isWriting ? textAnswer : null}
        {!isDecoding && !isFluency && !isComprehension && !isWriting
          ? questions.map((question, index) => (
              <DomainTextField
                key={`${index}-${question.q}`}
                register={variant.register}
                label={question.q}
                value={answers[`q${index}`] ?? ""}
                onChange={(value) => setAnswers((state) => ({ ...state, [`q${index}`]: value }))}
              />
            ))
          : null}
        {!dt.scored ? <UnscoredNote /> : null}
        <SubmitButton register={variant.register} onClick={() => {
          if (!isComprehension) {
            ctx.onRespond({ construct: dt.construct, answers });
            return;
          }
          const responseAnswers = Object.fromEntries(
            questions.map((question, index) => {
              const id = sageCompQuestionId(question, index);
              return [id, answers[id] ?? ""];
            }),
          );
          ctx.onRespond(buildSageCompResponse(dt.construct, responseAnswers));
        }}>
          {t("check")}
        </SubmitButton>
      </div>
    </DomainFrame>
  );
}

/* AAC symbol tiles append to the message; typed speech is an alternate path. */
export function EchoCommSurface(ctx: DomainTaskCtx) {
  const t = useTranslations("domain");
  const td = useTranslations("learningPatterns.domain");
  const td02 = useTranslations("redteamD02");
  const variant = useDomainVariant(ctx);
  const p = ctx.step.domainTask!.payload as { prompt?: string; choices?: string[]; aacBoard?: string[]; mode?: string };
  const symbols = p.aacBoard ?? p.choices ?? [];
  const [picked, setPicked] = React.useState<string[]>([]);
  const [choiceId, setChoiceId] = React.useState("");
  const [typedMessage, setTypedMessage] = React.useState("");
  const typedField = (
    <DomainTextField
      register={variant.register}
      label={td02("echo.typeLabel")}
      value={typedMessage}
      testId="echo-typed-message"
      onChange={setTypedMessage}
    />
  );
  return (
    <DomainFrame variant={variant} title={t("echo.boardAria")} prompt={p.prompt ?? ctx.step.prompt} testId="echo-comm">
      <div style={panelStyle}>
        {p.mode === "comprehension" ? (
          <>
            <ChoiceTiles
              variant={variant}
              legend={t("echo.boardAria")}
              options={(p.choices ?? []).map((choice) => ({ value: choice, label: choice }))}
              value={choiceId}
              testIdPrefix="echo-comprehension-choice"
              onHear={ctx.readAloud}
              onChange={(value) => { if (typeof value === "string") setChoiceId(value); }}
            />
            <HearButton
              readAloud={ctx.readAloud}
              text={p.prompt ?? ctx.step.prompt ?? ""}
              label={td("hearMessage")}
              register={variant.register}
              testId="echo-hear-prompt"
            />
            <SubmitButton register={variant.register} disabled={!choiceId} onClick={() => ctx.onRespond({ choiceId })}>{t("check")}</SubmitButton>
          </>
        ) : (
          <>
            <ChoiceTiles
              variant={variant}
              legend={t("echo.boardAria")}
              visuallyHiddenLegend
              options={symbols.map((symbol) => ({ value: symbol, label: symbol }))}
              value={[]}
              multiple
              testIdPrefix="echo-symbol"
              onChange={(next) => setPicked((current) => [...current, ...(Array.isArray(next) ? next : [next])])}
            />
            <p data-testid="echo-message-strip" aria-live="polite" role="status" style={{ minHeight: "var(--register-" + variant.register + "-target)", padding: "var(--space-2)", border: "1px solid var(--border-default)", borderRadius: "var(--radius-row)" }}>
              {picked.join(" ")}
            </p>
            <HearButton
              readAloud={ctx.readAloud}
              text={picked.join(" ") || p.prompt || ctx.step.prompt || ""}
              label={td("hearMessage")}
              register={variant.register}
              testId="echo-hear-message"
            />
            {variant.typingDefault === "behindToggle"
              ? <TypeInstead defaultShown={false} register={variant.register}>{typedField}</TypeInstead>
              : typedField}
            {!ctx.step.domainTask!.scored ? <UnscoredNote /> : null}
            <SubmitButton
              register={variant.register}
              disabled={!picked.length && !typedMessage.trim()}
              onClick={() => ctx.onRespond({ message: typedMessage.trim() ? typedMessage : picked.join(" ") })}
            >
              {t("send")}
            </SubmitButton>
          </>
        )}
      </div>
    </DomainFrame>
  );
}

/* Code execution output is display-only; an unavailable runner stays explicit. */
export function PixelCodeSurface(ctx: DomainTaskCtx) {
  const t = useTranslations("domain");
  const td02 = useTranslations("redteamD02");
  const variant = useDomainVariant(ctx);
  const p = ctx.step.domainTask!.payload as {
    program?: string;
    goal?: string;
    execution?: { status?: "ok" | "error" | "timeout"; stdout?: string; error?: string };
  };
  const program = p.program ?? "";
  const [code, setCode] = React.useState(program);
  const execution = typeof p.program === "string" ? p.execution : undefined;
  const output = execution?.stdout || execution?.error || "";
  const runState = execution?.status === "ok" ? "pixel.itRan"
    : execution?.status === "error" ? "pixel.itError"
      : execution?.status === "timeout" ? "pixel.itStopped" : null;
  return (
    <DomainFrame variant={variant} title={t("pixel.codeAria")} prompt={p.goal ?? ctx.step.prompt} testId="pixel-code">
      <div style={panelStyle}>
        <label style={{ display: "grid", gap: `var(--register-${variant.register}-gap)` }}>
          <span>{t("pixel.codeAria")}</span>
          <textarea
            data-testid="pixel-editor"
            aria-label={t("pixel.codeAria")}
            value={code}
            onChange={(event) => setCode(event.currentTarget.value)}
            spellCheck={false}
            style={{
              ...targetStyle(variant.register),
              minHeight: `calc(var(--register-${variant.register}-target) * 3)`,
              width: "100%",
              padding: "var(--space-3)",
              border: "1px solid var(--border-default)",
              borderRadius: "var(--radius-row)",
              color: "var(--ink)",
              backgroundColor: "var(--card)",
              fontFamily: "var(--font-mono)",
            }}
          />
        </label>
        {execution ? (
          <>
            <p>{t("pixel.exampleRun")}</p>
            <pre data-testid="pixel-example-program" style={{ whiteSpace: "pre-wrap" }}>{program}</pre>
            <p role="status" data-testid="pixel-run-stale">{code !== program ? t("pixel.outputStale") : ""}</p>
            {runState ? <p role="status" data-testid="pixel-run-state">{td02(runState)}</p> : null}
            <output
              data-testid="pixel-run-result"
              style={{
                display: "block",
                padding: "var(--space-3)",
                color: execution.status === "error" ? "var(--status-watch-fg)" : execution.status === "timeout" ? "var(--status-warn-fg)" : "var(--status-ok-fg)",
                background: execution.status === "error" ? "var(--status-watch-bg)" : execution.status === "timeout" ? "var(--status-warn-bg)" : "var(--status-ok-bg)",
                borderRadius: "var(--radius-row)",
                fontFamily: "var(--font-mono)",
                whiteSpace: "pre-wrap",
              }}
            >
              {output.slice(0, 4000)}
            </output>
            {output.length > 4000 ? <p role="note" data-testid="pixel-output-truncated">{td02("pixel.outputCutShort")}</p> : null}
          </>
        ) : (
          <p data-testid="pixel-run-unavailable">{t("pixel.runUnavailable")}</p>
        )}
        {!ctx.step.domainTask!.scored ? <UnscoredNote /> : null}
        <SubmitButton register={variant.register} onClick={() => ctx.onRespond({ program: code })}>{t("check")}</SubmitButton>
      </div>
    </DomainFrame>
  );
}

/* Process reflection is participation data and is never client-scored. */
export function MuseProcessSurface(ctx: DomainTaskCtx) {
  const t = useTranslations("domain");
  const variant = useDomainVariant(ctx);
  const p = ctx.step.domainTask!.payload as { medium?: string; prompt: string; unscoredReflection?: boolean };
  const [work, setWork] = React.useState("");
  const [reflection, setReflection] = React.useState("");
  return (
    <DomainFrame variant={variant} title={t("muse.workLabel")} prompt={p.prompt} testId="muse-proc">
      <div style={panelStyle}>
        {p.medium ? <span>{p.medium}</span> : null}
        <DomainTextArea register={variant.register} label={t("muse.workLabel")} value={work} testId="muse-work" onChange={setWork} />
        <DomainTextArea register={variant.register} label={t("muse.reflectLabel")} value={reflection} testId="muse-reflection" onChange={setReflection} />
        <UnscoredNote />
        <SubmitButton register={variant.register} onClick={() => ctx.onRespond({ work, reflection })}>{t("share")}</SubmitButton>
      </div>
    </DomainFrame>
  );
}

/* Prediction, observation, explanation: the learner's authored observations
   remain strings while the supplied numeric data uses the kit chart. */
export function SparkPoeSurface(ctx: DomainTaskCtx) {
  const t = useTranslations("domain");
  const td02 = useTranslations("redteamD02");
  const variant = useDomainVariant(ctx);
  const p = ctx.step.domainTask!.payload as { prediction?: string; observationRows?: Record<string, unknown>[]; explanation?: string };
  const rows = p.observationRows ?? [];
  const [prediction, setPrediction] = React.useState(p.prediction ?? "");
  const [obs, setObs] = React.useState<Record<number, string>>({});
  const [explanation, setExplanation] = React.useState(p.explanation ?? "");
  const chartRows = rows.flatMap((row, index) =>
    Object.entries(row).flatMap(([key, value]) => {
      const numericValue = typeof value === "number" ? value : Number(value);
      return Number.isFinite(numericValue)
        ? [{ label: `${index + 1}. ${key}`, value: numericValue }]
        : [];
    }),
  );
  const stages = [
    <DomainTextField
      key="predict"
      register={variant.register}
      label={t("spark.predict")}
      value={prediction}
      testId="spark-prediction"
      onChange={setPrediction}
    />,
    rows.length ? (
      <div key="observe" style={panelStyle}>
        <SurfacePrompt register={variant.register}>{td02("spark.whatISaw")}</SurfacePrompt>
        <DataTableChart register={variant.register} rows={chartRows} />
        {rows.map((row, index) => (
          <DomainTextField
            key={`${index}-${Object.keys(row).join("-")}`}
            register={variant.register}
            label={t("spark.obsAria", { row: index + 1 })}
            value={obs[index] ?? ""}
            onChange={(value) => setObs((current) => ({ ...current, [index]: value }))}
          />
        ))}
      </div>
    ) : null,
    <DomainTextArea
      key="explain"
      register={variant.register}
      label={td02("spark.inference")}
      value={explanation}
      testId="spark-explanation"
      onChange={setExplanation}
    />,
  ].filter(Boolean) as React.ReactNode[];
  return (
    <DomainFrame variant={variant} title={t("spark.predict")} prompt={ctx.step.prompt} testId="spark-poe">
      <div style={panelStyle}>
        <ol aria-label={t("spark.predict")} style={{ display: "flex", flexWrap: "wrap", gap: `var(--register-${variant.register}-gap)`, paddingInlineStart: "var(--space-5)" }}>
          <li>{td02("spark.whatISaw")}</li>
          <li>{td02("spark.inference")}</li>
          <li>{td02("spark.lessonData")}</li>
        </ol>
        <ChunkPager variant={variant} count={stages.length} partLabel={(index) => t(["spark.predict", "spark.observe", "spark.explain"][index] ?? "spark.predict")} renderPart={(index) => stages[index]} />
        {!ctx.step.domainTask!.scored ? <UnscoredNote /> : null}
        <SubmitButton register={variant.register} onClick={() => ctx.onRespond({ prediction, observations: obs, explanation })}>
          {t("check")}
        </SubmitButton>
      </div>
    </DomainFrame>
  );
}

export function ChronoSequenceSurface(ctx: DomainTaskCtx) {
  const t = useTranslations("domain");
  const variant = useDomainVariant(ctx);
  const events = (ctx.step.domainTask!.payload as { events: string[] }).events;
  const items: SequenceItem[] = events.map((event, index) => ({ id: `${index}:${event}`, label: event }));
  const [order, setOrder] = React.useState(items.map((item) => item.id));
  const [scanAnchor, setScanAnchor] = React.useState<number | null>(null);
  return (
    <DomainFrame variant={variant} title={t("chrono.seqHint")} prompt={ctx.step.prompt} testId="chrono-seq">
      <div style={panelStyle}>
        <SurfacePrompt register={variant.register}>{t("chrono.seqHint")}</SurfacePrompt>
        <Sequencer register={variant.register} items={items} order={order} onOrderChange={setOrder} />
        {variant.singleSwitch ? (
          <ScanControls
            register={variant.register}
            testId="chrono-seq-scan"
            labels={order.map((id) => items.find((item) => item.id === id)?.label ?? id)}
            onSelect={(index) => {
              if (scanAnchor === null) setScanAnchor(index);
              else {
                setOrder((current) => swapAt(current, scanAnchor, index));
                setScanAnchor(null);
              }
            }}
          />
        ) : null}
        <SubmitButton register={variant.register} onClick={() => ctx.onRespond({ order: order.map((id) => items.find((item) => item.id === id)?.label ?? id) })}>
          {t("check")}
        </SubmitButton>
      </div>
    </DomainFrame>
  );
}

/* Source cards and the unavailable state remain explicit, with one comparison
   response and source ids in their existing contract. */
export function ChronoSourceSurface(ctx: DomainTaskCtx) {
  const t = useTranslations("domain");
  const td02 = useTranslations("redteamD02");
  const variant = useDomainVariant(ctx);
  const sources = (ctx.step.domainTask!.payload as { sources?: { id: string; title: string; snippet?: string }[] }).sources ?? [];
  const [note, setNote] = React.useState("");
  if (!sources.length) {
    return (
      <DomainFrame variant={variant} title={t("chrono.compareLabel")} testId="chrono-src">
        <p role="status" data-testid="chrono-src-unavailable">{td02("chrono.unavailable")}</p>
      </DomainFrame>
    );
  }
  return (
    <DomainFrame variant={variant} title={t("chrono.compareLabel")} prompt={ctx.step.prompt} testId="chrono-src">
      <div style={panelStyle}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,16rem),1fr))", gap: `var(--register-${variant.register}-gap)` }}>
          {sources.map((source) => (
            <article key={source.id} data-testid={`chrono-src-${source.id}`} style={{ padding: "var(--space-3)", border: "1px solid var(--border-default)", borderRadius: "var(--radius-card)" }}>
              <h3 style={{ marginBlock: 0, fontSize: `var(--register-${variant.register}-type-label)` }}>{source.title}</h3>
              <p>{source.snippet ?? td02("chrono.excerptUnavailable")}</p>
            </article>
          ))}
        </div>
        <DomainTextArea register={variant.register} label={t("chrono.compareLabel")} value={note} testId="chrono-src-note" onChange={setNote} />
        {!ctx.step.domainTask!.scored ? <UnscoredNote /> : null}
        <SubmitButton register={variant.register} onClick={() => ctx.onRespond({ comparison: note, sourceIds: sources.map((source) => source.id) })}>
          {t("check")}
        </SubmitButton>
      </div>
    </DomainFrame>
  );
}

/* Atlas uses the common sequence interaction while retaining authored text
   steps as an alternative route representation. */
export function AtlasMapSurface(ctx: DomainTaskCtx) {
  const t = useTranslations("domain");
  const variant = useDomainVariant(ctx);
  const p = ctx.step.domainTask!.payload as { routeNodes?: { id: string; label: string }[]; textSteps?: string[] };
  const nodes = p.routeNodes ?? [];
  const items = sortAtlasStops(nodes);
  const savedRoute = ctx.task?.resume?.drafts[ctx.step.id]?.draft.route;
  const restoredRoute = Array.isArray(savedRoute)
    ? Array.from(new Set(savedRoute.filter((id): id is string => typeof id === "string" && nodes.some((node) => node.id === id))))
    : [];
  const [itinerary, dispatch] = React.useReducer(reduceAtlasItinerary, { ...EMPTY_ATLAS_ITINERARY, route: restoredRoute });
  const [scanAnchor, setScanAnchor] = React.useState<number | null>(null);
  const route = itinerary.route;
  const availableStops = items.filter((item) => !route.includes(item.id));
  return (
    <DomainFrame variant={variant} title={t("atlas.textAlt")} prompt={ctx.step.prompt} testId="atlas-map">
      <div style={panelStyle}>
        {nodes.length > 0 ? (
          <>
            <h3 id="atlas-available-stops">{t("atlas.availableStops")}</h3>
            <ul aria-labelledby="atlas-available-stops">
              {availableStops.map((item) => (
                <li key={item.id}>
                  <span>{item.label}</span>
                  <button
                    type="button"
                    data-testid={`atlas-add-${item.id}`}
                    aria-label={t("atlas.addStop", { label: item.label })}
                    onClick={() => dispatch({ type: "add", id: item.id })}
                  >{t("atlas.add")}</button>
                </li>
              ))}
            </ul>
            {variant.singleSwitch && availableStops.length ? (
              <ScanControls
                register={variant.register}
                testId="atlas-add-scan"
                labels={availableStops.map((item) => item.label)}
                onSelect={(index) => {
                  const stop = availableStops[index];
                  if (stop) dispatch({ type: "add", id: stop.id });
                }}
              />
            ) : null}
            <h3 id="atlas-itinerary">{t("atlas.itinerary")}</h3>
            {route.length === 0 ? <p>{t("atlas.emptyItinerary")}</p> : (
              <ol aria-label={t("atlas.itinerary")}>
                {route.map((id, index) => {
                  const stop = nodes.find((node) => node.id === id);
                  if (!stop) return null;
                  return <li key={id}>
                    {stop.label}
                    <button type="button" data-testid={`atlas-remove-${id}`} aria-label={t("atlas.removeStop", { label: stop.label })} onClick={() => dispatch({ type: "remove", id })}>{t("atlas.remove")}</button>
                    <button type="button" data-testid={`atlas-move-up-${id}`} aria-label={t("atlas.moveStopUp", { label: stop.label })} disabled={index === 0} onClick={() => dispatch({ type: "move", from: index, to: index - 1 })}>{t("atlas.moveUp")}</button>
                    <button type="button" data-testid={`atlas-move-down-${id}`} aria-label={t("atlas.moveStopDown", { label: stop.label })} disabled={index === route.length - 1} onClick={() => dispatch({ type: "move", from: index, to: index + 1 })}>{t("atlas.moveDown")}</button>
                  </li>;
                })}
              </ol>
            )}
            <button type="button" data-testid="atlas-clear" disabled={route.length === 0} onClick={() => dispatch({ type: "clear" })}>{t("atlas.clear")}</button>
            <button type="button" data-testid="atlas-undo" disabled={!itinerary.undoRoute} onClick={() => dispatch({ type: "undo" })}>{t("atlas.undo")}</button>
            {variant.singleSwitch && route.length ? (
              <ScanControls
                register={variant.register}
                testId="atlas-map-scan"
                labels={route.map((id) => items.find((item) => item.id === id)?.label ?? id)}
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
        {p.textSteps?.length && (p.textSteps.length !== nodes.length || p.textSteps.some((text, index) => text !== nodes[index]?.label)) ? (
          <div>
            <p>{t("atlas.textAlt")}</p>
            <ol data-testid="atlas-text-steps" style={{ paddingInlineStart: "var(--space-5)" }}>
              {p.textSteps.map((text, index) => <li key={`${index}-${text}`}>{text}</li>)}
            </ol>
          </div>
        ) : null}
        <SubmitButton register={variant.register} disabled={nodes.length > 0 && route.length === 0} onClick={() => ctx.onRespond({ route })}>{t("check")}</SubmitButton>
      </div>
    </DomainFrame>
  );
}

/* Beat practice is untimed: the visual count and text remain available with
   reduced motion, and submitted offsets keep the original shape. */
export function CadenceBeatSurface(ctx: DomainTaskCtx) {
  const t = useTranslations("domain");
  const variant = useDomainVariant(ctx);
  const { beats, bpm } = ctx.step.domainTask!.payload as { beats: number; bpm?: number };
  const [taps, setTaps] = React.useState<number[]>([]);
  const [haptics, setHaptics] = React.useState(() => Boolean(ctx.hapticsEnabled));
  React.useEffect(() => {
    if (ctx.hapticsEnabled) setHaptics(true);
  }, [ctx.hapticsEnabled]);
  const tap = () => {
    setTaps((current) => (current.length < beats ? [...current, Date.now()] : current));
    if (
      haptics &&
      !ctx.reducedMotion &&
      !ctx.lowStimulation &&
      typeof navigator !== "undefined" &&
      typeof document !== "undefined" &&
      document.documentElement.dataset.sensory !== "calm"
    ) {
      navigator.vibrate?.(30);
    }
  };
  return (
    <DomainFrame variant={variant} title={t("cadence.beatPrompt", { count: beats })} prompt={ctx.step.prompt} testId="cadence-beat">
      <div style={panelStyle} data-reduced-motion={ctx.reducedMotion ?? false}>
        <SurfacePrompt register={variant.register}>{t("cadence.beatPrompt", { count: beats })}</SurfacePrompt>
        {bpm ? <p>{t("cadence.bpm", { bpm })}</p> : null}
        <label>
          <input type="checkbox" checked={haptics} onChange={(event) => setHaptics(event.target.checked)} />
          {t("cadence.hapticFeedback")}
        </label>
        <div role="group" aria-label={t("cadence.beatPrompt", { count: beats })} style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)" }}>
          {Array.from({ length: beats }, (_, index) => (
            <span
              key={index}
              aria-hidden="true"
              data-beat-filled={index < taps.length}
              data-beat-pulse={index === taps.length - 1 ? "true" : undefined}
              style={{
                width: "var(--register-" + variant.register + "-type-prompt)",
                height: "var(--register-" + variant.register + "-type-prompt)",
                borderRadius: "50%",
                border: "2px solid var(--brand-600)",
                background: index < taps.length ? "var(--brand-600)" : "var(--card)",
              }}
            >
              {index + 1}
            </span>
          ))}
        </div>
        <p aria-live="polite" role="status" data-testid="cadence-count">{t("cadence.tapCount", { done: taps.length, total: beats })}</p>
        <button
          type="button"
          data-testid="cadence-tap"
          data-register-target={variant.register}
          aria-label={t("cadence.tap")}
          style={{
            ...targetStyle(variant.register),
            ...controlStyle,
            minWidth: `calc(var(--register-${variant.register}-target) * 1.5)`,
            minHeight: `calc(var(--register-${variant.register}-target) * 1.5)`,
            borderRadius: "50%",
            fontWeight: 700,
          }}
          onClick={tap}
          onKeyDown={(event) => {
            if (event.key === " " || event.key === "Enter") {
              event.preventDefault();
              tap();
            }
          }}
        >
          {t("cadence.tap")}
        </button>
        <SubmitButton
          register={variant.register}
          disabled={taps.length < beats}
          onClick={() => ctx.onRespond({ tapOffsetsMs: taps.map((time, index) => (index === 0 ? 0 : time - taps[0])), latencyMs: null })}
        >
          {t("check")}
        </SubmitButton>
      </div>
    </DomainFrame>
  );
}

export function CadenceNoteSurface(ctx: DomainTaskCtx) {
  const t = useTranslations("domain");
  const variant = useDomainVariant(ctx);
  const { notes } = ctx.step.domainTask!.payload as { notes: string[] };
  const [picked, setPicked] = React.useState("");
  const selectNote = (value: string | string[]) => setPicked(Array.isArray(value) ? value[0] ?? "" : value);
  return (
    <DomainFrame variant={variant} title={t("cadence.notePrompt")} prompt={ctx.step.prompt} testId="cadence-note">
      <div style={panelStyle}>
        <ChoiceTiles
          variant={variant}
          legend={t("cadence.noteAria")}
          options={notes.map((note) => ({ value: note, label: note }))}
          value={picked}
          testIdPrefix="cadence-note-choice"
          onHear={ctx.readAloud ? (note) => ctx.readAloud?.(note) : undefined}
          onChange={selectNote}
        />
        <SubmitButton register={variant.register} disabled={!picked} onClick={() => ctx.onRespond({ noteId: picked })}>
          {t("check")}
        </SubmitButton>
      </div>
    </DomainFrame>
  );
}

/* Health scenarios support tile-based choices and record participation only. */
export function VigorHealthSurface(ctx: DomainTaskCtx) {
  const t = useTranslations("domain");
  const variant = useDomainVariant(ctx);
  const p = ctx.step.domainTask!.payload as { topic?: string; choices?: string[]; unscoredParticipation?: boolean; seatedAlternativeNote?: string };
  const [choice, setChoice] = React.useState("");
  const [note, setNote] = React.useState("");
  return (
    <DomainFrame variant={variant} title={t("vigor.choiceAria")} prompt={p.topic ?? ctx.step.prompt} shortPrompt={p.topic} testId="vigor-health">
      <div style={panelStyle}>
        {p.choices ? (
          <ChoiceTiles
            variant={variant}
            legend={t("vigor.choiceAria")}
            options={p.choices.map((item) => ({ value: item, label: item }))}
            value={choice}
            testIdPrefix="vigor-choice"
            onChange={(value) => { if (typeof value === "string") setChoice(value); }}
          />
        ) : null}
        {p.seatedAlternativeNote ? <p role="note">{p.seatedAlternativeNote}</p> : null}
        <DomainTextArea register={variant.register} label={t("vigor.noteLabel")} value={note} onChange={setNote} minRows={2} />
        <UnscoredNote />
        <SubmitButton register={variant.register} onClick={() => ctx.onRespond({ choice: choice || null, note, participation: true })}>
          {t("share")}
        </SubmitButton>
      </div>
    </DomainFrame>
  );
}

/* Forge keeps the build, test, and revise responses while showing one stage
   at a time whenever the current variant requests chunking. */
export function ForgeSurface(ctx: DomainTaskCtx) {
  const t = useTranslations("domain");
  const variant = useDomainVariant(ctx);
  const p = ctx.step.domainTask!.payload as { sections?: string[]; steps?: string[] };
  const items = p.sections ?? p.steps ?? [];
  const isOutline = ctx.step.domainTask!.schema === "FRG-OUT@v1";
  const [build, setBuild] = React.useState<Record<string, string>>({});
  const [testNote, setTestNote] = React.useState("");
  const [revise, setRevise] = React.useState("");
  return (
    <DomainFrame variant={variant} title={isOutline ? t("forge.outlineLabel") : t("forge.buildLabel")} prompt={ctx.step.prompt} testId="forge">
      <div style={panelStyle}>
        <ChunkPager
          variant={variant}
          count={3}
          partLabel={(index) => t(["forge.buildLabel", "forge.testLabel", "forge.reviseLabel"][index] ?? "forge.buildLabel")}
          renderPart={(index) => {
            if (index === 0) {
              return (
                <div style={panelStyle}>
                  <p>{isOutline ? t("forge.outlineLabel") : t("forge.buildLabel")}</p>
                  {items.map((item) => (
                    <DomainTextField
                      key={item}
                      register={variant.register}
                      label={item}
                      value={build[item] ?? ""}
                      onChange={(value) => setBuild((current) => ({ ...current, [item]: value }))}
                    />
                  ))}
                </div>
              );
            }
            if (index === 1) {
              return <DomainTextArea register={variant.register} label={t("forge.testLabel")} value={testNote} testId="forge-test" onChange={setTestNote} />;
            }
            return <DomainTextArea register={variant.register} label={t("forge.reviseLabel")} value={revise} testId="forge-revise" onChange={setRevise} />;
          }}
        />
        {!ctx.step.domainTask!.scored ? <UnscoredNote /> : null}
        <SubmitButton register={variant.register} onClick={() => ctx.onRespond({ build, testNote, revise })}>{t("check")}</SubmitButton>
      </div>
    </DomainFrame>
  );
}

/* Compass places cards in order and permits undo; the kit sequencer supports
   keyboard and tap-tap reordering of cards already placed. */
export function CompassSeqSurface(ctx: DomainTaskCtx) {
  const t = useTranslations("domain");
  const variant = useDomainVariant(ctx);
  const { steps } = ctx.step.domainTask!.payload as { steps: string[] };
  const items = steps.map((label, index) => ({ id: `${index}:${label}`, label }));
  const [placed, setPlaced] = React.useState<string[]>([]);
  const [scanAnchor, setScanAnchor] = React.useState<number | null>(null);
  const remaining = items.filter((item) => !placed.includes(item.id));
  return (
    <DomainFrame variant={variant} title={t("compass.hint")} prompt={ctx.step.prompt} testId="compass-seq">
      <div style={panelStyle}>
        <SurfacePrompt register={variant.register}>{t("compass.hint")}</SurfacePrompt>
        <ol data-testid="compass-placed" aria-live="polite" role="status" style={{ paddingInlineStart: "var(--space-5)" }}>
          {placed.map((id, index) => <li key={id}>{index + 1}. {items.find((item) => item.id === id)?.label ?? id}</li>)}
        </ol>
        <div role="group" aria-label={t("compass.cardsAria")}>
          <ChoiceTiles
            variant={variant}
            legend={t("compass.cardsAria")}
            options={remaining.map((item) => ({ value: item.id, label: item.label }))}
            value=""
            testIdPrefix="compass-card"
            onChange={(value) => {
              if (typeof value === "string") setPlaced((current) => [...current, value]);
            }}
          />
        </div>
        <Sequencer register={variant.register} items={items} order={placed} onOrderChange={setPlaced} />
        {variant.singleSwitch && placed.length ? (
          <ScanControls
            register={variant.register}
            testId="compass-sequence-scan"
            labels={placed.map((id) => items.find((item) => item.id === id)?.label ?? id)}
            onSelect={(index) => {
              if (scanAnchor === null) setScanAnchor(index);
              else {
                setPlaced((current) => swapAt(current, scanAnchor, index));
                setScanAnchor(null);
              }
            }}
          />
        ) : null}
        <div style={{ display: "flex", gap: `var(--register-${variant.register}-gap)` }}>
          <button type="button" data-testid="compass-undo" disabled={!placed.length} style={actionStyle(variant.register)} onClick={() => setPlaced((current) => current.slice(0, -1))}>
            {t("undo")}
          </button>
          <SubmitButton register={variant.register} disabled={remaining.length > 0} onClick={() => ctx.onRespond({ order: placed.map((id) => items.find((item) => item.id === id)?.label ?? id) })}>
            {t("check")}
          </SubmitButton>
        </div>
      </div>
    </DomainFrame>
  );
}

/* Feelings are multi-select; sharing is optional and routes to the established
   calming flow without blocking answer submission. */
export function HarmonyFeelingsSurface(ctx: DomainTaskCtx) {
  const t = useTranslations("domain");
  const variant = useDomainVariant(ctx);
  const router = useRouter();
  const { items } = ctx.step.domainTask!.payload as { items: { id: string; label: string }[]; multiAnswer: true; shareSkippable: true };
  const [picked, setPicked] = React.useState<string[]>([]);
  return (
    <DomainFrame variant={variant} title={t("harmony.prompt")} prompt={t("harmony.prompt")} shortPrompt={ctx.step.prompt} testId="harmony-feelings">
      <div style={panelStyle}>
        <div role="group" aria-label={t("harmony.itemsAria")}>
          <ChoiceTiles
            variant={variant}
            legend={t("harmony.itemsAria")}
            options={items.map((item) => ({ value: item.id, label: item.label }))}
            value={picked}
            multiple
            testIdPrefix="harmony-feeling"
            onChange={(value) => setPicked(Array.isArray(value) ? value : [value])}
          />
        </div>
        <p>{t("harmony.shareSkip")}</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: `var(--register-${variant.register}-gap)` }}>
          <button
            type="button"
            data-testid="harmony-share"
            data-register-target={variant.register}
            style={{ ...targetStyle(variant.register), ...controlStyle }}
            onClick={() => router.push("/learner/calm?from=harmony")}
          >
            {t("harmony.share")}
          </button>
          <SubmitButton register={variant.register} disabled={!picked.length} onClick={() => ctx.onRespond({ ids: picked })}>
            {t("check")}
          </SubmitButton>
        </div>
        {!ctx.step.domainTask!.scored ? <UnscoredNote /> : null}
      </div>
    </DomainFrame>
  );
}
