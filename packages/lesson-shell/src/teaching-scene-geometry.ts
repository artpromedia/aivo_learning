import type { MathSceneModel } from "./teaching-segment.js";
import { batchTwoResult } from "./teaching-segment.js";
import { formatCoefficientTerm, formatMathExpression } from "./teaching-math-format.js";

export interface ScenePoint {
  x: number;
  y: number;
}

export interface SceneLabel {
  id: string;
  text: string;
  x: number;
  y: number;
  anchor: "start" | "middle" | "end";
  fontSize: number;
  color: string;
  bounds: { left: number; right: number; top: number; bottom: number };
}

export interface SceneTick {
  axis: "x" | "y";
  value: number;
  x: number;
  y: number;
  anchor: "middle" | "end";
  fontSize: 7;
  bounds: { left: number; right: number; top: number; bottom: number };
}

export type SceneShape =
  | { type: "line"; id?: string; x1: number; y1: number; x2: number; y2: number; stroke?: string; width?: number; dash?: string }
  | { type: "rect"; id?: string; x: number; y: number; width: number; height: number; fill?: string; stroke?: string; strokeWidth?: number; role?: string }
  | { type: "circle"; id?: string; cx: number; cy: number; r: number; fill?: string; stroke?: string; strokeWidth?: number; role?: string }
  | { type: "ellipse"; id?: string; cx: number; cy: number; rx: number; ry: number; fill?: string; stroke?: string; strokeWidth?: number }
  | { type: "polyline" | "polygon"; id?: string; points: ScenePoint[]; fill?: string; stroke?: string; strokeWidth?: number; role?: string }
  | { type: "path"; id?: string; d: string; fill?: string; stroke?: string; strokeWidth?: number };

export interface TeachingSceneGeometry {
  kind: string;
  focus: string;
  width: 320;
  height: 180;
  shapes: SceneShape[];
  labels: SceneLabel[];
  ticks: SceneTick[];
  samples?: { x: number; y: number }[];
  samples2?: { x: number; y: number }[];
  tangent?: { x: number; y: number; slope: number; line: [ScenePoint, ScenePoint] };
}

export function formatSceneCoordinate(value: number): string {
  return Number(value.toFixed(3)).toString();
}

type State = Record<string, unknown>;
const BLUE = "#2563eb";
const PURPLE = "#7c3aed";
const RED = "#dc2626";
const INK = "#334155";
const xs = (s: State) => Number(s.a ?? 1);
const ys = (s: State) => Number(s.b ?? 1);
const z = (s: State) => Number(s.c ?? 0);

function empty(kind: string, focus: string) {
  const geometry: TeachingSceneGeometry = { kind, focus, width: 320, height: 180, shapes: [], labels: [], ticks: [] };
  const label = (id: string, text: string, x: number, y: number, fontSize = 10, anchor: SceneLabel["anchor"] = "middle", maxWidth = 306) => {
    const capacity = Math.max(4, Math.floor(maxWidth / (fontSize * .54)));
    const lines: string[] = [];
    for (const paragraph of text.split("\n")) {
      let current = "";
      for (const word of paragraph.split(/\s+/)) {
        const next = current ? `${current} ${word}` : word;
        if (current && next.length > capacity) { lines.push(current); current = word; }
        else current = next;
      }
      if (current) lines.push(current);
    }
    lines.forEach((lineText, index) => {
      const width = Math.min(maxWidth, Math.max(2, lineText.length * fontSize * 0.54));
      const left = Math.max(1, Math.min(319 - width, anchor === "middle" ? x - width / 2 : anchor === "end" ? x - width : x));
      const top = Math.max(1, Math.min(178 - fontSize, y - fontSize + index * fontSize * 1.25));
      geometry.labels.push({ id: lines.length > 1 ? `${id}-${index}` : id, text: lineText, x: left + (anchor === "middle" ? width / 2 : anchor === "end" ? width : 0), y: top + fontSize, anchor, fontSize, color: INK, bounds: { left, right: left + width, top, bottom: top + fontSize * 1.1 } });
    });
  };
  return { geometry, label };
}
function line(g: TeachingSceneGeometry, id: string, x1: number, y1: number, x2: number, y2: number, stroke = INK, width = 1, dash?: string) {
  g.shapes.push({ type: "line", id, x1, y1, x2, y2, stroke, width, dash });
}
function poly(g: TeachingSceneGeometry, id: string, pts: ScenePoint[], type: "polyline" | "polygon", stroke = BLUE, fill = "none", width = 2) {
  g.shapes.push({ type, id, points: pts, stroke, fill, strokeWidth: width });
}
function arrowHead(g: TeachingSceneGeometry, id: string, from: ScenePoint, to: ScenePoint, color = BLUE) {
  const dx = to.x - from.x, dy = to.y - from.y, length = Math.hypot(dx, dy);
  if (length === 0) return;
  const ux = dx / length, uy = dy / length, size = 6, halfWidth = 3.5;
  const base = { x: to.x - ux * size, y: to.y - uy * size };
  g.shapes.push({
    type: "polygon", id, points: [
      to,
      { x: base.x - uy * halfWidth, y: base.y + ux * halfWidth },
      { x: base.x + uy * halfWidth, y: base.y - ux * halfWidth },
    ],
    fill: color, stroke: color, strokeWidth: 1, role: "arrowhead",
  });
}
function axes(g: TeachingSceneGeometry, lo = -5, hi = 5, left = 38, right = 300, top = 28, bottom = 145, yLo = -5, yHi = 5) {
  const px = (x: number) => left + (x - lo) / (hi - lo) * (right - left);
  const py = (y: number) => bottom - (y - yLo) / (yHi - yLo) * (bottom - top);
  const tick = (axis: SceneTick["axis"], value: number, x: number, y: number) => {
    const fontSize = 7;
    const anchor = axis === "x" ? "middle" : "end";
    const width = Math.max(2, String(value).length * fontSize * 0.54);
    const labelLeft = anchor === "middle" ? x - width / 2 : x - width;
    g.ticks.push({
      axis,
      value,
      x,
      y,
      anchor,
      fontSize,
      bounds: { left: labelLeft, right: labelLeft + width, top: y - fontSize, bottom: y + fontSize * 0.1 },
    });
  };
  for (let v = Math.ceil(lo); v <= hi; v += 1) {
    const x = px(v);
    const y = py(v);
    line(g, `grid-x-${v}`, x, top, x, bottom, "#e2e8f0");
    line(g, `grid-y-${v}`, left, y, right, y, "#e2e8f0");
    tick("x", v, x, bottom + 12);
    tick("y", v, left - 12, y);
  }
  line(g, "x-axis", left, py(0), right, py(0));
  line(g, "y-axis", px(0), top, px(0), bottom);
  return { px, py };
}

function polynomial(s: State, x: number) {
  const v = Array.isArray(s.values) ? s.values as number[] : [0, 0, 0];
  const view = String(s.view ?? s.focus);
  if (view === "definite" || view === "antiderivative" || (view === "derivative_rule" && s.rule !== "chain")) return (v[0] ?? 0) * x * x + (v[1] ?? 0) * x + (v[2] ?? 0);
  if (view === "derivative_rule" && s.rule === "chain") return ((s.inner as number[] | undefined)?.[0] ?? 1) ** Number(s.outer ?? 2) * x;
  return (v[0] ?? 0) * x ** 3 + (v[1] ?? 0) * x * x + (v[2] ?? 0) * x;
}
function derivative(s: State, x: number) {
  const v = Array.isArray(s.values) ? s.values as number[] : [0, 0, 0];
  const view = String(s.view ?? s.focus);
  if (view === "definite" || view === "antiderivative" || (view === "derivative_rule" && s.rule !== "chain")) return 2 * (v[0] ?? 0) * x + (v[1] ?? 0);
  if (view === "derivative_rule" && s.rule === "chain") {
    const inner = s.inner as number[] | undefined;
    return Number(s.outer ?? 2) * ((inner?.[0] ?? 1) * x + (inner?.[1] ?? 0)) ** (Number(s.outer ?? 2) - 1) * (inner?.[0] ?? 1);
  }
  return 3 * (v[0] ?? 0) * x * x + 2 * (v[1] ?? 0) * x + (v[2] ?? 0);
}

function resultFor(kind: string, state: State) {
  const focus = String(state.focus ?? state.view ?? state.op ?? state.theorem ?? "default");
  return batchTwoResult(kind, { ...state, focus } as Parameters<typeof batchTwoResult>[1]);
}

function draw(g: TeachingSceneGeometry, label: ReturnType<typeof empty>["label"], kind: string, s: State) {
  const focus = String(s.focus ?? s.view ?? s.op ?? s.theorem ?? "default");
  if (kind === "rate_of_change") {
    if (focus === "derivative_rule") {
      const values = Array.isArray(s.values) ? s.values as number[] : [];
      const rows = s.rule === "chain"
        ? [`Outer: (u)${String(s.outer ?? 2)}`, `Inner: ${formatMathExpression([
          { coefficient: (s.inner as number[] | undefined)?.[0] ?? 1, variable: "x" },
          { coefficient: (s.inner as number[] | undefined)?.[1] ?? 0 },
        ])}`, `Multiply by the inner derivative`]
        : values.slice(0, 3).map((coefficient, i) => ({ coefficient, i })).filter(({ coefficient }) => coefficient !== 0).map(({ coefficient, i }) => {
          const exponent = 2 - i;
          const source = formatCoefficientTerm(coefficient, exponent > 0 ? "x" : "", exponent);
          const derivative = exponent > 0
            ? formatCoefficientTerm(coefficient * exponent, exponent > 1 ? "x" : "", exponent - 1)
            : "0";
          return `${source} → ${derivative}`;
        }).filter((_, i) => i < 3);
      label("derivative-table-title", s.rule === "chain" ? "Chain-rule factors" : "Power-rule terms", 160, 35, 10);
      rows.forEach((text, i) => {
        g.shapes.push({ type: "rect", id: `derivative-cell-${i}`, x: 44, y: 48 + i * 28, width: 232, height: 24, fill: i % 2 ? "#fff" : "#eff6ff", stroke: "#cbd5e1" });
        label(`derivative-row-${i}`, text, 160, 65 + i * 27, 9);
      });
      if (s.showAnswer === true) label("derivative-answer", resultFor(kind, s), 160, 171, 9);
      return;
    }
    const { px, py } = axes(g, -5, 5, 32, 300, 26, 138);
    const samples = Array.from({ length: 101 }, (_, i) => -5 + i / 10);
    const pts = samples.map((x) => ({ x: px(x), y: py(polynomial(s, x)) }));
    g.samples = samples.map((x) => ({ x, y: polynomial(s, x) }));
    poly(g, "function-curve", pts, "polyline");
    if (focus === "tangent") {
      const x = xs(s), y = polynomial(s, x), slope = derivative(s, x);
      const p1 = { x: px(x - 2), y: py(y + slope * -2) }, p2 = { x: px(x + 2), y: py(y + slope * 2) };
      line(g, "tangent-line", p1.x, p1.y, p2.x, p2.y, RED, 2);
      g.tangent = { x, y, slope, line: [p1, p2] };
      g.shapes.push({ type: "circle", id: "tangent-point", cx: px(x), cy: py(y), r: 4, fill: RED });
    } else if (focus === "secant") {
      const x0 = xs(s), x1 = Number(s.xEnd ?? x0 + Number(s.b ?? 1));
      const y0 = polynomial(s, x0), y1 = polynomial(s, x1), slope = (y1 - y0) / (x1 - x0 || 1);
      line(g, "secant-line", px(x0), py(y0), px(x1), py(y1), RED, 2);
      g.shapes.push({ type: "circle", id: "secant-point-1", cx: px(x0), cy: py(y0), r: 3, fill: RED }, { type: "circle", id: "secant-point-2", cx: px(x1), cy: py(y1), r: 3, fill: RED });
      label("secant-slope", s.showAnswer === true ? `slope ${slope.toFixed(2)}` : "secant", 160, 163, 8);
    } else if (focus === "definite" || focus === "riemann") {
      const a = xs(s), b = Number(s.xEnd ?? s.b ?? 2), n = Math.max(1, Math.round(Number(s.second ?? 4)));
      for (let i = 0; i < n; i++) {
        const x0 = a + i * (b - a) / n, x1 = a + (i + 1) * (b - a) / n, y = polynomial(s, x0);
        g.shapes.push({ type: "rect", id: `riemann-${i}`, x: px(x0), y: Math.min(py(0), py(y)), width: px(x1) - px(x0), height: Math.abs(py(y) - py(0)), fill: "#c4b5fd88", stroke: PURPLE, role: "riemann-rectangle" });
      }
    }
    label("function", `f(x), ${focus}`, 160, 18, 9);
    if (s.showAnswer === true && focus !== "secant") label("result", resultFor(kind, s), 160, 168, 9);
    return;
  }
  if (kind === "function_family") {
    if (focus === "combine") {
      const x = Number(s.degree ?? 1), inner = x + ys(s), output = xs(s) * inner + z(s);
      label("composition-input", `x = ${x}`, 42, 90, 10);
      line(g, "composition-arrow-1", 70, 86, 120, 86, BLUE, 2);
      arrowHead(g, "composition-arrowhead-1", { x: 70, y: 86 }, { x: 120, y: 86 });
      g.shapes.push({ type: "rect", id: "composition-inner", x: 122, y: 64, width: 72, height: 44, fill: "#dbeafe", stroke: BLUE });
      label("composition-inner-label", `g(x) = ${inner}`, 158, 90, 8, "middle", 70);
      line(g, "composition-arrow-2", 196, 86, 238, 86, PURPLE, 2);
      arrowHead(g, "composition-arrowhead-2", { x: 196, y: 86 }, { x: 238, y: 86 }, PURPLE);
      label("composition-output", s.showAnswer === true ? `f(g(x)) = ${output}` : "f(g(x))", 269, 90, 8, "middle", 80);
      return;
    }
    const { px, py } = axes(g);
    const family = String(s.family ?? "linear");
    const graphX = Array.from({ length: 101 }, (_, i) => -5 + i / 10);
    if (focus === "system" || focus === "compare") {
      const first = (x: number) => focus === "system" ? xs(s) * x + z(s)
        : family === "quadratic" ? xs(s) * (x - ys(s)) ** 2 + z(s) : xs(s) * x + Number(s.b ?? 0);
      const second = (x: number) => focus === "system" ? Number(s.b ?? 0) * x + Number(s.second ?? 0)
        : family === "quadratic" ? Number(s.second ?? 0) * x : z(s) * x + Number(s.second ?? 0);
      const p1 = graphX.map((x) => ({ x: px(x), y: py(first(x)) })).filter((p) => p.y >= 20 && p.y <= 155);
      const p2 = graphX.map((x) => ({ x: px(x), y: py(second(x)) })).filter((p) => p.y >= 20 && p.y <= 155);
      g.samples = graphX.map((x) => ({ x, y: first(x) }));
      g.samples2 = graphX.map((x) => ({ x, y: second(x) }));
      poly(g, "function-curve", p1, "polyline", BLUE);
      poly(g, "function-curve-2", p2, "polyline", PURPLE);
      label("family", `${focus}: two rules`, 160, 18, 9);
      if (s.showAnswer === true) label("result", resultFor(kind, s), 160, 168, 9);
      return;
    }
    const f = (x: number) => family === "quadratic" ? xs(s) * (x - ys(s)) ** 2 + z(s)
      : family === "absolute" ? xs(s) * Math.abs(x - ys(s)) + z(s)
      : family === "exponential" ? xs(s) * Number(s.second ?? 2) ** (x - ys(s)) + z(s)
      : family === "logarithmic" ? xs(s) * Math.log(Math.max(1, x - ys(s))) / Math.log(Math.max(2, Number(s.second ?? 2))) + z(s)
      : family === "sine" ? xs(s) * Math.sin(Number(s.second ?? 1) * x * Math.PI / 180) + z(s)
      : family === "cubic" ? xs(s) * (x - ys(s)) ** 3 + z(s)
      : family === "sqrt" ? Math.sqrt(Math.max(0, x)) : xs(s) * (x - ys(s)) + z(s);
    const samples = Array.from({ length: 101 }, (_, i) => -5 + i / 10);
    const pts = samples.map((x) => ({ x: px(x), y: py(f(x)) })).filter((p) => Number.isFinite(p.y) && p.y >= 20 && p.y <= 155);
    g.samples = samples.map((x) => ({ x, y: f(x) })).filter((p) => Number.isFinite(p.y));
    if (family === "piecewise" && Array.isArray(s.pieces)) {
      const pieces = s.pieces as number[][];
      g.samples = pieces.flatMap(([x1, y1, x2, y2]) => Array.from({ length: 21 }, (_, i) => {
        const x = x1 + (x2 - x1) * i / 20;
        return { x, y: y1 + (y2 - y1) * i / 20 };
      }));
      pieces.forEach(([x1, y1, x2, y2], i) => poly(g, `piecewise-curve-${i}`, [{ x: px(x1), y: py(y1) }, { x: px(x2), y: py(y2) }], "polyline", PURPLE));
    } else poly(g, "function-curve", pts, "polyline");
    label("family", `${family}: ${focus}`, 160, 18, 9);
    if (s.showAnswer === true) label("result", resultFor(kind, s), 160, 168, 9);
    return;
  }
  if (kind === "expression") {
    const a = Math.max(0, Math.abs(xs(s))), b = Math.max(0, Math.abs(ys(s)));
    if (focus === "distribute" && s.variable) {
      const rows = Math.min(a, 8), unitCount = rows * b;
      const tile = 24, startX = Math.max(8, 160 - (tile + 3 * 10) / 2);
      for (let row = 0; row < rows; row++) {
        g.shapes.push({ type: "rect", id: `x-tile-${row}`, x: startX, y: 48 + row * 24, width: tile, height: 18, fill: xs(s) < 0 ? RED : BLUE, stroke: INK, role: "x-tile" });
        for (let u = 0; u < b; u++) g.shapes.push({ type: "rect", id: `unit-${row}-${u}`, x: startX + tile + 3 + u * 10, y: 48 + row * 24, width: 9, height: 18, fill: xs(s) * ys(s) < 0 ? RED : "#16a34a", stroke: INK, role: "unit-tile" });
      }
      label("expression", `${a} rows: (${String(s.variable)} + ${b})`, 160, 32, 9);
      if (s.showAnswer === true) label("expanded", resultFor(kind, s), 160, 168, 9);
      return;
    }
    if (focus === "difference_squares") {
      g.shapes.push({ type: "rect", id: "x-square", x: 40, y: 42, width: 100, height: 100, fill: "#bfdbfe", stroke: BLUE, role: "x-square" });
      const unit = Math.min(18, 54 / b);
      for (let row = 0; row < Math.min(8, b); row++) for (let col = 0; col < Math.min(8, b); col++)
        g.shapes.push({ type: "rect", id: `negative-square-${row}-${col}`, x: 180 + col * unit, y: 50 + row * unit, width: unit, height: unit, fill: "#fecaca", stroke: RED, role: "negative-unit-tile" });
      label("x2", "x²", 90, 94, 12);
      label("minus", `−${b}²`, 208, 81, 10);
      if (s.showAnswer === true) label("factors", `(x + ${b})(x − ${b})`, 160, 163, 10);
      return;
    }
    if (focus === "polynomial_multiply" || focus === "binomial" || focus === "factor") {
      const x = 74, y = 48, cell = 62;
      [[0, 0, "x²"], [1, 0, formatCoefficientTerm(ys(s), "x")], [0, 1, formatCoefficientTerm(xs(s), "x")], [1, 1, `${xs(s) * ys(s)}`]].forEach(([r, c, text], i) => {
        g.shapes.push({ type: "rect", id: `area-cell-${i}`, x: x + Number(c) * cell, y: y + Number(r) * cell, width: cell, height: cell, fill: i === 0 ? "#bfdbfe" : i === 3 ? "#dcfce7" : "#fef3c7", stroke: BLUE, role: "area-cell" });
        label(`area-term-${i}`, String(text), x + Number(c) * cell + cell / 2, y + Number(r) * cell + cell / 2 + 4, 9);
      });
      label("area-widths", `(x + ${xs(s)})(x + ${ys(s)})`, 160, 176, 9);
      if (s.showAnswer === true) label("area-result", resultFor(kind, s), 160, 20, 8);
      return;
    }
    const countX = Math.min(12, Math.abs(xs(s)) + (focus === "combine_like" ? Math.abs(ys(s)) : 0));
    for (let i = 0; i < countX; i++) g.shapes.push({ type: "rect", id: `x-${i}`, x: 24 + (i % 6) * 43, y: 58 + Math.floor(i / 6) * 28, width: 38, height: 22, fill: i % 2 ? RED : BLUE, stroke: INK, role: "x-tile" });
    label("ledger", (s.ledger as { expression: string }[] | undefined)?.[0]?.expression ?? focus, 160, 150, 10);
    if (s.showAnswer === true) label("result", resultFor(kind, s), 160, 168, 9);
    return;
  }
  if (kind === "right_triangle") {
    const a = xs(s), b = ys(s), angle = Number(s.degree ?? 90), radians = angle * Math.PI / 180;
    const scale = Math.min(18, 175 / Math.max(1, a + b * Math.abs(Math.cos(radians))), 105 / Math.max(1, b * Math.sin(radians)));
    const A = { x: 60, y: 142 }, B = { x: 60 + a * scale, y: 142 }, C = { x: 60 + b * Math.cos(radians) * scale, y: 142 - b * Math.sin(radians) * scale };
    poly(g, "triangle", [A, B, C], "polygon", BLUE, "#dbeafe88", 2);
    const opposite = Math.sqrt(a * a + b * b - 2 * a * b * Math.cos(radians));
    if (angle === 90) {
      const ux = (B.x - A.x) / Math.max(1, a * scale), uy = (B.y - A.y) / Math.max(1, a * scale);
      const vx = (C.x - A.x) / Math.max(1, b * scale), vy = (C.y - A.y) / Math.max(1, b * scale);
      const q = 10;
      g.shapes.push({ type: "polyline", id: "right-angle", points: [A, { x: A.x + ux * q, y: A.y + uy * q }, { x: A.x + (ux + vx) * q, y: A.y + (uy + vy) * q }, { x: A.x + vx * q, y: A.y + vy * q }], stroke: INK, fill: "none", strokeWidth: 2 });
    }
    label("angle", `${angle}°`, A.x + 20, A.y - 10, 9);
    label("side-a", `a=${a}`, (A.x + B.x) / 2, A.y + 15, 9);
    label("side-b", `b=${b}`, (A.x + C.x) / 2 - 8, (A.y + C.y) / 2, 9);
    label("side-c", s.showAnswer === true ? `c=${opposite.toFixed(2)}` : "c", (B.x + C.x) / 2 + 8, (B.y + C.y) / 2, 9);
    const angleB = Math.acos(Math.min(1, Math.max(-1, (a * a + opposite * opposite - b * b) / Math.max(1, 2 * a * opposite)))) * 180 / Math.PI;
    const angleC = 180 - angle - angleB;
    label("angle-b", `${angleB.toFixed(0)}°`, B.x + 10, B.y - 10, 8);
    label("angle-c", `${angleC.toFixed(0)}°`, C.x + 8, C.y + 4, 8);
    if (focus === "pythagorean") {
      g.shapes.push({ type: "rect", id: "square-a", x: A.x, y: A.y + 4, width: a * scale, height: a * scale, fill: "#c4b5fd55", stroke: PURPLE, role: "side-square" });
      g.shapes.push({ type: "rect", id: "square-b", x: C.x + 4, y: C.y, width: b * scale, height: b * scale, fill: "#fde68a66", stroke: "#d97706", role: "side-square" });
    }
    return;
  }
  if (kind === "ratio_table") {
    const unitRate = focus === "unit_rate";
    const factor = unitRate ? Math.max(1, ys(s)) : Number(s.second ?? 2);
    const left = 70, top = 52, cellW = 62, cellH = 34;
    const names = Array.isArray(s.quantityLabels) ? s.quantityLabels as string[] : ["miles", "hours"];
    label("row-a", unitRate ? names[0]! : "Quantity A", 18, 76, 8, "start", 48);
    label("row-b", unitRate ? names[1]! : "Quantity B", 18, 112, 8, "start", 48);
    for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) {
      const x = left + c * cellW, y = top + r * cellH;
      g.shapes.push({ type: "rect", id: `cell-${r}-${c}`, x, y, width: cellW, height: cellH, fill: c === 2 && s.showAnswer !== true ? "#f8fafc" : "#fff", stroke: "#64748b" });
    }
    const vals = unitRate ? [[xs(s), xs(s) / factor], [ys(s), ys(s) / factor]] : [[xs(s), xs(s) * factor], [ys(s), ys(s) * factor]];
    label("a1", String(vals[0]![0]), left + cellW / 2, top + 23, 11);
    label("b1", String(vals[1]![0]), left + cellW / 2, top + cellH + 23, 11);
    label("a2", unitRate && s.showAnswer !== true ? "?" : String(vals[0]![1]), left + cellW * 2.5, top + 23, 11);
    label("b2", unitRate && s.showAnswer !== true ? "?" : String(vals[1]![1]), left + cellW * 2.5, top + cellH + 23, 11);
    label("factor", unitRate ? `÷ ${factor}` : `× ${factor}`, left + cellW * 2, top - 8, 9);
    if (focus === "percent") {
      line(g, "number-line", 32, 132, 286, 132, BLUE, 3);
      line(g, "percent-double-line", 32, 158, 286, 158, PURPLE, 2);
      [0, 25, 50, 75, 100].forEach((v, i) => { const x = 32 + i * 63.5; line(g, `percent-tick-${v}`, x, 128, x, 162); label(`percent-${v}`, `${v}%`, x, 125, 8); label(`percent-value-${v}`, `${(Number(s.b ?? 100) * v / 100).toFixed(0)}`, x, 175, 7); });
    }
    return;
  }
  if (kind === "probability") {
    if (focus === "two_way") {
      const counts = Array.isArray(s.tableCounts) ? s.tableCounts as (number | null)[] : [ys(s), Number(s.second ?? xs(s)) - ys(s), null, null];
      const x0 = 75, y0 = 42, cw = 70, ch = 34;
      ["Trait", "No trait", "Total"].forEach((t, i) => label(`col-${i}`, t, x0 + (i + .5) * cw, y0 - 5, 8));
      const hasOtherGroup = counts[2] != null && counts[3] != null;
      const rowLabels = hasOtherGroup ? ["Given group", "Other group", "Total"] : ["Given group"];
      rowLabels.forEach((t, i) => label(`row-${i}`, t, 8, y0 + (i + .65) * ch, 8, "start"));
      for (let r = 0; r < rowLabels.length; r++) for (let c = 0; c < 3; c++) {
        const cells = counts.slice(0, 4);
        const val = r < 2 && c < 2 ? cells[r * 2 + c]
          : r < 2 ? (cells[r * 2] == null || cells[r * 2 + 1] == null ? null : Number(cells[r * 2]) + Number(cells[r * 2 + 1]))
            : c < 2 ? (cells[c] == null || cells[2 + c] == null ? null : Number(cells[c]) + Number(cells[2 + c]))
              : cells.every((n) => n != null) ? cells.reduce<number>((sum, n) => sum + Number(n), 0) : null;
        g.shapes.push({ type: "rect", id: `table-${r}-${c}`, x: x0 + c * cw, y: y0 + r * ch, width: cw, height: ch, fill: val != null && (r === 0 || (r === 2 && c === 0)) ? "#dbeafe" : "#fff", stroke: "#64748b", role: r === 0 && c === 0 ? "target-cell" : undefined });
        label(`count-${r}-${c}`, val == null ? "—" : String(val), x0 + (c + .5) * cw, y0 + (r + .66) * ch, 9);
      }
      return;
    }
    if (focus === "tree") {
      const pNumerator = ys(s), pDenominator = xs(s) || 1;
      const qDenominator = Number(s.second ?? xs(s)) || 1;
      const qNumerator = 1;
      const root = { x: 24, y: 90 }, first = [{ x: 112, y: 48 }, { x: 112, y: 132 }];
      const leaves = [{ x: 262, y: 24 }, { x: 262, y: 66 }, { x: 262, y: 114 }, { x: 262, y: 156 }];
      line(g, "branch-a", root.x, root.y, first[0]!.x, first[0]!.y, BLUE, 2); line(g, "branch-not-a", root.x, root.y, first[1]!.x, first[1]!.y, BLUE, 2);
      for (let i = 0; i < 2; i++) { line(g, `branch-b-${i}`, first[i]!.x, first[i]!.y, leaves[i * 2]!.x, leaves[i * 2]!.y, PURPLE, 2); line(g, `branch-not-b-${i}`, first[i]!.x, first[i]!.y, leaves[i * 2 + 1]!.x, leaves[i * 2 + 1]!.y, PURPLE, 2); }
      label("p-a", `A ${pNumerator}/${pDenominator}`, 66, 56, 8); label("p-not-a", `not A ${pDenominator - pNumerator}/${pDenominator}`, 65, 126, 8);
      label("p-b1", `B ${qNumerator}/${qDenominator}`, 174, 36, 8); label("p-not-b1", `not B ${qDenominator - qNumerator}/${qDenominator}`, 176, 68, 8);
      label("p-b2", `B ${qNumerator}/${qDenominator}`, 174, 118, 8); label("p-not-b2", `not B ${qDenominator - qNumerator}/${qDenominator}`, 176, 150, 8);
      g.shapes.push(...leaves.map((point, i) => ({ type: "circle" as const, id: `leaf-${i}`, cx: point.x, cy: point.y, r: 3, fill: BLUE })));
      if (s.showAnswer === true) leaves.forEach((point, i) => {
        const firstNumerator = i < 2 ? pNumerator : pDenominator - pNumerator;
        const secondNumerator = i % 2 ? qDenominator - qNumerator : qNumerator;
        label(`leaf-product-${i}`, `${firstNumerator * secondNumerator}/${pDenominator * qDenominator}`, point.x + 30, point.y, 8);
      });
      return;
    }
    if (focus === "venn") {
      g.shapes.push({ type: "rect", id: "universe", x: 34, y: 38, width: 252, height: 118, fill: "#f8fafc", stroke: "#94a3b8" });
      g.shapes.push({ type: "circle", id: "set-a", cx: 128, cy: 98, r: 47, fill: "#bfdbfe88", stroke: BLUE });
      g.shapes.push({ type: "circle", id: "set-b", cx: 190, cy: 98, r: 47, fill: "#ddd6fe88", stroke: PURPLE });
      label("universe-label", "U", 47, 53, 8); label("set-a-label", "A", 102, 65, 9); label("set-b-label", "B", 216, 65, 9);
      label("intersection", String(Number(s.b ?? 0) + Number(s.second ?? 0) - Number(s.c ?? 0)), 159, 101, 9);
      return;
    }
    if (focus === "sample_space" || focus === "spinner") {
      const n = Math.min(20, Math.max(2, xs(s) * Number(s.second ?? 1)));
      for (let i = 0; i < n; i++) g.shapes.push({ type: "rect", id: `sample-${i}`, x: 40 + (i % 10) * 24, y: 55 + Math.floor(i / 10) * 38, width: 20, height: 30, fill: i < ys(s) ? "#bfdbfe" : "#fff", stroke: "#64748b" });
      return;
    }
    if (focus === "counting") {
      const slots = Math.min(8, Number(s.r ?? 2));
      for (let i = 0; i < slots; i++) { g.shapes.push({ type: "rect", id: `slot-${i}`, x: 34 + i * 34, y: 69, width: 27, height: 40, fill: "#eff6ff", stroke: BLUE }); label(`slot-label-${i}`, `n${i + 1}`, 47 + i * 34, 92, 8); }
      return;
    }
    const count = Math.min(30, Math.max(2, xs(s)));
    for (let i = 0; i < count; i++) g.shapes.push({ type: "rect", id: `outcome-${i}`, x: 32 + (i % 10) * 27, y: 42 + Math.floor(i / 10) * 28, width: 22, height: 22, fill: i < ys(s) ? "#bfdbfe" : "#fff", stroke: "#64748b" });
    return;
  }
  if (kind === "transformation") {
    const points = Array.isArray(s.points) ? s.points as number[][] : [];
    const image = Array.isArray(s.imagePoints) ? s.imagePoints as number[][] : [];
    const { px, py } = axes(g, -7, 7, 30, 300, 22, 158, -7, 7);
    const map = (pts: number[][]) => pts.map(([x, y]) => ({ x: px(x ?? 0), y: py(y ?? 0) }));
    if (points.length) poly(g, "pre-image", map(points), "polygon", BLUE, "#bfdbfe55");
    if (image.length) poly(g, "image", map(image), "polygon", PURPLE, "#ddd6fe55");
    const placeLabel = (id: string, text: string, point: ScenePoint) => {
      let best: SceneLabel[] = [];
      let bestScore = Number.POSITIVE_INFINITY;
      for (const radius of [10, 18, 26, 34]) {
        for (const [dx, dy] of [
          [-radius, -radius], [0, -radius], [radius, -radius],
          [-radius, 0], [radius, 0],
          [-radius, radius], [0, radius], [radius, radius],
        ]) {
          const start = g.labels.length;
          const anchor: SceneLabel["anchor"] = dx < 0 ? "end" : dx > 0 ? "start" : "middle";
          label(id, text, point.x + dx!, point.y + dy!, 7, anchor);
          const candidate = g.labels.splice(start);
          const score = candidate.reduce((sum, current) => sum + g.labels.filter((existing) =>
            current.bounds.left < existing.bounds.right + 1 &&
            current.bounds.right + 1 > existing.bounds.left &&
            current.bounds.top < existing.bounds.bottom + 1 &&
            current.bounds.bottom + 1 > existing.bounds.top).length, 0);
          if (score < bestScore) {
            best = candidate;
            bestScore = score;
          }
          if (score === 0) {
            g.labels.push(...candidate);
            return;
          }
        }
      }
      g.labels.push(...best);
    };
    points.forEach(([x, y], i) => placeLabel(`source-${i}`, `P${i + 1}`, { x: px(x ?? 0), y: py(y ?? 0) }));
    image.forEach(([x, y], i) => placeLabel(`image-${i}`, `P′${i + 1}`, { x: px(x ?? 0), y: py(y ?? 0) }));
    return;
  }
  if (kind === "vector_plane") {
    const av = Array.isArray(s.a) ? s.a as number[] : [xs(s), ys(s)], bv = Array.isArray(s.b) ? s.b as number[] : [1, 1];
    const sum = s.op === "subtract" ? av.map((n, i) => n - (bv[i] ?? 0)) : s.op === "scale" ? av.map((n) => n * Number(s.scale ?? 1)) : av.map((n, i) => n + (bv[i] ?? 0));
    const lim = Math.max(4, ...av.map(Math.abs), ...bv.map(Math.abs), ...sum.map(Math.abs)) + 1;
    const { px, py } = axes(g, -lim, lim, 32, 300, 23, 156, -lim, lim);
    const origin = { x: px(0), y: py(0) }, tipA = { x: px(av[0] ?? 0), y: py(av[1] ?? 0) }, tipSum = { x: px(sum[0] ?? 0), y: py(sum[1] ?? 0) };
    line(g, "vector-a", origin.x, origin.y, tipA.x, tipA.y, BLUE, 3);
    arrowHead(g, "vector-a-arrowhead", origin, tipA, BLUE);
    if (focus === "add" || focus === "subtract") {
      line(g, "vector-b-head-to-tail", tipA.x, tipA.y, tipSum.x, tipSum.y, PURPLE, 3);
      arrowHead(g, "vector-b-arrowhead", tipA, tipSum, PURPLE);
    } else {
      line(g, "vector-b", origin.x, origin.y, tipSum.x, tipSum.y, PURPLE, 3);
      arrowHead(g, "vector-b-arrowhead", origin, tipSum, PURPLE);
    }
    line(g, "resultant", origin.x, origin.y, tipSum.x, tipSum.y, RED, 2, "5 3");
    label("a", s.view === "complex" ? `${av[0]} ${Number(av[1]) < 0 ? "−" : "+"} ${Math.abs(av[1] ?? 0)}i` : `a=(${av.join(",")})`, tipA.x - 12, tipA.y - 12, 8, "end", 72);
    label("sum", s.showAnswer === true ? `result=(${sum.join(",")})` : "resultant", tipSum.x + 12, tipSum.y + 20, 8, "start", 72);
    return;
  }
  if (kind === "matrix_grid") {
    if (focus === "system") {
      const A = s.a as number[][], B = s.b as number[][];
      const { px, py } = axes(g, -5, 5, 38, 300, 24, 150);
      const eqs = (A ?? []).slice(0, 2).map((row, i) => {
        const rhs = B?.[i]?.[0] ?? 0, slope = -(row?.[0] ?? 0) / (row?.[1] || 1), intercept = rhs / (row?.[1] || 1);
        line(g, `equation-${i}`, px(-5), py(slope * -5 + intercept), px(5), py(slope * 5 + intercept), i ? PURPLE : BLUE, 2);
        return `${formatMathExpression([{ coefficient: row?.[0] ?? 0, variable: "x" }, { coefficient: row?.[1] ?? 0, variable: "y" }])} = ${rhs}`;
      });
      label("equation-label-1", eqs[0] ?? "", 108, 18, 7, "start"); label("equation-label-2", eqs[1] ?? "", 215, 18, 7, "start");
      if (s.showAnswer === true) {
        const det = (A?.[0]?.[0] ?? 0) * (A?.[1]?.[1] ?? 0) - (A?.[0]?.[1] ?? 0) * (A?.[1]?.[0] ?? 0);
        if (det) {
          const x = ((B?.[0]?.[0] ?? 0) * (A?.[1]?.[1] ?? 0) - (A?.[0]?.[1] ?? 0) * (B?.[1]?.[0] ?? 0)) / det;
          const y = ((A?.[0]?.[0] ?? 0) * (B?.[1]?.[0] ?? 0) - (B?.[0]?.[0] ?? 0) * (A?.[1]?.[0] ?? 0)) / det;
          g.shapes.push({ type: "circle", id: "intersection", cx: px(x), cy: py(y), r: 4, fill: RED });
          label("intersection-label", `(${x.toFixed(1)},${y.toFixed(1)})`, px(x) + 14, py(y) - 8, 8);
        }
      }
      return;
    }
    const matrix = Array.isArray(s.a) ? s.a as number[][] : [];
    matrix.slice(0, 4).forEach((row, r) => row.slice(0, 4).forEach((value, c) => {
      g.shapes.push({ type: "rect", id: `matrix-cell-${r}-${c}`, x: 88 + c * 40, y: 48 + r * 28, width: 38, height: 26, fill: r === 0 || c === 0 ? "#dbeafe" : "#fff", stroke: "#64748b" });
      label(`matrix-value-${r}-${c}`, String(value), 107 + c * 40, 66 + r * 28, 9);
    }));
    line(g, "matrix-left-bracket", 80, 44, 80, 136, INK, 2);
    line(g, "matrix-left-top", 80, 44, 86, 44, INK, 2);
    line(g, "matrix-left-bottom", 80, 136, 86, 136, INK, 2);
    line(g, "matrix-right-bracket", 252, 44, 252, 136, INK, 2);
    line(g, "matrix-right-top", 246, 44, 252, 44, INK, 2);
    line(g, "matrix-right-bottom", 246, 136, 252, 136, INK, 2);
    return;
  }
  if (kind === "solid_figure") {
    const dims = Array.isArray(s.values) ? s.values as number[] : [xs(s), ys(s), z(s)];
    const [l, w, h] = dims;
    const scale = Math.min(20, 220 / (2 * l + 2 * w), 100 / (h + w));
    const x0 = 38, y0 = 45;
    const face = (id: string, x: number, y: number, width: number, height: number) => g.shapes.push({ type: "rect", id, x, y, width, height, fill: "#bfdbfe", stroke: BLUE, role: "net-face" });
    if (focus === "net") {
      face("net-front", x0 + w * scale, y0, l * scale, h * scale);
      face("net-left", x0, y0, w * scale, h * scale); face("net-right", x0 + (w + l) * scale, y0, w * scale, h * scale);
      face("net-back", x0 + 2 * w * scale + l * scale, y0, l * scale, h * scale);
      face("net-top", x0 + w * scale, y0 - w * scale, l * scale, w * scale);
      face("net-bottom", x0 + w * scale, y0 + h * scale, l * scale, w * scale);
      label("net-front-dimensions", `${l} × ${h}`, x0 + (w + l / 2) * scale, y0 + h * scale / 2, 8);
      label("net-left-dimensions", `${w} × ${h}`, x0 + w * scale / 2, y0 + h * scale / 2, 8);
      label("net-right-dimensions", `${w} × ${h}`, x0 + (w + l + w / 2) * scale, y0 + h * scale / 2, 8);
      label("net-back-dimensions", `${l} × ${h}`, x0 + (2 * w + 1.5 * l) * scale, y0 + h * scale / 2, 8);
      label("net-top-dimensions", `${l} × ${w}`, x0 + (w + l / 2) * scale, y0 - w * scale / 2, 8);
      label("net-bottom-dimensions", `${l} × ${w}`, x0 + (w + l / 2) * scale, y0 + (h + w / 2) * scale, 8);
    } else {
      const shape = String(s.shape ?? "prism");
      if (shape === "cylinder") {
        g.shapes.push({ type: "ellipse", id: "solid-top", cx: 164, cy: 58, rx: 44, ry: 14, fill: "#dbeafe", stroke: BLUE });
        line(g, "solid-left", 120, 58, 120, 126, BLUE, 2); line(g, "solid-right", 208, 58, 208, 126, BLUE, 2);
        g.shapes.push({ type: "ellipse", id: "solid-bottom", cx: 164, cy: 126, rx: 44, ry: 14, fill: "#bfdbfe", stroke: BLUE });
      } else if (shape === "cone") {
        g.shapes.push({ type: "ellipse", id: "solid-base", cx: 164, cy: 128, rx: 44, ry: 14, fill: "#bfdbfe", stroke: BLUE });
        line(g, "cone-left", 120, 128, 164, 42, BLUE, 2); line(g, "cone-right", 164, 42, 208, 128, BLUE, 2);
      } else if (shape === "pyramid") {
        poly(g, "solid-pyramid", [{ x: 110, y: 120 }, { x: 160, y: 48 }, { x: 215, y: 120 }, { x: 160, y: 145 }], "polygon", BLUE, "#dbeafe");
        line(g, "pyramid-edge", 160, 48, 160, 145, PURPLE, 1);
      } else {
        poly(g, "solid-prism-front", [{ x: 80, y: 78 }, { x: 170, y: 78 }, { x: 170, y: 135 }, { x: 80, y: 135 }], "polygon", BLUE, "#bfdbfe");
        poly(g, "solid-prism-side", [{ x: 170, y: 78 }, { x: 210, y: 50 }, { x: 210, y: 108 }, { x: 170, y: 135 }], "polygon", BLUE, "#ddd6fe");
        poly(g, "solid-prism-top", [{ x: 80, y: 78 }, { x: 120, y: 50 }, { x: 210, y: 50 }, { x: 170, y: 78 }], "polygon", BLUE, "#eff6ff");
      }
      label("solid-dimensions", `length ${l} · width ${w} · height ${h}`, 160, 160, 9);
    }
    if (focus === "volume") {
      const n = Math.min(12, Math.max(1, l * w * h));
      for (let i = 0; i < n; i++) g.shapes.push({ type: "rect", id: `unit-cube-${i}`, x: 45 + (i % 6) * 34, y: 52 + Math.floor(i / 6) * 34, width: 28, height: 28, fill: "#c4b5fd", stroke: PURPLE, role: "unit-cube" });
    }
    label("dimensions", `${l} × ${w} × ${h}`, 160, 175, 8);
    return;
  }
  if (kind === "proof_steps") {
    const rows = Array.isArray(s.proofSteps) ? s.proofSteps as { statement: string; reason: string }[] : [];
    label("statement-head", "Statement", 90, 25, 8); label("reason-head", "Reason", 230, 25, 8);
    rows.slice(0, 3).forEach((row, i) => {
      const y = 45 + i * 26;
      g.shapes.push({ type: "rect", id: `proof-row-${i}`, x: 12, y: y - 13, width: 296, height: 23, fill: "#fff", stroke: "#cbd5e1" });
      label(`proof-statement-${i}`, row.statement, 18, y, 7, "start", 140);
      label(`proof-reason-${i}`, row.reason, 166, y, 7, "start", 140);
    });
    if (focus === "triangle_sum") {
      poly(g, "proof-triangle", [{ x: 190, y: 163 }, { x: 280, y: 163 }, { x: 235, y: 115 }], "polygon", BLUE, "none");
      label("angle-a", `${xs(s)}°`, 199, 144, 7); label("angle-b", `${ys(s)}°`, 270, 144, 7); label("angle-c", `${z(s)}°`, 235, 121, 7);
    }
    return;
  }
  if (kind === "circle_measure") {
    const cx = 160, cy = 94, r = 55, angle = Number(s.b ?? 90) * Math.PI / 180;
    g.shapes.push({ type: "circle", id: "circle", cx, cy, r, fill: "#eff6ff", stroke: BLUE, strokeWidth: 2 });
    line(g, "radius", cx, cy, cx + r, cy, RED, 2);
    line(g, "second-radius", cx, cy, cx + r * Math.cos(angle), cy - r * Math.sin(angle), PURPLE, 2);
    if (focus === "sector") g.shapes.push({ type: "path", id: "sector", d: `M ${cx} ${cy} L ${cx + r} ${cy} A ${r} ${r} 0 0 0 ${cx + r * Math.cos(angle)} ${cy - r * Math.sin(angle)} Z`, fill: "#c4b5fd66", stroke: PURPLE });
    label("radius-label", `r=${xs(s)}`, 190, 89, 8); label("angle-label", `${Number(s.b ?? 90)}°`, 174, 75, 8);
    if (s.showAnswer === true) label("result", resultFor(kind, s), 160, 168, 9);
    return;
  }
  if (kind === "logic_graph") {
    const detail = (s.logic ?? {}) as State;
    const values = Array.isArray(detail.values) ? detail.values as number[] : [];
    if (focus === "venn_sets") {
      const universe = Math.max(1, Math.min(12, values[0] ?? 12));
      g.shapes.push({ type: "rect", id: "logic-universe", x: 24, y: 32, width: 272, height: 128, fill: "#f8fafc", stroke: "#94a3b8" });
      g.shapes.push({ type: "circle", id: "logic-set-a", cx: 126, cy: 96, r: 48, fill: "#bfdbfe66", stroke: BLUE });
      g.shapes.push({ type: "circle", id: "logic-set-b", cx: 194, cy: 96, r: 48, fill: "#ddd6fe66", stroke: PURPLE });
      const aOnly: number[] = [], bOnly: number[] = [], both: number[] = [], neither: number[] = [];
      for (let n = 1; n <= universe; n++) {
        const inA = n % 2 === 0, inB = n % 3 === 0;
        (inA && inB ? both : inA ? aOnly : inB ? bOnly : neither).push(n);
      }
      label("venn-a", "A: even", 102, 58, 8);
      label("venn-b", "B: ×3", 214, 58, 8);
      if (s.showAnswer === true) {
        label("venn-a-only", aOnly.join(" · "), 105, 100, 8, "middle", 58);
        label("venn-intersection", both.join(" · "), 160, 100, 8, "middle", 44);
        label("venn-b-only", bOnly.join(" · "), 215, 100, 8, "middle", 48);
        label("venn-outside", neither.join(" · "), 160, 151, 7, "middle", 110);
      }
      return;
    }
    if (focus === "conditional") {
      const [p, q] = (detail.text as string[] | undefined) ?? [];
      label("conditional-p", `p: ${p ?? "condition"}`, 160, 52, 9, "middle", 250);
      label("conditional-q", `q: ${q ?? "conclusion"}`, 160, 77, 9, "middle", 250);
      line(g, "conditional-arrow", 70, 100, 250, 100, BLUE, 2);
      arrowHead(g, "conditional-arrowhead", { x: 70, y: 100 }, { x: 250, y: 100 });
      label("counterexample", s.showAnswer === true ? `Counterexample to q → p: ${values[0] ?? 0}` : "Counterexample to q → p", 160, 132, 9, "middle", 260);
      return;
    }
    if (focus === "truth_table") {
      const heads = ["p", "q", "p → q"];
      heads.forEach((t, i) => label(`truth-head-${i}`, t, 100 + i * 62, 39, 9));
      const rows = [[true, true, true], [true, false, false], [false, true, true], [false, false, true]];
      rows.forEach((row, r) => row.forEach((value, c) => {
        g.shapes.push({ type: "rect", id: `truth-cell-${r}-${c}`, x: 72 + c * 62, y: 44 + r * 24, width: 62, height: 24, fill: r === 1 && c === 2 ? "#fecaca" : "#fff", stroke: "#94a3b8" });
        label(`truth-${r}-${c}`, c === 2 && s.showAnswer !== true ? "?" : value ? "T" : "F", 103 + c * 62, 61 + r * 24, 9);
      }));
      return;
    }
    if (focus === "recursion_trace") {
      const [first = 3, add = 4, n = 5] = values;
      for (let i = 1; i <= n; i++) {
        const value = first + (i - 1) * add, x = 28 + (i - 1) * 56;
        g.shapes.push({ type: "rect", id: `recursion-${i}`, x, y: 66, width: 46, height: 38, fill: "#eff6ff", stroke: BLUE });
        label(`recursion-n-${i}`, `a${i}`, x + 23, 61, 8);
        label(`recursion-value-${i}`, i === n && s.showAnswer !== true ? "?" : String(value), x + 23, 91, 9);
      }
      label("recursion-rule", `Start ${first}; add ${add} each step`, 160, 134, 9);
      return;
    }
    if (focus === "shortest_path") {
      const nodes = (detail.nodes as string[] | undefined) ?? ["A", "B", "C", "D", "E"];
      const edges = (detail.edges as [string, string, number][] | undefined) ?? [];
      const positions: Record<string, ScenePoint> = { A: { x: 35, y: 92 }, B: { x: 104, y: 42 }, C: { x: 104, y: 142 }, D: { x: 214, y: 142 }, E: { x: 284, y: 92 } };
      const dist: Record<string, number> = Object.fromEntries(nodes.map((n) => [n, Infinity]));
      const prev: Record<string, string> = {};
      dist.A = 0;
      const pending = new Set(nodes);
      while (pending.size) {
        const current = [...pending].sort((a, b) => dist[a]! - dist[b]!)[0]!;
        pending.delete(current);
        for (const [u, v, weight] of edges) {
          const next = u === current ? v : v === current ? u : "";
          if (next && dist[current]! + weight < dist[next]!) { dist[next] = dist[current]! + weight; prev[next] = current; }
        }
      }
      const path = ["E"];
      while (path[0] !== "A" && prev[path[0]!]) path.unshift(prev[path[0]!]!);
      const pathEdges = new Set((s.showAnswer === true ? path.slice(1).map((v, i) => `${path[i]}:${v}`) : []));
      edges.forEach(([u, v, weight], i) => {
        const chosen = pathEdges.has(`${u}:${v}`) || pathEdges.has(`${v}:${u}`);
        line(g, `graph-edge-${i}`, positions[u]!.x, positions[u]!.y, positions[v]!.x, positions[v]!.y, chosen ? RED : "#94a3b8", chosen ? 3 : 1.5);
        label(`graph-weight-${i}`, String(weight), (positions[u]!.x + positions[v]!.x) / 2, (positions[u]!.y + positions[v]!.y) / 2 - 5, 8);
      });
      nodes.forEach((node) => { const p = positions[node]!; g.shapes.push({ type: "circle", id: `graph-node-${node}`, cx: p.x, cy: p.y, r: 13, fill: "#fff", stroke: BLUE, strokeWidth: 2 }); label(`graph-node-label-${node}`, node, p.x, p.y + 3, 9); });
      if (s.showAnswer === true) label("path-total", `${path.join(" → ")} = ${dist.E}`, 160, 174, 8);
      return;
    }
    const [start = 0, end = 39, counterexample = 40] = values;
    label("pattern-range", `Test n = ${start} … ${end}`, 160, 35, 9);
    [0, 1, 2, 3, 4, 5].forEach((n) => g.shapes.push({ type: "circle", id: `pattern-sample-${n}`, cx: 62 + n * 38, cy: 122 - Math.min(75, (n * n + n + 41) / 3), r: 3, fill: BLUE }));
    if (s.showAnswer === true) {
      for (let i = 0; i < 5; i++) {
        const n = start + i * Math.max(1, Math.floor((end - start) / 4)), val = n * n + n + 41;
        label(`pattern-case-${i}`, `${n}: ${val}`, 48 + i * 56, 80, 8);
      }
      label("pattern-counterexample", `n=${counterexample}: ${counterexample ** 2 + counterexample + 41} = 41²`, 160, 132, 9);
    } else label("pattern-counterexample", "A later case tests the conjecture", 160, 132, 9);
    return;
  }
  if (kind === "finance_ledger") {
    const detail = (s.finance ?? {}) as State;
    const values = Array.isArray(detail.values) ? detail.values as number[] : [];
    const money = (cents: number) => `${cents < 0 ? "−" : ""}$${Math.floor(Math.abs(cents) / 100).toLocaleString("en-US")}.${String(Math.abs(cents) % 100).padStart(2, "0")}`;
    const row = (id: string, title: string, value: string, y: number) => {
      g.shapes.push({ type: "rect", id: `${id}-row`, x: 24, y: y - 14, width: 272, height: 20, fill: "#fff", stroke: "#cbd5e1" });
      label(`${id}-title`, title, 34, y, 8, "start", 155);
      label(`${id}-value`, value, 286, y, 8, "end", 100);
    };
    label("finance-title", focus.replaceAll("_", " "), 160, 21, 10);
    if (focus === "make_change") {
      const [price = 0, paid = 0] = values;
      row("price", "Price", money(price), 50); row("paid", "Paid", money(paid), 75);
      row("change", "Change", s.showAnswer === true ? money(paid - price) : "?", 100);
    } else if (focus === "budget") {
      const [income = 0, goal = 0, ...expenses] = values;
      row("income", "Income", money(income), 48);
      expenses.forEach((expense, i) => row(`expense-${i}`, `Expense ${i + 1}`, money(expense), 70 + i * 20));
      const remaining = income - goal - expenses.reduce((sum, value) => sum + value, 0);
      row("after-goal", "After savings goal", s.showAnswer === true ? money(remaining) : "?", 150);
    } else if (focus === "discount_tax") {
      const [price = 0, discount = 0, tax = 0] = values;
      const afterDiscount = price - Math.round(price * discount / 10000), total = afterDiscount + Math.round(afterDiscount * tax / 10000);
      row("original", "Original price", money(price), 50); row("discount", `${discount / 100}% off`, money(-Math.round(price * discount / 10000)), 74);
      row("after-discount", "After discount", money(afterDiscount), 98); row("tax", `${tax / 100}% tax`, money(Math.round(afterDiscount * tax / 10000)), 122);
      row("total", "Total", s.showAnswer === true ? money(total) : "?", 146);
    } else if (focus === "simple_interest" || focus === "compound_interest" || focus === "inflation") {
      const [principal = 0, rate = 0, years = 1] = values;
      let balance = principal;
      for (let year = 0; year <= Math.min(years, 4); year++) {
        if (year > 0) balance = focus === "simple_interest" ? principal + Math.round(principal * rate / 10000) * year : Math.round(balance * (10000 + rate) / 10000);
        row(`year-${year}`, `Year ${year}`, s.showAnswer === true || year === 0 ? money(balance) : "?", 51 + year * 23);
      }
    } else if (focus === "loan_total") {
      const [principal = 0, monthlyRate = 0, months = 1] = values;
      const r = monthlyRate / 10000, payment = Math.round(principal * r * (1 + r) ** months / ((1 + r) ** months - 1)), total = payment * months;
      row("principal", "Principal", money(principal), 55); row("payment", "Monthly payment", s.showAnswer === true ? money(payment) : "?", 82);
      row("loan-total", "Total paid", s.showAnswer === true ? money(total) : "?", 109);
    } else {
      const [loss = 0, chance = 0, premium = 0] = values;
      row("loss", "Possible loss", money(loss), 58); row("chance", "Chance", `${chance / 100}%`, 84);
      row("expected-loss", "Expected loss", s.showAnswer === true ? money(Math.round(loss * chance / 10000)) : "?", 110); row("premium", "Premium", money(premium), 136);
    }
    return;
  }
  if (kind === "unit_circle") {
    const degree = Number(s.degree ?? 45), theta = degree * Math.PI / 180, cx = 160, cy = 91, r = 56, x = cx + r * Math.cos(theta), y = cy - r * Math.sin(theta);
    line(g, "x-axis", 65, cy, 255, cy); line(g, "y-axis", cx, 18, cx, 164);
    g.shapes.push({ type: "circle", id: "unit-circle", cx, cy, r, fill: "#eff6ff", stroke: BLUE, strokeWidth: 2 });
    line(g, "ray", cx, cy, x, y, PURPLE, 3); line(g, "cos-leg", cx, cy, x, cy, "#64748b", 1, "4 3"); line(g, "sin-leg", x, cy, x, y, "#64748b", 1, "4 3");
    g.shapes.push({ type: "circle", id: "unit-point", cx: x, cy: y, r: 4, fill: RED });
    label("cos-axis", "cos θ", 274, 89, 8); label("sin-axis", "sin θ", 164, 18, 8); label("cos-value", "cos θ", (cx + x) / 2, cy + 13, 8); label("sin-value", "sin θ", x + 20, (cy + y) / 2, 8);
    if (s.showAnswer === true) label("result", resultFor(kind, s), 160, 168, 9);
    return;
  }
  label("focus", `${kind}: ${focus}`, 160, 90, 10);
  if (s.showAnswer === true) label("result", resultFor(kind, s), 160, 168, 9);
}

export function sceneGeometryForState(kind: string, rawState: unknown, opts: { mini?: boolean } = {}): TeachingSceneGeometry {
  const state = (rawState && typeof rawState === "object" ? rawState : {}) as State;
  const detail = (state.logic ?? state.finance ?? state) as State;
  const focus = String(state.focus ?? detail.focus ?? state.view ?? state.op ?? "default");
  const { geometry, label } = empty(kind, focus);
  draw(geometry, label, kind, state);
  return geometry;
}

export function sceneGeometry(model: MathSceneModel, beatIndex: number, opts: { mini?: boolean } = {}) {
  const beat = model.beats[beatIndex];
  if (!beat) return sceneGeometryForState(model.kind, {}, opts);
  return sceneGeometryForState(model.kind, beat.state, opts);
}
