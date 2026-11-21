import * as React from "react";
import { AccessibilityInfo, Pressable, View } from "react-native";
import { Text } from "../../ApprovedType";
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from "react-native-svg";
import { deriveBandValues, initialBandConfig, type P4BandConfig } from "@aivo/content-pack/science-engine";
import type { SceneBandActivity } from "@aivo/content-pack/scene-spec";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import { NATIVE_TOKENS } from "@aivo/design-tokens";
import { useLocale, useTranslations } from "@mobile/i18n";
import type { BandRendererNativeProps } from "./bandNativeUi";
import { BandStatusNative, useBandStatus } from "./bandNativeUi";
import { DataTableChartNative } from "../kit/DataTableChartNative";

export type P4NativeKind = Extract<SceneBandActivity["kind"],
  "fairtest" | "particles" | "atoms" | "forces" | "wave" | "circuit" | "linkdiagram" |
  "labeldiagram" | "design" | "lever" | "orbit" | "punnett" | "observe">;

type Config = P4BandConfig;

export function P4NativeWorkbench(props: BandRendererNativeProps & { kind: P4NativeKind; prefersReducedMotion?: boolean }) {
  const sceneActivity = props.scene.bandActivity as unknown as SceneBandActivity | undefined;
  if (!sceneActivity || sceneActivity.kind !== props.kind) return null;
  return <P4NativeWorkbenchActive {...props} activity={sceneActivity} />;
}

function P4NativeWorkbenchActive(
  props: BandRendererNativeProps & { kind: P4NativeKind; prefersReducedMotion?: boolean; activity: Extract<SceneBandActivity, { kind: P4NativeKind }> },
) {
  const { scene, register = "g35", tutor, awaitingNext, ladder, t, sound, prefersReducedMotion } = props;
  const { activity } = props;
  const sceneActivity: SceneBandActivity = activity;
  const kind = activity.kind;
  const translate = useTranslations("learningPatterns.p4");
  const kit = useTranslations("learner.lesson.stage.kit");
  const { locale } = useLocale();
  const rtl = locale === "ar";
  const size = NATIVE_TOKENS.register[register as AgeBand];
  const theme = NATIVE_TOKENS.workspace;
  const [config, setConfig] = React.useState<Config>(() => initialBandConfig(sceneActivity));
  const [selectedSource, setSelectedSource] = React.useState<string | null>(null);
  const [reducedMotion, setReducedMotion] = React.useState(prefersReducedMotion ?? false);
  const [status, setStatus] = React.useState("");
  const [simPlaying, setSimPlaying] = React.useState(false);
  React.useEffect(() => {
    if (prefersReducedMotion !== undefined) {
      setReducedMotion(prefersReducedMotion);
      return;
    }
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => { if (alive) setReducedMotion(value); }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.("reduceMotionChanged", setReducedMotion);
    return () => { alive = false; sub?.remove(); };
  }, [prefersReducedMotion]);
  const { status: ladderStatus, check } = useBandStatus(scene, ladder, t);
  const values = deriveBandValues(sceneActivity, config);
  const locked = ladder.resolved || ladder.pending || awaitingNext;
  const format = (n: unknown) => new Intl.NumberFormat(locale).format(Number(n ?? 0));
  const set = (key: string, value: unknown) => setConfig((old) => ({ ...old, [key]: value }));
  const submit = () => {
    sound.cue("tap");
    void check({ values: values ?? {}, bandConfig: config }, scene.oops ?? translate("common.tryAgain"));
  };
  const reset = () => { setConfig(initialBandConfig(sceneActivity)); setStatus(""); setSelectedSource(null); };
  const particleActivity = activity.kind === "particles" ? activity : null;
  React.useEffect(() => {
    if (!simPlaying || !particleActivity || reducedMotion) return;
    const timer = setTimeout(() => {
      const next = Math.min(particleActivity.max, Number(config.temp ?? particleActivity.start) + particleActivity.step);
      set("temp", next);
      if (next >= particleActivity.max) setSimPlaying(false);
    }, 700);
    return () => clearTimeout(timer);
  }, [config.temp, particleActivity, reducedMotion, simPlaying]);
  const summary = (() => {
    if (!values) return translate("common.invalidState");
    switch (kind) {
      case "forces": return `${translate("common.fields.net")}: ${format(values.net)} N; ${translate("common.fields.dir")}: ${translate(values.net < 0 ? "common.leftward" : values.net === 0 ? "common.fields.balanced" : "common.rightward")}`;
      case "wave": return `${translate("common.fields.amplitude")}: ${format(values.amplitude)}; ${translate("common.fields.wavelength")}: ${format(values.wavelength)}`;
      case "particles": return `${translate("common.fields.state")}: ${translate(`common.states.${["solid", "liquid", "gas"][values.state ?? 0]}`)}; ${translate("common.fields.temp")}: ${format(config.temp)} °C`;
      case "atoms": return `${translate("common.atomCountHeader")}: ${activity.reactants.map((item: { label: string }) => item.label).join(", ")} → ${activity.products.map((item: { label: string }) => item.label).join(", ")}`;
      case "circuit": return `${translate(values.closed ? "common.circuitClosed" : "common.circuitOpen")}; ${translate("common.bulbStatus", { lit: values.lit ?? 0 })}`;
      case "linkdiagram": return `${translate("common.links")}: ${format(values.count)}`;
      case "labeldiagram":
      case "observe": return activity.parts.map((part: { id: string; hint?: string }, index: number) => `${translate("common.part", { number: index + 1 })}: ${part.hint ?? part.id.replace(/[-_]/g, " ")}`).join("; ");
      case "design": return `${translate("common.fields.tests")}: ${format((config.tests ?? []).length)}`;
      case "lever": return `${translate("common.fields.torque")}: ${format(values.torque)}`;
      case "orbit": {
        const result = values.phase !== undefined
          ? translate(`common.phases.${(["new", "waxingCrescent", "firstQuarter", "waxingGibbous", "full", "waningGibbous", "lastQuarter", "waningCrescent"] as const)[values.phase]}`)
          : values.season !== undefined
            ? translate(`common.seasons.${(["winter", "spring", "summer", "autumn"] as const)[values.season]}`)
            : values.eclipse === 1 ? translate("common.aligned") : values.eclipse === 2 ? translate("common.fields.eclipse") : translate("common.noEclipse");
        return translate("common.orbitVisual", { result });
      }
      case "punnett": return `${translate("common.fields.dominantCount")}: ${format(values.dominantCount)}`;
      case "fairtest": return config.trials?.length ? `${translate("common.trial", { number: config.trials.length })}; ${activity.outcomeLabel}` : translate("common.noTrials");
      default: return translate("common.summary", { values: "" });
    }
  })();
  const dataRows = kind === "fairtest"
    ? (config.trials ?? []).map((trial: Record<string, number>, index: number) => ({
        label: translate("common.trial", { number: index + 1 }),
        value: Number(trial[activity.testVariable] ?? 0),
      }))
    : kind === "design"
      ? (config.tests ?? []).map((test: number[], index: number) => ({
          label: translate("common.trial", { number: index + 1 }),
          value: deriveBandValues(sceneActivity, { ...config, tests: [test] })?.meets ?? 0,
        }))
      : [];
  const waveActivity = activity.kind === "wave" ? activity : null;
  const wavePath = waveActivity ? Array.from({ length: 33 }, (_, index) => {
    const x = 8 + index * (284 / 32);
    const cycles = waveActivity.maxWavelength / Number(config.wavelength ?? 1);
    const y = 60 - Math.sin((index / 32) * cycles * Math.PI * 2) * Number(config.amplitude ?? 1) * 5;
    return `${index === 0 ? "M" : "L"} ${x} ${y}`;
  }).join(" ") : "";
  const button = (label: string, onPress: () => void, id: string, selected = false, disabled = locked, display = label, primary = false) => (
    <Pressable
      key={id}
      testID={id}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPress={onPress}
      style={{
        minHeight: size.target,
        minWidth: size.target,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: primary ? size.pad * 2 : size.pad,
        backgroundColor: primary ? tutor.tint : selected ? theme.panelStrong : theme.card,
        borderColor: primary ? tutor.border : theme.border,
        borderWidth: 1,
        borderRadius: primary ? NATIVE_TOKENS.radius.pill : NATIVE_TOKENS.radius.md,
      }}
    >
      <Text style={{ color: primary ? tutor.color : theme.ink, fontSize: size.typeBody }}>{display}</Text>
    </Pressable>
  );
  const stepper = (label: string, value: number, onChange: (n: number) => void, min = 0, max = 10, step = 1, id = "p4-step") => (
    <View key={id} accessibilityLabel={label} style={{ flexDirection: rtl ? "row-reverse" : "row", alignItems: "center", gap: size.gap }}>
      <Text style={{ color: theme.ink, flex: 1, fontSize: size.typeBody }}>{label}: {format(value)}</Text>
      {button(`${label} ${kit("previous")}`, () => onChange(Math.max(min, value - step)), `${id}-down`, false, locked || value <= min, "−")}
      {button(`${label} ${kit("next")}`, () => onChange(Math.min(max, value + step)), `${id}-up`, false, locked || value >= max, "+")}
    </View>
  );
  const choices = (label: string, options: string[], value: string | number, onChange: (index: number) => void, id: string, disabled = locked) => (
    <View key={id} accessibilityLabel={label} style={{ gap: size.gap }}>
      <Text style={{ color: theme.ink, fontSize: size.typeBody }}>{label}</Text>
      <View style={{ flexDirection: rtl ? "row-reverse" : "row", flexWrap: "wrap", gap: size.gap }}>
        {options.map((option, index) => button(`${label}: ${option}`, () => onChange(index), `${id}-${index}`, Number(value) === index, disabled, `${register === "prek2" ? ["△", "□", "○", "◇"][index % 4] + " " : ""}${option}`))}
      </View>
    </View>
  );
  const text = (label: string) => <Text key={label} style={{ color: theme.ink, fontSize: size.typeBody }}>{label}</Text>;
  const visual = (() => {
    switch (kind) {
      case "forces": {
        const left = config.left ?? 0;
        const right = config.right ?? 0;
        const leftEnd = 120 - left / activity.maxForce * 82;
        const rightEnd = 180 + right / activity.maxForce * 82;
        return <><Svg width="100%" height={130} accessibilityLabel={translate("common.forceModel")}><Line x1="15" y1="105" x2="285" y2="105" stroke={theme.border} strokeWidth="4" /><Rect x="120" y="58" width="60" height="44" rx="5" fill={theme.panelStrong} />{left > 0 ? <><Line x1="120" y1="80" x2={leftEnd} y2="80" stroke={tutor.color} strokeWidth="5" /><Path d={`M${leftEnd} 80l14-9v18z`} fill={tutor.color} /></> : null}{right > 0 ? <><Line x1="180" y1="80" x2={rightEnd} y2="80" stroke={tutor.color} strokeWidth="5" /><Path d={`M${rightEnd} 80l-14-9v18z`} fill={tutor.color} /></> : null}<SvgText x={Math.max(2, leftEnd - 30)} y="66" fill={theme.ink} fontSize="12">{format(left)} N</SvgText><SvgText x={Math.min(250, rightEnd + 4)} y="66" fill={theme.ink} fontSize="12">{format(right)} N</SvgText></Svg>{stepper(translate("common.fields.left"), left, (n) => set("left", n), 0, activity.maxForce, activity.step, "left")}{stepper(translate("common.fields.right"), right, (n) => set("right", n), 0, activity.maxForce, activity.step, "right")}{text(`${translate("common.fields.net")}: ${format(values?.net)} N`)}{activity.ask === "accel" && text(`${translate("common.fields.accel")}: ${format(values?.accel)} m/s²`)}</>;
      }
      case "wave": return <><Svg width="100%" height={120} accessibilityLabel={translate("common.waveDiagram")}><Line x1="8" y1="60" x2="292" y2="60" stroke={theme.border} /><Path d={wavePath} fill="none" stroke={tutor.color} strokeWidth="4" /></Svg>{stepper(translate("common.fields.amplitude"), config.amplitude ?? 1, (n) => set("amplitude", n), 1, activity.maxAmplitude, 1, "amplitude")}{stepper(translate("common.fields.wavelength"), config.wavelength ?? 1, (n) => set("wavelength", n), 1, activity.maxWavelength, 1, "wavelength")}</>;
      case "particles": return <><Svg width="100%" height={150} accessibilityLabel={translate("common.particleModel")}>{Array.from({ length: 16 }, (_, i) => <Circle key={i} cx={30 + (i % 4) * (values?.state === 2 ? 65 : values?.state === 1 ? 48 : 38)} cy={25 + Math.floor(i / 4) * (values?.state === 2 ? 32 : 25)} r="6" fill={tutor.color} />)}<Rect x="245" y="20" width="18" height="100" rx="8" fill={theme.panelStrong} /><Line x1="254" y1="35" x2="254" y2="100" stroke={tutor.color} strokeWidth="8" /></Svg>{stepper(translate("common.fields.temp"), config.temp ?? activity.start, (n) => set("temp", n), activity.min, activity.max, activity.step, "temp")}</>;
      case "atoms": {
        const coefs = config.coefs ?? Array.from({ length: activity.reactants.length + activity.products.length }, () => 1);
        return <><Svg width="100%" height={100} accessibilityLabel={translate("common.atomCountHeader")}><Line x1="145" y1="10" x2="145" y2="90" stroke={theme.border} strokeWidth="2" />{[...activity.reactants, ...activity.products].map((molecule, i) => <React.Fragment key={i}><Rect x={i < activity.reactants.length ? 12 + i * 54 : 158 + (i - activity.reactants.length) * 54} y="28" width="44" height="44" rx="8" fill={theme.panelStrong} /><SvgText x={i < activity.reactants.length ? 34 + i * 54 : 180 + (i - activity.reactants.length) * 54} y="55" textAnchor="middle" fill={theme.ink} fontSize="12">{molecule.label}</SvgText></React.Fragment>)}</Svg>{[...activity.reactants, ...activity.products].map((molecule, i) => stepper(molecule.label, coefs[i] ?? 1, (n) => set("coefs", coefs.map((value, j) => j === i ? n : value)), 1, activity.maxCoef, 1, `coef-${i}`))}{text(`${translate("common.atomReactants")} → ${translate("common.atomProducts")}`)}</>;
      }
      case "circuit": {
        const parts = config.parts ?? (activity.layout === "series"
          ? Array.from({ length: activity.slots }, () => "gap" as const)
          : { main: Array.from({ length: activity.slots }, () => "gap" as const), a: Array.from({ length: activity.slots }, () => "gap" as const), b: Array.from({ length: activity.slots }, () => "gap" as const) });
        const groups: Array<["main" | "a" | "b", (typeof activity.palette)[number][]]> = Array.isArray(parts)
          ? [["main", parts]]
          : [["main", parts.main], ["a", parts.a], ["b", parts.b]];
        let slotNumber = 0;
        return <><Svg width="100%" height={activity.layout === "parallel" ? 140 : 100} accessibilityLabel={translate("common.circuitLoop")}>
          {activity.layout === "series"
            ? <Rect x="40" y="18" width="220" height="64" rx="20" fill="none" stroke={theme.border} strokeWidth="5" />
            : <><Line x1="45" y1="24" x2="255" y2="24" stroke={theme.border} strokeWidth="4" /><Line x1="45" y1="70" x2="255" y2="70" stroke={theme.border} strokeWidth="4" /><Line x1="45" y1="116" x2="255" y2="116" stroke={theme.border} strokeWidth="4" /></>}
          {groups.flatMap(([group, groupParts]) => groupParts.map((part, i) => {
            const index = slotNumber++;
            const y = activity.layout === "parallel" ? group === "main" ? 24 : group === "a" ? 70 : 116 : 50;
            const x = 54 + (i / Math.max(1, groupParts.length - 1)) * 190;
            const symbol = part === "battery" ? "±" : part === "bulb" ? "○" : part === "switch" ? "↗" : part === "buzzer" ? ")))" : part === "gap" ? "⋯" : "—";
            return <React.Fragment key={`${group}-${i}`}><Circle cx={x} cy={y} r="13" fill={part === "bulb" && values?.lit ? theme.panelStrong : theme.card} stroke={tutor.color} strokeWidth="2" /><SvgText x={x} y={y + 4} textAnchor="middle" fill={theme.ink} fontSize="11">{symbol}</SvgText><SvgText x={x} y={y - 18} textAnchor="middle" fill={theme.ink} fontSize="9">{index + 1}</SvgText></React.Fragment>;
          }))}
        </Svg>
        {groups.flatMap(([group, groupParts]) => groupParts.map((part, i) => {
          const index = slotNumber - groups.reduce((sum, [, entries]) => sum + entries.length, 0) + i;
          const label = `${group === "main" ? "" : translate(group === "a" ? "common.branchA" : "common.branchB") + " "}${translate("common.slot", { number: index + 1 })}`;
          return choices(label, activity.palette, activity.palette.indexOf(part), (n) => set("parts", Array.isArray(parts)
            ? parts.map((value: string, j: number) => j === index ? activity.palette[n] : value)
            : { ...parts, [group]: parts[group].map((value: string, j: number) => j === i ? activity.palette[n] : value) }), `slot-${group}-${i}`);
        }))}
        {button(translate(config.switchesClosed ? "common.closedSwitch" : "common.openSwitch"), () => set("switchesClosed", !config.switchesClosed), "switch", config.switchesClosed)}</>;
      }
      case "linkdiagram": {
        const links = config.links ?? [];
        const xFor = (index: number) => 35 + index * (220 / Math.max(1, activity.nodes.length - 1));
        return <>
          <Svg width="100%" height={140} accessibilityLabel={translate("common.linkDiagram")}>
            {links.map((link, index) => {
              const from = activity.nodes.findIndex((node) => node.id === link.from);
              const to = activity.nodes.findIndex((node) => node.id === link.to);
              return <Line key={`line-${index}`} x1={xFor(from)} y1="60" x2={xFor(to)} y2="60" stroke={tutor.color} strokeWidth="3" />;
            })}
            {activity.nodes.map((node, index) => <React.Fragment key={node.id}>
              <Circle cx={xFor(index)} cy="60" r="20" fill={theme.panelStrong} stroke={tutor.color} strokeWidth="2" />
              <SvgText x={xFor(index)} y="110" textAnchor="middle" fill={theme.ink} fontSize="11">{node.label}</SvgText>
            </React.Fragment>)}
          </Svg>
          {activity.nodes.map((node) => button(node.label, () => {
            if (!selectedSource) {
              setSelectedSource(node.id);
              return;
            }
            if (selectedSource !== node.id) set("links", [...links, { from: selectedSource, to: node.id }]);
            setSelectedSource(null);
          }, `node-${node.id}`, selectedSource === node.id))}
          {links.map((link, index) => button(`${link.from} → ${link.to} ×`, () => set("links", links.filter((_, linkIndex) => linkIndex !== index)), `link-${index}`))}
        </>;
      }
      case "labeldiagram":
      case "observe": return <><Svg width="100%" height={kind === "observe" ? 170 : 130} accessibilityLabel={translate(kind === "observe" ? "common.magnifiedDiagram" : "common.numberedDiagram", kind === "observe" ? { zoom: format(config.zoom ?? 1) } : undefined)}>{activity.parts.map((part, i) => <React.Fragment key={part.id}><Circle cx={35 + (i % 4) * 68} cy={35 + Math.floor(i / 4) * 55} r={kind === "observe" ? 15 + Number(config.zoom ?? 1) : 15} fill={theme.panelStrong} stroke={tutor.color} strokeWidth="2" /><SvgText x={35 + (i % 4) * 68} y={40 + Math.floor(i / 4) * 55} textAnchor="middle" fill={theme.ink} fontSize="12">{i + 1}</SvgText></React.Fragment>)}</Svg>{activity.parts.map((part, i) => choices(`${translate("common.part", { number: i + 1 })}: ${part.hint ?? part.id}`, activity.labels, config.labels?.[part.id] ?? 0, (n) => set("labels", { ...config.labels, [part.id]: n }), `label-${part.id}`))}{kind === "observe" ? choices(translate("common.fields.zoom"), activity.zoomLevels.map((n) => `${format(n)}×`), activity.zoomLevels.indexOf(config.zoom ?? 1), (n) => set("zoom", activity.zoomLevels[n]), "zoom") : null}</>;
      case "fairtest": {
        const changedCount = activity.variables.filter((variable) => (config.trialChoice?.[variable.id] ?? variable.control) !== variable.control).length;
        return <>{activity.variables.map((variable) => choices(variable.label, variable.options, config.trialChoice?.[variable.id] ?? variable.control, (n) => set("trialChoice", { ...config.trialChoice, [variable.id]: n }), `var-${variable.id}`, register === "g68" ? variable.id !== activity.testVariable : register === "prek2" ? variable.id !== activity.testVariable : false))}
          {register === "g68" ? text(translate("kinds.fairtest.keptSame")) : null}
          {register === "g35" && changedCount > 1 ? text(translate("kinds.fairtest.warning")) : null}
          {button(translate("common.runTrial"), () => { const trial = Object.fromEntries(activity.variables.map((v) => [v.id, config.trialChoice?.[v.id] ?? v.control])); set("trials", [...(config.trials ?? []), trial]); }, "run-trial")}
          {activity.claims ? choices(translate("common.claim"), activity.claims, config.claim ?? 0, (n) => set("claim", n), "claim") : null}
          {(config.trials ?? []).map((trial, i) => text(`${translate("common.trial", { number: i + 1 })}: ${activity.variables.map((v) => `${v.label} ${v.options[trial[v.id]]}`).join(", ")}`))}
        </>;
      }
      case "design": return <><View style={{ flexDirection: rtl ? "row-reverse" : "row", flexWrap: "wrap", gap: size.gap }}>{(["define", "sketch", "build", "test", "log", "improve"] as const).map((step, i) => button(translate(`common.designSteps.${step}`), () => setStatus(step), `design-step-${i}`, status === step, false))}</View>{activity.criteria.map((criterion) => text(`${translate("common.criteria")}: ${criterion.label}`))}{activity.constraints.map((constraint) => text(`${translate("common.constraints")}: ${constraint.label}`))}{activity.choices.map((choice, i) => choices(choice.label, choice.options.map((option) => option.label), config.tests?.at(-1)?.[i] ?? 0, (n) => set("choiceValues", activity.choices.map((_, j) => j === i ? n : config.choiceValues?.[j] ?? 0)), `choice-${choice.id}`))}{button(translate("common.test"), () => set("tests", [...(config.tests ?? []), config.choiceValues ?? activity.choices.map(() => 0)]), "run-test")}{(config.tests ?? []).map((_, i) => text(`${translate("common.trial", { number: i + 1 })}: ${activity.choices.map((choice, j) => choice.options[config.tests?.[i]?.[j] ?? 0]?.label).join(", ")}`))}</>;
      case "lever": return <><Svg width="100%" height={110} accessibilityLabel={translate("common.leverModel")}><Line x1="20" y1="50" x2="280" y2="50" stroke={tutor.color} strokeWidth="5" /><Path d="M130 85l20-35 20 35z" fill={theme.panelStrong} stroke={theme.border} />{activity.loads.map((load, i) => <Rect key={i} x={25 + load.pos * 28} y="25" width="18" height="24" fill={theme.panelStrong} />)}</Svg>{stepper(translate("common.effortPosition"), config.pos ?? 0, (n) => set("pos", n), 0, activity.positions - 1, 1, "lever-pos")}{stepper(translate("common.effortWeight"), config.weight ?? 0, (n) => set("weight", n), 0, activity.effortMax, 1, "lever-weight")}</>;
      case "orbit": return <><Svg width="100%" height={150} accessibilityLabel={translate("common.orbitModel")}><Circle cx="150" cy="75" r="46" fill="none" stroke={theme.border} /><Circle cx="150" cy="75" r="16" fill={theme.panelStrong} /><Circle cx={150 + Math.cos(Number(config.position ?? 0) * Math.PI / 4) * 46} cy={75 + Math.sin(Number(config.position ?? 0) * Math.PI / 4) * 46} r="10" fill={tutor.color} /></Svg>{stepper(translate("common.fields.position"), config.position ?? 0, (n) => set("position", n), 0, 7, 1, "orbit-pos")}{activity.mode === "eclipse" ? button(translate(config.aligned ? "common.aligned" : "common.notAligned"), () => set("aligned", !config.aligned), "aligned", config.aligned) : null}</>;
      case "punnett": {
        const cells = config.cells ?? Array.from({ length: 4 }, () => "");
        const options = [...new Set([activity.parentA[0] + activity.parentB[0], activity.parentA[0] + activity.parentB[1], activity.parentA[1] + activity.parentB[0], activity.parentA[1] + activity.parentB[1]])];
        return <>{Array.from({ length: 4 }, (_, i) => choices(translate("common.cell", { number: i + 1 }), options, options.indexOf(cells[i]), (n) => set("cells", cells.map((value, index) => index === i ? options[n] : value)), `cell-${i}`))}</>;
      }
      default: return null;
    }
  })();

  return (
    <View style={{ width: "100%", direction: rtl ? "rtl" : "ltr", gap: size.gap, padding: size.pad, borderWidth: 1, borderColor: theme.border, borderRadius: NATIVE_TOKENS.radius.lg, backgroundColor: theme.card }}>
      <Text style={{ color: theme.ink, fontSize: size.typePrompt, fontWeight: "700" }}>{translate(`kinds.${kind}.title`)}</Text>
      <Text style={{ color: theme.ink, fontSize: size.typeBody }}>{translate(`kinds.${kind}.prompt`)}</Text>
      <Text style={{ color: theme.ink, fontSize: size.typeBody }}>{scene.prompt}</Text>
      <Text style={{ color: theme.ink, fontSize: size.typeBody }}>{translate("common.modelNote")}</Text>
      {visual}
      {kind === "design" && activity.weights && text(`${translate("common.weightedScore")}: ${format(values?.score)}`)}
      {kind === "design" && register === "g912" && activity.choices.length > 1
        ? text(translate("common.tradeoffNote", { first: activity.choices[0].label, second: activity.choices[1].label }))
        : null}
      {(kind === "fairtest" || kind === "design") && dataRows.length > 0
        ? <DataTableChartNative register={register as AgeBand} rows={dataRows} />
        : null}
      <Text accessibilityLiveRegion="polite" style={{ color: theme.ink, fontSize: size.typeBody }} testID="p4-summary">{summary}</Text>
      {status ? <BandStatusNative>{status}</BandStatusNative> : <BandStatusNative>{ladderStatus}</BandStatusNative>}
      {particleActivity ? (
        <View style={{ gap: size.gap }}>
          <View style={{ flexDirection: rtl ? "row-reverse" : "row", flexWrap: "wrap", gap: size.gap }}>
            {reducedMotion
              ? button(kit("step"), () => set("temp", Math.min(particleActivity.max, (config.temp ?? particleActivity.start) + particleActivity.step)), "workbench-sim-step")
              : <>
                  {button(kit("play"), () => setSimPlaying(true), "workbench-sim-play", false, simPlaying)}
                  {button(kit("pause"), () => setSimPlaying(false), "workbench-sim-pause", false, !simPlaying)}
                  {button(kit("step"), () => set("temp", Math.min(particleActivity.max, (config.temp ?? particleActivity.start) + particleActivity.step)), "workbench-sim-step")}
                  {button(kit("reset"), () => { setSimPlaying(false); reset(); }, "workbench-sim-reset")}
                </>}
          </View>
          <Text accessibilityLiveRegion="polite" style={{ color: theme.ink, fontSize: size.typeBody }}>
            {reducedMotion ? kit("reducedMotion") : `${translate("common.fields.temp")}: ${format(config.temp)} °C`}
          </Text>
        </View>
      ) : null}
      <View style={{ flexDirection: rtl ? "row-reverse" : "row", flexWrap: "wrap", gap: size.gap }}>
        {button(translate("common.check"), submit, "band-check", false, locked, translate("common.check"), true)}
        {kind !== "particles" ? button(kit("reset"), reset, "band-reset") : null}
      </View>
    </View>
  );
}
