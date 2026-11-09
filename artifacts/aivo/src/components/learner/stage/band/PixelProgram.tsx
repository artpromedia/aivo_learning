"use client";
import * as React from "react";
import { parseLocaleNumber } from "@aivo/lesson-shell/client";
import { parsePixelText, printPixelText, runPixelProgram, type PixelExpr, type PixelProgram as Program, type PixelStmt } from "@aivo/content-pack/scene-client";
import { targetStyle, controlStyle } from "../kit/kitStyles";
import { Preview } from "./p7Preview";
import { Button, Options, Questions, Surface, focus, useP7, type P7Props } from "./p7Shared";

interface Entry { node: PixelStmt; list: Program; index: number; depth: number; parent?: Entry; branch?: "body" | "then" | "else" }
function entries(program: Program, parent?: Entry, branch?: Entry["branch"]): Entry[] {
  return program.flatMap((node, index) => {
    const entry = { node, list: program, index, depth: parent ? parent.depth + 1 : 1, parent, branch };
    return [entry, ...("body" in node ? entries(node.body, entry, "body") : []), ...(node.op === "if" ? [...entries(node.then, entry, "then"), ...entries(node.else ?? [], entry, "else")] : [])];
  });
}
const makeStatement = (op: string): PixelStmt => {
  switch (op) {
    case "move": return { op: "move" };
    case "turnLeft": return { op: "turn", dir: "left" };
    case "turnRight": return { op: "turn", dir: "right" };
    case "repeat": return { op: "repeat", times: 2, body: [] };
    case "while": return { op: "while", cond: { not: { sense: "atGoal" } }, body: [] };
    case "if": return { op: "if", cond: { sense: "wallAhead" }, then: [] };
    case "ifElse": return { op: "if", cond: { sense: "wallAhead" }, then: [], else: [] };
    case "set": return { op: "set", name: "x", value: 1 };
    case "change": return { op: "change", name: "x", by: 1 };
    case "onEvent": return { op: "on", event: "start", body: [] };
    default: return { op: "say", value: 1 };
  }
};
function Expression({ props, value, onChange, onError }: { props: P7Props; value: PixelExpr; onChange: (value: PixelExpr) => void; onError: (invalid: boolean) => void }) {
  const { t } = useP7(props);
  const [text, setText] = React.useState(() => printPixelText([{ op: "say", value }]).replace(/^say /, ""));
  return <label>{t("expression")}<input aria-label={t("expression")} className={focus} data-register-target={props.register} style={{ ...targetStyle(props.register), ...controlStyle, width: "100%" }} value={text} onChange={event => {
    setText(event.target.value);
    const parsed = parsePixelText(`say ${event.target.value}`);
    const statement = parsed.ok ? parsed.program[0] : undefined;
    const valid = parsed.ok && parsed.program.length === 1 && statement?.op === "say";
    onError(!valid);
    if (valid && statement?.op === "say") onChange(statement.value);
  }} /></label>;
}

export function PixelProgram(props: P7Props) {
  const ui = useP7(props);
  const activity = props.scene.bandActivity?.kind === "program" ? props.scene.bandActivity : null;
  const [program, setProgram] = React.useState<Program>(() => structuredClone(activity?.seed ?? []));
  const [text, setText] = React.useState(() => printPixelText(activity?.seed ?? []));
  const [selected, setSelected] = React.useState(-1);
  const [expressionError, setExpressionError] = React.useState(false);
  const [assigned, setAssigned] = React.useState<Record<string, string | number>>({});
  const [preview, setPreview] = React.useState<ReturnType<typeof runPixelProgram> | null>(null);
  const [previewKey, setPreviewKey] = React.useState(0);
  const [inputText, setInputText] = React.useState<Record<string, string>>({});
  const inputs = React.useMemo(() => Object.fromEntries(Object.entries(inputText).map(([name, raw]) => {
    const parsed = parseLocaleNumber(raw);
    return [name, parsed.ok ? parsed.value : 0];
  })), [inputText]);
  if (!activity) return null;
  const textEditor = activity.editor === "text" && props.level !== "NON_VERBAL";
  const parsed = textEditor ? parsePixelText(text) : { ok: true as const, program };
  const error = expressionError ? ui.t("errors.parse") : !parsed.ok ? ui.t("parseLine", { value: parsed.error.line ?? 1 }) : "";
  const nodes = entries(program);
  const chosen = nodes[selected]?.node;
  const edit = (action: (copy: Program, current?: Entry) => void) => {
    const copy = structuredClone(program);
    action(copy, entries(copy)[selected]);
    setProgram(copy); setExpressionError(false); setPreview(null);
  };
  const expression = chosen && ("value" in chosen ? chosen.value : "times" in chosen ? chosen.times : "cond" in chosen ? chosen.cond : "by" in chosen ? chosen.by : undefined);
  const readOnly = activity.trace && activity.questions?.length;
  const summary = (node: PixelStmt) => {
    if (node.op === "turn") return ui.t(`instructions.${node.dir === "left" ? "turnLeft" : "turnRight"}`);
    return ui.t(`instructions.${node.op === "on" ? "onEvent" : node.op}`);
  };
  const grid = activity.world?.grid;
  const world = (position: [number, number], facing = activity.world?.facing ?? "n") => grid && <div className="max-w-full overflow-auto"><table dir="ltr" aria-label={ui.t("map")}><caption>⚑ {ui.t("goal")} · ▧ {ui.t("wall")}</caption><tbody>{Array.from({ length: grid.h }, (_, row) => <tr key={row}>{Array.from({ length: grid.w }, (__, col) => {
    const robot = position[0] === col && position[1] === row;
    const goal = grid.goal[0] === col && grid.goal[1] === row;
    const wall = activity.world?.walls?.some(([x, y]) => x === col && y === row);
    const terrain = robot ? ui.t("robot", { row: row + 1, column: col + 1 }) : goal ? ui.t("goal") : wall ? ui.t("wall") : ui.t("terrain.road");
    return <td key={col} aria-label={ui.t("cell", { row: row + 1, column: col + 1, terrain })} className="border border-border-default p-2">{robot ? { n: "↑", e: "→", s: "↓", w: "←" }[facing] : goal ? "⚑" : wall ? "▧" : "·"}</td>;
  })}</tr>)}</tbody></table></div>;
  return <Surface props={props} status={ui.status} tried={ui.tried}>
    {!preview && grid && world(grid.start)}
    {readOnly ? <pre dir="ltr" className="max-w-full overflow-auto">{printPixelText(activity.seed ?? [])}</pre> : textEditor ? <label>{ui.t("editor")}<div dir="ltr" className="p7-code"><pre aria-hidden="true">{text.split("\n").map((_, i) => i + 1).join("\n")}</pre><textarea dir="ltr" placeholder={printPixelText(activity.seed ?? [{ op: "say", value: 1 }])} aria-label={ui.t("editor")} className={focus} data-register-target={props.register} style={{ ...targetStyle(props.register), ...controlStyle, width: "100%", minHeight: "var(--register-g912-target)" }} rows={10} value={text} onChange={e => { setText(e.target.value); setPreview(null); }} /></div></label> : <>
      <Options props={props} label={ui.t("palette")} options={activity.palette.map(op => ({ id: op, label: ui.t(`instructions.${op}`), glyph: op === "move" ? "↑" : op === "turnLeft" ? "↶" : op === "turnRight" ? "↷" : "◆" }))} onSelect={option => edit((copy, current) => { const statement = makeStatement(option.id); if (current) current.list.splice(current.index + 1, 0, statement); else copy.push(statement); })} />
      <div role="tree" aria-label={ui.t("editor")} className="grid gap-2">{nodes.map((entry, i) => <Button key={i} register={props.register} role="treeitem" aria-level={entry.depth} aria-selected={selected === i} onClick={() => { setSelected(i); setExpressionError(false); }} style={{ marginInlineStart: `calc(var(--space-3) * ${entry.depth - 1})`, background: selected === i ? "var(--brand-wash)" : "var(--card)" }}>{i + 1}. {summary(entry.node)} {entry.branch && ui.t(`branches.${entry.branch}`)}</Button>)}</div>
      {!nodes.length && <p>{ui.t("empty")}</p>}
      {chosen && <div className="grid gap-2">
        {("name" in chosen) && <label>{ui.t("variable")}<input className={focus} style={{ ...targetStyle(props.register), ...controlStyle }} aria-label={ui.t("variable")} value={chosen.name} onChange={e => edit((_, current) => { if (current && "name" in current.node) current.node.name = e.target.value; })} /></label>}
        {expression !== undefined && <Expression key={selected} props={props} value={expression} onError={setExpressionError} onChange={value => edit((_, current) => { if (!current) return; const node = current.node; if ("value" in node) node.value = value; else if ("times" in node) node.times = value; else if ("cond" in node) node.cond = value; else if ("by" in node) node.by = value; })} />}
        {chosen.op === "on" && <Options props={props} label={ui.t("event")} options={[{ id: "start", label: ui.t("startEvent") }, { id: "tap", label: ui.t("tapEvent") }]} selected={[chosen.event]} onSelect={option => edit((_, current) => { if (current?.node.op === "on") current.node.event = option.id as "start" | "tap"; })} />}
        <div className="flex flex-wrap gap-2">
          <Button register={props.register} disabled={!nodes[selected]?.index} onClick={() => edit((_, current) => { if (current && current.index > 0) { const [node] = current.list.splice(current.index, 1); current.list.splice(current.index - 1, 0, node); setSelected(Math.max(0, selected - 1)); } })}>{ui.t("moveUp")}</Button>
          <Button register={props.register} disabled={nodes[selected]?.index === (nodes[selected]?.list.length ?? 0) - 1} onClick={() => edit((_, current) => { if (current && current.index < current.list.length - 1) { const [node] = current.list.splice(current.index, 1); current.list.splice(current.index + 1, 0, node); setSelected(-1); } })}>{ui.t("moveDown")}</Button>
          <Button register={props.register} disabled={!nodes[selected]?.index || !("body" in nodes[selected].list[nodes[selected].index - 1] || nodes[selected].list[nodes[selected].index - 1].op === "if")} onClick={() => edit((_, current) => { if (!current || !current.index) return; const parent = current.list[current.index - 1]; const child = "body" in parent ? parent.body : parent.op === "if" ? parent.then : null; if (child) child.push(...current.list.splice(current.index, 1)); setSelected(-1); })}>{ui.t("indent")}</Button>
          <Button register={props.register} disabled={!nodes[selected]?.parent} onClick={() => edit((_, current) => { if (current?.parent) { const [node] = current.list.splice(current.index, 1); current.parent.list.splice(current.parent.index + 1, 0, node); setSelected(-1); } })}>{ui.t("outdent")}</Button>
          {chosen.op === "if" && <Button register={props.register} onClick={() => edit((_, current) => { if (current?.node.op === "if") (current.node.else ??= []).push({ op: "move" }); })}>{ui.t("addElse")}</Button>}
          <Button register={props.register} onClick={() => edit((_, current) => { if (current) current.list.splice(current.index, 1); setSelected(-1); })}>{ui.t("remove")}</Button>
        </div>
      </div>}
    </>}
    {activity.inputs?.map(name => <label dir="ltr" key={name}>{ui.t("input", { value: name })}<input aria-label={ui.t("input", { value: name })} type="text" inputMode="decimal" placeholder="0" className={focus} style={{ ...targetStyle(props.register), ...controlStyle }} value={inputText[name] ?? ""} onChange={e => { const value = e.target.value; setInputText(p => ({ ...p, [name]: value })); }} /></label>)}
    {activity.tests && <div className="p7-tests-viewport max-w-full overflow-auto" tabIndex={0} role="region" aria-label={ui.t("testPreview")}><table dir="ltr" className="p7-tests"><thead><tr><th scope="col">{ui.t("testInput")}</th><th scope="col">{ui.t("testExpected")}</th><th scope="col">{ui.t("testPreview")}</th></tr></thead><tbody>{activity.tests.map(test => {
      const run = preview && parsed.ok ? runPixelProgram(activity, parsed.program, test.inputs) : null;
      const pass = run && !run.error && (!activity.world || run.reachedGoal) && (!test.expectSay || JSON.stringify(run.said) === JSON.stringify(test.expectSay));
      return <tr key={test.id}><td>{Object.entries(test.inputs).map(([k, v]) => `${k} = ${v}`).join(", ") || "—"}</td><td>{(test.expectSay ?? []).join(", ") || "—"}</td><td>{ui.t(run ? pass ? "testPass" : "testFail" : "testNotRun")}</td></tr>;
    })}</tbody></table></div>}
    {error && <p role="status" aria-live="polite">{error}</p>}
    <Button register={props.register} disabled={Boolean(error)} onClick={() => { if (parsed.ok) { const result = runPixelProgram(activity, parsed.program, inputs); setPreview(result); setPreviewKey(k => k + 1); ui.setStatus(result.error ? ui.t(`errors.${result.error.code}`) : ui.t("previewOnly")); } }}>{ui.t("run")}</Button>
    {preview && <><Preview key={previewKey} register={props.register} reducedMotion={props.prefersReducedMotion} frames={preview.trace.map((frame, i) => <div key={i}>{world(frame.position, frame.facing)}<p>{ui.t("robot", { column: frame.position[0] + 1, row: frame.position[1] + 1 })}</p><p>{ui.t("output", { value: frame.said.join(", ") })}</p><dl>{Object.entries(frame.variables).map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl></div>)} />{preview.error && <p>{ui.t(`errors.${preview.error.code}`)}</p>}</>}
    {readOnly && <Questions props={props} questions={activity.questions!} assigned={assigned} setAssigned={setAssigned} choices={() => []} />}
    <Button className="p7-primary" register={props.register} disabled={readOnly ? activity.questions!.some(q => assigned[q.id] === undefined) : Boolean(error)} onClick={() => { if (readOnly) void ui.submit({ assigned }); else if (parsed.ok) void ui.submit({ program: parsed.program }); }}>{ui.t("check")}</Button>
  </Surface>;
}
