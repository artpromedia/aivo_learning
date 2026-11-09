import * as React from "react";
import type { BatchTwoSceneProps } from "./sceneTypes";
export function FunctionFamilyScene({state:raw,mini=false}:BatchTwoSceneProps){
  const s=raw as Record<string,unknown>,a=Number(s.a??1),b=Number(s.b??0),c=Number(s.c??0),family=String(s.family??"linear");
  const y=(x:number)=>family==="quadratic"?a*(x-b)**2+c:family==="exponential"?a*Math.pow(Math.max(0.2,Number(s.second??2)),x/2)+c:family==="piecewise"?x<0?a*x+c:Number(s.second??2):a*x+c;
  const pts=Array.from({length:9},(_,i)=>{const x=i-4;return `${x*30+160},${Math.max(32,Math.min(148,90-y(x)*10))}`}).join(" ");
  return <svg viewBox="0 0 320 180" role="img" aria-label={`${family} function graph, ${s.focus}`} data-testid="function-family-scene" className="h-auto w-full">
    <line x1="25" y1="90" x2="295" y2="90" stroke="#64748b"/><line x1="160" y1="30" x2="160" y2="150" stroke="#64748b"/><polyline points={pts} fill="none" stroke="#7c3aed" strokeWidth="3" data-testid="function-curve"/>{[-2,0,2].map(x=><circle key={x} cx={x*30+160} cy={Math.max(32,Math.min(148,90-y(x)*10))} r="4" fill="#dc2626" data-testid="key-point"/>)}<text x="160" y="170" textAnchor="middle" fontSize={mini?10:12}>{family} · x → f(x){s.focus==="combine"?" · input → f → g":""}</text>
  </svg>;
}
