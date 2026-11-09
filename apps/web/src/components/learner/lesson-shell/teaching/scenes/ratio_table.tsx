import * as React from "react";
import type { BatchTwoSceneProps } from "./sceneTypes";
export function RatioTableScene({ state: raw, mini = false }: BatchTwoSceneProps) {
  const s = raw as Record<string, unknown>; const a = Number(s.a ?? 3); const b = Number(s.b ?? 5); const percent = s.focus === "percent";
  const col = (x: number, y: number, label: string) => <g><circle cx={x} cy={y} r="4" fill="#7c3aed"/><text x={x} y={y + 24} textAnchor="middle" fontSize={mini ? 11 : 14}>{label}</text></g>;
  return <svg viewBox="0 0 320 180" role="img" aria-label={`Ratio table, ${s.focus} relationship`} data-testid="ratio-table-scene" className="h-auto w-full">
    <text x="160" y="22" textAnchor="middle" fontSize="14" fontWeight="700">{percent ? "Double number line" : "Equivalent ratio table"}</text>
    {percent ? <><line x1="35" y1="72" x2="285" y2="72" stroke="#334155" strokeWidth="3"/><line x1="35" y1="128" x2="285" y2="128" stroke="#7c3aed" strokeWidth="3"/>{col(40,72,"0")}{col(160,72,String(b))}{col(280,72,s.showAnswer===true?`${b*2}`:"?")}{col(40,128,"0%")}{col(160,128,`${a}%`)}{col(280,128,s.showAnswer===true?`${a*2}%`:"?")}</>
      : <><text x="58" y="62" textAnchor="middle" fontSize="13">Quantity A</text><text x="260" y="62" textAnchor="middle" fontSize="13">Quantity B</text><rect x="22" y="75" width="115" height="72" fill="#f5f3ff" stroke="#64748b"/><rect x="183" y="75" width="115" height="72" fill="#eff6ff" stroke="#64748b"/>{[0,1].map((i)=><g key={i}><text x="80" y={101+i*31} textAnchor="middle" fontSize="15">{i ? s.showAnswer === true ? a * 2 : "?" : a}</text><text x="240" y={101+i*31} textAnchor="middle" fontSize="15">{i ? s.showAnswer === true ? b * 2 : "?" : b}</text></g>)}<path d="M 137 108 L 182 108" stroke="#7c3aed" strokeWidth="2" markerEnd="url(#ratio-arrow)"/><text x="160" y="98" textAnchor="middle" fontSize="11">×2</text><path d="M 182 138 L 137 138" stroke="#64748b" strokeWidth="2" markerEnd="url(#ratio-arrow)"/><text x="160" y="159" textAnchor="middle" fontSize="11">÷2</text><defs><marker id="ratio-arrow" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0 0 L6 3 L0 6" fill="none" stroke="#7c3aed"/></marker></defs></>}
    {s.showAnswer === true && <text x="160" y="174" textAnchor="middle" fontSize="12">{String(s.answer ?? "")}</text>}
  </svg>;
}
