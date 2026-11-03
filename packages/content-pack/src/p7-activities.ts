import { z } from "zod";

const name = z.string().regex(/^[A-Za-z_][A-Za-z_0-9]*$/).max(40);
const num = z.number().finite().min(-Number.MAX_SAFE_INTEGER).max(Number.MAX_SAFE_INTEGER);
export type PixelExpr = number | { var: string } | { bin: "+" | "-" | "*" | "/" | "%" | "<" | ">" | "<=" | ">=" | "==" | "!=" | "and" | "or"; l: PixelExpr; r: PixelExpr } | { not: PixelExpr } | { sense: "wallAhead" | "atGoal" };
export type PixelStmt = { op: "move" } | { op: "turn"; dir: "left" | "right" } | { op: "repeat"; times: PixelExpr; body: PixelStmt[] } | { op: "while"; cond: PixelExpr; body: PixelStmt[] } | { op: "if"; cond: PixelExpr; then: PixelStmt[]; else?: PixelStmt[] } | { op: "set"; name: string; value: PixelExpr } | { op: "change"; name: string; by: PixelExpr } | { op: "say"; value: PixelExpr } | { op: "on"; event: "start" | "tap"; body: PixelStmt[] };
export type PixelProgram = PixelStmt[];
function exprSchema(depth: number): z.ZodType<PixelExpr> {
  if (!depth) return num;
  const child = exprSchema(depth - 1);
  return z.union([num, z.object({ var: name }).strict(), z.object({ bin: z.enum(["+", "-", "*", "/", "%", "<", ">", "<=", ">=", "==", "!=", "and", "or"]), l: child, r: child }).strict(), z.object({ not: child }).strict(), z.object({ sense: z.enum(["wallAhead", "atGoal"]) }).strict()]);
}
export const pixelExprSchema = exprSchema(12);
function stmtsSchema(depth: number): z.ZodType<PixelProgram> {
  const leaf = [z.object({ op: z.literal("move") }).strict(), z.object({ op: z.literal("turn"), dir: z.enum(["left", "right"]) }).strict(), z.object({ op: z.literal("set"), name, value: pixelExprSchema }).strict(), z.object({ op: z.literal("change"), name, by: pixelExprSchema }).strict(), z.object({ op: z.literal("say"), value: pixelExprSchema }).strict()] as const;
  if (!depth) return z.array(z.union(leaf)).max(100);
  const body = stmtsSchema(depth - 1);
  return z.array(z.union([...leaf, z.object({ op: z.literal("repeat"), times: pixelExprSchema, body }).strict(), z.object({ op: z.literal("while"), cond: pixelExprSchema, body }).strict(), z.object({ op: z.literal("if"), cond: pixelExprSchema, then: body, else: body.optional() }).strict(), z.object({ op: z.literal("on"), event: z.enum(["start", "tap"]), body }).strict()])).max(100);
}
export const pixelProgramSchema = stmtsSchema(8);
const text = z.string().min(1).max(160);
const id = z.string().min(1).max(64);
const point = z.tuple([z.number().int().min(0).max(19), z.number().int().min(0).max(19)]);
export const pixelTestCaseSchema = z.object({ id, inputs: z.record(name, num).refine(v => Object.keys(v).length <= 20), expectSay: z.array(z.union([num, z.string().max(160)])).max(100).optional() }).strict();
const question = <const T extends [string, ...string[]]>(types: T) => z.object({ id, prompt: text, type: z.enum(types), options: z.array(text).min(2).max(12).optional() }).strict();
const tile = z.object({ id, label: text, glyph: z.string().max(16).optional() }).strict();
const pattern = z.enum(["dots", "stripes", "grid", "plain"]);
export const p7ActivitySchemas = [
  z.object({ kind: z.literal("timeline"), mode: z.enum(["then-now", "sequence", "span"]), events: z.array(tile.extend({ date: text.optional() })).min(2).max(10), slots: z.array(z.object({ id, label: text }).strict()).min(2).max(10), zoom: z.array(z.object({ id, label: text, slotIds: z.array(id).min(1).max(10) }).strict()).min(1).max(10).optional(), links: z.boolean().optional() }).strict(),
  z.object({ kind: z.literal("casefile"), cards: z.array(z.object({ id, kind: z.enum(["source", "scenario", "document", "perspective", "case", "article"]), title: text, body: z.string().min(1).max(600), author: text.optional(), sourceDate: text.optional(), origin: text.optional() }).strict()).min(1).max(5), questions: z.array(question(["choice", "pickCards"]).extend({ multi: z.boolean().optional() })).min(1).max(5) }).strict(),
  z.object({ kind: z.literal("classify"), items: z.array(tile).min(2).max(10), bins: z.array(tile.extend({ pattern: pattern.optional() })).min(2).max(4) }).strict(),
  z.object({ kind: z.literal("mapgrid"), cols: z.number().int().min(3).max(10), rows: z.number().int().min(3).max(8), cells: z.array(z.enum(["land", "water", "forest", "mountain", "desert", "ice", "city", "road", "park", "farm"])).min(9).max(80), labels: z.array(z.object({ cell: z.number().int().min(0).max(79), text }).strict()).max(80).optional(), markers: z.array(z.object({ id, cell: z.number().int().min(0).max(79), glyph: text, label: text }).strict()).max(20).optional(), legend: z.boolean(), compass: z.boolean(), axes: z.object({ lat: z.array(num).min(3).max(8), lon: z.array(num).min(3).max(10) }).strict().optional(), layers: z.array(z.object({ id, label: text, values: z.array(num).min(9).max(80), pattern }).strict()).max(5).optional(), flows: z.array(z.object({ from: z.number().int().min(0).max(79), to: z.number().int().min(0).max(79), label: text, weight: num }).strict()).max(40).optional(), questions: z.array(question(["pickCell", "choice", "number"])).min(1).max(4) }).strict(),
  z.object({ kind: z.literal("datachart"), chart: z.enum(["bar", "line"]), xLabel: text, yLabel: text, unit: text.optional(), series: z.array(z.object({ id, label: text, pattern, points: z.array(num).min(2).max(12) }).strict()).min(1).max(3), categories: z.array(text).min(2).max(12), questions: z.array(question(["pickCategory", "choice", "number"])).min(1).max(4) }).strict(),
  z.object({ kind: z.literal("flow"), layout: z.enum(["chain", "tree", "network", "flowchart"]), nodes: z.array(tile.extend({ shape: z.enum(["box", "diamond", "round"]).optional() })).min(2).max(12), edges: z.array(z.object({ from: id, to: id, label: text.optional(), directed: z.boolean().optional() }).strict()).max(60), start: id.optional(), task: z.enum(["path", "pickNode", "pickEdge"]), prompt: text.optional() }).strict(),
  z.object({ kind: z.literal("program"), editor: z.enum(["cards", "blocks", "text"]), world: z.object({ grid: z.object({ w: z.number().int().min(1).max(20), h: z.number().int().min(1).max(20), start: point, goal: point }).strict(), walls: z.array(point).max(400).optional(), facing: z.enum(["n", "e", "s", "w"]).optional() }).strict().optional(), palette: z.array(z.enum(["move", "turnLeft", "turnRight", "repeat", "if", "ifElse", "while", "set", "change", "say", "onEvent"])).min(1).max(12), seed: pixelProgramSchema.optional(), inputs: z.array(name).max(20).optional(), tests: z.array(pixelTestCaseSchema).max(20).optional(), maxSteps: z.number().int().min(1).max(2000), trace: z.boolean().optional(), questions: z.array(question(["number", "choice"])).min(1).max(4).optional() }).strict(),
  z.object({ kind: z.literal("algoviz"), algorithm: z.enum(["bubble", "selection", "insertion", "linear", "binary"]), values: z.array(num).min(3).max(10), target: num.optional(), questions: z.array(question(["pickIndex", "pickPair", "number", "choice"]).extend({ at: z.number().int().min(0).max(500) })).min(1).max(5) }).strict(),
] as const;
export type P7Activity = z.infer<typeof p7ActivitySchemas[number]>;
export type ProgramActivity = Extract<P7Activity, { kind: "program" }>;
export function validateP7Activity(a: P7Activity, issue: (message: string) => void): void {
  const unique = (ids: string[]) => { if (new Set(ids).size !== ids.length) issue("duplicate ids"); };
  if ("questions" in a) for (const q of a.questions ?? []) if (q.type === "choice" && !q.options) issue("choice question needs options");
  if ("questions" in a) unique((a.questions ?? []).map(q => q.id));
  if (a.kind === "timeline") {
    unique(a.events.map(e => e.id)); unique(a.slots.map(s => s.id));
    if (a.mode === "then-now" && a.slots.length !== 2 || a.mode === "sequence" && a.slots.length !== a.events.length) issue("timeline slot count");
    if (a.zoom?.some(z => z.slotIds.some(id => !a.slots.some(s => s.id === id)))) issue("unknown zoom slot");
  }
  if (a.kind === "casefile") { unique(a.cards.map(c => c.id)); if (a.cards.some(c => ["source", "document", "case", "article"].includes(c.kind) && !c.sourceDate)) issue("sourceDate required"); }
  if (a.kind === "classify") { unique(a.items.map(i => i.id)); unique(a.bins.map(b => b.id)); }
  if (a.kind === "mapgrid") {
    const n = a.cols * a.rows;
    if (a.cells.length !== n || a.layers?.some(l => l.values.length !== n)) issue("map cell count");
    if (a.axes && (a.axes.lat.length !== a.rows || a.axes.lon.length !== a.cols || a.axes.lat.some(v => Math.abs(v) > 90) || a.axes.lon.some(v => Math.abs(v) > 180))) issue("map axes");
    if ([...(a.labels ?? []), ...(a.markers ?? [])].some(l => l.cell >= n) || a.flows?.some(f => f.from >= n || f.to >= n)) issue("map cell reference");
  }
  if (a.kind === "datachart" && a.series.some(s => s.points.length !== a.categories.length)) issue("series length");
  if (a.kind === "flow") { unique(a.nodes.map(n => n.id)); const has = (id: string) => a.nodes.some(n => n.id === id); if (a.edges.some(e => !has(e.from) || !has(e.to)) || a.start && !has(a.start)) issue("unknown flow node"); }
  if (a.kind === "program" && a.world) {
    const { grid, walls = [] } = a.world;
    const inside = (p: [number, number]) => p[0] < grid.w && p[1] < grid.h;
    if (![grid.start, grid.goal, ...walls].every(inside) || walls.some(p => [grid.start, grid.goal].some(q => p[0] === q[0] && p[1] === q[1]))) issue("world geometry");
  }
  if (a.kind === "algoviz") {
    if (["linear", "binary"].includes(a.algorithm) && a.target === undefined) issue("search target required");
    if (a.algorithm === "binary" && a.values.some((v, i) => i > 0 && v < a.values[i - 1])) issue("binary values must be sorted");
    if (a.questions.some(q => q.at >= algorithmTrace(a).length)) issue("algorithm frame reference");
  }
}
export type PixelError = { code: "step-limit" | "unknown-var" | "div-zero" | "parse"; line?: number };
export interface PixelFrame { position: [number, number]; facing: "n" | "e" | "s" | "w"; variables: Record<string, number>; said: (number | string)[] }
export interface PixelRun { trace: PixelFrame[]; path: [number, number][]; said: (number | string)[]; reachedGoal: boolean; error?: PixelError }
export function pixelProgramPasses(activity: ProgramActivity, program: PixelProgram, hiddenTests: z.infer<typeof pixelTestCaseSchema>[] = []): boolean {
  const tests = [...(activity.tests ?? []), ...hiddenTests];
  if (!activity.world && !tests.length) return false;
  const runs = tests.length ? tests : [{ id: "world", inputs: {}, expectSay: undefined }];
  return runs.every(t => {
    const r = runPixelProgram(activity, program, t.inputs);
    return !r.error && (!activity.world || r.reachedGoal) && (!t.expectSay || t.expectSay.length === r.said.length && t.expectSay.every((v, i) => v === r.said[i]));
  });
}

export function runPixelProgram(activity: ProgramActivity, program: PixelProgram, inputs: Record<string, number> = {}): PixelRun {
  const world = activity.world;
  let pos: [number, number] = [...(world?.grid.start ?? [0, 0])];
  let dir = ["n", "e", "s", "w"].indexOf(world?.facing ?? "n");
  const vars: Record<string, number> = Object.create(null);
  const said: (number | string)[] = [], trace: PixelFrame[] = [], path: [number, number][] = [[...pos]];
  let steps = 0;
  const fail = (code: PixelError["code"]): never => { throw { code }; };
  const tick = () => { if (++steps > activity.maxSteps) fail("step-limit"); };
  const goal = () => !!world && pos[0] === world.grid.goal[0] && pos[1] === world.grid.goal[1];
  const next = (): [number, number] => [pos[0] + [0, 1, 0, -1][dir], pos[1] + [-1, 0, 1, 0][dir]];
  const wall = () => { const [x, y] = next(); return !world || x < 0 || y < 0 || x >= world.grid.w || y >= world.grid.h || !!world.walls?.some(p => p[0] === x && p[1] === y); };
  const safe = (n: number) => { if (!Number.isFinite(n) || Math.abs(n) > Number.MAX_SAFE_INTEGER) fail("parse"); return n; };
  const read = (n: string): number => Object.hasOwn(vars, n) ? vars[n] : fail("unknown-var");
  const expr = (e: PixelExpr): number => {
    tick();
    if (typeof e === "number") return safe(e);
    if ("var" in e) return read(e.var);
    if ("not" in e) return +!expr(e.not);
    if ("sense" in e) return +(e.sense === "atGoal" ? goal() : wall());
    const l = expr(e.l);
    if (e.bin === "and") return l ? +!!expr(e.r) : 0;
    if (e.bin === "or") return l ? 1 : +!!expr(e.r);
    const r = expr(e.r);
    switch (e.bin) {
      case "+": return safe(l + r); case "-": return safe(l - r); case "*": return safe(l * r);
      case "/": return r === 0 ? fail("div-zero") : safe(Math.trunc(l / r));
      case "%": return r === 0 ? fail("div-zero") : safe(l % r);
      case "<": return +(l < r); case ">": return +(l > r); case "<=": return +(l <= r); case ">=": return +(l >= r); case "==": return +(l === r); case "!=": return +(l !== r);
    }
  };
  const body = (stmts: PixelStmt[]) => { for (const s of stmts) {
    tick();
    switch (s.op) {
      case "move": if (!wall()) { pos = next(); path.push([...pos]); } break;
      case "turn": dir = (dir + (s.dir === "left" ? 3 : 1)) % 4; break;
      case "set": vars[s.name] = expr(s.value); break;
      case "change": vars[s.name] = safe(read(s.name) + expr(s.by)); break;
      case "say": said.push(expr(s.value)); break;
      case "repeat": { const n = expr(s.times); if (!Number.isInteger(n) || n < 0) fail("parse"); for (let i = 0; i < n; i++) { tick(); body(s.body); } break; }
      case "while": while (expr(s.cond)) { tick(); body(s.body); } break;
      case "if": body(expr(s.cond) ? s.then : s.else ?? []); break;
      case "on": if (s.event === "start") body(s.body); break;
    }
    trace.push({ position: [...pos], facing: ["n", "e", "s", "w"][dir] as PixelFrame["facing"], variables: { ...vars }, said: [...said] });
  } };
  let error: PixelError | undefined;
  try {
    if (!pixelProgramSchema.safeParse(program).success || Object.keys(inputs).length > 20 || !Object.values(inputs).every(Number.isSafeInteger)) fail("parse");
    Object.assign(vars, inputs);
    body(program);
  } catch (e) { error = e as PixelError; }
  return { trace, path, said, reachedGoal: goal(), ...(error ? { error } : {}) };
}

export type PixelParseResult = { ok: true; program: PixelProgram } | { ok: false; error: PixelError };
export function printPixelText(program: PixelProgram): string {
  const expr = (e: PixelExpr): string => typeof e === "number" ? String(e) : "var" in e ? e.var : "sense" in e ? e.sense === "atGoal" ? "at goal" : "wall ahead" : "not" in e ? `(not ${expr(e.not)})` : `(${expr(e.l)} ${e.bin} ${expr(e.r)})`;
  const block = (body: PixelProgram, depth: number): string[] => body.flatMap(s => {
    const pad = "  ".repeat(depth);
    switch (s.op) {
      case "move": return [pad + "move"];
      case "turn": return [pad + `turn ${s.dir}`];
      case "set": return [pad + `set ${s.name} = ${expr(s.value)}`];
      case "change": return [pad + `change ${s.name} by ${expr(s.by)}`];
      case "say": return [pad + `say ${expr(s.value)}`];
      case "repeat": return [pad + `repeat ${expr(s.times)}`, ...block(s.body, depth + 1), pad + "end"];
      case "while": return [pad + `while ${expr(s.cond)}`, ...block(s.body, depth + 1), pad + "end"];
      case "on": return [pad + `on ${s.event}`, ...block(s.body, depth + 1), pad + "end"];
      case "if": return [pad + `if ${expr(s.cond)}`, ...block(s.then, depth + 1), ...(s.else ? [pad + "else", ...block(s.else, depth + 1)] : []), pad + "end"];
    }
  });
  return block(pixelProgramSchema.parse(program), 0).join("\n");
}
export function parsePixelText(src: string): PixelParseResult {
  let line = 1;
  const bad = (): never => { throw { code: "parse", line }; };
  try {
    if (src.length > 20000) bad();
    const lines = src.split(/\r?\n/); let at = 0;
    const expression = (raw: string): PixelExpr => {
      const tokens = raw.replace(/wall ahead/g, "wallAhead").replace(/at goal/g, "atGoal").match(/\d+(?:\.\d+)?|[A-Za-z_][A-Za-z_0-9]*|<=|>=|==|!=|[()+*/%<>!-]/g) ?? [];
      if (tokens.join("") !== raw.replace(/wall ahead/g, "wallAhead").replace(/at goal/g, "atGoal").replace(/\s/g, "")) bad();
      let i = 0;
      const precedence: Record<string, number> = { or: 1, and: 2, "==": 3, "!=": 3, "<": 4, ">": 4, "<=": 4, ">=": 4, "+": 5, "-": 5, "*": 6, "/": 6, "%": 6 };
      const parse = (min: number): PixelExpr => {
        const t = tokens[i++]; let l: PixelExpr;
        if (t === "not" || t === "!") l = { not: parse(7) };
        else if (t === "-") l = { bin: "-", l: 0, r: parse(7) };
        else if (t === "(") { l = parse(0); if (tokens[i++] !== ")") bad(); }
        else if (t === "wallAhead" || t === "atGoal") l = { sense: t };
        else if (t && /^\d/.test(t)) l = Number(t);
        else if (t && /^[A-Za-z_]/.test(t)) l = { var: t };
        else return bad();
        while (i < tokens.length && (precedence[tokens[i]] ?? -1) >= min) { const op = tokens[i++]; l = { bin: op as Extract<PixelExpr, { bin: string }>["bin"], l, r: parse(precedence[op] + 1) }; }
        return l;
      };
      const e = parse(0); if (i !== tokens.length) bad(); return e;
    };
    const block = (nested: boolean, depth = 0): PixelProgram => {
      if (depth > 8) bad();
      const out: PixelProgram = [];
      while (at < lines.length) {
        line = at + 1; const s = lines[at].trim();
        if (s === "end" || s === "else") { if (!nested) bad(); return out; }
        at++; if (!s) continue;
        let m: RegExpMatchArray | null;
        if (s === "move") out.push({ op: "move" });
        else if ((m = s.match(/^turn (left|right)$/))) out.push({ op: "turn", dir: m[1] as "left" | "right" });
        else if ((m = s.match(/^set ([A-Za-z_][A-Za-z_0-9]*) = (.+)$/))) out.push({ op: "set", name: m[1], value: expression(m[2]) });
        else if ((m = s.match(/^change ([A-Za-z_][A-Za-z_0-9]*) by (.+)$/))) out.push({ op: "change", name: m[1], by: expression(m[2]) });
        else if ((m = s.match(/^say (.+)$/))) out.push({ op: "say", value: expression(m[1]) });
        else if ((m = s.match(/^(repeat|while|if|on) (.+)$/))) {
          const op = m[1], arg = m[2]; const e = op === "on" ? 0 : expression(arg);
          const child = block(true, depth + 1);
          if (op === "if") { let other: PixelProgram | undefined; if (lines[at]?.trim() === "else") { at++; other = block(true, depth + 1); } out.push({ op: "if", cond: e, then: child, ...(other ? { else: other } : {}) }); }
          else if (op === "repeat") out.push({ op, times: e, body: child });
          else if (op === "while") out.push({ op, cond: e, body: child });
          else { if (arg !== "start" && arg !== "tap") bad(); out.push({ op: "on", event: arg as "start" | "tap", body: child }); }
          line = at + 1; if (lines[at]?.trim() !== "end") bad(); at++;
        } else bad();
      }
      if (nested) bad(); return out;
    };
    const program = block(false); if (!pixelProgramSchema.safeParse(program).success) bad();
    return { ok: true, program };
  } catch { return { ok: false, error: { code: "parse", line } }; }
}

export function assignCorrect(accepted: Record<string, (string | number)[]>, assigned?: Record<string, string | number>): boolean {
  return !!assigned && Object.keys(accepted).length > 0 && Object.entries(accepted).every(([k, values]) => Object.hasOwn(assigned, k) && values.includes(assigned[k]));
}
export function isValidFlowPath(activity: Extract<P7Activity, { kind: "flow" }>, rule: { from: string; to: string; maxSteps?: number; mustVisit?: string[] }, path?: string[]): boolean {
  const required = rule.mustVisit ?? [];
  let visited = 0;
  for (const node of path ?? []) while (visited < required.length && required[visited] === node) visited++;
  return !!path?.length && path[0] === rule.from && path.at(-1) === rule.to && path.length - 1 <= (rule.maxSteps ?? 2000) && path.every(id => activity.nodes.some(n => n.id === id)) && visited === required.length && path.slice(1).every((to, i) => activity.edges.some(e => e.from === path[i] && e.to === to || !e.directed && e.to === path[i] && e.from === to));
}
export interface AlgoFrame { array: number[]; compare?: [number, number]; swap?: [number, number]; found?: number; lo?: number; hi?: number; mid?: number }
export function algorithmTrace(activity: Pick<Extract<P7Activity, { kind: "algoviz" }>, "algorithm" | "values" | "target">): AlgoFrame[] {
  const a = [...activity.values], frames: AlgoFrame[] = [{ array: [...a] }];
  const emit = (extra: Omit<AlgoFrame, "array">) => frames.push({ array: [...a], ...extra });
  const swap = (i: number, j: number) => { [a[i], a[j]] = [a[j], a[i]]; emit({ swap: [i, j] }); };
  if (activity.algorithm === "bubble") for (let end = a.length - 1; end > 0; end--) for (let i = 0; i < end; i++) { emit({ compare: [i, i + 1] }); if (a[i] > a[i + 1]) swap(i, i + 1); }
  if (activity.algorithm === "selection") for (let i = 0; i < a.length - 1; i++) { let min = i; for (let j = i + 1; j < a.length; j++) { emit({ compare: [min, j] }); if (a[j] < a[min]) min = j; } if (min !== i) swap(i, min); }
  if (activity.algorithm === "insertion") for (let i = 1; i < a.length; i++) for (let j = i; j > 0; j--) { emit({ compare: [j - 1, j] }); if (a[j - 1] <= a[j]) break; swap(j - 1, j); }
  if (activity.algorithm === "linear") for (let i = 0; i < a.length; i++) { emit({ compare: [i, i] }); if (a[i] === activity.target) { emit({ found: i }); break; } }
  if (activity.algorithm === "binary") { let lo = 0, hi = a.length - 1; while (lo <= hi) { const mid = Math.floor((lo + hi) / 2); emit({ lo, hi, mid }); if (a[mid] === activity.target) { emit({ found: mid }); break; } if (a[mid] < (activity.target ?? 0)) lo = mid + 1; else hi = mid - 1; } }
  return frames;
}
export function describeMap(activity: Extract<P7Activity, { kind: "mapgrid" }>, cell: number, layerIds: readonly string[] = []) {
  return { row: Math.floor(cell / activity.cols), col: cell % activity.cols, terrain: activity.cells[cell], labels: (activity.labels ?? []).filter(l => l.cell === cell).map(l => l.text), markers: (activity.markers ?? []).filter(m => m.cell === cell), layers: (activity.layers ?? []).filter(l => layerIds.includes(l.id)).map(l => ({ id: l.id, label: l.label, value: l.values[cell] })) };
}
export function describeAlgoFrame(frame: AlgoFrame) { return { ...frame, array: [...frame.array], ...(frame.compare ? { compare: [...frame.compare] as [number, number] } : {}), ...(frame.swap ? { swap: [...frame.swap] as [number, number] } : {}) }; }
