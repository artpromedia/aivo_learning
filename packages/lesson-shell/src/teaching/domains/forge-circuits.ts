import { z } from "zod";
import { fmt, forgeModelSchemaForKind, type ForgeFocus, type ForgeShape } from "./forge-schema.js";

// All circuits here are low-voltage cell or bench-supply circuits (9 V or less).
const name = z.string().min(1).max(40);
const num = z.number().finite().positive();
const tone = (reveal: boolean, ok: boolean) => reveal ? ok ? "good" as const : "bad" as const : "muted" as const;
function cards(items: { label: string; note?: string; ok: boolean }[], reveal: boolean): ForgeShape[] {
  return items.flatMap((it, i) => [{ t: "rect" as const, x: 4, y: 8 + i * 48, w: 312, h: 40, tone: tone(reveal, it.ok) }, { t: "text" as const, x: 12, y: 26 + i * 48, s: it.label.slice(0, 40), tone: "ink" as const },
    ...(it.note ? [{ t: "text" as const, x: 12, y: 42 + i * 48, s: it.note.slice(0, 40), tone: "muted" as const }] : [])]);
}

// Closed loop: a lamp lights only through a complete conducting loop that passes through it the right way.
const loopSchema = z.object({ context: z.string().min(1).max(100), device: z.enum(["bulb", "LED"]), options: z.array(z.object({ name, open: z.boolean(), insulator: z.string().min(1).max(30).nullable(), reversed: z.boolean(), bypass: z.boolean() }).strict()).length(3) }).strict();
type Loop = z.infer<typeof loopSchema>;
type LoopOpt = Loop["options"][number];
const lights = (o: LoopOpt) => !o.open && !o.insulator && !o.reversed && !o.bypass;
const reason = (o: LoopOpt, d: string) => o.open ? "there is a gap, so the loop is not complete"
  : o.insulator ? `${o.insulator} does not let electricity through, so the loop is broken`
  : o.reversed ? `the ${d} is turned around, and it only lets current through one way`
  : o.bypass ? `a wire gives the current a path that skips the ${d}. That is a short circuit: the cell and wire heat up, so we never connect one`
  : `current flows through the ${d}`;
const closedLoop: ForgeFocus<Loop> = {
  inputs: loopSchema,
  scenarios: {
    "first-bulb": { context: "We are lighting a first bulb with one cell and some wire.", device: "bulb", options: [{ name: "Loop through the bulb", open: false, insulator: null, reversed: false, bypass: false }, { name: "One wire not touching", open: true, insulator: null, reversed: false, bypass: false }, { name: "Wire straight across the cell", open: false, insulator: null, reversed: false, bypass: true }] },
    "paperclip-switch": { context: "A paperclip that presses on two metal pins works as a switch.", device: "bulb", options: [{ name: "Paperclip switch pressed down", open: false, insulator: null, reversed: false, bypass: false }, { name: "Paperclip switch lifted", open: true, insulator: null, reversed: false, bypass: false }, { name: "Rubber band as the switch", open: false, insulator: "A rubber band", reversed: false, bypass: false }] },
    "conductor-test": { context: "We put different things into a gap in the loop.", device: "bulb", options: [{ name: "Metal key in the gap", open: false, insulator: null, reversed: false, bypass: false }, { name: "Plastic spoon in the gap", open: false, insulator: "Plastic", reversed: false, bypass: false }, { name: "Wooden stick in the gap", open: false, insulator: "Dry wood", reversed: false, bypass: false }] },
    "led-polarity": { context: "An LED has a long leg and a short leg.", device: "LED", options: [{ name: "Long leg to the plus end", open: false, insulator: null, reversed: false, bypass: false }, { name: "Long leg to the minus end", open: false, insulator: null, reversed: true, bypass: false }, { name: "Return wire missing", open: true, insulator: null, reversed: false, bypass: false }] },
    "short-check": { context: "Before switching on, we check each circuit for a safe path.", device: "bulb", options: [{ name: "Loop through the lamp", open: false, insulator: null, reversed: false, bypass: false }, { name: "Extra wire across the cell", open: false, insulator: null, reversed: false, bypass: true }, { name: "Lamp wires joined by foil", open: false, insulator: null, reversed: false, bypass: true }] },
  },
  title: l => `Which circuit lights the ${l.device}?`,
  derive: (l, _g, reveal) => ({
    rows: [...l.options.map(o => ({ label: o.name, value: o.insulator ? `${o.insulator.toLowerCase()} in the loop` : o.open ? "one connection open" : o.reversed ? `${l.device} turned around` : o.bypass ? "extra path beside the lamp" : "every connection made", result: false })),
      ...l.options.map(o => ({ label: `${o.name}: ${l.device} lights?`, value: lights(o) ? "yes" : "no", result: true }))],
    verdict: `Only ${l.options.find(lights)!.name.toLowerCase()} makes a complete loop through the ${l.device}.`,
    figure: { alt: `Three circuits with a cell and a ${l.device}.`, shapes: cards(l.options.map(o => ({ label: o.name, ok: lights(o) })), reveal) } }),
  answer: l => l.options.find(lights)!.name,
  distractors: l => { const [a, b] = l.options.filter(o => !lights(o)); return [{ label: a!.name, feedback: `It stays dark: ${reason(a!, l.device)}.` }, { label: b!.name, feedback: `It stays dark: ${reason(b!, l.device)}.` }]; },
  construct: () => "A lamp lights only in a complete loop",
  prompt: l => `${l.context} Each circuit uses one cell and one ${l.device}. Which one lights the ${l.device}?`,
  hints: l => ["Trace with your finger from one end of the cell, through the lamp, back to the other end.", `The path must be metal all the way and go through the ${l.device}, not around it.`],
  right: l => `${l.options.find(lights)!.name} gives current one complete path through the ${l.device}.`,
  beats: l => [
    { caption: `Each circuit has one cell and one ${l.device}.`, step: 3 },
    { caption: "Trace each loop from the cell's plus end back to its minus end.", step: 3 },
    { caption: `${l.options.find(lights)!.name} is the only complete loop through the ${l.device}.`, why: "Current flows only when it can go all the way round and back to the cell.", step: 0 },
  ],
  claim: { type: "connected_means_lit", holds: (l, p) => lights(l.options.find(o => o.name === p.name)!), make: l => { const o = l.options.find(x => !lights(x))!;
    return { params: { name: o.name }, prompt: `Someone says: “${o.name} lights the ${l.device}, because the wires all touch something.” Is that right?`, yes: `No. ${reason(o, l.device).replace(/^./, c => c.toUpperCase())}.`, no: `Right. Touching is not enough: ${reason(o, l.device)}.` }; } },
  reteach: l => [{ caption: `Follow the path in ${l.options.find(x => !lights(x))!.name.toLowerCase()}: ${reason(l.options.find(x => !lights(x))!, l.device)}.`, why: "Find where the path stops or skips the lamp.", step: 0 }],
};

// Series and parallel pairs.
const spSchema = z.object({ circuit: name, volts: num.max(12), r1: num, r2: num, arrangement: z.enum(["series", "parallel"]), ask: z.enum(["brightness", "total", "vout", "branch"]) }).strict();
type SP = z.infer<typeof spSchema>;
const req = (s: SP, a = s.arrangement) => a === "series" ? s.r1 + s.r2 : s.r1 * s.r2 / (s.r1 + s.r2);
const ohm = (n: number) => n >= 1000 ? `${fmt(n / 1000)} kΩ` : `${fmt(n)} Ω`;
const spAnswer = (s: SP) => s.ask === "brightness" ? "Side by side (parallel)" : s.ask === "total" ? ohm(req(s)) : s.ask === "vout" ? `${fmt(s.volts * s.r2 / (s.r1 + s.r2))} V` : `${fmt(s.volts / req(s))} A`;
const seriesParallel: ForgeFocus<SP> = {
  inputs: spSchema,
  scenarios: {
    "two-lamps": { circuit: "two-lamp circuit", volts: 6, r1: 6, r2: 6, arrangement: "parallel", ask: "brightness" },
    "equivalent-pair": { circuit: "resistor pair", volts: 6, r1: 6, r2: 3, arrangement: "parallel", ask: "total" },
    "divider-half": { circuit: "voltage divider", volts: 9, r1: 1000, r2: 2000, arrangement: "series", ask: "vout" },
    "branch-currents": { circuit: "two-branch circuit", volts: 12, r1: 4, r2: 6, arrangement: "parallel", ask: "branch" },
  },
  title: s => `Work out the ${s.circuit}`,
  derive: (s, _g, reveal) => ({
    rows: [{ label: "Cell voltage", value: `${s.volts} V`, result: false }, { label: "Parts", value: `${ohm(s.r1)} and ${ohm(s.r2)}, ${s.ask === "brightness" ? "wired either way" : s.arrangement === "series" ? "in a line (series)" : "side by side (parallel)"}`, result: false },
      ...(s.ask === "brightness" ? [{ label: "Each lamp in series gets", value: `${fmt(s.volts / 2)} V`, result: true }, { label: "Each lamp in parallel gets", value: `${s.volts} V`, result: true }]
        : s.ask === "vout" ? [{ label: "Current", value: `${fmt(s.volts / (s.r1 + s.r2) * 1000)} mA`, result: true }, { label: `Voltage across ${ohm(s.r2)}`, value: spAnswer(s), result: true }]
        : [{ label: "Total resistance", value: ohm(req(s)), result: true }, ...(s.ask === "branch" ? [{ label: "Branch currents", value: `${fmt(s.volts / s.r1)} A and ${fmt(s.volts / s.r2)} A`, result: true }, { label: "Current from the cell", value: spAnswer(s), result: true }] : [])])],
    verdict: `The answer is ${spAnswer(s)}.`,
    figure: { alt: `A ${s.circuit} with ${ohm(s.r1)} and ${ohm(s.r2)}.`, shapes: [{ t: "rect", x: 20, y: 20, w: 280, h: 120, tone: "muted" }, { t: "text", x: 30, y: 16, s: `${s.volts} V`, tone: "ink" },
      ...(s.arrangement === "series" || s.ask === "brightness" ? [{ t: "rect" as const, x: 90, y: 132, w: 50, h: 16, tone: "accent" as const }, { t: "rect" as const, x: 180, y: 132, w: 50, h: 16, tone: "accent" as const }] : [{ t: "rect" as const, x: 135, y: 60, w: 50, h: 16, tone: "accent" as const }, { t: "rect" as const, x: 135, y: 100, w: 50, h: 16, tone: "accent" as const }]),
      ...(reveal ? [{ t: "text" as const, x: 110, y: 90, s: spAnswer(s).slice(0, 40), tone: "good" as const }] : [])] } }),
  answer: spAnswer,
  distractors: s => s.ask === "brightness" ? [{ label: "In a line (series)", feedback: `In series the two lamps share the ${s.volts} V, ${fmt(s.volts / 2)} V each, so each is dimmer.` }, { label: "Both ways are the same", feedback: `Each lamp gets ${s.volts} V side by side but only ${fmt(s.volts / 2)} V in a line, so the brightness differs.` }]
    : s.ask === "total" ? [{ label: ohm(s.r1 + s.r2), feedback: `Adding is for parts in a line. Side by side gives the current two paths, so the total is less than ${ohm(Math.min(s.r1, s.r2))}.` }, { label: ohm((s.r1 + s.r2) / 2), feedback: "The average is not a circuit rule. Two paths always give less resistance than the smaller part alone." }]
    : s.ask === "vout" ? [{ label: `${fmt(s.volts * s.r1 / (s.r1 + s.r2))} V`, feedback: `That is the voltage across ${ohm(s.r1)}. The bigger resistor takes the bigger share.` }, { label: `${s.volts} V`, feedback: `The ${s.volts} V is shared between the two resistors in a line, so neither gets all of it.` }]
    : [{ label: `${fmt(s.volts / (s.r1 + s.r2))} A`, feedback: `That treats the parts as if in a line. Side by side, each branch gets the full ${s.volts} V.` }, { label: `${fmt(s.volts / s.r1)} A`, feedback: `That is only the ${ohm(s.r1)} branch. The cell supplies both branches: ${fmt(s.volts / s.r1)} + ${fmt(s.volts / s.r2)} A.` }],
  construct: () => "Predict voltage, current and resistance in series and parallel",
  prompt: s => s.ask === "brightness" ? `Two identical lamps run from a ${s.volts} V cell pack. Which wiring makes each lamp brighter?`
    : s.ask === "total" ? `${ohm(s.r1)} and ${ohm(s.r2)} are wired side by side. What is their total resistance?`
    : s.ask === "vout" ? `A ${s.volts} V supply feeds ${ohm(s.r1)} then ${ohm(s.r2)} in a line. What voltage is across the ${ohm(s.r2)}?`
    : `${ohm(s.r1)} and ${ohm(s.r2)} sit side by side on ${s.volts} V. What current leaves the cell?`,
  hints: s => s.arrangement === "series" || s.ask === "brightness" ? ["In a line, parts share the voltage; the current is the same everywhere.", "Side by side, every branch gets the full voltage."] : ["Side by side, every branch gets the full voltage.", "Currents in the branches add up to the current from the cell."],
  right: s => `${spAnswer(s)}. ${s.ask === "vout" ? `The ${ohm(s.r2)} takes ${fmt(s.r2 / (s.r1 + s.r2) * 100)}% of the voltage.` : "We would check it with a meter."}`,
  beats: s => [
    { caption: `A ${s.volts} V supply and the parts ${ohm(s.r1)} and ${ohm(s.r2)}.`, step: 2 },
    { caption: s.arrangement === "series" ? "In a line, the parts share the voltage in proportion to resistance." : "Side by side, each part gets the full voltage on its own path.", step: 3 },
    { caption: `So the answer is ${spAnswer(s)}.`, why: "Voltage is shared along a single path; current is shared between parallel paths.", step: 0 },
  ],
  claim: { type: "split_claim", holds: (s, p) => p.value === spAnswer(s), make: s => {
    const wrong = s.ask === "brightness" ? "Both ways are the same" : s.ask === "total" ? ohm(s.r1 + s.r2) : s.ask === "vout" ? `${fmt(s.volts / 2)} V` : `${fmt(s.volts / s.r1)} A`;
    const say = s.ask === "brightness" ? "the lamps look the same either way" : s.ask === "total" ? `the total is ${wrong}, because resistances always add` : s.ask === "vout" ? `each resistor gets ${wrong}, half each` : `the first branch uses up the current, so only ${wrong} leaves the cell`;
    return { params: { value: wrong }, prompt: `Someone says: “In this ${s.circuit}, ${say}.” Is that right?`, yes: `No. The engine gives ${spAnswer(s)}, not ${wrong}.`, no: `Right. Working it through gives ${spAnswer(s)}.` };
  } },
  reteach: s => [{ caption: s.arrangement === "series" && s.ask !== "brightness" ? `Current: ${s.volts} V ÷ ${ohm(s.r1 + s.r2)}. Then voltage across each part is current × its resistance.` : `Give each branch the full ${s.volts} V, work out each one, then combine.`, why: "Solve one path at a time.", step: 0 }],
};

// Ohm's law and power.
const ohmSchema = z.object({ part: name, volts: num.max(12), ohms: num, drop: z.number().min(0).max(1), ask: z.enum(["current", "power"]) }).strict();
type Ohm = z.infer<typeof ohmSchema>;
const mA = (o: Ohm) => (o.volts - o.drop) / o.ohms * 1000, watts = (o: Ohm) => o.volts * o.volts / o.ohms;
const ohmsLaw: ForgeFocus<Ohm> = {
  inputs: ohmSchema,
  scenarios: {
    "resistor-graph": { part: "200 Ω test resistor", volts: 6, ohms: 200, drop: 0, ask: "current" },
    "dimmer-slider": { part: "dimmer set to 450 Ω", volts: 9, ohms: 450, drop: 0, ask: "current" },
    "power-rating": { part: "100 Ω load resistor", volts: 12, ohms: 100, drop: 0, ask: "power" },
    "transistor-base": { part: "transistor base resistor of 4.3 kΩ", volts: 5, ohms: 4300, drop: 0.7, ask: "current" },
  },
  title: o => `Current and power in a ${o.part}`,
  derive: (o, _g, reveal) => ({
    rows: [{ label: "Voltage", value: `${o.volts} V${o.drop ? `, minus ${o.drop} V at the transistor` : ""}`, result: false }, { label: "Resistance", value: `${fmt(o.ohms)} Ω`, result: false }, { label: "Current", value: `${fmt(mA(o))} mA`, result: true }, ...(o.ask === "power" ? [{ label: "Power turned to heat", value: `${fmt(watts(o))} W`, result: true }] : [])],
    verdict: o.ask === "power" ? `P = V × I = ${fmt(watts(o))} W.` : `I = V ÷ R = ${fmt(mA(o))} mA.`,
    figure: { alt: `A ${o.part} on ${o.volts} V.`, shapes: [{ t: "rect", x: 20, y: 40, w: 280, h: 80, tone: "muted" }, { t: "rect", x: 130, y: 112, w: 60, h: 16, tone: "accent" }, { t: "text", x: 30, y: 34, s: `${o.volts} V`, tone: "ink" }, { t: "text", x: 128, y: 150, s: `${fmt(o.ohms)} Ω`, tone: "ink" }, ...(reveal ? [{ t: "text" as const, x: 120, y: 84, s: o.ask === "power" ? `${fmt(watts(o))} W` : `${fmt(mA(o))} mA`, tone: "good" as const }] : [])] } }),
  answer: o => o.ask === "power" ? `${fmt(watts(o))} W` : `${fmt(mA(o))} mA`,
  distractors: o => o.ask === "power" ? [{ label: `${fmt(o.volts / o.ohms)} W`, feedback: `${fmt(o.volts / o.ohms)} is the current in amps. Power is voltage × current: ${o.volts} × ${fmt(o.volts / o.ohms)}.` }, { label: `${fmt(o.volts * o.ohms)} W`, feedback: "Voltage × resistance is not power. Use P = V × I, with I = V ÷ R." }]
    : [{ label: `${fmt((o.volts - o.drop) / o.ohms)} mA`, feedback: `${fmt((o.volts - o.drop) / o.ohms)} is in amps. Multiply by 1000 to get milliamps.` }, o.drop ? { label: `${fmt(o.volts / o.ohms * 1000)} mA`, feedback: `That uses the full ${o.volts} V. The transistor's base takes about ${o.drop} V, leaving ${fmt(o.volts - o.drop)} V across the resistor.` } : { label: `${fmt(o.ohms / o.volts)} mA`, feedback: "That divides resistance by voltage. More resistance means less current, so divide voltage by resistance." }],
  construct: () => "Use Ohm's law to find current and power",
  prompt: o => o.ask === "power" ? `A ${o.part} sits across ${o.volts} V. How much power does it turn into heat?` : `A ${o.part} has ${o.volts} V${o.drop ? " on its input side" : ""} across it. What current flows?`,
  hints: o => ["Current = voltage ÷ resistance.", o.ask === "power" ? "Power = voltage × current." : o.drop ? `Subtract the ${o.drop} V the transistor takes first.` : "Answer in milliamps: amps × 1000."],
  right: o => o.ask === "power" ? `${o.volts} V × ${fmt(o.volts / o.ohms)} A = ${fmt(watts(o))} W, so the part needs a rating above that.` : `${fmt(o.volts - o.drop)} V ÷ ${fmt(o.ohms)} Ω = ${fmt(mA(o))} mA.`,
  beats: o => [
    { caption: `The ${o.part} has ${fmt(o.volts - o.drop)} V across it.`, step: 2 },
    { caption: `Current = ${fmt(o.volts - o.drop)} ÷ ${fmt(o.ohms)} = ${fmt(mA(o))} mA.`, step: 3 },
    { caption: o.ask === "power" ? `Power = ${o.volts} × ${fmt(o.volts / o.ohms)} = ${fmt(watts(o))} W.` : `So ${fmt(mA(o))} mA flows.`, why: "Resistance limits how much current a voltage can push; the product of voltage and current is energy per second.", step: 0 },
  ],
  claim: { type: "resistor_uses_current", holds: () => false, make: o => ({ params: {}, prompt: `Someone says: “Current is used up inside the ${o.part}, so less comes out than goes in.” Is that right?`, yes: `No. The same ${fmt(mA(o))} mA flows in and out; the resistor turns energy into heat, not current into nothing.`, no: `Right. Current is the same on both sides, ${fmt(mA(o))} mA; energy, not current, is used.` }) },
  reteach: o => [{ caption: `Put a meter on each side of the ${o.part}: both read ${fmt(mA(o))} mA.`, why: "Current goes round the loop; energy is what the resistor takes.", step: 0 }],
};

// LED series resistor: R = (supply − LED voltage) ÷ current.
const ledSchema = z.object({ led: name, supply: num.max(9), forward: num.max(4), milliamps: num }).strict();
type Led = z.infer<typeof ledSchema>;
const ledR = (l: Led) => (l.supply - l.forward) / l.milliamps * 1000;
const ledResistor: ForgeFocus<Led> = {
  inputs: ledSchema,
  scenarios: { "red-led-5v": { led: "red LED", supply: 5, forward: 2, milliamps: 20 }, "green-led-9v": { led: "green LED", supply: 9, forward: 3, milliamps: 20 }, "blue-led-5v": { led: "blue LED", supply: 5, forward: 3, milliamps: 10 } },
  title: l => `Choose a resistor for a ${l.led}`,
  derive: (l, _g, reveal) => ({ rows: [{ label: "Supply", value: `${l.supply} V`, result: false }, { label: "LED voltage", value: `${l.forward} V`, result: false }, { label: "Wanted current", value: `${l.milliamps} mA`, result: false }, { label: "Voltage left for the resistor", value: `${fmt(l.supply - l.forward)} V`, result: true }, { label: "Resistor", value: `${fmt(ledR(l))} Ω`, result: true }],
    verdict: `${fmt(l.supply - l.forward)} V ÷ ${l.milliamps} mA = ${fmt(ledR(l))} Ω.`,
    figure: { alt: `A ${l.supply} V supply, a resistor and a ${l.led} in a line.`, shapes: cards([{ label: `${l.supply} V supply`, ok: true }, { label: "Resistor", note: reveal ? `${fmt(ledR(l))} Ω` : "?", ok: true }, { label: l.led, note: `${l.forward} V at ${l.milliamps} mA`, ok: true }], false) } }),
  answer: l => `${fmt(ledR(l))} Ω`,
  distractors: l => [{ label: `${fmt(l.supply / l.milliamps * 1000)} Ω`, feedback: `That forgets the LED takes ${l.forward} V. Only ${fmt(l.supply - l.forward)} V is left for the resistor.` }, { label: `${fmt(l.forward / l.milliamps * 1000)} Ω`, feedback: `That uses the LED's own ${l.forward} V. The resistor drops the rest: ${l.supply} − ${l.forward} = ${fmt(l.supply - l.forward)} V.` }],
  construct: () => "Size a series resistor to protect an LED",
  prompt: l => `A ${l.led} needs ${l.forward} V and ${l.milliamps} mA. The supply is ${l.supply} V. What resistor goes in series?`,
  hints: l => [`The LED and resistor share the ${l.supply} V.`, "Resistor = its voltage ÷ current, with the current in amps."],
  right: l => `(${l.supply} − ${l.forward}) V ÷ ${fmt(l.milliamps / 1000)} A = ${fmt(ledR(l))} Ω.`,
  beats: l => [{ caption: `The ${l.led} uses ${l.forward} V of the ${l.supply} V supply.`, step: 2 }, { caption: `That leaves ${fmt(l.supply - l.forward)} V for the resistor.`, step: 4 }, { caption: `${fmt(l.supply - l.forward)} V at ${l.milliamps} mA needs ${fmt(ledR(l))} Ω.`, why: "Without the resistor nothing limits the current, and the LED overheats.", step: 0 }],
  claim: { type: "bigger_resistor_brighter", holds: () => false, make: l => ({ params: {}, prompt: `Someone says: “A bigger resistor than ${fmt(ledR(l))} Ω makes the ${l.led} brighter.” Is that right?`, yes: `No. More resistance lets less than ${l.milliamps} mA through, so the LED is dimmer.`, no: `Right. A bigger resistor cuts the current below ${l.milliamps} mA and dims the LED.` }) },
  reteach: l => [{ caption: `Subtract first: ${l.supply} − ${l.forward} = ${fmt(l.supply - l.forward)} V across the resistor. Then divide by ${fmt(l.milliamps / 1000)} A.`, why: "The resistor only sees the leftover voltage.", step: 0 }],
};

// Fault finding: in a series loop with one open part, the open part reads the full supply voltage.
const faultSchema = z.object({ circuit: name, volts: num.max(9), parts: z.array(name).length(3), broken: z.number().int().min(0).max(2) }).strict();
type Fault = z.infer<typeof faultSchema>;
const reading = (f: Fault, i: number) => i === f.broken ? f.volts : 0;
const fault: ForgeFocus<Fault> = {
  inputs: faultSchema,
  scenarios: { "open-lamp": { circuit: "three-lamp string", volts: 6, parts: ["Lamp 1", "Lamp 2", "Lamp 3"], broken: 1 }, "loose-wire": { circuit: "lamp and switch circuit", volts: 9, parts: ["Switch", "Lamp", "Wire joint"], broken: 2 }, "model-vs-meter": { circuit: "built resistor chain", volts: 9, parts: ["Resistor A", "Joint B", "Resistor C"], broken: 1 } },
  title: f => `Find the fault in the ${f.circuit}`,
  derive: (f, _g, reveal) => ({ rows: [{ label: "Supply", value: `${f.volts} V`, result: false }, ...f.parts.map((p, i) => ({ label: `Meter across ${p.toLowerCase()}`, value: `${reading(f, i)} V`, result: false })), { label: "Broken part", value: f.parts[f.broken]!, result: true }],
    verdict: `${f.parts[f.broken]} reads the whole ${f.volts} V, so the gap is there.`,
    figure: { alt: `Meter readings across three parts of the ${f.circuit}.`, shapes: cards(f.parts.map((p, i) => ({ label: p, note: `${reading(f, i)} V`, ok: i !== f.broken })), reveal) } }),
  answer: f => f.parts[f.broken]!,
  distractors: f => { const [a, b] = f.parts.filter((_, i) => i !== f.broken); const fb = (p: string) => `${p} reads 0 V. With no current anywhere, a working part has no voltage across it; the gap takes the full ${f.volts} V.`; return [{ label: a!, feedback: fb(a!) }, { label: b!, feedback: fb(b!) }]; },
  construct: () => "Use meter readings to locate an open circuit",
  prompt: f => `The ${f.circuit} does not work. A meter across each part reads as shown. Which part is broken?`,
  hints: f => ["With a gap, no current flows, so working parts have no voltage across them.", `Look for the part with the whole ${f.volts} V across it.`],
  right: f => `${f.parts[f.broken]} reads ${f.volts} V: the gap is inside it.`,
  beats: f => [{ caption: `The ${f.circuit} is dead. We measure across each part with the supply on.`, step: 4 }, { caption: "Two parts read 0 V; one reads the full supply.", step: 4 }, { caption: `The gap is in ${f.parts[f.broken]!.toLowerCase()}.`, why: "An open part is where the voltage has nowhere to go, so it all appears across the gap.", step: 0 }],
  claim: { type: "zero_volts_broken", holds: (f, p) => f.parts[f.broken] === p.name, make: f => { const p = f.parts.find((_, i) => i !== f.broken)!; return { params: { name: p }, prompt: `Someone says: “${p} reads 0 V, so ${p.toLowerCase()} must be the broken part.” Is that right?`, yes: `No. 0 V means no current is pushing through a working ${p.toLowerCase()}. The broken part is ${f.parts[f.broken]!.toLowerCase()}, which reads ${f.volts} V.`, no: `Right. The broken part reads the full ${f.volts} V: ${f.parts[f.broken]!.toLowerCase()}.` }; } },
  reteach: f => [{ caption: `Think of the gap as an open door: all ${f.volts} V pushes against it, and nothing is left for the other parts.`, why: "A big reading across one part in a dead circuit points to the gap.", step: 0 }],
};

// Logic: truth tables for two-input AND and OR control circuits.
const logicSchema = z.object({ device: name, gate: z.enum(["AND", "OR"]), inputs: z.tuple([name, name]) }).strict();
type Logic = z.infer<typeof logicSchema>;
const out = (l: Logic, a: boolean, b: boolean) => l.gate === "AND" ? a && b : a || b;
const combo = (l: Logic, a: boolean, b: boolean) => `${l.inputs[0]} ${a ? "on" : "off"}, ${l.inputs[1]} ${b ? "on" : "off"}`;
const logic: ForgeFocus<Logic> = {
  inputs: logicSchema,
  scenarios: { "and-gate": { device: "safety press", gate: "AND", inputs: ["Left button", "Right button"] }, "or-gate": { device: "doorbell", gate: "OR", inputs: ["Front button", "Back button"] }, "light-sensor": { device: "night light", gate: "AND", inputs: ["Dark sensor", "Power switch"] }, "temperature-alarm": { device: "fan alarm", gate: "OR", inputs: ["Heat sensor", "Test button"] } },
  title: l => `Control logic for a ${l.device}`,
  derive: (l, _g, reveal) => ({ rows: [{ label: "Rule", value: l.gate === "AND" ? `on only when ${l.inputs[0].toLowerCase()} and ${l.inputs[1].toLowerCase()} are both on` : `on when ${l.inputs[0].toLowerCase()} or ${l.inputs[1].toLowerCase()} is on`, result: false },
    ...([[false, false], [true, false], [false, true], [true, true]] as const).map(([a, b]) => ({ label: combo(l, a, b), value: out(l, a, b) ? "output on" : "output off", result: true }))],
    verdict: l.gate === "AND" ? "Only both inputs on turns it on." : "Only both inputs off keeps it off.",
    figure: { alt: `Truth table for the ${l.device}.`, shapes: cards(([[false, false], [true, false], [true, true]] as const).map(([a, b]) => ({ label: combo(l, a, b), note: reveal ? out(l, a, b) ? "on" : "off" : undefined, ok: out(l, a, b) })), reveal) } }),
  answer: l => l.gate === "AND" ? combo(l, true, true) : combo(l, false, false),
  distractors: l => l.gate === "AND" ? [{ label: combo(l, true, false), feedback: `One input is not enough for this ${l.device}: both must be on.` }, { label: combo(l, false, true), feedback: `${l.inputs[0]} is off, so the rule “both on” fails.` }]
    : [{ label: combo(l, true, false), feedback: `${l.inputs[0]} on is enough to turn the ${l.device} on.` }, { label: combo(l, true, true), feedback: "With both on, the output is certainly on: either one is enough." }],
  construct: () => "Read a truth table to predict a control circuit",
  prompt: l => l.gate === "AND" ? `The ${l.device} runs only when ${l.inputs[0].toLowerCase()} and ${l.inputs[1].toLowerCase()} are both on. Which input setting turns it on?` : `The ${l.device} sounds when ${l.inputs[0].toLowerCase()} or ${l.inputs[1].toLowerCase()} is on. Which input setting keeps it quiet?`,
  hints: l => ["List all four on/off settings for the two inputs.", l.gate === "AND" ? "AND needs every input on." : "OR needs at least one input on; the only off case has none."],
  right: l => l.gate === "AND" ? `${combo(l, true, true)} is the one setting where both are on.` : `${combo(l, false, false)} is the only setting with no input on.`,
  beats: l => [{ caption: `The ${l.device} has two inputs: ${l.inputs[0].toLowerCase()} and ${l.inputs[1].toLowerCase()}.`, step: 1 }, { caption: "We fill in the output for all four settings.", step: 5 }, { caption: l.gate === "AND" ? "Only one row is on: both inputs on." : "Only one row is off: both inputs off.", why: l.gate === "AND" ? "Safety designs use AND so that two separate things must be true." : "Alarms use OR so any one warning is enough.", step: 0 }],
  claim: { type: "gate_rule", holds: (l, p) => out(l, p.a === 1, p.b === 1) === (p.expect === 1), make: l => l.gate === "AND"
    ? { params: { a: 1, b: 0, expect: 1 }, prompt: `Someone says: “${combo(l, true, false)} is enough to run the ${l.device}.” Is that right?`, yes: `No. The rule needs both inputs on, and ${l.inputs[1].toLowerCase()} is off.`, no: `Right. With ${l.inputs[1].toLowerCase()} off, the AND rule keeps it off.` }
    : { params: { a: 1, b: 0, expect: 0 }, prompt: `Someone says: “The ${l.device} stays quiet unless both inputs are on.” Is that right?`, yes: `No. ${combo(l, true, false)} already sounds it: one input is enough.`, no: `Right. Any one input sounds it.` } },
  reteach: l => [{ caption: `Read the table row for ${combo(l, true, false).toLowerCase()}: the output is ${out(l, true, false) ? "on" : "off"}.`, why: "The table settles it row by row.", step: 0 }],
};

// RC charging: after one time constant (R × C) a capacitor reaches about 63% of the supply.
const rcSchema = z.object({ circuit: name, supply: num.max(9), kOhms: num, microfarads: num }).strict();
type RC = z.infer<typeof rcSchema>;
const tau = (r: RC) => r.kOhms * r.microfarads / 1000;
const at1 = (r: RC) => Math.round(r.supply * (1 - Math.exp(-1)) * 10) / 10;
const rcCharge: ForgeFocus<RC> = {
  inputs: rcSchema,
  scenarios: { "rc-small": { circuit: "timer circuit", supply: 5, kOhms: 10, microfarads: 100 }, "rc-large": { circuit: "slow fade circuit", supply: 9, kOhms: 100, microfarads: 100 }, "rc-medium": { circuit: "delay circuit", supply: 6, kOhms: 20, microfarads: 100 } },
  title: r => `Charging the capacitor in a ${r.circuit}`,
  derive: (r, _g, reveal) => ({ rows: [{ label: "Supply", value: `${r.supply} V`, result: false }, { label: "Resistor and capacitor", value: `${r.kOhms} kΩ and ${r.microfarads} µF`, result: false }, { label: "Time constant", value: `${fmt(tau(r))} s`, result: true }, { label: "Voltage after one time constant", value: `${fmt(at1(r))} V`, result: true }],
    verdict: `After ${fmt(tau(r))} s the capacitor is at about 63%: ${fmt(at1(r))} V.`,
    figure: { alt: "A charging curve that rises quickly then levels off.", shapes: [{ t: "line", x1: 30, y1: 150, x2: 310, y2: 150, tone: "ink" }, { t: "line", x1: 30, y1: 150, x2: 30, y2: 10, tone: "ink" }, { t: "line", x1: 30, y1: 30, x2: 310, y2: 30, tone: "muted" }, ...[0, 1, 2, 3, 4, 5].map(k => ({ t: "circle" as const, cx: 30 + k * 50, cy: Math.round(150 - 120 * (1 - Math.exp(-k))), r: 3, tone: "accent" as const })), ...(reveal ? [{ t: "text" as const, x: 84, y: 60, s: `${fmt(at1(r))} V at ${fmt(tau(r))} s`, tone: "good" as const }] : [])] } }),
  answer: r => `${fmt(at1(r))} V`,
  distractors: r => [{ label: `${r.supply} V`, feedback: `The capacitor slows as it fills. After one time constant it has about 63% of ${r.supply} V, and it is nearly full only after about five.` }, { label: `${fmt(r.supply / 2)} V`, feedback: "Half is reached sooner, at about 0.7 time constants; the curve is not a straight line." }],
  construct: () => "Predict a capacitor's charge with the time constant",
  prompt: r => `A ${r.kOhms} kΩ resistor charges a ${r.microfarads} µF capacitor from ${r.supply} V. What is its voltage after one time constant?`,
  hints: r => [`Time constant = R × C = ${r.kOhms * 1000} Ω × ${fmt(r.microfarads / 1e6)} F.`, "After one time constant it is about 63% charged."],
  right: r => `τ = ${fmt(tau(r))} s, and 63% of ${r.supply} V is about ${fmt(at1(r))} V.`,
  beats: r => [{ caption: `R × C = ${fmt(tau(r))} s for this ${r.circuit}.`, step: 3 }, { caption: "The voltage rises fast at first, then slower as the capacitor fills.", step: 3 }, { caption: `At ${fmt(tau(r))} s it reaches about ${fmt(at1(r))} V.`, why: "Charging current falls as the capacitor's voltage gets closer to the supply.", step: 0 }],
  claim: {
    type: "full_after_two",
    holds: () => false,
    make: r => ({
      params: {},
      prompt: `Someone says: “The capacitor is full after two time constants, ${fmt(tau(r) * 2)} s.” Is that right?`,
      yes: `No. After two time constants it is about 86%, ${fmt(Math.round(r.supply * (1 - Math.exp(-2)) * 10) / 10)} V; it keeps creeping up.`,
      no: `Right. It is at about 86% then; nearly full takes about five time constants.`,
    }),
  },
  reteach: r => [{ caption: `Each time constant closes about 63% of the gap that is left: ${fmt(at1(r))} V after one, ${fmt(Math.round(r.supply * (1 - Math.exp(-2)) * 10) / 10)} V after two.`, why: "The gap shrinks by the same fraction each step.", step: 0 }],
};

// Oscilloscope: period = divisions × time per division; frequency = 1 ÷ period.
const scopeSchema = z.object({ signal: name, shape: z.enum(["sine", "square"]), periodDivs: num, msPerDiv: num, peakDivs: num, voltsPerDiv: num }).strict();
type Scope = z.infer<typeof scopeSchema>;
const periodMs = (s: Scope) => s.periodDivs * s.msPerDiv, hz = (s: Scope) => 1000 / periodMs(s);
const scope: ForgeFocus<Scope> = {
  inputs: scopeSchema,
  scenarios: { "scope-sine-a": { signal: "tone generator", shape: "sine", periodDivs: 4, msPerDiv: 1, peakDivs: 3, voltsPerDiv: 2 }, "scope-sine-b": { signal: "slow sine signal", shape: "sine", periodDivs: 5, msPerDiv: 2, peakDivs: 2, voltsPerDiv: 1 }, "scope-square": { signal: "clock signal", shape: "square", periodDivs: 2, msPerDiv: 0.5, peakDivs: 2.5, voltsPerDiv: 2 } },
  title: s => `Read the ${s.signal} on the scope`,
  derive: (s, _g, reveal) => ({ rows: [{ label: "One full cycle", value: `${s.periodDivs} squares across`, result: false }, { label: "Time per square", value: `${s.msPerDiv} ms`, result: false }, { label: "Peak height", value: `${s.peakDivs} squares at ${s.voltsPerDiv} V each`, result: false }, { label: "Period", value: `${fmt(periodMs(s))} ms`, result: true }, { label: "Frequency", value: `${fmt(hz(s))} Hz`, result: true }, { label: "Peak voltage", value: `${fmt(s.peakDivs * s.voltsPerDiv)} V`, result: true }],
    verdict: `Period ${fmt(periodMs(s))} ms, so frequency ${fmt(hz(s))} Hz.`,
    figure: { alt: `A ${s.shape} wave with one cycle ${s.periodDivs} squares wide.`, shapes: [{ t: "line", x1: 10, y1: 80, x2: 310, y2: 80, tone: "muted" }, { t: "poly", points: s.shape === "square" ? [10, 80, 10, 40, 60, 40, 60, 120, 110, 120, 110, 40, 160, 40, 160, 120, 210, 120] : [10, 80, 35, 40, 60, 80, 85, 120, 110, 80, 135, 40, 160, 80, 185, 120, 210, 80], tone: "accent" }, ...(reveal ? [{ t: "text" as const, x: 220, y: 30, s: `${fmt(hz(s))} Hz`, tone: "good" as const }] : [])] } }),
  answer: s => `${fmt(hz(s))} Hz`,
  distractors: s => [{ label: `${fmt(periodMs(s))} Hz`, feedback: `${fmt(periodMs(s))} ms is the period. Frequency is cycles per second: 1000 ÷ ${fmt(periodMs(s))}.` }, { label: `${fmt(hz(s) * 2)} Hz`, feedback: `That counts half a cycle. One full cycle is ${s.periodDivs} squares: up, down and back to the start.` }],
  construct: () => "Read period and frequency from an oscilloscope",
  prompt: s => `On the scope, one full cycle of the ${s.signal} spans ${s.periodDivs} squares at ${s.msPerDiv} ms per square. What is its frequency?`,
  hints: s => [`Period = ${s.periodDivs} × ${s.msPerDiv} ms.`, "Frequency = 1000 ÷ period in ms, in hertz."],
  right: s => `Period ${fmt(periodMs(s))} ms, so ${fmt(hz(s))} cycles each second.`,
  beats: s => [{ caption: `One full cycle is ${s.periodDivs} squares wide.`, step: 1 }, { caption: `At ${s.msPerDiv} ms per square, the period is ${fmt(periodMs(s))} ms.`, step: 4 }, { caption: `That is ${fmt(hz(s))} Hz.`, why: "Frequency counts how many full cycles fit in one second.", step: 0 }],
  claim: { type: "taller_faster", holds: () => false, make: s => ({ params: {}, prompt: `Someone says: “If the ${s.signal} were taller on the screen, its frequency would be higher.” Is that right?`, yes: `No. Height shows voltage, ${fmt(s.peakDivs * s.voltsPerDiv)} V here. Frequency comes only from the width of a cycle.`, no: "Right. Height is voltage; width across the screen is time." }) },
  reteach: s => [{ caption: `Measure across, not up: ${s.periodDivs} squares × ${s.msPerDiv} ms = ${fmt(periodMs(s))} ms.`, why: "The horizontal axis is time.", step: 0 }],
};

export const CIRCUIT_FOCUSES = { closed_loop: closedLoop, series_parallel: seriesParallel, ohms_law: ohmsLaw, led_resistor: ledResistor, fault, logic, rc_charge: rcCharge, scope };
export const circuitModelSchema = forgeModelSchemaForKind("forge_circuit", CIRCUIT_FOCUSES);
