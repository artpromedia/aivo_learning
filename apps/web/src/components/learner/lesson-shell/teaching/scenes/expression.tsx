import * as React from "react";
import type { BatchTwoSceneProps } from "./sceneTypes";
export function ExpressionScene({ state: raw, mini = false }: BatchTwoSceneProps) {
  const s = raw as Record<string, unknown>; const focus = String(s.focus ?? "combine_like"); const a = Number(s.a ?? 2); const b = Number(s.b ?? 3); const n = Math.max(1, Math.min(4, Math.abs(a)));
  const color = a < 0 ? "#dc2626" : "#2563eb";
  return <svg viewBox="0 0 320 180" role="img" aria-label={`Algebra tiles for ${focus}`} data-testid="expression-scene" className="h-auto w-full">
    <text x="160" y="21" textAnchor="middle" fontSize="14" fontWeight="700">{focus === "polynomial_multiply" || focus === "difference_squares" ? "Area model" : "Algebra tiles"}</text>
    {focus === "polynomial_multiply" || focus === "difference_squares" ? <><rect x="70" y="45" width="180" height="94" fill="#ede9fe" stroke="#5b21b6" strokeWidth="2"/><line x1="160" y1="45" x2="160" y2="139" stroke="#5b21b6"/><line x1="70" y1="92" x2="250" y2="92" stroke="#5b21b6"/><text x="115" y="75" textAnchor="middle" fontSize="16">x²</text><text x="205" y="75" textAnchor="middle" fontSize="14">x</text><text x="115" y="120" textAnchor="middle" fontSize="14">x</text><text x="205" y="120" textAnchor="middle" fontSize="14">1</text></>
    : <>{Array.from({length:n},(_,i)=><g key={`x2-${i}`}><rect x={24+i*64} y="45" width="56" height="42" rx="3" fill={color} fillOpacity=".85"/><text x={52+i*64} y="72" textAnchor="middle" fill="white" fontSize={mini?13:17}>x²</text></g>)}{Array.from({length:Math.min(5,b)},(_,i)=><g key={`x-${i}`}><rect x={28+i*52} y="99" width="44" height="18" rx="2" fill="#16a34a"/><text x={50+i*52} y="113" textAnchor="middle" fill="white" fontSize="11">x</text></g>)}{Array.from({length:Math.min(8,Math.abs(Number(s.c??2)))},(_,i)=><rect key={`u-${i}`} x={30+i*31} y="127" width="22" height="20" fill={Number(s.c??2)<0?"#dc2626":"#f59e0b"}/>)}</>}
    <text x="160" y="166" textAnchor="middle" fontSize="12">{focus.replaceAll("_"," ")} · signed tiles stay color-coded</text>
    {s.showAnswer===true&&<text x="160" y="177" textAnchor="middle" fontSize="10">{String(s.answer??"")}</text>}
  </svg>;
}
