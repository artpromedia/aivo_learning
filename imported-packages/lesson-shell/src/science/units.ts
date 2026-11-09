export interface UnitDefinition {
  dimension: string;
  canonical: string;
  scale: number;
  offset?: number;
}

export interface UnitFraction {
  numerator: string;
  denominator: string;
}

export interface UnitCancellation {
  cancelledNumerators: ReadonlySet<number>;
  cancelledDenominators: ReadonlySet<number>;
  units: readonly string[];
}

export const UNIT_TABLE: Readonly<Record<string, UnitDefinition>> = {
  kPa: { dimension: "pressure", canonical: "Pa", scale: 1000 },
  Pa: { dimension: "pressure", canonical: "Pa", scale: 1 },
  atm: { dimension: "pressure", canonical: "Pa", scale: 101325 },
  mmHg: { dimension: "pressure", canonical: "Pa", scale: 133.322368 },
  L: { dimension: "volume", canonical: "L", scale: 1 },
  mL: { dimension: "volume", canonical: "L", scale: 0.001 },
  m3: { dimension: "volume", canonical: "L", scale: 1000 },
  K: { dimension: "temperature", canonical: "K", scale: 1 },
  "°C": { dimension: "temperature", canonical: "K", scale: 1, offset: 273.15 },
  mol: { dimension: "amount", canonical: "mol", scale: 1 },
  mmol: { dimension: "amount", canonical: "mol", scale: 0.001 },
  g: { dimension: "mass", canonical: "g", scale: 1 },
  kg: { dimension: "mass", canonical: "g", scale: 1000 },
  mg: { dimension: "mass", canonical: "g", scale: 0.001 },
  m: { dimension: "length", canonical: "m", scale: 1 },
  cm: { dimension: "length", canonical: "m", scale: 0.01 },
  km: { dimension: "length", canonical: "m", scale: 1000 },
  s: { dimension: "time", canonical: "s", scale: 1 },
  min: { dimension: "time", canonical: "s", scale: 60 },
  J: { dimension: "energy", canonical: "J", scale: 1 },
  kJ: { dimension: "energy", canonical: "J", scale: 1000 },
  "mol/L": { dimension: "concentration", canonical: "mol/L", scale: 1 },
  "mmol/L": { dimension: "concentration", canonical: "mol/L", scale: 0.001 },
  M: { dimension: "concentration", canonical: "mol/L", scale: 1 },
  A: { dimension: "current", canonical: "A", scale: 1 },
  mA: { dimension: "current", canonical: "A", scale: 0.001 },
  "Ω": { dimension: "resistance", canonical: "Ω", scale: 1 },
  "kΩ": { dimension: "resistance", canonical: "Ω", scale: 1000 },
  V: { dimension: "voltage", canonical: "V", scale: 1 },
  N: { dimension: "force", canonical: "N", scale: 1 },
  "m/s": { dimension: "velocity", canonical: "m/s", scale: 1 },
  Hz: { dimension: "frequency", canonical: "Hz", scale: 1 },
  nm: { dimension: "wavelength", canonical: "m", scale: 1e-9 },
  W: { dimension: "power", canonical: "W", scale: 1 },
  "W/m²": { dimension: "irradiance", canonical: "W/m²", scale: 1 },
  "N/C": { dimension: "field-strength", canonical: "N/C", scale: 1 },
  "kg·m²/s²": { dimension: "energy", canonical: "J", scale: 1 },
  "kg·m/s": { dimension: "momentum", canonical: "kg·m/s", scale: 1 },
  "cm/yr": { dimension: "spreading-rate", canonical: "cm/yr", scale: 1 },
  Myr: { dimension: "time", canonical: "s", scale: 31_557_600_000_000 },
  AU: { dimension: "length", canonical: "m", scale: 149_597_870_700 },
  yr: { dimension: "time", canonical: "s", scale: 31_557_600 },
};

function definition(unit: string): UnitDefinition {
  const entry = UNIT_TABLE[unit];
  if (!entry) throw new RangeError(`Unsupported science unit "${unit}"`);
  return entry;
}

export function toCanonical(value: number, unit: string): number {
  if (!Number.isFinite(value)) throw new RangeError("Science quantity must be finite");
  const entry = definition(unit);
  return (value + (entry.offset ?? 0)) * entry.scale;
}

export function fromCanonical(value: number, unit: string): number {
  if (!Number.isFinite(value)) throw new RangeError("Science quantity must be finite");
  const entry = definition(unit);
  return value / entry.scale - (entry.offset ?? 0);
}

export function convertUnit(value: number, fromUnit: string, toUnit: string): number {
  const from = definition(fromUnit);
  const to = definition(toUnit);
  if (from.dimension !== to.dimension) throw new RangeError(`Cannot convert ${fromUnit} to ${toUnit}`);
  return fromCanonical(toCanonical(value, fromUnit), toUnit);
}

export function cancelUnitFractions(
  fractions: readonly UnitFraction[],
): UnitCancellation {
  const denominators = fractions.map(({ denominator }, index) => ({
    index,
    unit: denominator,
    matched: false,
  }));
  const cancelledNumerators = new Set<number>();
  const cancelledDenominators = new Set<number>();
  const units: string[] = [];

  fractions.forEach(({ numerator }, numeratorIndex) => {
    const numeratorDefinition = UNIT_TABLE[numerator];
    const denominator = denominators.find((candidate) => {
      if (candidate.matched) return false;
      const denominatorDefinition = UNIT_TABLE[candidate.unit];
      if (!numeratorDefinition || !denominatorDefinition) {
        return numerator === candidate.unit;
      }
      return (
        numeratorDefinition.dimension === denominatorDefinition.dimension &&
        numeratorDefinition.canonical === denominatorDefinition.canonical
      );
    });

    if (!denominator) return;
    denominator.matched = true;
    cancelledNumerators.add(numeratorIndex);
    cancelledDenominators.add(denominator.index);
    units.push(
      numerator === denominator.unit
        ? numerator
        : `${numerator} / ${denominator.unit}`,
    );
  });

  return { cancelledNumerators, cancelledDenominators, units };
}
