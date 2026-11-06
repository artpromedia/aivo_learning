"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import {
  SCIENCE_MODEL_IDS,
  getScienceModel,
  initialScienceModelState,
  SCIENCE_NOTATION,
} from "@aivo/lesson-shell/client";
import {
  DataTableChart,
  ModelNote,
  QuantityInput,
  ScienceCheck,
  ScienceDescription,
  ScienceSimControls,
  ScienceStepper,
} from "./SciencePrimitives";
import type { SciencePatternProps } from "./types";

export function ScilabActivity(props: SciencePatternProps<"scilab">) {
  const {
    activity,
    scene,
    register,
    locked,
    reducedMotion,
    onSubmit,
    hideModelSelector,
  } = props;
  const t = useTranslations("learningPatterns.science");
  const [modelId, setModelId] = React.useState(activity.model);
  const model = getScienceModel(modelId);
  const targetUnit = activity.target?.unit ?? "";
  const [values, setValues] = React.useState<Record<string, number>>(() =>
    Object.fromEntries(
      getScienceModel(activity.model).inputs.map((input) => [
        input.key,
        activity.inputs?.find((item) => item.key === input.key)?.initial ??
          input.initial,
      ]),
    ),
  );
  const [step, setStep] = React.useState(0);
  const [trials, setTrials] = React.useState<
    Array<{ inputs: Record<string, number>; output: number | string }>
  >([]);
  const [activeInput, setActiveInput] = React.useState(0);
  const collectsQuantity =
    scene.answer.kind === "range" || activity.responseKeys?.includes("answer") === true;
  const initial = initialScienceModelState(model, values);
  const output = model.step({ ...initial, step }, values);
  const description =
    model.describe(output, outputLexicon(t)) +
    (collectsQuantity && values.answer !== undefined
      ? ` ${t("quantity")}: ${values.answer} ${targetUnit}.`
      : "") +
    ` ${t("trial")} ${step}.`;
  const modelInputs = model.inputs.map((input) => ({
    ...input,
    ...activity.inputs?.find((item) => item.key === input.key),
  }));
  const editableInputs = modelInputs.filter((input) => !input.locked);
  const visibleInputs =
    props.presentationLevel === "SUPPORTED"
      ? [editableInputs[activeInput] ?? editableInputs[0]].filter(Boolean)
      : modelInputs;
  const update = (key: string, value: number) =>
    setValues((current) => ({ ...current, [key]: value }));

  const advanceTrial = () => {
    if (trials.length >= activity.trialsMax) return;
    const outputKey = model.outputs.some(
      (item) => item.key === activity.outputKey,
    )
      ? activity.outputKey
      : (model.outputs[0]?.key ?? activity.outputKey);
    setTrials((current) =>
      [
        ...current,
        { inputs: { ...values }, output: output.outputs[outputKey] ?? "—" },
      ].slice(-activity.trialsMax),
    );
    setStep((current) => current + 1);
  };
  const outputKey = model.outputs.some(
    (item) => item.key === activity.outputKey,
  )
    ? activity.outputKey
    : (model.outputs[0]?.key ?? activity.outputKey);
  const outputUnit =
    model.outputs.find((item) => item.key === outputKey)?.unit ?? targetUnit;
  const rows = trials.flatMap(({ output }, index) =>
    typeof output === "number"
      ? [{ label: `${t("trial")} ${index + 1} · ${outputUnit}`, value: output }]
      : [],
  );
  const chartSource =
    trials.length > 0
      ? trials.map(({ output }) => output)
      : [output.outputs[outputKey] ?? "—"];
  const categories = [
    ...new Set(chartSource.filter((value) => typeof value !== "number")),
  ];
  const chartNumbers = chartSource.map((value) =>
    typeof value === "number" ? value : categories.indexOf(value),
  );
  const chartMin = Math.min(...chartNumbers);
  const chartMax = Math.max(...chartNumbers);
  const chartRange = chartMax === chartMin ? 1 : chartMax - chartMin;
  const chartPoints = chartNumbers
    .map((value, index) => {
      const x =
        chartNumbers.length === 1
          ? 90
          : 90 + (index / (chartNumbers.length - 1)) * 240;
      const y = 168 - ((value - chartMin) / chartRange) * 120;
      return `${x},${y}`;
    })
    .join(" ");
  const chartYTitle = `${outputLabel(outputKey, t)} (${outputUnit})`;
  const chartMinLabel = categories[chartMin] ?? chartMin;
  const chartMaxLabel = categories[chartMax] ?? chartMax;
  if (props.presentationLevel === "PRE_SYMBOLIC") {
    return <PreSymbolicFallback />;
  }

  return (
    <div className="grid gap-3">
      {!hideModelSelector && (
        <label className="grid gap-1">
          <span>{t("modelSwitch")}</span>
          <select
            className="min-h-11 rounded-md border border-border-default px-3"
            value={modelId}
            onChange={(event) => {
              const nextModel = getScienceModel(event.currentTarget.value);
              setModelId(nextModel.id as typeof modelId);
              setValues(
                Object.fromEntries(
                  nextModel.inputs.map((input) => [input.key, input.initial]),
                ),
              );
              setStep(0);
              setTrials([]);
            }}
          >
            {SCIENCE_MODEL_IDS.map((id) => (
              <option key={id} value={id}>
                {t(`models.${id}.name`)}
              </option>
            ))}
          </select>
        </label>
      )}
      {modelInputs.map((input, index) => {
        const label = `${t(`models.${model.id}.inputs.${input.key}`)} (${input.unit})`;
        if (!visibleInputs.includes(input)) return null;
        return (
          <div key={input.key} className="grid gap-2">
            {input.locked ? (
              <p>
                {label}: {values[input.key]} — {t("heldConstant")}
              </p>
            ) : (
              <ScienceStepper
                label={label}
                register={register}
                value={values[input.key] ?? input.initial}
                min={input.min}
                max={input.max}
                step={input.step}
                scan={props.presentationLevel === "LOW_VERBAL"}
                onChange={(value) => update(input.key, value)}
              />
            )}
            {props.presentationLevel === "SUPPORTED" &&
              index === activeInput && (
                <p data-testid="science-worked-example">
                  {t("workedExample", { input: label, value: input.initial })}
                </p>
              )}
          </div>
        );
      })}
      {props.presentationLevel === "SUPPORTED" && editableInputs.length > 1 && (
        <button
          type="button"
          className="min-h-11 rounded-md border border-border-default px-3"
          onClick={() =>
            setActiveInput((current) => (current + 1) % editableInputs.length)
          }
        >
          {t("nextInput")}
        </button>
      )}
      {props.presentationLevel === "NON_VERBAL" && (
        <NonVerbalScan
          onSelect={() =>
            setActiveInput((value) => (value + 1) % modelInputs.length)
          }
        />
      )}
      <div
        aria-label={t("visualization")}
        role="img"
        data-testid={`scilab-family-visual-${modelId}`}
        className="rounded-md border border-border-default p-3"
      >
        <ModelSchematic modelId={modelId} step={step} values={values} />
      </div>
      <ScienceDescription>{description}</ScienceDescription>
      <ScienceSimControls
        register={register}
        totalSteps={activity.trialsMax}
        reducedMotion={reducedMotion}
        onStep={advanceTrial}
        onReset={() => {
          setStep(0);
          setTrials([]);
        }}
      />
      <button
        type="button"
        className="min-h-11 rounded-md border border-border-default px-3"
        disabled={locked || trials.length >= activity.trialsMax}
        onClick={advanceTrial}
      >
        {t("runTrial")}
      </button>
      <div className="grid gap-2" data-testid="scilab-output-chart">
        <p data-testid="scilab-chart-title">{chartYTitle}</p>
        <svg
          viewBox="0 0 360 260"
          role="img"
          aria-label={`${chartYTitle}; ${t("trial")}`}
          data-testid="scilab-chart-series"
          data-values={chartSource.join(",")}
          className="h-60 w-full"
        >
          <line
            x1="90"
            y1="168"
            x2="330"
            y2="168"
            stroke="var(--border-default)"
            strokeWidth="1.5"
          />
          <line
            x1="90"
            y1="24"
            x2="90"
            y2="168"
            stroke="var(--border-default)"
            strokeWidth="1.5"
          />
          <line
            x1="84"
            y1="168"
            x2="90"
            y2="168"
            stroke="var(--border-default)"
            strokeWidth="1.5"
            data-testid="scilab-axis-tick-y-min"
          />
          <line
            x1="84"
            y1="24"
            x2="90"
            y2="24"
            stroke="var(--border-default)"
            strokeWidth="1.5"
            data-testid="scilab-axis-tick-y-max"
          />
          <line
            x1="90"
            y1="168"
            x2="90"
            y2="174"
            stroke="var(--border-default)"
            strokeWidth="1.5"
            data-testid="scilab-axis-tick-x-start"
          />
          <line
            x1="330"
            y1="168"
            x2="330"
            y2="174"
            stroke="var(--border-default)"
            strokeWidth="1.5"
            data-testid="scilab-axis-tick-x-end"
          />
          <line
            x1="90"
            y1="24"
            x2="330"
            y2="24"
            stroke="var(--border-default)"
            strokeWidth="1.5"
            strokeDasharray="3 4"
          />
          <polyline
            points={chartPoints}
            fill="none"
            stroke="var(--aivo-primary)"
            strokeWidth="3"
          />
          {chartPoints.split(" ").map((point, index) => {
            const [x, y] = point.split(",").map(Number);
            return (
              <circle
                key={index}
                cx={x}
                cy={y}
                r="4"
                fill="var(--aivo-primary)"
              />
            );
          })}
          <text x="210" y="244" textAnchor="middle" data-testid="scilab-axis-x">
            {t("trial")}
          </text>
          <text x="84" y="28" textAnchor="end" data-testid="scilab-axis-max">
            {chartMaxLabel}
          </text>
          <text x="84" y="171" textAnchor="end" data-testid="scilab-axis-min">
            {chartMinLabel}
          </text>
          <text
            x="14"
            y="96"
            textAnchor="middle"
            transform="rotate(-90 14 96)"
            data-testid="scilab-axis-y"
          >
            {chartYTitle}
          </text>
          <text
            x="90"
            y="210"
            textAnchor="middle"
          >{`${t("trial")} ${trials.length > 0 ? 1 : 0}`}</text>
          {trials.length > 1 && (
            <text
              x="330"
              y="210"
              textAnchor="middle"
            >{`${t("trial")} ${trials.length}`}</text>
          )}
        </svg>
        {categories.map((category) => (
          <p
            key={category}
          >{`${category}: ${chartNumbers.filter((value) => value === categories.indexOf(category)).length}`}</p>
        ))}
        {rows.length > 0 && <DataTableChart register={register} rows={rows} />}
      </div>
      <table className="w-full border-collapse">
        <caption>{t("trialNotebook")}</caption>
        <thead>
          <tr>
            <th>{t("trial")}</th>
            {modelInputs.map((input) => (
              <th key={input.key}>
                {t(`models.${model.id}.inputs.${input.key}`)} ({input.unit})
              </th>
            ))}
            <th>
              {outputLabel(outputKey, t)} ({outputUnit})
            </th>
          </tr>
        </thead>
        <tbody>
          {trials.map((trial, index) => (
            <tr key={index}>
              <th scope="row">{index + 1}</th>
              {modelInputs.map((input) => (
                <td key={input.key} dir="ltr">
                  {trial.inputs[input.key]}
                </td>
              ))}
              <td dir="ltr">{trial.output}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {collectsQuantity ? (
        <QuantityInput
          register={register}
          label={t("quantity")}
          unit={targetUnit}
          value={values.answer ?? 0}
          onChange={(value) => update("answer", value)}
        />
      ) : null}
      {scene.answer.kind === "values" && (
        <button
          type="button"
          className="min-h-11 rounded-md border border-border-default px-3"
          onClick={() =>
            onSubmit({
              values: Object.fromEntries(
                (activity.responseKeys ?? Object.keys(values)).map((key) => [
                  key,
                  values[key] ?? 0,
                ]),
              ),
            })
          }
        >
          {t("check")}
        </button>
      )}
      {scene.answer.kind === "range" && (
        <ScienceCheck
          disabled={locked}
          onClick={() => onSubmit({ value: values.answer ?? 0 })}
        />
      )}
      {activity.modelNote && <ModelNote />}
      {props.presentationLevel === "NON_VERBAL" && <p>{t("partnerNote")}</p>}
    </div>
  );
}

function outputLexicon(t: ReturnType<typeof useTranslations>) {
  return new Proxy(
    {},
    {
      get: (_target, key) => outputLabel(String(key), t),
    },
  ) as Readonly<Record<string, string>>;
}

function outputLabel(key: string, t: ReturnType<typeof useTranslations>) {
  return key === "pH" ? SCIENCE_NOTATION.pH : t(`outputs.${key}`);
}

function PreSymbolicFallback() {
  const t = useTranslations("learningPatterns.science");
  return <p role="note">{t("preSymbolicFallback")}</p>;
}

function NonVerbalScan({ onSelect }: { onSelect: () => void }) {
  const t = useTranslations("learningPatterns.science");
  return (
    <div className="flex gap-2">
      <button
        type="button"
        className="min-h-11 rounded-md border px-3"
        onClick={onSelect}
      >
        {t("scanNext")}
      </button>
      <button
        type="button"
        className="min-h-11 rounded-md border px-3"
        onClick={onSelect}
      >
        {t("select")}
      </button>
    </div>
  );
}

function ModelSchematic({
  modelId,
  step,
  values,
}: {
  modelId: string;
  step: number;
  values: Record<string, number>;
}) {
  const t = useTranslations("learningPatterns.science");
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 2 };
  if (modelId === "ideal-gas") {
    const count = Math.max(2, Math.min(18, Math.round(values.amount ?? 6)));
    const spacing = Math.max(
      10,
      Math.min(28, Math.round((values.volume ?? 10) * 1.4)),
    );
    const particles = Array.from({ length: count }, (_, index) => (
      <circle
        key={index}
        cx={18 + (index % 6) * spacing}
        cy={24 + Math.floor(index / 6) * 20}
        r="3"
        fill="currentColor"
      />
    ));
    return (
      <svg
        viewBox="0 0 180 90"
        role="img"
        aria-label={t("figures.gasChamber")}
      >
        {particles}
        <rect x="10" y="8" width="160" height="68" {...common} />
        <path d="M12 18h156" {...common} />
      </svg>
    );
  }
  if (modelId === "circuit") {
    return (
      <svg viewBox="0 0 180 80" role="img" aria-label={t("figures.circuit")}>
        <path d="M10 40h35l10-15 20 30 20-30 20 30 10-15h45" {...common} />
      </svg>
    );
  }
  if (modelId === "wave") {
    return (
      <svg
        viewBox="0 0 180 70"
        role="img"
        aria-label={t("figures.wave")}
      >
        <path
          d="M0 35 C15 0 30 0 45 35 S75 70 90 35 S120 0 135 35 S165 70 180 35"
          {...common}
        />
        <path d="M15 62h60 M15 58v8 M75 58v8" {...common} />
        <text x="40" y="58">
          λ
        </text>
      </svg>
    );
  }
  if (modelId === "projectile" || modelId === "orbit" || modelId === "motion") {
    return (
      <svg viewBox="0 0 180 80" role="img" aria-label={t("figures.trajectory")}>
        <polyline points="8,70 45,38 80,18 120,25 170,60" {...common} />
      </svg>
    );
  }
  if (modelId === "collision-1d") {
    return (
      <svg
        viewBox="0 0 180 80"
        role="img"
        aria-label={t("figures.collision")}
      >
        <rect x={16 + step * 4} y="25" width="32" height="30" {...common} />
        <rect x={132 - step * 4} y="25" width="32" height="30" {...common} />
        <path d="M52 40h72" {...common} />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 180 80" role="img" aria-label={t("figures.outputTrend")}>
      <polyline
        points={`8,70 45,${60 - step} 85,${48 - step} 125,${35 - step} 170,${20 - step}`}
        {...common}
      />
    </svg>
  );
}
