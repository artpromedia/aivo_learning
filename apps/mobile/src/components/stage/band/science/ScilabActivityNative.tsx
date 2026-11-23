import * as React from "react";
import { View } from "react-native";
import { Text } from "../../../ApprovedType";
import { useTranslations } from "@mobile/i18n";
import Svg, {
  Circle,
  Line,
  Path,
  Rect,
  Text as SvgText,
} from "react-native-svg";
import { C } from "@mobile/theme";
import {
  getScienceModel,
  initialScienceModelState,
  SCIENCE_MODEL_IDS,
  SCIENCE_NOTATION,
} from "@aivo/lesson-shell/client";
import { KitNativeButton } from "../../kit/kitNativeUi";
import {
  NativeScienceCheck,
  NativeScienceFrame,
  NativeScienceQuantity,
  NativeScienceStepper,
  NativeScienceSim,
  DataTableChartNative,
} from "./SciencePrimitivesNative";
import type { NativeScienceProps } from "./types";

export function ScilabActivityNative({
  scene,
  activity,
  register,
  locked,
  reducedMotion,
  onSubmit,
  presentationLevel,
}: NativeScienceProps<"scilab">) {
  const t = useTranslations("learningPatterns.science");
  const [modelId, setModelId] = React.useState(activity.model);
  const targetUnit = activity.target?.unit ?? "";
  const model = getScienceModel(modelId);
  const outputKey = model.outputs.some(
    (item) => item.key === activity.outputKey,
  )
    ? activity.outputKey
    : (model.outputs[0]?.key ?? activity.outputKey);
  const outputDefinition = model.outputs.find((item) => item.key === outputKey);
  const outputUnit = outputDefinition?.unit ?? targetUnit;
  const outputTitle = `${outputLabel(outputKey, t)} (${outputUnit})`;
  const [values, setValues] = React.useState<Record<string, number>>(() =>
    Object.fromEntries(
      model.inputs.map((input) => [
        input.key,
        activity.inputs?.find((item) => item.key === input.key)?.initial ??
          input.initial,
      ]),
    ),
  );
  const [step, setStep] = React.useState(0);
  const collectsQuantity =
    scene.answer.kind === "range" || activity.responseKeys?.includes("answer") === true;
  const [trials, setTrials] = React.useState<
    Array<{ inputs: Record<string, number>; output: number | string }>
  >([]);
  const update = (key: string, value: number) =>
    setValues((current) => ({ ...current, [key]: value }));
  const state = { ...initialScienceModelState(model, values), step };
  const description =
    model.describe(
      state,
      new Proxy(
        {},
        {
          get: (_target, key) =>
            key === "pH" ? SCIENCE_NOTATION.pH : t(`outputs.${String(key)}`),
        },
      ) as Readonly<Record<string, string>>,
    ) +
    (collectsQuantity && values.answer !== undefined
      ? ` ${t("quantity")}: ${values.answer} ${targetUnit}.`
      : "") +
    ` ${t("trial")} ${step}.`;
  const chartSource =
    trials.length > 0
      ? trials.map(({ output }) => output)
      : [model.step(state, values).outputs[outputKey] ?? "—"];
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
          ? 54
          : 54 + (index / (chartNumbers.length - 1)) * 238;
      const y = 168 - ((value - chartMin) / chartRange) * 120;
      return `${x},${y}`;
    })
    .join(" ");
  if (presentationLevel === "PRE_SYMBOLIC") {
    return <Text accessibilityRole="text">{t("preSymbolicFallback")}</Text>;
  }
  const run = () => {
    const next = model.step(state, values);
    const outputKey = model.outputs.some(
      (item) => item.key === activity.outputKey,
    )
      ? activity.outputKey
      : (model.outputs[0]?.key ?? activity.outputKey);
    setTrials((current) =>
      [
        ...current,
        { inputs: { ...values }, output: next.outputs[outputKey] ?? "—" },
      ].slice(-activity.trialsMax),
    );
    setStep((current) => current + 1);
  };
  return (
    <NativeScienceFrame
      register={register}
      title={t("scilab.title")}
      prompt={scene.prompt}
      description={description}
    >
      <Text>{t("modelSwitch")}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {SCIENCE_MODEL_IDS.map((id) => (
          <KitNativeButton
            key={id}
            register={register}
            label={t(`models.${id}.name`)}
            testID={`scilab-model-${id}`}
            selected={modelId === id}
            onPress={() => {
              const nextModel = getScienceModel(id);
              setModelId(id as typeof modelId);
              setValues(
                Object.fromEntries(
                  nextModel.inputs.map((input) => [input.key, input.initial]),
                ),
              );
              setStep(0);
              setTrials([]);
            }}
          />
        ))}
      </View>
      <View style={{ gap: 8 }}>
        {model.inputs.map((input) => {
          const configured = activity.inputs?.find(
            (item) => item.key === input.key,
          );
          const label = `${t(`models.${model.id}.inputs.${input.key}`)} (${input.unit})`;
          return configured?.locked ? (
            <Text
              key={input.key}
              accessibilityLabel={`${label}, ${t("heldConstant")}`}
            >
              {label}: {values[input.key]} · {t("heldConstant")}
            </Text>
          ) : (
            <NativeScienceStepper
              key={input.key}
              register={register}
              label={label}
              min={input.min}
              max={input.max}
              step={input.step}
              value={values[input.key] ?? input.initial}
              onChange={(value) => update(input.key, value)}
              scan={presentationLevel === "LOW_VERBAL"}
            />
          );
        })}
        {presentationLevel === "SUPPORTED" && (
          <Text testID="science-worked-example">
            {t("workedExample", {
              input: t(
                "models." + model.id + ".inputs." + model.inputs[0]?.key,
              ),
              value: model.inputs[0]?.initial ?? 0,
            })}
          </Text>
        )}
        {presentationLevel === "NON_VERBAL" && <Text>{t("partnerNote")}</Text>}
      </View>
      <View testID={`scilab-family-visual-${modelId}`}>
        <ModelVisual modelId={modelId} step={step} values={values} t={t} />
      </View>
      <NativeScienceSim
        register={register}
        reducedMotion={reducedMotion}
        totalSteps={activity.trialsMax}
        onStep={run}
        onReset={() => {
          setStep(0);
          setTrials([]);
        }}
      />
      <View>
        <Text>{outputTitle}</Text>
        <Svg
          accessibilityRole="image"
          accessibilityLabel={`${outputTitle}; ${t("trial")}`}
          viewBox="0 0 360 240"
          width="100%"
          height={240}
          testID="scilab-chart-series"
          data-values={chartSource.join(",")}
        >
          <Line x1="54" y1="168" x2="306" y2="168" stroke={C.border} />
          <Line x1="54" y1="24" x2="54" y2="168" stroke={C.border} />
          <Line
            x1="54"
            y1="24"
            x2="306"
            y2="24"
            stroke={C.border}
            strokeDasharray="3 4"
          />
          <Path
            d={`M ${chartPoints.replaceAll(" ", " L ")}`}
            fill="none"
            stroke={C.primary}
            strokeWidth="3"
          />
          {chartNumbers.map((value, index) => {
            const x =
              chartNumbers.length === 1
                ? 54
                : 54 + (index / (chartNumbers.length - 1)) * 238;
            const y = 168 - ((value - chartMin) / chartRange) * 120;
            return <Circle key={index} cx={x} cy={y} r="4" fill={C.primary} />;
          })}
          <SvgText
            x="180"
            y="230"
            fill={C.ink}
            textAnchor="middle"
            testID="scilab-axis-x"
          >
            {t("trial")}
          </SvgText>
          <SvgText
            x="48"
            y="28"
            fill={C.ink}
            textAnchor="end"
            testID="scilab-axis-max"
          >
            {categories[chartMax] ?? chartMax}
          </SvgText>
          <SvgText
            x="48"
            y="171"
            fill={C.ink}
            textAnchor="end"
            testID="scilab-axis-min"
          >
            {categories[chartMin] ?? chartMin}
          </SvgText>
          <SvgText
            x="14"
            y="96"
            fill={C.ink}
            textAnchor="middle"
            rotation="-90"
            origin="14,96"
            testID="scilab-axis-y"
          >
            {outputTitle}
          </SvgText>
          <SvgText
            x="54"
            y="188"
            fill={C.ink}
            textAnchor="middle"
          >{`${t("trial")} ${trials.length > 0 ? 1 : 0}`}</SvgText>
          {trials.length > 1 && (
            <SvgText
              x="306"
              y="188"
              fill={C.ink}
              textAnchor="middle"
            >{`${t("trial")} ${trials.length}`}</SvgText>
          )}
        </Svg>
        {categories.map((category) => (
          <Text
            key={category}
          >{`${category}: ${chartNumbers.filter((value) => value === categories.indexOf(category)).length}`}</Text>
        ))}
      </View>
      {trials.some(({ output }) => typeof output === "number") && (
        <DataTableChartNative
          register={register}
          rows={trials.flatMap(({ output }, index) =>
            typeof output === "number"
              ? [
                  {
                    label: `${t("trial")} ${index + 1} · ${outputUnit}`,
                    value: output,
                  },
                ]
              : [],
          )}
        />
      )}
      <View accessibilityLabel={t("trialNotebook")}>
        <Text>{t("trialNotebook")}</Text>
        {trials.map((trial, index) => (
          <Text key={index}>
            {t("trial")} {index + 1}:{" "}
            {model.inputs
              .map(
                (input) =>
                  `${input.key} ${trial.inputs[input.key]} ${input.unit}`,
              )
              .join("; ")}
            ; {trial.output} {outputUnit}
          </Text>
        ))}
      </View>
      {collectsQuantity ? (
        <NativeScienceQuantity
          register={register}
          label={t("quantity")}
          unit={targetUnit}
          value={String(values.answer ?? "")}
          onChange={(raw) => update("answer", Number(raw))}
        />
      ) : null}
      <NativeScienceCheck
        register={register}
        disabled={locked}
        onPress={() =>
          onSubmit(
            scene.answer.kind === "range"
              ? { value: values.answer ?? 0 }
              : {
                  values: Object.fromEntries(
                    (activity.responseKeys ?? Object.keys(values)).map(
                      (key) => [key, values[key] ?? 0],
                    ),
                  ),
                },
          )
        }
      />
    </NativeScienceFrame>
  );
}

function ModelVisual({
  modelId,
  step,
  values,
  t,
}: {
  modelId: string;
  step: number;
  values: Record<string, number>;
  t: ReturnType<typeof useTranslations>;
}) {
  const stroke = "currentColor";
  if (modelId === "ideal-gas") {
    const count = Math.max(2, Math.min(18, Math.round(values.amount ?? 6)));
    const width = Math.max(70, Math.min(150, (values.volume ?? 10) * 8));
    return (
      <Svg
        accessibilityRole="image"
        accessibilityLabel={t("figures.gasChamber")}
        viewBox="0 0 180 100"
        width="100%"
        height={110}
      >
        <Rect
          x={(180 - width) / 2}
          y="18"
          width={width}
          height="68"
          fill="none"
          stroke={stroke}
        />
        {Array.from({ length: count }, (_, index) => (
          <Circle
            key={index}
            cx={25 + (index % 8) * 18}
            cy={35 + Math.floor(index / 8) * 20}
            r="3"
            fill={stroke}
          />
        ))}
        <Line
          x1={(180 - width) / 2 + 5}
          y1="25"
          x2={(180 + width) / 2 - 5}
          y2="25"
          stroke={stroke}
        />
      </Svg>
    );
  }
  if (modelId === "circuit") {
    return (
      <Svg
        accessibilityRole="image"
        accessibilityLabel={t("figures.circuit")}
        viewBox="0 0 180 90"
        width="100%"
        height={100}
      >
        <Path
          d="M10 45 H40 L48 30 L62 60 L76 30 L90 60 L104 30 L118 45 H170 V75 H10 Z"
          fill="none"
          stroke={stroke}
          strokeWidth="2"
        />
        <Circle cx="10" cy="45" r="4" fill={stroke} />
        <Circle cx="170" cy="45" r="4" fill={stroke} />
      </Svg>
    );
  }
  if (modelId === "wave") {
    return (
      <Svg
        accessibilityRole="image"
        accessibilityLabel={t("figures.wave")}
        viewBox="0 0 180 90"
        width="100%"
        height={100}
      >
        <Path
          d="M5 45 C20 10 35 10 50 45 S80 80 95 45 S125 10 140 45 S165 80 175 45"
          fill="none"
          stroke={stroke}
          strokeWidth="2"
        />
        <Line x1="15" y1="78" x2="75" y2="78" stroke={stroke} />
        <Path d="M15 74 L15 82 M75 74 L75 82" stroke={stroke} />
      </Svg>
    );
  }
  if (modelId === "collision-1d") {
    return (
      <Svg
        accessibilityRole="image"
        accessibilityLabel={t("figures.collision")}
        viewBox="0 0 180 90"
        width="100%"
        height={100}
      >
        <Rect
          x={20 + step * 4}
          y="30"
          width="34"
          height="34"
          fill="none"
          stroke={stroke}
        />
        <Rect
          x={125 - step * 4}
          y="30"
          width="34"
          height="34"
          fill="none"
          stroke={stroke}
        />
        <Line x1="55" y1="47" x2="82" y2="47" stroke={stroke} />
      </Svg>
    );
  }
  if (["projectile", "orbit", "motion"].includes(modelId)) {
    return (
      <Svg
        accessibilityRole="image"
        accessibilityLabel={t("figures.trajectory")}
        viewBox="0 0 180 90"
        width="100%"
        height={100}
      >
        <Path
          d="M8 78 Q45 8 90 34 T172 76"
          fill="none"
          stroke={stroke}
          strokeWidth="2"
        />
        <Circle
          cx={Math.min(164, 14 + step * 12)}
          cy="70"
          r="4"
          fill={stroke}
        />
      </Svg>
    );
  }
  return (
    <Svg
      accessibilityRole="image"
      accessibilityLabel={t("figures.outputTrend")}
      viewBox="0 0 180 90"
      width="100%"
      height={100}
    >
      <Line x1="12" y1="76" x2="12" y2="10" stroke={stroke} />
      <Line x1="12" y1="76" x2="170" y2="76" stroke={stroke} />
      <Path
        d={`M16 68 L55 ${60 - step} L98 ${46 - step} L140 ${32 - step} L168 ${20 - step}`}
        fill="none"
        stroke={stroke}
        strokeWidth="2"
      />
    </Svg>
  );
}

function outputLabel(key: string, t: ReturnType<typeof useTranslations>) {
  return key === "pH" ? SCIENCE_NOTATION.pH : t(`outputs.${key}`);
}
