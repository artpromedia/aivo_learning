import { z } from "zod";
import type { LabFacts } from "./spark-lab.js";

const number = z.number().finite(), text = z.string().min(1).max(160);
export const physicsDisplaySchema = z.object({
  givens: z.array(z.object({ label: text, value: text }).strict()), results: z.array(z.object({ label: text, value: text }).strict()),
  points: z.array(z.object({ x: number, y: number, radius: number.positive() }).strict()),
  shells: z.array(z.object({ radius: number.positive(), electrons: z.array(z.object({ x: number, y: number }).strict()) }).strict()),
  ledger: z.array(z.object({ label: text, before: number, after: number }).strict()),
  arrows: z.array(z.object({ label: text, x1: number, y1: number, x2: number, y2: number, head: text }).strict()),
  graph: z.object({ xLabel: text, yLabel: text, points: z.array(z.object({ x: number, y: number, label: text }).strict()) }).strict().nullable(),
  bars: z.array(z.object({ label: text, phase: z.enum(["before", "after", "surroundings"]), x: number, y: number, width: number, height: number.nonnegative(), value: number.nonnegative() }).strict()),
}).strict();
export type PhysicsDisplay = z.infer<typeof physicsDisplaySchema> & LabFacts;
export const physicsDisplay = (): PhysicsDisplay => ({ givens: [], results: [], points: [], shells: [], ledger: [], arrows: [], graph: null, bars: [] });
type Rational = { n: bigint; d: bigint };
const gcd = (a: bigint, b: bigint): bigint => { a = a < 0n ? -a : a; while (b) [a, b] = [b, a % b]; return a || 1n; };
export function fraction(n: bigint, d = 1n): Rational {
  if (d === 0n) throw new Error("Zero denominator");
  if (d < 0n) { n = -n; d = -d; }
  const g = gcd(n, d); return { n: n / g, d: d / g };
}
export function decimalFraction(value: number): Rational {
  const [digits, exponent = "0"] = String(value).split("e"), power = Number(exponent) - (digits!.split(".")[1]?.length ?? 0);
  const n = BigInt(digits!.replace(".", ""));
  return power >= 0 ? fraction(n * 10n ** BigInt(power)) : fraction(n, 10n ** BigInt(-power));
}
export const addFractions = (a: Rational, b: Rational) => fraction(a.n * b.d + b.n * a.d, a.d * b.d);
export const multiplyFractions = (a: Rational, b: Rational) => fraction(a.n * b.n, a.d * b.d);
export const divideFractions = (a: Rational, b: Rational) => fraction(a.n * b.d, a.d * b.n);
export const fractionValue = (a: Rational) => Number(a.n) / Number(a.d);
export function fractionFixed(a: Rational, places = 2): string {
  const negative = a.n < 0n, magnitude = negative ? -a.n : a.n, scale = 10n ** BigInt(places);
  const rounded = (magnitude * scale * 2n + a.d) / (2n * a.d);
  return `${negative && rounded !== 0n ? "-" : ""}${rounded / scale}.${String(rounded % scale).padStart(places, "0")}`;
}
