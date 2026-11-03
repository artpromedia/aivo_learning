"use client";

import * as React from "react";
import { InteractiveCanvas } from "../../../stage/kit/InteractiveCanvas";
import { Sequencer } from "../../../stage/kit/Sequencer";
import { Button, Choices, Describe, Save, Share, TextField, useWhole } from "./shared";
import type { Payload, Value } from "./types";

export function StudioCanvas({ payload }: { payload: Payload<"MUSE-STUDIO@v1"> }) {
  const { t, variant } = useWhole();
  const [elements, setElements] = React.useState<Value<"MUSE-STUDIO@v1">["elements"]>([]);
  const [kind, setKind] = React.useState<"shape" | "line" | "collage">("shape");
  const [elementDescription, setElementDescription] = React.useState("");
  const [description, setDescription] = React.useState("");
  const rows = variant.register === "prek2" || variant.level !== "STANDARD" ? 2 : 4;
  const cellDescription = (row: number, column: number) => t("canvasCell", { row: row + 1, column: column + 1, value: elements.filter(e => e.x === column && e.y === row).map(e => `${t(e.kind)}: ${e.description}`).join("; ") || t("emptyCell") });
  return <>
    <p>{payload.prompt}</p>
    <p>{t("studioHelp")}</p>
    <Choices label={t("chooseTool")} options={["shape", "line", "collage"].map(id => ({ id, label: t(id) }))} selected={[kind]} onSelect={id => setKind(id as typeof kind)} />
    <TextField label={t("elementDescription")} value={elementDescription} onChange={setElementDescription} />
    <InteractiveCanvas register={variant.register} rows={rows} columns={rows} describeState={cellDescription} renderCell={(row, column) => <span aria-hidden="true">{elements.filter(e => e.x === column && e.y === row).map((e, i) => <svg key={i} viewBox="0 0 40 40" style={{ inlineSize: "var(--register-" + variant.register + "-target)", maxInlineSize: "100%" }}>{e.kind === "shape" ? <circle cx="20" cy="20" r="14" fill="var(--brand-wash)" stroke="var(--ink)" /> : e.kind === "line" ? <path d="M5 35 L35 5" stroke="var(--ink)" strokeWidth="2" /> : <><rect x="4" y="4" width="24" height="24" fill="var(--brand-wash)" stroke="var(--ink)" /><rect x="12" y="12" width="24" height="24" fill="var(--card)" stroke="var(--ink)" strokeDasharray="3 2" /></>}</svg>)}</span>} onCellSelect={(row, column) => setElements(e => [...e, { kind, x: column, y: row, description: elementDescription.trim() || t(kind) }])} />
    <ol aria-label={t("artElements")}>{elements.map((e, i) => <li key={i}>{t("placedElement", { kind: t(e.kind), value: e.description, row: e.y + 1, column: e.x + 1 })}<Button aria-label={t("removeElement", { n: i + 1 })} onClick={() => setElements(a => a.filter((_, index) => index !== i))}>{t("remove")}</Button></li>)}</ol>
    <TextField label={t("artDescription")} value={description} onChange={setDescription} multiline />
    <Describe>{t("studioState", { count: elements.length })} {description}</Describe>
    <Save value={{ elements, description } satisfies Value<"MUSE-STUDIO@v1">} />
  </>;
}

export function ColorWheel({ payload }: { payload: Payload<"MUSE-COLOR@v1"> }) {
  const { t } = useWhole();
  const [selected, setSelected] = React.useState("");
  const [groupName, setGroupName] = React.useState("");
  const [groups, setGroups] = React.useState<Record<string, string[]>>({});
  const [reflection, setReflection] = React.useState("");
  const groupNames = Object.keys(groups);
  const move = (name: string) => {
    if (!selected) return;
    setGroups(g => Object.fromEntries([...new Set([...Object.keys(g), name])].map(key => [key, [...(Object.hasOwn(g, key) ? g[key] : []).filter(id => id !== selected), ...(key === name ? [selected] : [])]])));
  };
  return <>
    <p>{t("colorHelp")}</p>
    <Choices label={t("swatches")} options={payload.swatches.map(s => ({ id: s.id, label: `${s.name} · ${s.pattern}` }))} selected={[selected]} onSelect={setSelected} />
    <TextField label={t("newGroup")} value={groupName} onChange={setGroupName} />
    <Button disabled={!groupName.trim()} onClick={() => { const name = groupName.trim(); setGroups(g => ({ ...g, [name]: Object.hasOwn(g, name) ? g[name] : [] })); setGroupName(""); }}>{t("createGroup")}</Button>
    <Choices label={t("placeGroup")} options={groupNames.map(id => ({ id, label: id }))} selected={[]} disabled={!selected} onSelect={move} />
    <Describe>{groupNames.map(name => `${name}: ${groups[name].map(id => payload.swatches.find(s => s.id === id)?.name).join(", ") || t("none")}`).join("; ") || t("none")}</Describe>
    <TextField label={t("reflectionOptional")} value={reflection} onChange={setReflection} multiline />
    <Save value={{ groups, reflection } satisfies Value<"MUSE-COLOR@v1">} />
  </>;
}

export function CritiqueCompare({ payload }: { payload: Payload<"MUSE-CRIT@v1"> }) {
  const { t, variant } = useWhole();
  const [describe, setDescribe] = React.useState("");
  const [analyze, setAnalyze] = React.useState("");
  const [interpret, setInterpret] = React.useState("");
  const [judge, setJudge] = React.useState("");
  const [provenance, setProvenance] = React.useState<string[]>([]);
  const [shareWithAdult, setShare] = React.useState(false);
  const sources = [...new Set(payload.works.flatMap(w => w.provenance))];
  return <>
    <div className="whole-board">{payload.works.map((w, i) => <article key={w.id} aria-label={t("work", { n: i + 1 })}><h3>{t("work", { n: i + 1 })}</h3><p>{w.description}</p><ul aria-label={t("provenance")}>{w.provenance.map(p => <li key={p}>{p}</li>)}</ul></article>)}</div>
    <ul>{payload.prompts.map(p => <li key={p}>{p}</li>)}</ul>
    <div className="whole-board">
      <TextField label={t("describe")} value={describe} onChange={setDescribe} multiline />
      <TextField label={t("analyze")} value={analyze} onChange={setAnalyze} multiline />
      <TextField label={t("interpret")} value={interpret} onChange={setInterpret} multiline />
      <TextField label={t("judge")} value={judge} onChange={setJudge} multiline />
    </div>
    <Choices label={t("sourcesUsed")} options={sources.map(id => ({ id, label: id }))} multiple selected={provenance} onSelect={id => setProvenance(p => p.includes(id) ? p.filter(v => v !== id) : [...p, id])} />
    {provenance.length ? <><p>{t("sourceOrder")}</p><Sequencer register={variant.register} items={sources.map(id => ({ id, label: id }))} order={provenance} onOrderChange={setProvenance} acceptedOrders={[]} showCheck={false} /></> : null}
    <Share checked={shareWithAdult} onChange={setShare} />
    <Describe>{t(shareWithAdult ? "sharingOn" : "sharingOff")} {t("sourcesState", { count: provenance.length })}</Describe>
    <Save value={{ describe, analyze, interpret, judge, provenance, shareWithAdult } satisfies Value<"MUSE-CRIT@v1">} />
  </>;
}
