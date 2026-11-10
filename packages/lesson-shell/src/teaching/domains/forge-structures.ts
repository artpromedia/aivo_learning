import { z } from "zod";
import { fmt, forgeModelSchemaForKind, type ForgeDerived, type ForgeFocus, type ForgeGradeBand, type ForgeShape } from "./forge-schema.js";

const name = z.string().min(1).max(40);
const num = z.number().finite();
const simple = (g: ForgeGradeBand) => g === "prek2";
type Pair = [{ label: string; feedback: string }, { label: string; feedback: string }];
const maxBy = <T,>(xs: readonly T[], f: (x: T) => number) => [...xs].sort((a, b) => f(b) - f(a))[0]!;
const tone = (reveal: boolean, ok: boolean) => reveal ? ok ? "good" as const : "bad" as const : "muted" as const;
function bars(items: { label: string; value: number; ok: boolean }[], unit: string, reveal: boolean): ForgeShape[] {
  const top = Math.max(...items.map(i => i.value), 1);
  return items.flatMap((it, i) => [
    { t: "text" as const, x: 4, y: 24 + i * 44, s: it.label.slice(0, 40), tone: "ink" as const },
    { t: "rect" as const, x: 4, y: 30 + i * 44, w: reveal ? Math.max(4, Math.round(it.value / top * 300)) : 300, h: 12, tone: tone(reveal, it.ok) },
    ...(reveal ? [{ t: "text" as const, x: 250, y: 24 + i * 44, s: `${fmt(it.value)} ${unit}`.slice(0, 40), tone: "ink" as const }] : []),
  ]);
}

// Stability: a tower stands while its balance point stays over its base.
const towerSchema = z.object({ object: name, unit: z.string().min(1).max(10), options: z.array(z.object({ name, base: num.positive(), offset: num.min(0), height: num.positive() }).strict()).length(3) }).strict();
type Towers = z.infer<typeof towerSchema>;
type Tower = Towers["options"][number];
const stands = (o: Tower) => o.offset <= o.base / 2;
const standing = (t: Towers) => t.options.filter(stands);
const stability: ForgeFocus<Towers> = {
  inputs: towerSchema,
  scenarios: {
    "block-tower-feet": { object: "block tower", unit: "cm", options: [{ name: "Narrow tower", base: 4, offset: 3, height: 30 }, { name: "Wide-foot tower", base: 12, offset: 3, height: 30 }, { name: "Tall thin tower", base: 4, offset: 5, height: 40 }] },
    "leaning-tower": { object: "straw tower", unit: "cm", options: [{ name: "Leans 4 cm", base: 10, offset: 4, height: 50 }, { name: "Leans 7 cm", base: 10, offset: 7, height: 50 }, { name: "Narrow, leans 4 cm", base: 6, offset: 4, height: 60 }] },
    "shake-table-tower": { object: "tower on a shake table", unit: "cm", options: [{ name: "Narrow base", base: 6, offset: 4, height: 40 }, { name: "Wide base", base: 14, offset: 4, height: 40 }, { name: "Heavy top", base: 8, offset: 6, height: 40 }] },
    "cantilever-deck": { object: "deck reaching out from a table", unit: "cm", options: [{ name: "Short reach", base: 8, offset: 3, height: 10 }, { name: "Long reach", base: 8, offset: 6, height: 10 }, { name: "No back weight", base: 8, offset: 5, height: 10 }] },
  },
  title: t => `Will the ${t.object} stay up?`,
  derive: (t, g, reveal): ForgeDerived => ({
    rows: [...t.options.map(o => ({ label: o.name, value: `base ${o.base} ${t.unit} wide; balance point ${o.offset} ${t.unit} from the middle`, result: false })),
      ...t.options.map(o => ({ label: `${o.name} ${simple(g) ? "stays up" : "is stable"}`, value: stands(o) ? `yes, ${fmt(o.base / 2 - o.offset)} ${t.unit} to spare` : `no, ${fmt(o.offset - o.base / 2)} ${t.unit} past the edge`, result: true }))],
    verdict: `${standing(t).map(o => o.name).join(", ")} keeps its balance point over its base.`,
    figure: { alt: `Three ${t.object} models with their base widths and balance points.`, shapes: t.options.flatMap((o, i) => {
      const cx = 55 + i * 105, w = o.base * 6, h = Math.min(110, o.height * 2);
      return [{ t: "rect" as const, x: cx - w / 2, y: 150 - h, w, h, tone: tone(reveal, stands(o)) }, { t: "line" as const, x1: cx + o.offset * 6, y1: 150 - h, x2: cx + o.offset * 6, y2: 156, tone: "accent" as const }, { t: "line" as const, x1: 0, y1: 156, x2: 320, y2: 156, tone: "ink" as const }, { t: "text" as const, x: cx - 40, y: 172, s: o.name.slice(0, 18), tone: "ink" as const }];
    }) } }),
  answer: t => standing(t)[0]!.name,
  distractors: t => {
    const [a, b] = t.options.filter(o => !stands(o));
    const fb = (o: Tower) => `${o.name}'s balance point is ${o.offset} ${t.unit} from the middle, but its base only reaches ${fmt(o.base / 2)} ${t.unit} each way, so it tips.`;
    return [{ label: a!.name, feedback: fb(a!) }, { label: b!.name, feedback: fb(b!) }];
  },
  construct: g => simple(g) ? "A tower stays up when its middle is over its feet" : "Keep the balance point over the base",
  prompt: (t, g) => `Each ${t.object} leans a little. Which one ${simple(g) ? "stays up" : "stays standing"}?`,
  hints: t => ["Find half of each base: that is how far the base reaches from the middle.", `Compare it with how far the balance point has moved, in ${t.unit}.`],
  right: t => `${standing(t)[0]!.name} has its balance point ${standing(t)[0]!.offset} ${t.unit} out, inside its ${fmt(standing(t)[0]!.base / 2)} ${t.unit} half-base.`,
  beats: (t, g) => [
    { caption: `Three ${t.object} models. We measured each base and where its balance point sits.`, step: 3 },
    { caption: simple(g) ? "Look from the side: is the balance line still over the feet?" : "Half the base is how far the support reaches from the middle.", step: 3 },
    { caption: `${standing(t)[0]!.name} keeps its balance point over the base, so it stays up.`, why: "If the balance point moves past the edge of the base, the weight turns the tower over that edge.", step: 0 },
  ],
  claim: { type: "lean_means_fall", holds: (t, p) => !stands(t.options.find(o => o.name === p.name)!), make: t => {
    const o = standing(t)[0]!;
    return { params: { name: o.name }, prompt: `Someone says: “${o.name} leans, so it will fall over.” Is that right?`,
      yes: `No. ${o.name} leans ${o.offset} ${t.unit}, but its base reaches ${fmt(o.base / 2)} ${t.unit} from the middle, so it stays up.`,
      no: `Right. A lean only tips it when the balance point passes the base edge, and ${o.name} still has ${fmt(o.base / 2 - o.offset)} ${t.unit} to spare.` };
  } },
  reteach: t => [{ caption: `Draw a line straight down from the balance point. For ${standing(t)[0]!.name} it lands on the base; for the others it lands past the edge.`, why: "Leaning is fine until the line leaves the base.", step: 0 }],
  themes: { trains: { label: "Train version", nouns: { "block tower": "train-signal tower", "straw tower": "train-signal mast" } } },
};

// Frame shapes: a pin-jointed frame is rigid when members ≥ 2 × joints − 3.
const frameSchema = z.object({ use: name, frames: z.array(z.object({ name, joints: z.number().int().min(3).max(12), members: z.number().int().min(3).max(24) }).strict()).length(3) }).strict();
type Frames = z.infer<typeof frameSchema>;
type Frame = Frames["frames"][number];
const rigid = (f: Frame) => f.members >= 2 * f.joints - 3;
const shapes: ForgeFocus<Frames> = {
  inputs: frameSchema,
  scenarios: {
    "square-vs-triangle": { use: "stick frame", frames: [{ name: "Square", joints: 4, members: 4 }, { name: "Triangle", joints: 3, members: 3 }, { name: "Pentagon", joints: 5, members: 5 }] },
    "braced-gate": { use: "garden gate", frames: [{ name: "Open gate", joints: 4, members: 4 }, { name: "Gate with a diagonal", joints: 4, members: 5 }, { name: "Gate with corner pieces", joints: 6, members: 7 }] },
    "shelf-frame": { use: "shelf frame", frames: [{ name: "Tall open frame", joints: 6, members: 7 }, { name: "Both bays braced", joints: 6, members: 9 }, { name: "Three open bays", joints: 8, members: 10 }] },
  },
  title: f => `Which ${f.use} keeps its shape?`,
  derive: (f, g, reveal) => ({
    rows: [...f.frames.map(x => ({ label: x.name, value: `${x.joints} corners, ${x.members} sticks`, result: false })),
      ...f.frames.map(x => ({ label: `${x.name} when pushed`, value: rigid(x) ? "keeps its shape" : simple(g) ? "wobbles" : `changes shape: needs ${2 * x.joints - 3} sticks`, result: true }))],
    verdict: `${f.frames.filter(rigid).map(x => x.name).join(", ")} is made of triangles, so it keeps its shape.`,
    figure: { alt: `Three frames: ${f.frames.map(x => `${x.name}, ${x.members} sticks`).join("; ")}.`, shapes: f.frames.flatMap((x, i) => {
      const cx = 55 + i * 105, sides = Math.min(x.joints, 6), pts: number[] = [];
      for (let k = 0; k < sides; k++) pts.push(Math.round(cx + 40 * Math.sin(2 * Math.PI * k / sides)), Math.round(80 - 40 * Math.cos(2 * Math.PI * k / sides)));
      return [{ t: "poly" as const, points: pts, tone: tone(reveal, rigid(x)) }, { t: "text" as const, x: cx - 45, y: 150, s: x.name.slice(0, 22), tone: "ink" as const }];
    }) } }),
  answer: f => f.frames.find(rigid)!.name,
  distractors: (f, g) => {
    const [a, b] = f.frames.filter(x => !rigid(x));
    const fb = (x: Frame) => simple(g) ? `${x.name} has a shape with four or more sides and no cross stick, so its corners can fold.` : `${x.name} has ${x.members} sticks for ${x.joints} corners; it needs ${2 * x.joints - 3} to lock every corner, so it folds.`;
    return [{ label: a!.name, feedback: fb(a!) }, { label: b!.name, feedback: fb(b!) }];
  },
  construct: g => simple(g) ? "Triangles keep a frame from wobbling" : "Triangulate a frame so it keeps its shape",
  prompt: f => `We push the side of each ${f.use}. Which one keeps its shape?`,
  hints: g2 => [`Look for triangles: a triangle cannot change shape without a stick changing length.`, `A four-sided bay needs a cross stick to become two triangles (${g2.use}).`],
  right: f => `${f.frames.find(rigid)!.name} is all triangles, so a push cannot fold its corners.`,
  beats: (f, g) => [
    { caption: `Three ${f.use} designs. We will push each one from the side.`, step: 3 },
    { caption: simple(g) ? "Count the sides of each space inside the frame." : "Count corners and sticks: a rigid flat frame needs 2 × corners − 3 sticks.", step: 3 },
    { caption: `${f.frames.find(rigid)!.name} is made of triangles and keeps its shape.`, why: "A triangle's angles are fixed by its three side lengths, so it cannot fold.", step: 0 },
  ],
  claim: { type: "more_members_rigid", holds: (f, p) => rigid(f.frames.find(x => x.name === p.name)!), make: f => {
    const x = maxBy(f.frames.filter(y => !rigid(y)), y => y.members), r = f.frames.find(rigid)!;
    return { params: { name: x.name }, prompt: `Someone says: “${x.name} has more sticks than ${r.name}, so it must be steadier.” Is that right?`,
      yes: `No. ${x.name} has ${x.members} sticks but still has a bay with no cross stick, so it folds; ${r.name} has fewer sticks, all in triangles.`,
      no: `Right. Where the sticks go matters more than how many: ${x.name} still has an open bay, ${r.name} has none.` };
  } },
  reteach: f => [{ caption: `Push a square corner and it leans into a diamond. Add one cross stick and the square becomes two triangles, like ${f.frames.find(rigid)!.name}.`, why: "Bracing works by making triangles, not by adding weight.", step: 0 }],
};

// Beam: a point load P at a from the left on span L.
const beamSchema = z.object({ beam: name, unit: z.enum(["cm", "m"]), span: num.positive(), load: num.positive(), positions: z.array(num.positive()).length(3) }).strict();
type Beam = z.infer<typeof beamSchema>;
const reactions = (b: Beam, a: number) => ({ left: b.load * (b.span - a) / b.span, right: b.load * a / b.span });
const moment = (b: Beam, a: number) => reactions(b, a).left * a;
const worst = (b: Beam) => maxBy(b.positions, a => moment(b, a));
const at = (b: Beam, a: number) => `${fmt(a)} ${b.unit} from the left end`;
const beam: ForgeFocus<Beam> = {
  inputs: beamSchema,
  scenarios: {
    "plank-bridge": { beam: "plank bridge", unit: "cm", span: 120, load: 20, positions: [20, 60, 100] },
    "shelf-beam": { beam: "shelf board", unit: "cm", span: 90, load: 30, positions: [15, 45, 70] },
    "footbridge": { beam: "footbridge", unit: "m", span: 8, load: 600, positions: [2, 4, 7] },
  },
  title: b => `Where does the ${b.beam} bend most?`,
  derive: (b, _g, reveal) => ({
    rows: [{ label: "Span between supports", value: `${b.span} ${b.unit}`, result: false }, { label: "Load", value: `${b.load} N`, result: false },
      ...b.positions.map(a => { const r = reactions(b, a); return { label: `Load ${at(b, a)}`, value: `supports push up ${fmt(r.left)} N and ${fmt(r.right)} N; bending ${fmt(moment(b, a))} N·${b.unit}`, result: true }; })],
    verdict: `The beam bends most with the load ${at(b, worst(b))}, nearest the middle.`,
    figure: { alt: `A ${b.beam} on two supports ${b.span} ${b.unit} apart with three load positions.`, shapes: [
      { t: "line", x1: 20, y1: 80, x2: 300, y2: 80, tone: "ink" }, { t: "poly", points: [20, 80, 12, 96, 28, 96], tone: "ink" }, { t: "poly", points: [300, 80, 292, 96, 308, 96], tone: "ink" },
      ...b.positions.flatMap((a, i) => { const x = 20 + a / b.span * 280; return [{ t: "arrow" as const, x1: x, y1: 40, x2: x, y2: 78, tone: reveal && a === worst(b) ? "bad" as const : "accent" as const }, { t: "text" as const, x: x - 10, y: 30 - (i % 2) * 12, s: `${fmt(a)} ${b.unit}`, tone: "ink" as const }]; }),
      ...(reveal ? [0, 1, 2].map(i => ({ t: "arrow" as const, x1: i === 0 ? 20 : 300, y1: 120, x2: i === 0 ? 20 : 300, y2: 98, tone: "good" as const })).slice(0, 2) : [])] } }),
  answer: b => `Load ${at(b, worst(b))}`,
  distractors: b => [
    { label: `Load ${at(b, b.positions[0]!)}`, feedback: `Near a support, that support takes most of the ${b.load} N straight down, so bending is only ${fmt(moment(b, b.positions[0]!))} N·${b.unit}.` },
    { label: "Every position bends it the same", feedback: `The same ${b.load} N gives ${b.positions.map(a => fmt(moment(b, a))).join(", ")} N·${b.unit} of bending at the three spots, so position matters.` },
  ],
  construct: () => "Find how load position changes support forces and bending",
  prompt: b => `A ${b.load} N load can sit at three spots on a ${b.span} ${b.unit} ${b.beam}. Where does it bend the beam most?`,
  hints: b => [`The two supports share the ${b.load} N. The nearer support takes more.`, "Bending at the load is the left support force times its distance from the left end."],
  right: b => `With the load ${at(b, worst(b))}, bending reaches ${fmt(moment(b, worst(b)))} N·${b.unit}, the most of the three.`,
  beats: b => [
    { caption: `The ${b.beam} spans ${b.span} ${b.unit} and carries ${b.load} N.`, step: 2 },
    { caption: `With the load ${at(b, b.positions[0]!)}, the left support pushes up ${fmt(reactions(b, b.positions[0]!).left)} N and the right ${fmt(reactions(b, b.positions[0]!).right)} N.`, step: 3 },
    { caption: `Bending is largest when the load is nearest the middle: ${at(b, worst(b))}.`, why: "Near the middle, each support force acts over a long distance, so the turning effect on the beam is greatest.", step: 0 },
  ],
  claim: { type: "near_support_most", holds: (b, p) => worst(b) === Number(p.position), make: b => ({ params: { position: b.positions[0]! },
    prompt: `Someone says: “Putting the load ${at(b, b.positions[0]!)}, close to a support, bends the beam the most.” Is that right?`,
    yes: `No. There the bending is ${fmt(moment(b, b.positions[0]!))} N·${b.unit}; ${at(b, worst(b))} it is ${fmt(moment(b, worst(b)))} N·${b.unit}.`,
    no: `Right. Close to a support the load goes almost straight into it, so bending is only ${fmt(moment(b, b.positions[0]!))} N·${b.unit}.` }) },
  reteach: b => [{ caption: `Slide the ${b.load} N from the end toward the middle: the bending grows from ${fmt(moment(b, b.positions[0]!))} to ${fmt(moment(b, worst(b)))} N·${b.unit}.`, why: "Support forces stay balanced, but their lever distance to the load changes.", step: 0 }],
};

// Truss: a king-post roof with rise:half-span = 3:4, load P at the peak.
const trussSchema = z.object({ roof: name, load: num.positive(), rise: num.positive(), half: num.positive() }).strict().refine(t => t.rise * 4 === t.half * 3, "3-4-5 geometry");
type Truss = z.infer<typeof trussSchema>;
const tie = (t: Truss) => t.load / 2 * t.half / t.rise, rafter = (t: Truss) => t.load / 2 * Math.hypot(t.rise, t.half) / t.rise;
const truss: ForgeFocus<Truss> = {
  inputs: trussSchema,
  scenarios: {
    "king-post-60": { roof: "model roof truss", load: 60, rise: 3, half: 4 },
    "king-post-120": { roof: "shed roof truss", load: 120, rise: 30, half: 40 },
    "roof-truss-240": { roof: "garage roof truss", load: 240, rise: 1.5, half: 2 },
  },
  title: t => `Forces in a ${t.roof}`,
  derive: (t, _g, reveal) => ({
    rows: [{ label: "Load at the peak", value: `${t.load} N`, result: false }, { label: "Rise and half-span", value: `${t.rise} and ${t.half} (3 to 4)`, result: false },
      { label: "Each support pushes up", value: `${fmt(t.load / 2)} N`, result: true }, { label: "Each slanted rafter", value: `${fmt(rafter(t))} N, squeezed (compression)`, result: true }, { label: "Bottom tie", value: `${fmt(tie(t))} N, stretched (tension)`, result: true }],
    verdict: `The rafters push with ${fmt(rafter(t))} N each and the tie pulls with ${fmt(tie(t))} N.`,
    figure: { alt: `A triangle truss with a ${t.load} N load at its peak.`, shapes: [
      { t: "line", x1: 40, y1: 140, x2: 160, y2: 50, tone: reveal ? "bad" : "ink" }, { t: "line", x1: 160, y1: 50, x2: 280, y2: 140, tone: reveal ? "bad" : "ink" }, { t: "line", x1: 40, y1: 140, x2: 280, y2: 140, tone: reveal ? "good" : "ink" },
      { t: "arrow", x1: 160, y1: 8, x2: 160, y2: 46, tone: "accent" }, { t: "text", x: 168, y: 24, s: `${t.load} N`, tone: "ink" },
      ...(reveal ? [{ t: "text" as const, x: 60, y: 88, s: `${fmt(rafter(t))} N push`, tone: "ink" as const }, { t: "text" as const, x: 130, y: 158, s: `${fmt(tie(t))} N pull`, tone: "ink" as const }] : [])] } }),
  answer: t => `${fmt(tie(t))} N, stretched (tension)`,
  distractors: t => [
    { label: `${fmt(tie(t))} N, squeezed (compression)`, feedback: `The rafters try to spread their feet apart; the tie holds them in, so it is being pulled, not pushed.` },
    { label: `${fmt(t.load / 2)} N, stretched (tension)`, feedback: `${fmt(t.load / 2)} N is only the upward push at each support. The tie force comes from the slope: ${fmt(t.load / 2)} × ${t.half} ÷ ${t.rise}.` },
  ],
  construct: () => "Use a joint's balance to find tension and compression in a truss",
  prompt: t => `A ${t.roof} carries ${t.load} N at its peak. Rise and half-span are ${t.rise} and ${t.half}. What does the bottom tie carry?`,
  hints: t => [`Each support pushes up half the load: ${fmt(t.load / 2)} N.`, `At a support joint, sideways force over upward force equals half-span over rise: ${t.half} ÷ ${t.rise}.`],
  right: t => `At each support, ${fmt(t.load / 2)} N × ${t.half} ÷ ${t.rise} = ${fmt(tie(t))} N, and the tie is pulled.`,
  beats: t => [
    { caption: `The ${t.roof} carries ${t.load} N at the peak. Its sides slope 3 up for every 4 across.`, step: 2 },
    { caption: `By symmetry each support pushes up ${fmt(t.load / 2)} N.`, step: 3 },
    { caption: `At a support joint the rafter must supply that ${fmt(t.load / 2)} N upward, so it carries ${fmt(rafter(t))} N along its slope and is squeezed.`, step: 4 },
    { caption: `The rafter also pushes outward; the tie pulls back with ${fmt(tie(t))} N, so it is in tension.`, why: "A joint is balanced only when every push and pull cancels, up-down and side-to-side.", step: 0 },
  ],
  claim: { type: "all_members_push", holds: () => false, make: t => ({ params: {}, prompt: `Someone says: “Every bar in a loaded roof truss is being squeezed.” Is that right for this ${t.roof}?`,
    yes: `No. The rafters are squeezed with ${fmt(rafter(t))} N, but the bottom tie is stretched with ${fmt(tie(t))} N to stop the feet spreading.`,
    no: `Right. The tie is in tension, ${fmt(tie(t))} N; a rope could do its job, but not a rafter's.` }) },
  reteach: t => [{ caption: `Imagine cutting the tie: the rafter feet slide apart. The tie was pulling them together with ${fmt(tie(t))} N.`, why: "Ask what would happen if the member vanished to tell pull from push.", step: 0 }],
};

// Stress and safety factor: stress = force ÷ area; safety factor = strength ÷ stress.
const stressSchema = z.object({ part: name, required: num.positive(), cases: z.array(z.object({ name, force: num.positive() }).strict()).length(2), options: z.array(z.object({ name, area: num.positive(), strength: num.positive() }).strict()).length(3) }).strict();
type Stress = z.infer<typeof stressSchema>;
type Member = Stress["options"][number];
const design = (s: Stress) => Math.max(...s.cases.map(c => c.force));
const sf = (s: Stress, o: Member) => o.strength / (design(s) / o.area);
const okMembers = (s: Stress) => s.options.filter(o => sf(s, o) >= s.required);
const stress: ForgeFocus<Stress> = {
  inputs: stressSchema,
  scenarios: {
    "column-wood": { part: "porch column", required: 2, cases: [{ name: "Roof weight", force: 12000 }, { name: "Wind push", force: 8000 }], options: [{ name: "Pine, 900 mm²", area: 900, strength: 30 }, { name: "Oak, 400 mm²", area: 400, strength: 50 }, { name: "Pine, 625 mm²", area: 625, strength: 30 }] },
    "tensile-strips": { part: "hanging strap", required: 1.5, cases: [{ name: "Steady pull", force: 600 }, { name: "Quick tug", force: 450 }], options: [{ name: "Nylon, 10 mm²", area: 10, strength: 80 }, { name: "Steel wire, 2 mm²", area: 2, strength: 400 }, { name: "Cotton cord, 20 mm²", area: 20, strength: 50 }] },
    "shelter-member": { part: "shelter roof bar", required: 2, cases: [{ name: "Wind", force: 4000 }, { name: "Snow", force: 6000 }], options: [{ name: "Aluminium, 40 mm²", area: 40, strength: 200 }, { name: "Steel, 60 mm²", area: 60, strength: 250 }, { name: "Wood, 400 mm²", area: 400, strength: 20 }] },
  },
  title: s => `Size the ${s.part}`,
  derive: (s, _g, reveal) => ({
    rows: [...s.cases.map(c => ({ label: `${c.name} case`, value: `${c.force} N`, result: false })), { label: "Required safety factor", value: `at least ${s.required}`, result: false },
      ...s.options.map(o => ({ label: o.name, value: `strength ${o.strength} N/mm²`, result: false })),
      ...s.options.map(o => ({ label: `${o.name} check`, value: `stress ${fmt(design(s) / o.area)} N/mm²; safety factor ${fmt(sf(s, o))}`, result: true }))],
    verdict: `${okMembers(s).map(o => o.name).join(", ")} meets a safety factor of ${s.required} in the ${s.cases.find(c => c.force === design(s))!.name.toLowerCase()} case.`,
    figure: { alt: `Safety factors for ${s.options.map(o => o.name).join(", ")}.`, shapes: bars(s.options.map(o => ({ label: o.name, value: sf(s, o), ok: sf(s, o) >= s.required })), "SF", reveal) } }),
  answer: s => okMembers(s)[0]!.name,
  distractors: s => {
    const strongest = maxBy(s.options.filter(o => sf(s, o) < s.required), o => o.strength), other = s.options.find(o => o !== strongest && sf(s, o) < s.required)!;
    return [{ label: strongest.name, feedback: `It is the strongest material, but ${design(s)} N on ${strongest.area} mm² is ${fmt(design(s) / strongest.area)} N/mm², a safety factor of only ${fmt(sf(s, strongest))}.` },
      { label: other.name, feedback: `It would carry the load, with a safety factor of ${fmt(sf(s, other))}, but the brief asks for at least ${s.required}.` }];
  },
  construct: () => "Check stress against strength with a safety factor",
  prompt: s => `The ${s.part} must survive the larger load case with a safety factor of at least ${s.required}. Which option should we use?`,
  hints: s => [`Design for the larger case: ${design(s)} N.`, "Stress is force ÷ area; safety factor is strength ÷ stress."],
  right: s => `${okMembers(s)[0]!.name}: stress ${fmt(design(s) / okMembers(s)[0]!.area)} N/mm², safety factor ${fmt(sf(s, okMembers(s)[0]!))}.`,
  beats: s => [
    { caption: `Two load cases act on the ${s.part}. We design for the larger, ${design(s)} N.`, step: 3 },
    { caption: "Stress is force spread over area, so a thick part of weaker material can beat a thin strong one.", step: 6 },
    { caption: `${okMembers(s)[0]!.name} reaches a safety factor of ${fmt(sf(s, okMembers(s)[0]!))}.`, why: "A safety factor leaves room for weak spots, wear and loads we did not predict.", step: 0 },
  ],
  claim: { type: "smaller_case_ok", holds: (s, p) => Number(p.force) >= design(s), make: s => {
    const small = s.cases.find(c => c.force < design(s))!;
    return { params: { force: small.force }, prompt: `Someone says: “Checking the ${small.name.toLowerCase()} case, ${small.force} N, is enough.” Is that right?`,
      yes: `No. The other case is ${design(s)} N; a part sized for ${small.force} N would be over-stressed when it comes.`,
      no: `Right. The part must survive the worst case, ${design(s)} N, so that is the one we size for.` };
  } },
  reteach: s => [{ caption: `Redo the check with ${design(s)} N: only ${okMembers(s)[0]!.name} keeps a safety factor of ${s.required} or more.`, why: "The largest expected load sets the size.", step: 0 }],
};

// Sag: a beam's measured sag grows in equal steps with load (elastic range).
const sagSchema = z.object({ beam: name, perNewton: num.positive(), loads: z.array(num.positive()).length(3), predictAt: num.positive() }).strict();
type Sag = z.infer<typeof sagSchema>;
const sagAt = (s: Sag, n: number) => s.perNewton * n;
const sag: ForgeFocus<Sag> = {
  inputs: sagSchema,
  scenarios: { "ruler-beam": { beam: "ruler beam", perNewton: 2, loads: [1, 2, 3], predictAt: 5 }, "foam-deck": { beam: "foam deck", perNewton: 3, loads: [2, 4, 6], predictAt: 8 }, "card-deck": { beam: "card deck", perNewton: 1.5, loads: [2, 4, 6], predictAt: 10 } },
  title: s => `Graph the sag of a ${s.beam}`,
  derive: (s, _g, reveal) => ({
    rows: [...s.loads.map(n => ({ label: `Sag with ${n} N`, value: `${fmt(sagAt(s, n))} mm`, result: false })), { label: "Sag for each extra newton", value: `${fmt(s.perNewton)} mm`, result: true }, { label: `Predicted sag with ${s.predictAt} N`, value: `${fmt(sagAt(s, s.predictAt))} mm`, result: true }],
    verdict: `The points fall on a straight line, so ${s.predictAt} N gives ${fmt(sagAt(s, s.predictAt))} mm.`,
    figure: { alt: `Graph of sag against load for the ${s.beam}.`, shapes: [{ t: "line", x1: 30, y1: 150, x2: 310, y2: 150, tone: "ink" }, { t: "line", x1: 30, y1: 150, x2: 30, y2: 10, tone: "ink" }, { t: "text", x: 250, y: 168, s: "load (N)", tone: "muted" }, { t: "text", x: 34, y: 14, s: "sag (mm)", tone: "muted" },
      ...s.loads.map(n => ({ t: "circle" as const, cx: 30 + n / s.predictAt * 260, cy: 150 - sagAt(s, n) / sagAt(s, s.predictAt) * 120, r: 4, tone: "accent" as const })),
      ...(reveal ? [{ t: "line" as const, x1: 30, y1: 150, x2: 290, y2: 30, tone: "good" as const }] : [])] } }),
  answer: s => `${fmt(sagAt(s, s.predictAt))} mm`,
  distractors: s => [
    { label: `${fmt(sagAt(s, s.loads[2]!))} mm`, feedback: `That is the sag already measured at ${s.loads[2]} N. The graph keeps rising, so ${s.predictAt} N sags more.` },
    { label: `${fmt(sagAt(s, s.predictAt) + s.perNewton * 2)} mm`, feedback: `That adds two extra steps. Each newton adds ${fmt(s.perNewton)} mm, so ${s.predictAt} N gives ${s.predictAt} × ${fmt(s.perNewton)}.` },
  ],
  construct: () => "Use a graph of measurements to predict a beam's sag",
  prompt: s => `A ${s.beam} was loaded three times and its sag measured. Predict the sag with ${s.predictAt} N.`,
  hints: s => [`Find how much the sag grows from ${s.loads[0]} N to ${s.loads[1]} N.`, "Check that the same step fits the next pair, then extend the line."],
  right: s => `Each newton adds ${fmt(s.perNewton)} mm, so ${s.predictAt} N gives ${fmt(sagAt(s, s.predictAt))} mm. We would still test it, staying below the breaking load.`,
  beats: s => [
    { caption: `Three measured points for the ${s.beam}: load across, sag up.`, step: 3 },
    { caption: `Each step adds the same sag, ${fmt(s.perNewton)} mm for each newton.`, step: 4 },
    { caption: `The straight line lets us predict ${fmt(sagAt(s, s.predictAt))} mm at ${s.predictAt} N.`, why: "While the beam springs back fully, sag grows in proportion to load, so the line is straight.", step: 0 },
  ],
  claim: { type: "sag_speeds_up", holds: s => sagAt(s, s.loads[2]!) - sagAt(s, s.loads[1]!) > sagAt(s, s.loads[1]!) - sagAt(s, s.loads[0]!), make: s => ({ params: {},
    prompt: `Someone says: “Each extra load makes the ${s.beam} sag more than the last one did.” Do the measurements show that?`,
    yes: `No. From ${s.loads[0]} to ${s.loads[1]} N and from ${s.loads[1]} to ${s.loads[2]} N the sag grows by the same ${fmt(sagAt(s, s.loads[1]!) - sagAt(s, s.loads[0]!))} mm.`,
    no: `Right. Equal load steps give equal sag steps here, which is why the points line up.` }) },
  reteach: s => [{ caption: `Subtract neighbouring sags: ${fmt(sagAt(s, s.loads[1]!) - sagAt(s, s.loads[0]!))} mm, then ${fmt(sagAt(s, s.loads[2]!) - sagAt(s, s.loads[1]!))} mm. Same step, straight line.`, why: "Checking the differences tests the pattern before we trust it.", step: 0 }],
};

// Strength-to-weight ratio: load held ÷ model mass.
const ratioSchema = z.object({ thing: name, options: z.array(z.object({ name, load: num.positive(), mass: num.positive() }).strict()).length(3) }).strict();
type Ratio = z.infer<typeof ratioSchema>;
const per = (o: Ratio["options"][number]) => o.load / o.mass;
const ratio: ForgeFocus<Ratio> = {
  inputs: ratioSchema,
  scenarios: {
    "bridge-types": { thing: "model bridge", options: [{ name: "Truss bridge", load: 90, mass: 25 }, { name: "Arch bridge", load: 120, mass: 60 }, { name: "Beam bridge", load: 20, mass: 8 }] },
    "strength-per-gram": { thing: "paper deck", options: [{ name: "Folded deck", load: 72, mass: 18 }, { name: "Doubled deck", load: 100, mass: 50 }, { name: "Thin deck", load: 15, mass: 10 }] },
    "trim-material": { thing: "foam beam", options: [{ name: "Beam with holes", load: 180, mass: 45 }, { name: "Solid beam", load: 200, mass: 80 }, { name: "Thin beam", load: 60, mass: 30 }] },
  },
  title: r => `Strength for its weight: ${r.thing}`,
  derive: (r, _g, reveal) => ({
    rows: [...r.options.map(o => ({ label: o.name, value: `held ${o.load} N; mass ${o.mass} g`, result: false })), ...r.options.map(o => ({ label: `${o.name} per gram`, value: `${fmt(per(o))} N per g`, result: true }))],
    verdict: `${maxBy(r.options, per).name} carries the most for each gram.`,
    figure: { alt: `Load held per gram for ${r.options.map(o => o.name).join(", ")}.`, shapes: bars(r.options.map(o => ({ label: o.name, value: per(o), ok: o === maxBy(r.options, per) })), "N/g", reveal) } }),
  answer: r => maxBy(r.options, per).name,
  distractors: r => {
    const heavy = maxBy(r.options, o => o.load), light = maxBy(r.options, o => -o.mass);
    return [{ label: heavy.name, feedback: `${heavy.name} held the most, ${heavy.load} N, but it used ${heavy.mass} g: only ${fmt(per(heavy))} N per gram.` },
      { label: light.name, feedback: `${light.name} is lightest, ${light.mass} g, but it held just ${light.load} N: ${fmt(per(light))} N per gram.` }];
  },
  construct: () => "Compare designs by load carried per gram",
  prompt: r => `Each ${r.thing} was loaded until it began to bend. Which one carries the most for its weight?`,
  hints: () => ["Divide the load held by the mass for each one.", "The biggest load is not the answer unless its mass is small too."],
  right: r => `${maxBy(r.options, per).name} carries ${fmt(per(maxBy(r.options, per)))} N for every gram, the best ratio.`,
  beats: r => [
    { caption: `Each ${r.thing} was tested the same way and its mass weighed.`, step: 3 },
    { caption: "Load held ÷ mass tells how hard each gram of material works.", step: 4 },
    { caption: `${maxBy(r.options, per).name} has the best ratio.`, why: "Engineers compare per gram because material costs money and adds weight the structure must also carry.", step: 0 },
  ],
  claim: { type: "most_load_best", holds: r => maxBy(r.options, o => o.load) === maxBy(r.options, per), make: r => {
    const heavy = maxBy(r.options, o => o.load);
    return { params: {}, prompt: `Someone says: “${heavy.name} held the most, so it is the most efficient design.” Is that right?`,
      yes: `No. ${heavy.name} held ${heavy.load} N with ${heavy.mass} g, ${fmt(per(heavy))} N per gram; ${maxBy(r.options, per).name} gets ${fmt(per(maxBy(r.options, per)))}.`,
      no: `Right. Efficiency is load per gram, and ${maxBy(r.options, per).name} wins on that.` };
  } },
  reteach: r => [{ caption: `Line up the ratios, not the loads: ${r.options.map(o => `${o.name} ${fmt(per(o))}`).join(", ")} N per gram.`, why: "A ratio puts big and small models on the same scale.", step: 0 }],
};

export const STRUCTURE_FOCUSES = { stability, shapes, beam, truss, stress, sag, ratio };
export const structureModelSchema = forgeModelSchemaForKind("forge_structure", STRUCTURE_FOCUSES);
