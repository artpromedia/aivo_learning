"use client";
import * as React from "react";
import { describeMap } from "@aivo/content-pack/scene-client";
import { Button, Questions, Surface, useP7, patternGlyph, type P7Props } from "./p7Shared";

const terrainPattern: Record<string, string> = { land: "▦", water: "≋", forest: "♧", mountain: "△", desert: "∴", ice: "✳", city: "▥", road: "═", park: "❀", farm: "▤" };
const layerImage = {
  dots: "radial-gradient(var(--border-default) var(--space-1), transparent var(--space-1))",
  stripes: "repeating-linear-gradient(45deg, transparent, transparent var(--space-2), var(--border-default) var(--space-2), var(--border-default) var(--space-3))",
  grid: "linear-gradient(var(--border-default) var(--space-1), transparent var(--space-1)), linear-gradient(90deg, var(--border-default) var(--space-1), transparent var(--space-1))",
  plain: "none",
};

export function MapGrid(props: P7Props) {
  const ui = useP7(props);
  const [cursor, setCursor] = React.useState(0);
  const [zoom, setZoom] = React.useState(1);
  const [text, setText] = React.useState(false);
  const [layers, setLayers] = React.useState<string[]>([]);
  const [assigned, setAssigned] = React.useState<Record<string, string | number>>({});
  const id = React.useId();
  const focusCursor = React.useRef(false);
  React.useEffect(() => {
    if (focusCursor.current) { document.getElementById(`${id}-${cursor}`)?.focus(); focusCursor.current = false; }
  }, [cursor, id]);
  const a = props.scene.bandActivity;
  if (a?.kind !== "mapgrid") return null;
  const describe = (cell: number) => {
    const d = describeMap(a, cell, layers);
    return [ui.t("cell", { row: d.row + 1, column: d.col + 1, terrain: ui.t(`terrain.${d.terrain}`) }), ...d.labels, ...d.markers.map(m => m.label), ...d.layers.map(l => `${l.label}: ${l.value}`), ...(a.axes ? [ui.t("coordinates", { lat: a.axes.lat[d.row], lon: a.axes.lon[d.col] })] : [])].join(". ");
  };
  const small = props.register === "prek2";
  const start = small ? Math.floor(cursor / 4) * 4 : 0;
  const visible = a.cells.map((_, i) => i).slice(start, small ? start + 4 : undefined);
  const backgroundImage = a.layers?.filter(l => layers.includes(l.id)).map(l => layerImage[l.pattern]).join(", ");
  const move = (next: number, focus = false) => { const index = Math.max(0, Math.min(a.cells.length - 1, next)); focusCursor.current = focus; setCursor(index); ui.setStatus(describe(index)); };
  return <Surface props={props} status={ui.status} tried={ui.tried}>
    {a.compass && <div dir="ltr" className="p7-compass" role="img" aria-label={ui.t("compass")}><span /><span>N ↑</span><span /><span>W ←</span><span>+</span><span>→ E</span><span /><span>↓ S</span><span /></div>}
    {a.legend && <section aria-label={ui.t("legend")}><h4>{ui.t("legend")}</h4><ul className="p7-map-key">{[...new Set(a.cells)].map(terrain => <li key={terrain}><span aria-hidden="true" style={{ background: "var(--brand-wash)", padding: "var(--space-1)", border: "1px solid var(--border-default)" }}>{terrainPattern[terrain]}</span> {ui.t(`terrain.${terrain}`)}</li>)}{a.markers?.map(m => <li key={m.id}>{m.glyph} {m.label}</li>)}</ul></section>}
    <div className="flex flex-wrap gap-2">{a.layers?.map(l => <Button key={l.id} register={props.register} aria-label={l.label} aria-pressed={layers.includes(l.id)} onClick={() => setLayers(current => current.includes(l.id) ? current.filter(v => v !== l.id) : [...current, l.id])}><span aria-hidden="true">{patternGlyph[l.pattern]} </span>{l.label}</Button>)}</div>
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label={ui.t("mapZoom")}><span>{ui.t("mapZoom")}</span><Button register={props.register} aria-label={ui.t("zoomOut")} onClick={() => setZoom(1)} disabled={zoom === 1}>−</Button><Button register={props.register} aria-label={ui.t("zoomIn")} onClick={() => setZoom(2)} disabled={zoom === 2}>+</Button><Button register={props.register} aria-pressed={text} onClick={() => setText(!text)}>{ui.t("showText")}</Button></div>
    {text ? <ul>{visible.map(i => <li key={i}><Button register={props.register} onClick={() => move(i)}>{describe(i)}</Button></li>)}</ul> : <div className="max-w-full overflow-auto"><div role="grid" dir="ltr" aria-label={ui.t("map")} aria-rowcount={a.rows + (a.axes ? 1 : 0)} aria-colcount={a.cols + (a.axes ? 1 : 0)} onKeyDown={event => {
      const offset = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: a.cols, ArrowUp: -a.cols }[event.key];
      if (offset !== undefined) { event.preventDefault(); const col = cursor % a.cols; if (event.key === "ArrowLeft" && col === 0 || event.key === "ArrowRight" && col === a.cols - 1) return; move(cursor + offset, true); }
      if (event.key === "+" || event.key === "=" || event.key === "-") { event.preventDefault(); setZoom(event.key === "-" ? 1 : 2); }
    }}>
      {a.axes && <div role="row" style={{ display: "flex" }}><span role="columnheader" style={{ width: "var(--space-8)", flexShrink: 0 }}>°</span>{a.axes.lon.map((v, i) => <span role="columnheader" key={i} style={{ width: `calc(var(--register-${props.register}-target) * ${zoom})`, textAlign: "center", flexShrink: 0 }}>{v}°</span>)}</div>}
      {Array.from({ length: a.rows }, (_, row) => row).filter(row => visible.some(i => Math.floor(i / a.cols) === row)).map(row => <div key={row} role="row" aria-rowindex={row + (a.axes ? 2 : 1)} style={{ display: "flex" }}>{a.axes && <span role="rowheader" style={{ width: "var(--space-8)", flexShrink: 0, alignSelf: "center" }}>{a.axes.lat[row]}°</span>}{visible.filter(i => Math.floor(i / a.cols) === row).map(i => <Button key={i} id={`${id}-${i}`} register={props.register} role="gridcell" aria-colindex={i % a.cols + (a.axes ? 2 : 1)} aria-selected={i === cursor} aria-label={describe(i)} tabIndex={i === cursor ? 0 : -1} onClick={() => move(i)} style={{ minHeight: `calc(var(--register-${props.register}-target) * ${zoom})`, minWidth: `calc(var(--register-${props.register}-target) * ${zoom})`, width: `calc(var(--register-${props.register}-target) * ${zoom})`, height: `calc(var(--register-${props.register}-target) * ${zoom})`, flexShrink: 0, padding: "var(--space-1)", outline: i === cursor ? "2px solid var(--brand-600)" : undefined, outlineOffset: "-2px", backgroundColor: ["water", "ice", "park", "forest"].includes(a.cells[i]) ? "var(--brand-wash)" : "var(--workspace-panel)", backgroundImage: backgroundImage || layerImage[a.cells[i] === "water" ? "stripes" : "dots"], backgroundSize: "var(--space-4) var(--space-4)" }}><span aria-hidden="true">{terrainPattern[a.cells[i]]}</span>{a.markers?.filter(m => m.cell === i).map(m => <strong key={m.id}> {m.glyph}</strong>)}{layers.map(layer => <span className="block" key={layer}><span className="sr-only">{a.layers?.find(l => l.id === layer)?.label}: </span>{a.layers?.find(l => l.id === layer)?.values[i]}</span>)}</Button>)}</div>)}
    </div></div>}
    {small && <div className="flex gap-2"><Button register={props.register} disabled={start === 0} onClick={() => move(start - 4)}>{ui.t("previous")}</Button><Button register={props.register} disabled={start + 4 >= a.cells.length} onClick={() => move(start + 4)}>{ui.t("next")}</Button></div>}
    <p>{describe(cursor)}</p>
    {a.flows && <ul aria-label={ui.t("connections")}>{a.flows.map((f, i) => <li key={i}>{describe(f.from)} → {describe(f.to)}: {f.label} ({f.weight})</li>)}</ul>}
    <Questions props={props} questions={a.questions} assigned={assigned} setAssigned={setAssigned} choices={() => [{ id: String(cursor), value: cursor, label: describe(cursor) }]} />
    <Button className="p7-primary" register={props.register} disabled={a.questions.some(q => assigned[q.id] === undefined)} onClick={() => void ui.submit({ assigned })}>{ui.t("check")}</Button>
  </Surface>;
}
