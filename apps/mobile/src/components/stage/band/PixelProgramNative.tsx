import * as React from "react";
import { View } from "react-native";
import { NATIVE_TOKENS as T } from "@aivo/design-tokens";
import {
  parsePixelText,
  printPixelText,
  runPixelProgram,
  type PixelExpr,
  type PixelProgram as Program,
  type PixelStmt,
} from "@aivo/content-pack/scene-client";
import { PreviewNative } from "./p7PreviewNative";
import {
  Button,
  Input,
  Label,
  Options,
  Questions,
  Surface,
  useP7,
  type P7NativeProps,
} from "./p7NativeUi";
interface Entry {
  node: PixelStmt;
  list: Program;
  index: number;
  depth: number;
  parent?: Entry;
  branch?: "body" | "then" | "else";
}
function entries(
  program: Program,
  parent?: Entry,
  branch?: Entry["branch"],
): Entry[] {
  return program.flatMap((node, index) => {
    const e: Entry = {
      node,
      list: program,
      index,
      depth: (parent?.depth ?? 0) + 1,
      parent,
      branch,
    };
    return [
      e,
      ...("body" in node ? entries(node.body, e, "body") : []),
      ...(node.op === "if"
        ? [
            ...entries(node.then, e, "then"),
            ...entries(node.else ?? [], e, "else"),
          ]
        : []),
    ];
  });
}
function statement(op: string): PixelStmt {
  switch (op) {
    case "move":
      return { op: "move" };
    case "turnLeft":
    case "turnRight":
      return { op: "turn", dir: op === "turnLeft" ? "left" : "right" };
    case "repeat":
      return { op: "repeat", times: 2, body: [] };
    case "while":
      return { op: "while", cond: { not: { sense: "atGoal" } }, body: [] };
    case "if":
    case "ifElse":
      return {
        op: "if",
        cond: { sense: "wallAhead" },
        then: [],
        ...(op === "ifElse" ? { else: [] } : {}),
      };
    case "set":
      return { op: "set", name: "x", value: 1 };
    case "change":
      return { op: "change", name: "x", by: 1 };
    case "onEvent":
      return { op: "on", event: "start", body: [] };
    default:
      return { op: "say", value: 1 };
  }
}
function Expression({
  p,
  value,
  onChange,
  onError,
}: {
  p: P7NativeProps;
  value: PixelExpr;
  onChange: (v: PixelExpr) => void;
  onError: (invalid: boolean) => void;
}) {
  const ui = useP7(p),
    [text, setText] = React.useState(() =>
      printPixelText([{ op: "say", value }]).replace(/^say /, ""),
    );
  return (
    <Input
      p={p}
      label={ui.t("expression")}
      value={text}
      onChange={(v) => {
        setText(v);
        const parsed = parsePixelText(`say ${v}`),
          node = parsed.ok ? parsed.program[0] : undefined;
        const valid =
          parsed.ok && parsed.program.length === 1 && node?.op === "say";
        onError(!valid);
        if (valid && node?.op === "say") onChange(node.value);
      }}
    />
  );
}
export function PixelProgramNative(p: P7NativeProps) {
  const ui = useP7(p),
    a = p.scene.bandActivity?.kind === "program" ? p.scene.bandActivity : null;
  const [program, setProgram] = React.useState<Program>(() =>
      JSON.parse(JSON.stringify(a?.seed ?? [])),
    ),
    [text, setText] = React.useState(() => printPixelText(a?.seed ?? [])),
    [selected, setSelected] = React.useState(-1),
    [invalid, setInvalid] = React.useState(false),
    [inputs, setInputs] = React.useState<Record<string, number>>({}),
    [preview, setPreview] = React.useState<ReturnType<
      typeof runPixelProgram
    > | null>(null),
    [previewKey, setPreviewKey] = React.useState(0),
    [assigned, setAssigned] = React.useState<Record<string, string | number>>(
      {},
    );
  if (!a) return null;
  const textEditor = a.editor === "text" && p.level !== "NON_VERBAL",
    nodes = entries(program),
    current = nodes[selected],
    parsed = textEditor ? parsePixelText(text) : { ok: true as const, program },
    canRun = parsed.ok && !invalid;
  const edit = (fn: (program: Program, entries: Entry[]) => void) => {
    const next = JSON.parse(JSON.stringify(program)) as Program;
    fn(next, entries(next));
    setProgram(next);
    setPreview(null);
  };
  const update = (fn: (node: PixelStmt) => void) =>
    edit((_, e) => {
      if (e[selected]) fn(e[selected].node);
    });
  const label = (node: PixelStmt) =>
    ui.t(
      `instructions.${node.op === "turn" ? (node.dir === "left" ? "turnLeft" : "turnRight") : node.op === "on" ? "onEvent" : node.op}`,
    );
  const world = (position: [number, number]) =>
    a.world && (
      <>
        <Label>
          ⚑ {ui.t("goal")} · ▧ {ui.t("wall")}
        </Label>
        {Array.from({ length: a.world.grid.h }, (_, row) => (
          <Label key={row}>
            {Array.from({ length: a.world!.grid.w }, (__, col) =>
              position[0] === col && position[1] === row
                ? "◇"
                : a.world!.grid.goal[0] === col && a.world!.grid.goal[1] === row
                  ? "⚑"
                  : a.world!.walls?.some((w) => w[0] === col && w[1] === row)
                    ? "▧"
                    : "·",
            ).join(" ")}
          </Label>
        ))}
        <Label>
          {ui.t("robot", { row: position[1] + 1, column: position[0] + 1 })}
        </Label>
      </>
    );
  const worldDescription = a.world && (
    <>
      <Label>
        {ui.t("cell", {
          row: a.world.grid.goal[1] + 1,
          column: a.world.grid.goal[0] + 1,
          terrain: ui.t("goal"),
        })}
      </Label>
      {a.world.walls?.map(([col, row], i) => (
        <Label key={i}>
          {ui.t("cell", {
            row: row + 1,
            column: col + 1,
            terrain: ui.t("wall"),
          })}
        </Label>
      ))}
    </>
  );
  const expr =
    current &&
    (current.node.op === "repeat"
      ? current.node.times
      : current.node.op === "if" || current.node.op === "while"
        ? current.node.cond
        : current.node.op === "set" || current.node.op === "say"
          ? current.node.value
          : current.node.op === "change"
            ? current.node.by
            : undefined);
  return (
    <Surface p={p} {...ui}>
      {worldDescription}
      {!preview && a.world && world(a.world.grid.start)}
      {textEditor ? (
        <View style={{ flexDirection: "row", direction: "ltr", gap: T.register[p.register].gap }}><View><Label>{text.split("\n").map((_, i) => i + 1).join("\n")}</Label></View><View style={{ flex: 1 }}><Input
          code
          p={p}
          label={ui.t("editor")}
          readOnly={a.trace}
          value={text}
          onChange={(v) => {
            setText(v);
            setPreview(null);
          }}
        /></View></View>
      ) : (
        <>
          {nodes.map((e, i) => (
            <Button
              key={i}
              p={p}
              role="radio"
              label={`${i + 1}: ${"· ".repeat(e.depth - 1)}${e.branch ? `${ui.t(`branches.${e.branch}`)}: ` : ""}${label(e.node)}`}
              selected={selected === i}
              onPress={() => {
                setSelected(i);
                setInvalid(false);
              }}
            />
          ))}
          {!a.trace && (
            <Options
              p={p}
              label={ui.t("palette")}
              options={(
                a.palette ?? ["move", "turnLeft", "turnRight", "repeat", "say"]
              ).map((op) => ({
                id: op,
                label: ui.t(`instructions.${op}`),
                glyph:
                  op === "move"
                    ? "↑"
                    : op === "turnLeft"
                      ? "↶"
                      : op === "turnRight"
                        ? "↷"
                        : "◇",
              }))}
              selected={[]}
              onSelect={(o) => {
                edit((list, e) => {
                  const cursor = e[selected];
                  (cursor?.list ?? list).splice(
                    cursor ? cursor.index + 1 : list.length,
                    0,
                    statement(o.id),
                  );
                });
              }}
            />
          )}
          {current && !a.trace && (
            <>
              <Button
                p={p}
                label={ui.t("moveUp")}
                disabled={!current.index}
                onPress={() => {
                  edit((_, e) => {
                    const c = e[selected];
                    [c.list[c.index - 1], c.list[c.index]] = [
                      c.node,
                      c.list[c.index - 1],
                    ];
                  });
                  setSelected(-1);
                }}
              />
              <Button
                p={p}
                label={ui.t("moveDown")}
                disabled={current.index === current.list.length - 1}
                onPress={() => {
                  edit((_, e) => {
                    const c = e[selected];
                    [c.list[c.index + 1], c.list[c.index]] = [
                      c.node,
                      c.list[c.index + 1],
                    ];
                  });
                  setSelected(-1);
                }}
              />
              <Button
                p={p}
                label={ui.t("indent")}
                disabled={
                  !current.index ||
                  !(
                    "body" in current.list[current.index - 1] ||
                    current.list[current.index - 1].op === "if"
                  )
                }
                onPress={() => {
                  edit((_, e) => {
                    const c = e[selected],
                      prev = c.list[c.index - 1];
                    if ("body" in prev) prev.body.push(c.node);
                    else if (prev.op === "if") prev.then.push(c.node);
                    c.list.splice(c.index, 1);
                  });
                  setSelected(-1);
                }}
              />
              <Button
                p={p}
                label={ui.t("outdent")}
                disabled={!current.parent}
                onPress={() => {
                  edit((_, e) => {
                    const c = e[selected];
                    if (c.parent) {
                      c.list.splice(c.index, 1);
                      c.parent.list.splice(c.parent.index + 1, 0, c.node);
                    }
                  });
                  setSelected(-1);
                }}
              />
              {current.node.op === "if" && (
                <Button
                  p={p}
                  label={ui.t("addElse")}
                  onPress={() =>
                    update((n) => {
                      if (n.op === "if") (n.else ??= []).push({ op: "move" });
                    })
                  }
                />
              )}
              <Button
                p={p}
                label={ui.t("remove")}
                onPress={() => {
                  edit((_, e) => e[selected].list.splice(e[selected].index, 1));
                  setSelected(-1);
                  setInvalid(false);
                }}
              />
              {expr !== undefined && (
                <Expression
                  key={selected}
                  p={p}
                  value={expr}
                  onError={setInvalid}
                  onChange={(value) =>
                    update((n) => {
                      if (n.op === "repeat") n.times = value;
                      else if (n.op === "if" || n.op === "while")
                        n.cond = value;
                      else if (n.op === "set" || n.op === "say")
                        n.value = value;
                      else if (n.op === "change") n.by = value;
                    })
                  }
                />
              )}
              {(current.node.op === "set" || current.node.op === "change") && (
                <Input
                  p={p}
                  label={ui.t("variable")}
                  value={current.node.name}
                  onChange={(value) =>
                    update((n) => {
                      if (n.op === "set" || n.op === "change") n.name = value;
                    })
                  }
                />
              )}
              {current.node.op === "on" && (
                <Options
                  p={p}
                  label={ui.t("event")}
                  options={[
                    { id: "start", label: ui.t("startEvent") },
                    { id: "tap", label: ui.t("tapEvent") },
                  ]}
                  selected={[current.node.event]}
                  onSelect={(o) =>
                    update((n) => {
                      if (n.op === "on") n.event = o.id as "start" | "tap";
                    })
                  }
                />
              )}
            </>
          )}
        </>
      )}
      {a.inputs?.map((name) => (
        <Input
          p={p}
          key={name}
          label={ui.t("input", { value: name })}
          value={String(inputs[name] ?? 0)}
          onChange={(v) => setInputs((x) => ({ ...x, [name]: Number(v) }))}
        />
      ))}
      {a.tests && <View style={{ borderWidth: 1, borderColor: T.workspace.border, padding: T.register[p.register].pad, gap: T.register[p.register].gap, direction: "ltr" }}>
        <View style={{ flexDirection: "row" }}>{["testInput", "testExpected", "testPreview"].map(k => <View key={k} style={{ flex: 1 }}><Label>{ui.t(k)}</Label></View>)}</View>
        {a.tests.map(test => {
          const run = preview && parsed.ok ? runPixelProgram(a, parsed.program, test.inputs) : null;
          const pass = run && !run.error && (!a.world || run.reachedGoal) && (!test.expectSay || JSON.stringify(run.said) === JSON.stringify(test.expectSay));
          return <View key={test.id} style={{ flexDirection: "row", borderTopWidth: 1, borderColor: T.workspace.border }}>
            <View style={{ flex: 1 }}><Label>{Object.entries(test.inputs).map(([k, v]) => `${k} = ${v}`).join(", ") || "—"}</Label></View>
            <View style={{ flex: 1 }}><Label>{test.expectSay?.join(", ") || "—"}</Label></View>
            <View style={{ flex: 1 }}><Label>{ui.t(run ? pass ? "testPass" : "testFail" : "testNotRun")}</Label></View>
          </View>;
        })}
      </View>}
      {!parsed.ok && (
        <Label>{ui.t("parseLine", { value: parsed.error.line ?? 1 })}</Label>
      )}
      {invalid && <Label>{ui.t("errors.parse")}</Label>}
      <Button
        p={p}
        label={ui.t("run")}
        disabled={!canRun}
        onPress={() => {
          if (parsed.ok) {
            setPreview(runPixelProgram(a, parsed.program, inputs));
            setPreviewKey((v) => v + 1);
          }
        }}
      />
      {preview && (
        <>
          <PreviewNative
            key={previewKey}
            p={p}
            frames={preview.trace.map((f, i) => (
              <React.Fragment key={i}>
                {world(f.position)}
                <Label>{ui.t("output", { value: f.said.join(", ") })}</Label>
                {Object.entries(f.variables).map(([name, value]) => (
                  <Label key={name}>
                    {name}: {value}
                  </Label>
                ))}
              </React.Fragment>
            ))}
          />
          {preview.error && (
            <Label>{ui.t(`errors.${preview.error.code}`)}</Label>
          )}
        </>
      )}
      {a.trace && (
        <Questions
          p={p}
          questions={a.questions ?? []}
          assigned={assigned}
          setAssigned={setAssigned}
          choices={() => []}
        />
      )}
      <Button
        p={p}
        primary
        label={ui.t("check")}
        disabled={
          a.trace
            ? (a.questions ?? []).some(
                (q) => assigned[q.id] === undefined || assigned[q.id] === "",
              )
            : !canRun
        }
        onPress={() => {
          if (a.trace) void ui.submit({ assigned });
          else if (parsed.ok) void ui.submit({ program: parsed.program });
        }}
      />
    </Surface>
  );
}
