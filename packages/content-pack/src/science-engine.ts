import { z } from "zod";
import { sceneBandActivitySchema, type SceneBandActivity } from "./scene-spec.js";

export const P4_ACTIVITY_KINDS = [
  "fairtest",
  "particles",
  "atoms",
  "forces",
  "wave",
  "circuit",
  "linkdiagram",
  "labeldiagram",
  "design",
  "lever",
  "orbit",
  "punnett",
  "observe",
] as const;

export type P4ActivityKind = (typeof P4_ACTIVITY_KINDS)[number];
export type FairtestActivity = Extract<SceneBandActivity, { kind: "fairtest" }>;
export type ParticlesActivity = Extract<SceneBandActivity, { kind: "particles" }>;
export type AtomsActivity = Extract<SceneBandActivity, { kind: "atoms" }>;
export type ForcesActivity = Extract<SceneBandActivity, { kind: "forces" }>;
export type WaveActivity = Extract<SceneBandActivity, { kind: "wave" }>;
export type CircuitActivity = Extract<SceneBandActivity, { kind: "circuit" }>;
export type LinkdiagramActivity = Extract<SceneBandActivity, { kind: "linkdiagram" }>;
export type LabeldiagramActivity = Extract<SceneBandActivity, { kind: "labeldiagram" }>;
export type DesignActivity = Extract<SceneBandActivity, { kind: "design" }>;
export type LeverActivity = Extract<SceneBandActivity, { kind: "lever" }>;
export type OrbitActivity = Extract<SceneBandActivity, { kind: "orbit" }>;
export type PunnettActivity = Extract<SceneBandActivity, { kind: "punnett" }>;
export type ObserveActivity = Extract<SceneBandActivity, { kind: "observe" }>;

const nonNegativeInt = z.number().int().min(0);
const positiveInt = z.number().int().min(1);
const partSchema = z.enum(["battery", "bulb", "switch", "wire", "gap", "buzzer"]);
const trialSchema = z.record(z.string(), nonNegativeInt);

export const p4ConfigSchemas = {
  fairtest: z.object({ trials: z.array(trialSchema), claim: nonNegativeInt }).strict(),
  particles: z.object({ temp: z.number().finite() }).strict(),
  atoms: z.object({ coefs: z.array(positiveInt) }).strict(),
  forces: z.object({ left: nonNegativeInt, right: nonNegativeInt }).strict(),
  wave: z.object({ amplitude: positiveInt, wavelength: positiveInt }).strict(),
  circuit: z.union([
    z.object({ parts: z.array(partSchema), switchesClosed: z.boolean() }).strict(),
    z.object({
      parts: z.object({
        main: z.array(partSchema),
        a: z.array(partSchema),
        b: z.array(partSchema),
      }).strict(),
      switchesClosed: z.boolean(),
    }).strict(),
  ]),
  linkdiagram: z.object({
    links: z.array(z.object({ from: z.string().min(1), to: z.string().min(1) }).strict()),
  }).strict(),
  labeldiagram: z.object({ labels: z.record(z.string(), nonNegativeInt) }).strict(),
  design: z.object({ tests: z.array(z.array(nonNegativeInt)) }).strict(),
  lever: z.object({ pos: nonNegativeInt, weight: nonNegativeInt }).strict(),
  orbit: z.object({ position: nonNegativeInt, aligned: z.boolean().optional() }).strict(),
  punnett: z.object({ cells: z.array(z.string().length(2)).length(4) }).strict(),
  observe: z.object({
    labels: z.record(z.string(), nonNegativeInt),
    zoom: positiveInt,
  }).strict(),
} as const;

export type FairtestConfig = z.infer<(typeof p4ConfigSchemas)["fairtest"]>;
export type ParticlesConfig = z.infer<(typeof p4ConfigSchemas)["particles"]>;
export type AtomsConfig = z.infer<(typeof p4ConfigSchemas)["atoms"]>;
export type ForcesConfig = z.infer<(typeof p4ConfigSchemas)["forces"]>;
export type WaveConfig = z.infer<(typeof p4ConfigSchemas)["wave"]>;
export type CircuitConfig = z.infer<(typeof p4ConfigSchemas)["circuit"]>;
export type LinkdiagramConfig = z.infer<(typeof p4ConfigSchemas)["linkdiagram"]>;
export type LabeldiagramConfig = z.infer<(typeof p4ConfigSchemas)["labeldiagram"]>;
export type DesignConfig = z.infer<(typeof p4ConfigSchemas)["design"]>;
export type LeverConfig = z.infer<(typeof p4ConfigSchemas)["lever"]>;
export type OrbitConfig = z.infer<(typeof p4ConfigSchemas)["orbit"]>;
export type PunnettConfig = z.infer<(typeof p4ConfigSchemas)["punnett"]>;
export type ObserveConfig = z.infer<(typeof p4ConfigSchemas)["observe"]>;

export interface P4BandConfig {
  trials?: Array<Record<string, number>>;
  claim?: number;
  trialChoice?: Record<string, number>;
  temp?: number;
  coefs?: number[];
  left?: number;
  right?: number;
  amplitude?: number;
  wavelength?: number;
  parts?: Array<"battery" | "bulb" | "switch" | "wire" | "gap" | "buzzer"> | {
    main: Array<"battery" | "bulb" | "switch" | "wire" | "gap" | "buzzer">;
    a: Array<"battery" | "bulb" | "switch" | "wire" | "gap" | "buzzer">;
    b: Array<"battery" | "bulb" | "switch" | "wire" | "gap" | "buzzer">;
  };
  switchesClosed?: boolean;
  links?: Array<{ from: string; to: string }>;
  labels?: Record<string, number>;
  tests?: number[][];
  choiceValues?: number[];
  pos?: number;
  weight?: number;
  position?: number;
  aligned?: boolean;
  cells?: string[];
  zoom?: number;
}

export interface FairtestState {
  fair: number;
  claim: number;
  observations: Array<number | null>;
}

function validIndex(index: number, length: number): boolean {
  return Number.isInteger(index) && index >= 0 && index < length;
}

function hasAllVariableValues(activity: FairtestActivity, trial: Record<string, number>): boolean {
  return activity.variables.every(
    ({ id, options }) => validIndex(trial[id], options.length),
  ) && Object.keys(trial).every((id) => activity.variables.some((variable) => variable.id === id));
}

function fairtestOutcomes(activity: FairtestActivity, trial: Record<string, number>): number | null {
  const outcome = activity.outcomes.find(({ when }) =>
    activity.variables.every(({ id }) => when[id] === trial[id]),
  );
  return outcome?.value ?? null;
}

export function fairTestCheck(activity: FairtestActivity, config: unknown): FairtestState | null {
  const parsed = p4ConfigSchemas.fairtest.safeParse(config);
  if (!parsed.success) return null;
  const { trials, claim } = parsed.data;
  if (trials.length > (activity.maxTrials ?? 4) || !validIndex(claim, activity.claims.length)) return null;
  const variableIds = new Set(activity.variables.map(({ id }) => id));
  if (
    variableIds.size !== activity.variables.length ||
    activity.variables.some(({ id, options, control }) =>
      !id || !validIndex(control, options.length),
    ) ||
    activity.outcomes.some(({ when }) =>
      Object.keys(when).some((id) => !variableIds.has(id)) ||
      activity.variables.some(({ id, options }) => !validIndex(when[id], options.length)),
    )
  ) return null;
  if (trials.some((trial) => !hasAllVariableValues(activity, trial))) return null;

  const testVariable = activity.variables.find(({ id }) => id === activity.testVariable);
  if (!testVariable) return null;
  const values = new Set(trials.map((trial) => trial[activity.testVariable]));
  const controlsHeld = activity.variables
    .filter(({ id }) => id !== activity.testVariable)
    .every(({ id }) => trials.length < 2 || trials.every((trial) => trial[id] === trials[0][id]));
  return {
    fair: Number(trials.length >= 2 && values.size >= 2 && controlsHeld),
    claim,
    observations: trials.map((trial) => fairtestOutcomes(activity, trial)),
  };
}

export function particleState(activity: ParticlesActivity, config: unknown): Record<string, number> | null {
  const parsed = p4ConfigSchemas.particles.safeParse(config);
  if (!parsed.success) return null;
  const { temp } = parsed.data;
  if (temp < activity.min || temp > activity.max) return null;
  const steps = (temp - activity.start) / activity.step;
  if (Math.abs(steps - Math.round(steps)) > 1e-8) return null;
  return { temp, state: temp < activity.meltAt ? 0 : temp < activity.boilAt ? 1 : 2 };
}

export function atomBalance(activity: AtomsActivity, config: unknown): Record<string, number> | null {
  const parsed = p4ConfigSchemas.atoms.safeParse(config);
  if (!parsed.success) return null;
  const { coefs } = parsed.data;
  const molecules = [...activity.reactants, ...activity.products];
  if (coefs.length !== molecules.length || coefs.some((coef) => coef > activity.maxCoef)) return null;
  const counts = (side: typeof activity.reactants, multipliers: number[]) =>
    side.reduce<Record<string, number>>((total, molecule, index) => {
      for (const [element, count] of Object.entries(molecule.atoms)) {
        total[element] = (total[element] ?? 0) + count * multipliers[index];
      }
      return total;
    }, {});
  const left = counts(activity.reactants, coefs.slice(0, activity.reactants.length));
  const right = counts(activity.products, coefs.slice(activity.reactants.length));
  const elements = new Set([...Object.keys(left), ...Object.keys(right)]);
  const balanced = [...elements].every((element) => left[element] === right[element]);
  const totalAtomsLeft = Object.values(left).reduce((sum, count) => sum + count, 0);
  return { balanced: Number(balanced), totalAtomsLeft };
}

export function netForce(activity: ForcesActivity, config: unknown): Record<string, number> | null {
  const parsed = p4ConfigSchemas.forces.safeParse(config);
  if (!parsed.success) return null;
  const { left, right } = parsed.data;
  if (left > activity.maxForce || right > activity.maxForce) return null;
  if (left % activity.step !== 0 || right % activity.step !== 0) return null;
  const net = right - left;
  return {
    net,
    dir: Math.sign(net),
    balanced: Number(net === 0),
    accel: Math.round((net / activity.mass) * 100) / 100,
  };
}

export function waveValues(activity: WaveActivity, config: unknown): Record<string, number> | null {
  const parsed = p4ConfigSchemas.wave.safeParse(config);
  if (!parsed.success) return null;
  const { amplitude, wavelength } = parsed.data;
  if (amplitude > activity.maxAmplitude || wavelength > activity.maxWavelength) return null;
  return { amplitude, wavelength };
}

type CircuitParts = { main: string[]; a: string[]; b: string[] };

function validCircuitParts(activity: CircuitActivity, config: CircuitConfig): CircuitParts | null {
  const configParts = config.parts;
  if (activity.layout === "series") {
    if (Array.isArray(configParts)) {
      if (configParts.length !== activity.slots) return null;
      return { main: configParts, a: [], b: [] };
    }
    return null;
  }
  if (Array.isArray(configParts)) return null;
  const parallel = configParts as { main: string[]; a: string[]; b: string[] };
  if (
    parallel.main.length !== activity.slots ||
    parallel.a.length !== activity.slots ||
    parallel.b.length !== activity.slots
  ) return null;
  return parallel;
}

function circuitAllowed(activity: CircuitActivity, parts: CircuitParts): boolean {
  const locations = activity.layout === "series"
    ? parts.main.map((part, index) => [`${index}`, part] as const)
    : (["main", "a", "b"] as const).flatMap((branch) =>
      parts[branch].map((part, index) => [`${branch}.${index}`, part] as const),
    );
  return locations.every(([location, part]) => {
    const fixed = activity.fixed?.[location];
    return fixed ? fixed === part : activity.palette.some((candidate) => candidate === part);
  });
}

export function circuitState(activity: CircuitActivity, config: unknown): Record<string, number> | null {
  const parsed = p4ConfigSchemas.circuit.safeParse(config);
  if (!parsed.success) return null;
  const parts = validCircuitParts(activity, parsed.data);
  if (!parts || !circuitAllowed(activity, parts)) return null;

  if (activity.layout === "series") {
    const series = parts.main;
    const hasBattery = series.includes("battery");
    const hasGap = series.includes("gap");
    const hasSwitch = series.includes("switch");
    const closed = hasBattery && !hasGap && (!hasSwitch || parsed.data.switchesClosed);
    return {
      closed: Number(closed),
      lit: closed ? series.filter((part) => part === "bulb").length : 0,
      sound: Number(closed && series.includes("buzzer")),
    };
  }

  const mainClosed = parts.main.includes("battery") && !parts.main.includes("gap") &&
    (!parts.main.includes("switch") || parsed.data.switchesClosed);
  const branchClosed = (branch: string[]) =>
    mainClosed && !branch.includes("gap") && (!branch.includes("switch") || parsed.data.switchesClosed);
  const lit = [parts.a, parts.b].reduce(
    (total, branch) => total + (branchClosed(branch) ? branch.filter((part) => part === "bulb").length : 0),
    0,
  );
  const sound = [parts.a, parts.b].some(
    (branch) => branchClosed(branch) && branch.includes("buzzer"),
  );
  return { closed: Number(mainClosed && (branchClosed(parts.a) || branchClosed(parts.b))), lit, sound: Number(sound) };
}

function linkKey(activity: LinkdiagramActivity, from: string, to: string): string {
  if (activity.directed || from <= to) return `${from}>${to}`;
  return `${to}>${from}`;
}

export function linkDiagramValues(activity: LinkdiagramActivity, config: unknown): Record<string, number> | null {
  const parsed = p4ConfigSchemas.linkdiagram.safeParse(config);
  if (!parsed.success || parsed.data.links.length > activity.maxLinks) return null;
  const nodeIds = new Set(activity.nodes.map(({ id }) => id));
  const keys = parsed.data.links.map(({ from, to }) => {
    if (!nodeIds.has(from) || !nodeIds.has(to) || from === to) return null;
    return linkKey(activity, from, to);
  });
  if (keys.some((key) => key === null) || new Set(keys).size !== keys.length) return null;
  return Object.fromEntries([
    ...keys.map((key) => [key!, 1] as const),
    ["count", keys.length] as const,
  ]);
}

export function labelDiagramValues(
  activity: LabeldiagramActivity | ObserveActivity,
  labels: Record<string, number>,
): Record<string, number> | null {
  const parts = activity.parts;
  const vocab = activity.labels;
  const ids = new Set(parts.map(({ id }) => id));
  if (Object.keys(labels).some((id) => !ids.has(id))) return null;
  if (Object.values(labels).some((index) => !validIndex(index, vocab.length))) return null;
  return { ...labels };
}

function metricTotal(activity: DesignActivity, selection: number[]): Record<string, number> | null {
  if (selection.length !== activity.choices.length) return null;
  const total: Record<string, number> = {};
  for (const [choiceIndex, optionIndex] of selection.entries()) {
    const option = activity.choices[choiceIndex]?.options[optionIndex];
    if (!option) return null;
    for (const [metric, value] of Object.entries(option.metrics)) {
      total[metric] = (total[metric] ?? 0) + value;
    }
  }
  return total;
}

function meetsDesign(activity: DesignActivity, total: Record<string, number>): boolean {
  return activity.criteria.every(({ metric, min, max }) =>
    total[metric] !== undefined &&
    (min === undefined || total[metric]! >= min) &&
    (max === undefined || total[metric]! <= max),
  ) && activity.constraints.every(({ metric, max }) =>
    total[metric] !== undefined && total[metric]! <= max,
  );
}

function weightedScore(activity: DesignActivity, total: Record<string, number>): number {
  return Object.entries(total).reduce(
    (sum, [metric, value]) => sum + value * (activity.weights?.[metric] ?? 1),
    0,
  );
}

function feasibleScores(activity: DesignActivity): number[] {
  const results: number[] = [];
  const visit = (index: number, selection: number[]) => {
    if (index === activity.choices.length) {
      const total = metricTotal(activity, selection);
      if (total && meetsDesign(activity, total)) results.push(weightedScore(activity, total));
      return;
    }
    activity.choices[index]!.options.forEach((_, optionIndex) => visit(index + 1, [...selection, optionIndex]));
  };
  visit(0, []);
  return results;
}

export function designEvaluate(activity: DesignActivity, config: unknown): Record<string, number> | null {
  const parsed = p4ConfigSchemas.design.safeParse(config);
  if (!parsed.success) return null;
  const { tests } = parsed.data;
  if (tests.length < 1 || tests.length > activity.maxTests) return null;
  const totals = tests.map((test) => metricTotal(activity, test));
  if (totals.some((total) => total === null)) return null;
  const validTotals = totals as Record<string, number>[];
  const first = validTotals[0]!;
  const last = validTotals[validTotals.length - 1]!;
  const lastMeets = meetsDesign(activity, last);
  const firstMeets = meetsDesign(activity, first);
  const scores = feasibleScores(activity);
  const lastScore = weightedScore(activity, last);
  const firstScore = weightedScore(activity, first);
  return {
    tests: tests.length,
    meets: Number(lastMeets),
    improved: Number(lastScore > firstScore || (!firstMeets && lastMeets)),
    best: Number(scores.length > 0 && lastMeets && scores.every((score) => lastScore >= score)),
  };
}

export function leverTorque(activity: LeverActivity, config: unknown): Record<string, number> | null {
  const parsed = p4ConfigSchemas.lever.safeParse(config);
  if (!parsed.success) return null;
  const { pos, weight } = parsed.data;
  if (pos >= activity.positions || weight > activity.effortMax) return null;
  const center = Math.floor(activity.positions / 2);
  const torque = activity.loads.reduce(
    (sum, load) => sum + load.weight * (center - load.pos),
    0,
  ) + weight * (center - pos);
  return { torque, balanced: Number(torque === 0) };
}

export function moonPhase(activity: OrbitActivity, config: unknown): Record<string, number> | null {
  const parsed = p4ConfigSchemas.orbit.safeParse(config);
  if (!parsed.success) return null;
  const { position, aligned } = parsed.data;
  const maxPosition = activity.mode === "seasons" ? 3 : 7;
  if (position > maxPosition) return null;
  if (activity.mode === "phases") return { phase: position };
  if (activity.mode === "seasons") return { season: position };
  const eclipse = aligned ? (position === 0 ? 1 : position === 4 ? 2 : 0) : 0;
  return { eclipse };
}

function normalizeGenotype(genotype: string, dominant: string): string {
  return [...genotype].sort((left, right) => {
    if (left === dominant && right !== dominant) return -1;
    if (right === dominant && left !== dominant) return 1;
    return left.localeCompare(right);
  }).join("");
}

export function punnettCells(activity: PunnettActivity, config: unknown): Record<string, number> | null {
  const parsed = p4ConfigSchemas.punnett.safeParse(config);
  if (!parsed.success) return null;
  const expected = [
    activity.parentA[0] + activity.parentB[0],
    activity.parentA[0] + activity.parentB[1],
    activity.parentA[1] + activity.parentB[0],
    activity.parentA[1] + activity.parentB[1],
  ].map((cell) => normalizeGenotype(cell, activity.dominant));
  const submitted = parsed.data.cells.map((cell) => normalizeGenotype(cell, activity.dominant));
  return {
    filled: Number(submitted.every((cell, index) => cell === expected[index])),
    dominantCount: expected.filter((cell) => cell.includes(activity.dominant)).length,
  };
}

export function observeValues(activity: ObserveActivity, config: unknown): Record<string, number> | null {
  const parsed = p4ConfigSchemas.observe.safeParse(config);
  if (!parsed.success) return null;
  if (!activity.zoomLevels.includes(parsed.data.zoom)) return null;
  const labeled = labelDiagramValues(activity, parsed.data.labels);
  return labeled;
}

export function deriveBandValues(
  activity: SceneBandActivity,
  config: unknown,
): Record<string, number> | null {
  const validatedActivity = sceneBandActivitySchema.safeParse(activity);
  if (!validatedActivity.success) return null;
  const parsedActivity = validatedActivity.data;
  switch (parsedActivity.kind) {
    case "fairtest": {
      const state = fairTestCheck(parsedActivity, config);
      return state ? { fair: state.fair, claim: state.claim } : null;
    }
    case "particles":
      return particleState(parsedActivity, config);
    case "atoms":
      return atomBalance(parsedActivity, config);
    case "forces":
      return netForce(parsedActivity, config);
    case "wave":
      return waveValues(parsedActivity, config);
    case "circuit":
      return circuitState(parsedActivity, config);
    case "linkdiagram":
      return linkDiagramValues(parsedActivity, config);
    case "labeldiagram": {
      const parsed = p4ConfigSchemas.labeldiagram.safeParse(config);
      return parsed.success ? labelDiagramValues(parsedActivity, parsed.data.labels) : null;
    }
    case "design":
      return designEvaluate(parsedActivity, config);
    case "lever":
      return leverTorque(parsedActivity, config);
    case "orbit":
      return moonPhase(parsedActivity, config);
    case "punnett":
      return punnettCells(parsedActivity, config);
    case "observe":
      return observeValues(parsedActivity, config);
    default:
      return null;
  }
}

export function isP4ActivityKind(kind: string): kind is P4ActivityKind {
  return (P4_ACTIVITY_KINDS as readonly string[]).includes(kind);
}

export function initialBandConfig(activity: SceneBandActivity): P4BandConfig {
  switch (activity.kind) {
    case "fairtest":
      return { trials: [], claim: 0 };
    case "particles":
      return { temp: activity.start };
    case "atoms":
      return { coefs: Array(activity.reactants.length + activity.products.length).fill(1) };
    case "forces":
      return { left: 1, right: 0 };
    case "wave":
      return { amplitude: 1, wavelength: 1 };
    case "circuit": {
      type CircuitPart = "battery" | "bulb" | "switch" | "wire" | "gap" | "buzzer";
      const emptyParts = (): CircuitPart[] => Array.from({ length: activity.slots }, () => "gap");
      const parts: P4BandConfig["parts"] = activity.layout === "series"
        ? Array.from({ length: activity.slots }, (_, index) => activity.fixed?.[String(index)] ?? "gap")
        : {
            main: emptyParts(),
            a: emptyParts(),
            b: emptyParts(),
          };
      return { parts, switchesClosed: false };
    }
    case "linkdiagram":
      return { links: [] };
    case "labeldiagram":
      return { labels: Object.fromEntries(activity.parts.map(({ id }) => [id, 0])) };
    case "design":
      return { tests: [activity.choices.map((choice) => Math.max(0, choice.options.length - 1))] };
    case "lever":
      return { pos: 0, weight: 0 };
    case "orbit":
      return { position: activity.mode === "eclipse" ? 1 : 0, aligned: false };
    case "punnett":
      return { cells: ["AA", "AA", "AA", "AA"] };
    case "observe":
      return { labels: Object.fromEntries(activity.parts.map(({ id }) => [id, 0])), zoom: activity.zoomLevels[0] };
    default:
      return {};
  }
}
