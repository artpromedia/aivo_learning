"use client";

import { useId, useState, type ReactNode } from "react";
import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import type { CommandChart } from "@/lib/charts/command";
import s from "./Command.module.css";

type Trend = Extract<CommandChart, {kind:"trend"}>;
function TrendPlot({ model, day }: {model:Trend;day:string}) {
  const [index,setIndex] = useState(model.end);
  const current = model.rows[index] ?? model.rows[model.end];
  const gradient = useId();
  return <div className={s.plot} dir="ltr">
    <div className={s.legend}>{model.lines.map(line => <div key={line.label}><span>{line.label}</span><b>{line.total}</b></div>)}</div>
    <svg aria-hidden="true" viewBox="0 0 550 210" className={s.line}>
      <defs><linearGradient id={gradient} x2="0" y2="100%">
        <stop stopColor="currentColor" stopOpacity=".45"/><stop offset="1" stopColor="currentColor" stopOpacity=".02"/>
      </linearGradient></defs>
      {model.guides.map(g => <g key={g.y}>
        <path d={"M44 "+g.y+"H522"} stroke="currentColor" opacity=".26" strokeDasharray="3 4"/>
        <text textAnchor="end" x="39" y={g.y} dy=".3em">{g.label}</text>
      </g>)}
      {model.ticks.map(tick => <text key={tick.label} textAnchor="middle" x={tick.x} y="200">{tick.label}</text>)}
      {model.lines.map((line,i) => <path key={line.label} d={i ? line.path : line.area}
        fill={i ? "none" : "url(#"+gradient+")"} stroke="none"/>)}
      {model.lines.map((line,i) => <path key={line.label} d={line.path} fill="none" stroke="currentColor" strokeWidth="2.4"
        strokeDasharray={i ? "6 5" : undefined} opacity={i ? .74 : 1} strokeLinejoin="round"/>)}
      <line x1={current.x} x2={current.x} y1="8" y2="176" stroke="currentColor" opacity=".65"/>
      {current.values.map((v,i) => <circle key={v.label} cx={current.x} cy={v.y} r="4" strokeWidth="2"
        stroke="currentColor" fill={i ? "var(--cp-ink)" : "currentColor"}/>)}
    </svg>
    <output>{current.text}</output>
    {model.end > 0 && <input type="range" min={0} max={model.end} value={index} aria-label={day}
      aria-valuetext={current.text} onChange={e => setIndex(e.currentTarget.valueAsNumber)}/>}
  </div>;
}

export function Chart({ model,title,unit,period,expand,collapse,table,day,category,children }: {
  model:CommandChart;title:string;unit:string;period:string;expand:string;collapse:string;
  table:string;day:string;category:string;children:ReactNode;
}) {
  const [wide,setWide] = useState(false);
  const id = useId();
  return <article className={s.panel} data-type={model.kind} data-wide={wide}>
    <header className={s.row}>
      <div><h3>{title}</h3><small>{period} · {unit}</small></div>
      <button type="button" onClick={() => setWide(!wide)} aria-expanded={wide} aria-controls={id}
        aria-label={(wide ? collapse : expand)+" · "+title}>
        {wide ? <ArrowDownLeft size={19} aria-hidden/> : <ArrowUpRight size={19} aria-hidden/>}
      </button>
    </header>
    <div id={id} className={s.figure}>
      {model.kind === "trend" ? <TrendPlot model={model} day={day}/> : <>
        {model.kind === "donut" && <div className={s.ring}>
          <svg viewBox="0 0 144 144" fill="none" aria-hidden="true" stroke="currentColor">
            <circle cx="72" cy="72" r="68" strokeWidth="5" pathLength="100" strokeDasharray=".18 .82" opacity=".55"/>
            <circle cx="72" cy="72" r="51" strokeWidth="15" opacity=".08"/><g>
            {model.rows.map((row,i) => <circle key={i} className={s.tone} cx="72" cy="72" r="51"
              pathLength="100" strokeWidth="15" strokeDasharray={row.arc} strokeDashoffset={row.offset} transform="rotate(-90 72 72)"/>)}</g>
          </svg>
          <div><b>{model.total}</b><span>{model.center}</span></div>
        </div>}
        <ul className={s.categories}>{model.rows.map((row,i) => <li className={s.tone} key={i}>
          <div className={s.row}><span>{row.label}</span><b>{row.value}</b></div>
          {model.kind === "bars" && <svg className={s.bar} aria-hidden="true" width="100%" height="12"><rect width={row.width} height="12" fill="currentColor"/></svg>}
        </li>)}</ul>
      </>}
    </div>
    {children}
    <details><summary>{table}</summary>
      <div className={s.scroll} role="region" aria-label={title} tabIndex={0}>
        <table aria-label={title+" · "+period+" · "+unit}>
          <thead><tr><th scope="col">{model.kind === "trend" ? day : category}</th>
            {model.kind === "trend" ? model.lines.map(line => <th key={line.label} scope="col">{line.label}</th>) : <th scope="col">{unit}</th>}
          </tr></thead>
          <tbody>{model.rows.map((row,i) => <tr key={i}><th scope="row">{row.label}</th>
            {"values" in row ? row.values.map(v => <td key={v.label} data-column={v.label}>{v.value}</td>) : <td data-column={unit}>{row.value}</td>}
          </tr>)}</tbody>
        </table>
      </div>
    </details>
  </article>;
}
