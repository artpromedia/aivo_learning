import * as React from "react";
import type { BatchTwoSceneProps } from "./sceneTypes";
export function RateOfChangeScene({state:raw,mini=false}:BatchTwoSceneProps){
  const s=raw as Record<string,unknown>,focus=String(s.focus??s.view??"secant"),a=Number(s.a??2),vals=(Array.isArray(s.values)?s.values:[1,0,0]) as number[],f=(x:number)=>Number(vals[0]??1)*x*x+Number(vals[1]??0)*x+Number(vals[2]??0),points=Array.from({length:9},(_,i)=>`${25+i*34},${Math.max(30,Math.min(130,90-f(i-4)*5))}`).join(" ");
  return <svg viewBox="0 0 320 180" role="img" aria-label={`Rate of change ${focus} graph`} data-testid="rate-of-change-scene" className="h-auto w-full">
    <line x1="20" y1="90" x2="300" y2="90" stroke="#94a3b8"/><polyline points={points} fill="none" stroke="#2563eb" strokeWidth="3" data-testid="rate-curve"/>
    {focus==="riemann"?Array.from({length:4},(_,i)=><rect key={i} x={70+i*43} y={Math.min(90,90-f(i)*4)} width="38" height={Math.max(5,Math.abs(f(i))*4)} fill="#c4b5fd" fillOpacity=".7" stroke="#7c3aed" data-testid="riemann-rectangle"/>)
      :focus==="definite"?<path d="M70 90 L70 80 Q150 35 250 70 L250 90 Z" fill="#c4b5fd" fillOpacity=".5" stroke="#7c3aed" data-testid="integral-area"/>
      :focus==="derivative_rule"?<g data-testid="derivative-term-table"><rect x="70" y="37" width="180" height="82" fill="white" stroke="#64748b"/><line x1="160" y1="37" x2="160" y2="119" stroke="#64748b"/><line x1="70" y1="64" x2="250" y2="64" stroke="#64748b"/><line x1="70" y1="91" x2="250" y2="91" stroke="#cbd5e1"/><text x="115" y="55" textAnchor="middle" fontSize="11">Term</text><text x="205" y="55" textAnchor="middle" fontSize="11">{s.rule==="chain"?"Chain factor":"Derivative"}</text><text x="115" y="82" textAnchor="middle" fontSize="11">{s.rule==="chain"?"u²":`${vals[0]??1}x³ + ${vals[1]??0}x²`}</text><text x="205" y="82" textAnchor="middle" fontSize="11">{s.rule==="chain"?"2u · u′":"3x² + 2x"}</text></g>
      :<><line x1="64" y1="130" x2="250" y2="45" stroke="#dc2626" strokeWidth="2" data-testid={focus==="tangent"?"tangent-line":"secant-line"}/><circle cx={25+(a+4)*34} cy={90-f(a)*5} r="5" fill="#dc2626"/></>}
    <text x="160" y="165" textAnchor="middle" fontSize={mini?10:12}>{focus==="derivative_rule"?`${s.rule??"power"} rule · term-by-term`:focus==="riemann"?"Riemann rectangles · Δx":focus==="definite"?"Signed area under the curve":`${focus} slope`}</text>
  </svg>;
}
