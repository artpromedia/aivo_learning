export type ScienceScalar = number | string;
export type ModelInputs = Readonly<Record<string, number>>;
export type ModelOutputs = Readonly<Record<string, ScienceScalar>>;

export interface ScienceModelInput {
  key: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  initial: number;
  locked?: boolean;
}

export interface ScienceModelOutput {
  key: string;
  unit: string;
}

export interface ScienceModelState {
  step: number;
  inputs: ModelInputs;
  outputs: ModelOutputs;
}

export interface ScienceModel {
  id: string;
  inputs: readonly ScienceModelInput[];
  outputs: readonly ScienceModelOutput[];
  evaluate(inputs?: ModelInputs): ModelOutputs;
  step(state: ScienceModelState, inputs?: ModelInputs): ScienceModelState;
  describe(state: ScienceModelState, lexicon?: Readonly<Record<string, string>>): string;
}

interface ModelDefinition {
  inputs: readonly ScienceModelInput[];
  outputs: readonly ScienceModelOutput[];
  calculate: (inputs: ModelInputs, tick: number) => ModelOutputs;
}

const input = (key: string, unit: string, min: number, max: number, step: number, initial: number, locked = false): ScienceModelInput => ({
  key, unit, min, max, step, initial, ...(locked ? { locked: true } : {}),
});
const output = (key: string, unit: string): ScienceModelOutput => ({ key, unit });
const num = (inputs: ModelInputs, key: string, fallback: number): number => {
  const value = inputs[key];
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
};
const round = (value: number, places = 4): number => Number(value.toFixed(places));
const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));
const G = 9.80665;
const R = 8.314462618;
const K_BOLTZMANN = 1.380649e-23;
const C_LIGHT = 299_792_458;
const SIGMA = 5.670374419e-8;

const DEFINITIONS: Readonly<Record<string, ModelDefinition>> = {
  "ideal-gas": {
    inputs: [
      input("volume", "L", 1, 20, 1, 10),
      input("amount", "mol", 0.1, 5, 0.1, 1),
      input("temperature", "K", 200, 500, 10, 300),
      input("lawMode", "mode", 0, 3, 1, 0),
      input("initialPressure", "kPa", 1, 1000, 1, 100),
      input("initialVolume", "L", 1, 20, 1, 10),
      input("initialTemperature", "K", 200, 500, 10, 300),
    ],
    outputs: [output("pressure", "kPa"), output("volume", "L"), output("temperature", "K")],
    calculate: (v) => {
      const volume = num(v, "volume", 10);
      const temperature = num(v, "temperature", 300);
      const initialPressure = num(v, "initialPressure", 100);
      const initialVolume = num(v, "initialVolume", 10);
      const initialTemperature = num(v, "initialTemperature", 300);
      const lawMode = num(v, "lawMode", 0);
      const pressure = lawMode === 1
        ? initialPressure * initialVolume / volume
        : lawMode === 2
          ? initialPressure
          : lawMode === 3
            ? initialPressure * temperature / initialTemperature
            : num(v, "amount", 1) * R * temperature / (volume / 1000) / 1000;
      const gasVolume = lawMode === 2
        ? initialVolume * temperature / initialTemperature
        : lawMode === 3
          ? initialVolume
          : volume;
      const gasTemperature = lawMode === 1 ? initialTemperature : temperature;
      return { pressure: round(pressure), volume: round(gasVolume), temperature: round(gasTemperature) };
    },
  },
  "reaction-rate": {
    inputs: [input("temperature", "K", 250, 400, 10, 300), input("concentration", "mol/L", 0.1, 2, 0.1, 1), input("catalyst", "factor", 0, 1, 1, 0)],
    outputs: [output("relativeRate", "relative")],
    calculate: (v) => {
      const tempFactor = Math.exp((num(v, "temperature", 300) - 300) / 100);
      return { relativeRate: round(num(v, "concentration", 1) * tempFactor * (num(v, "catalyst", 0) >= 0.5 ? 2 : 1)) };
    },
  },
  "equilibrium-shift": {
    inputs: [input("reactantAdded", "relative", 0, 1, 1, 0), input("productAdded", "relative", 0, 1, 1, 0), input("heatAdded", "relative", 0, 1, 1, 0)],
    outputs: [output("direction", "direction")],
    calculate: (v) => {
      const score = num(v, "reactantAdded", 0) - num(v, "productAdded", 0) - num(v, "heatAdded", 0);
      return { direction: score > 0 ? "forward" : score < 0 ? "reverse" : "no shift" };
    },
  },
  titration: {
    inputs: [input("baseVolume", "mL", 0, 50, 1, 25), input("acidConcentration", "mol/L", 0.01, 1, 0.01, 0.1), input("baseConcentration", "mol/L", 0.01, 1, 0.01, 0.1)],
    outputs: [output("pH", "pH")],
    calculate: (v) => {
      const acidMol = num(v, "acidConcentration", 0.1) * 0.025;
      const baseMol = num(v, "baseConcentration", 0.1) * num(v, "baseVolume", 25) / 1000;
      const totalL = (25 + num(v, "baseVolume", 25)) / 1000;
      const excess = acidMol - baseMol;
      if (Math.abs(excess) < 1e-12) return { pH: 7 };
      if (excess > 0) return { pH: round(-Math.log10(excess / totalL)) };
      return { pH: round(14 + Math.log10(-excess / totalL)) };
    },
  },
  "solution-concentration": {
    inputs: [
      input("moles", "mol", 0.01, 2, 0.01, 0.5),
      input("volume", "L", 0.1, 5, 0.1, 1),
      input("dilutionMode", "mode", 0, 1, 1, 0),
      input("initialConcentration", "mol/L", 0.01, 5, 0.01, 0.5),
      input("initialVolume", "L", 0.1, 5, 0.1, 1),
      input("finalVolume", "L", 0.1, 10, 0.1, 1),
    ],
    outputs: [output("concentration", "mol/L")],
    calculate: (v) => ({
      concentration: round(num(v, "dilutionMode", 0) >= 0.5
        ? num(v, "initialConcentration", 0.5) * num(v, "initialVolume", 1) / num(v, "finalVolume", 1)
        : num(v, "moles", 0.5) / num(v, "volume", 1)),
    }),
  },
  "logistic-population": {
    inputs: [input("growthRate", "per generation", 0.01, 1, 0.01, 0.2), input("capacity", "individuals", 100, 10000, 100, 1000), input("initialPopulation", "individuals", 1, 500, 1, 100)],
    outputs: [output("population", "individuals")],
    calculate: (v, tick) => {
      const r = num(v, "growthRate", 0.2), capacity = num(v, "capacity", 1000);
      let population = num(v, "initialPopulation", 100);
      for (let generation = 0; generation < tick; generation += 1) population += r * population * (1 - population / capacity);
      return { population: round(population, 2) };
    },
  },
  selection: {
    inputs: [input("alleleFrequency", "frequency", 0.01, 0.99, 0.01, 0.5), input("homozygousFitness", "relative fitness", 0, 1, 0.01, 0.8), input("heterozygousFitness", "relative fitness", 0, 1, 0.01, 1)],
    outputs: [output("nextAlleleFrequency", "frequency")],
    calculate: (v, tick) => {
      let p = num(v, "alleleFrequency", 0.5);
      const wAA = num(v, "homozygousFitness", 0.8), wAa = num(v, "heterozygousFitness", 1);
      for (let generation = 0; generation < tick; generation += 1) {
        const q = 1 - p;
        const meanFitness = p * p * wAA + 2 * p * q * wAa + q * q;
        p = (p * p * wAA + p * q * wAa) / meanFitness;
      }
      return { nextAlleleFrequency: round(p, 5) };
    },
  },
  diffusion: {
    inputs: [
      input("insideConcentration", "mol/L", 0, 10, 0.1, 1),
      input("outsideConcentration", "mol/L", 0, 10, 0.1, 5),
      input("permeability", "fraction/step", 0.01, 1, 0.01, 0.25),
      input("transportMode", "mode", 0, 1, 1, 0),
    ],
    outputs: [output("insideAfterStep", "mol/L"), output("outsideAfterStep", "mol/L")],
    calculate: (v, tick) => {
      const inside = num(v, "insideConcentration", 1), outside = num(v, "outsideConcentration", 5);
      const fraction = 1 - Math.pow(1 - num(v, "permeability", 0.25), tick + 1);
      const direction = num(v, "transportMode", 0) >= 0.5 ? -1 : 1;
      const difference = (outside - inside) * fraction / 2 * direction;
      return { insideAfterStep: round(inside + difference), outsideAfterStep: round(outside - difference) };
    },
  },
  "photosynthesis-respiration": {
    inputs: [input("lightIntensity", "relative", 0, 100, 1, 60), input("carbonDioxide", "relative", 0, 100, 1, 50)],
    outputs: [output("oxygenProduced", "relative"), output("oxygenConsumed", "relative"), output("netOxygen", "relative")],
    calculate: (v) => {
      const produced = round(Math.min(num(v, "lightIntensity", 60), num(v, "carbonDioxide", 50)) * 0.1);
      const consumed = round(2);
      return { oxygenProduced: produced, oxygenConsumed: consumed, netOxygen: round(produced - consumed) };
    },
  },
  homeostasis: {
    inputs: [input("bodyTemperature", "°C", 34, 42, 0.1, 39), input("setPoint", "°C", 35, 39, 0.1, 37), input("feedback", "fraction/step", 0.01, 1, 0.01, 0.25)],
    outputs: [output("bodyTemperatureNext", "°C"), output("differenceFromSetPoint", "°C")],
    calculate: (v, tick) => {
      const set = num(v, "setPoint", 37), temp = num(v, "bodyTemperature", 39);
      const next = set + (temp - set) * Math.pow(1 - num(v, "feedback", 0.25), tick + 1);
      return { bodyTemperatureNext: round(next, 2), differenceFromSetPoint: round(next - set, 2) };
    },
  },
  "energy-pyramid": {
    inputs: [input("producerEnergy", "kJ", 100, 100000, 100, 10000), input("trophicLevels", "levels", 1, 5, 1, 3)],
    outputs: [output("consumerEnergy", "kJ"), output("energyLost", "kJ")],
    calculate: (v) => {
      const energy = num(v, "producerEnergy", 10000) * Math.pow(0.1, num(v, "trophicLevels", 3));
      return { consumerEnergy: round(energy), energyLost: round(num(v, "producerEnergy", 10000) - energy) };
    },
  },
  motion: {
    inputs: [input("initialPosition", "m", -100, 100, 1, 0), input("initialVelocity", "m/s", -50, 50, 1, 2), input("acceleration", "m/s²", -20, 20, 0.5, 1), input("time", "s", 0, 20, 1, 3)],
    outputs: [output("position", "m"), output("velocity", "m/s"), output("acceleration", "m/s²")],
    calculate: (v, tick) => {
      const time = num(v, "time", 3) + tick;
      const acceleration = num(v, "acceleration", 1);
      return { position: round(num(v, "initialPosition", 0) + num(v, "initialVelocity", 2) * time + 0.5 * acceleration * time * time), velocity: round(num(v, "initialVelocity", 2) + acceleration * time), acceleration };
    },
  },
  projectile: {
    inputs: [input("initialSpeed", "m/s", 1, 100, 1, 20), input("angle", "°", 1, 89, 1, 45)],
    outputs: [output("range", "m"), output("maximumHeight", "m"), output("flightTime", "s"), output("positionX", "m"), output("positionY", "m")],
    calculate: (v, tick) => {
      const speed = num(v, "initialSpeed", 20), radians = num(v, "angle", 45) * Math.PI / 180;
      const flightTime = 2 * speed * Math.sin(radians) / G;
      const elapsed = flightTime * Math.min(tick, 5) / 5;
      return {
        range: round(speed * speed * Math.sin(2 * radians) / G),
        maximumHeight: round(speed * speed * Math.sin(radians) ** 2 / (2 * G)),
        flightTime: round(flightTime),
        positionX: round(speed * Math.cos(radians) * elapsed),
        positionY: round(speed * Math.sin(radians) * elapsed - 0.5 * G * elapsed * elapsed),
      };
    },
  },
  "energy-conservation": {
    inputs: [input("mass", "kg", 0.1, 100, 0.1, 2), input("height", "m", 0, 100, 1, 10), input("positionFraction", "fraction", 0, 1, 0.05, 0.5), input("friction", "fraction", 0, 1, 0.05, 0)],
    outputs: [output("potentialEnergy", "J"), output("kineticEnergy", "J"), output("totalEnergy", "J")],
    calculate: (v) => {
      const totalEnergy = num(v, "mass", 2) * G * num(v, "height", 10) * (1 - num(v, "friction", 0));
      const fraction = num(v, "positionFraction", 0.5);
      return { potentialEnergy: round(totalEnergy * (1 - fraction)), kineticEnergy: round(totalEnergy * fraction), totalEnergy: round(totalEnergy) };
    },
  },
  "collision-1d": {
    inputs: [input("mass1", "kg", 0.1, 100, 0.1, 2), input("velocity1", "m/s", -50, 50, 1, 3), input("mass2", "kg", 0.1, 100, 0.1, 1), input("velocity2", "m/s", -50, 50, 1, 0), input("elastic", "mode", 0, 1, 1, 1)],
    outputs: [output("finalVelocity1", "m/s"), output("finalVelocity2", "m/s"), output("totalMomentum", "kg·m/s")],
    calculate: (v) => {
      const m1 = num(v, "mass1", 2), m2 = num(v, "mass2", 1), u1 = num(v, "velocity1", 3), u2 = num(v, "velocity2", 0);
      const momentum = m1 * u1 + m2 * u2;
      if (num(v, "elastic", 1) >= 0.5) return {
        finalVelocity1: round(((m1 - m2) * u1 + 2 * m2 * u2) / (m1 + m2)),
        finalVelocity2: round((2 * m1 * u1 + (m2 - m1) * u2) / (m1 + m2)),
        totalMomentum: round(momentum),
      };
      const shared = momentum / (m1 + m2);
      return { finalVelocity1: round(shared), finalVelocity2: round(shared), totalMomentum: round(momentum) };
    },
  },
  circuit: {
    inputs: [input("resistance1", "Ω", 1, 1000, 1, 10), input("resistance2", "Ω", 1, 1000, 1, 20), input("resistance3", "Ω", 1, 1000, 1, 30), input("voltage", "V", 1, 120, 1, 12), input("parallel", "mode", 0, 1, 1, 0)],
    outputs: [output("equivalentResistance", "Ω"), output("totalCurrent", "A"), output("branchCurrent1", "A")],
    calculate: (v) => {
      const resistors = [num(v, "resistance1", 10), num(v, "resistance2", 20), num(v, "resistance3", 30)];
      const voltage = num(v, "voltage", 12), parallel = num(v, "parallel", 0) >= 0.5;
      const equivalentResistance = parallel ? 1 / resistors.reduce((sum, resistance) => sum + 1 / resistance, 0) : resistors.reduce((sum, resistance) => sum + resistance, 0);
      return { equivalentResistance: round(equivalentResistance), totalCurrent: round(voltage / equivalentResistance), branchCurrent1: round(voltage / (parallel ? resistors[0]! : equivalentResistance)) };
    },
  },
  wave: {
    inputs: [input("frequency", "Hz", 1, 1e16, 1e12, 5e14), input("wavelength", "m", 1e-12, 1, 1e-12, 6e-7)],
    outputs: [output("waveSpeed", "m/s"), output("spectrumBand", "band")],
    calculate: (v) => {
      const frequency = num(v, "frequency", 5e14), wavelength = num(v, "wavelength", 6e-7), product = frequency * wavelength;
      const band = wavelength < 1e-11 ? "gamma" : wavelength < 1e-8 ? "x-ray" : wavelength < 4e-7 ? "ultraviolet" : wavelength < 7e-7 ? "visible" : wavelength < 1e-3 ? "infrared" : wavelength < 1 ? "microwave" : "radio";
      return { waveSpeed: round(product, 1), spectrumBand: band };
    },
  },
  "coulomb-field": {
    inputs: [input("charge1", "C", 1e-9, 1e-3, 1e-9, 2e-6), input("charge2", "C", 1e-9, 1e-3, 1e-9, 3e-6), input("distance", "m", 0.01, 10, 0.01, 0.5)],
    outputs: [output("force", "N"), output("fieldStrength", "N/C")],
    calculate: (v) => {
      const q1 = num(v, "charge1", 2e-6), q2 = num(v, "charge2", 3e-6), r = num(v, "distance", 0.5);
      const force = 8.9875517923e9 * q1 * q2 / (r * r);
      return { force: round(force, 6), fieldStrength: round(force / Math.abs(q2), 3) };
    },
  },
  "nuclear-decay": {
    inputs: [input("initialMass", "g", 1, 1000, 1, 100), input("halfLifeSteps", "steps", 1, 20, 1, 2), input("massDefect", "kg", 1e-9, 1, 1e-9, 0.001)],
    outputs: [output("remainingMass", "g"), output("fusionEnergy", "J")],
    calculate: (v, tick) => ({ remainingMass: round(num(v, "initialMass", 100) * Math.pow(0.5, tick / num(v, "halfLifeSteps", 2)), 3), fusionEnergy: round(num(v, "massDefect", 0.001) * C_LIGHT * C_LIGHT, 1) }),
  },
  "climate-energy-balance": {
    inputs: [input("solarInput", "W/m²", 100, 500, 1, 340), input("albedo", "fraction", 0, 1, 0.01, 0.3), input("greenhouseFactor", "factor", 1, 3, 0.01, 1.2)],
    outputs: [output("equilibriumTemperature", "K"), output("absorbedSolar", "W/m²")],
    calculate: (v, tick) => {
      const absorbedSolar = num(v, "solarInput", 340) * (1 - num(v, "albedo", 0.3));
      const target = Math.pow(absorbedSolar * num(v, "greenhouseFactor", 1.2) / SIGMA, 0.25);
      const temperature = 255 + (target - 255) * (1 - Math.pow(0.75, tick + 1));
      return { equilibriumTemperature: round(temperature, 2), absorbedSolar: round(absorbedSolar) };
    },
  },
  "carbon-cycle": {
    inputs: [input("atmosphere", "GtC", 800, 1000, 1, 850), input("ocean", "GtC", 30000, 40000, 10, 38000), input("land", "GtC", 1500, 3000, 1, 2000), input("fossilReservoir", "GtC", 0, 10000, 10, 5000), input("fossilEmissions", "GtC/step", 0, 20, 0.1, 10)],
    outputs: [output("atmosphereCarbon", "GtC"), output("oceanCarbon", "GtC"), output("landCarbon", "GtC"), output("fossilCarbon", "GtC")],
    calculate: (v, tick) => {
      const emissions = num(v, "fossilEmissions", 10) * tick;
      const oceanTransfer = emissions * 0.25, landTransfer = emissions * 0.2;
      return { atmosphereCarbon: round(num(v, "atmosphere", 850) + emissions - oceanTransfer - landTransfer), oceanCarbon: round(num(v, "ocean", 38000) + oceanTransfer), landCarbon: round(num(v, "land", 2000) + landTransfer), fossilCarbon: round(num(v, "fossilReservoir", 5000) - emissions) };
    },
  },
  orbit: {
    inputs: [input("semiMajorAxis", "AU", 0.1, 100, 0.1, 1)],
    outputs: [output("period", "yr"), output("orbitalSpeed", "km/s")],
    calculate: (v) => {
      const axisAu = num(v, "semiMajorAxis", 1), axisM = axisAu * 149_597_870_700;
      return { period: round(Math.pow(axisAu, 1.5), 4), orbitalSpeed: round(Math.sqrt(1.32712440018e20 / axisM) / 1000, 3) };
    },
  },
  "stellar-lifecycle": {
    inputs: [input("initialMass", "solar masses", 0.1, 50, 0.1, 1)],
    outputs: [output("stage", "stage"), output("fate", "fate"), output("mainSequenceLifetime", "billion years")],
    calculate: (v) => {
      const mass = num(v, "initialMass", 1);
      const stage = mass < 0.08 ? "brown dwarf" : mass < 8 ? "main sequence / red giant" : "main sequence / supergiant";
      const fate = mass < 8 ? "white dwarf" : "neutron star or black hole";
      return { stage, fate, mainSequenceLifetime: round(10 / Math.pow(mass, 2.5), 3) };
    },
  },
  "plate-spreading": {
    inputs: [input("distance", "km", 1, 10000, 1, 100), input("age", "Myr", 1, 200, 1, 10)],
    outputs: [output("spreadingRate", "cm/yr")],
    calculate: (v) => ({ spreadingRate: round(num(v, "distance", 100) * 1e5 / (num(v, "age", 10) * 1e6), 4) }),
  },
};

export const SCIENCE_MODEL_IDS = Object.keys(DEFINITIONS) as readonly string[];

function completeInputs(definition: ModelDefinition, supplied: ModelInputs = {}): ModelInputs {
  return Object.fromEntries(definition.inputs.map(({ key, initial, min, max }) => [key, clamp(num(supplied, key, initial), min, max)]));
}

function makeModel(id: string, definition: ModelDefinition): ScienceModel {
  const evaluate = (supplied?: ModelInputs): ModelOutputs => definition.calculate(completeInputs(definition, supplied), 0);
  return {
    id,
    inputs: definition.inputs,
    outputs: definition.outputs,
    evaluate,
    step(state, supplied) {
      const inputs = completeInputs(definition, supplied ?? state.inputs);
      const nextStep = state.step + 1;
      return { step: nextStep, inputs, outputs: definition.calculate(inputs, nextStep) };
    },
    describe(state, lexicon = {}) {
      return definition.outputs.map(({ key, unit }) => `${lexicon[key] ?? key}: ${String(state.outputs[key] ?? "—")}${unit ? ` ${unit}` : ""}`).join("; ");
    },
  };
}

export const SCIENCE_MODELS: Readonly<Record<string, ScienceModel>> = Object.freeze(
  Object.fromEntries(Object.entries(DEFINITIONS).map(([id, definition]) => [id, makeModel(id, definition)])),
);

export function getScienceModel(id: string): ScienceModel {
  const model = SCIENCE_MODELS[id];
  if (!model) throw new RangeError(`Unknown science model "${id}"`);
  return model;
}

export function initialScienceModelState(model: ScienceModel, inputs?: ModelInputs): ScienceModelState {
  const values = completeInputs({ inputs: model.inputs, outputs: model.outputs, calculate: (given) => model.evaluate(given) }, inputs);
  return { step: 0, inputs: values, outputs: model.evaluate(values) };
}
