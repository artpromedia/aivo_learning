import * as React from "react";
import type { BatchTwoSceneProps } from "./sceneTypes";
export function MatrixGridScene({state:raw,mini=false}:BatchTwoSceneProps){
  const s=raw as Record<string,unknown>,focus=String(s.focus??s.op??"multiply");
  const matrix=(value:unknown,fallback:number[][])=>Array.isArray(value)&&Array.isArray(value[0])?value as number[][]:fallback;
  const a=matrix(s.a,[[1,2],[3,4]]),b=matrix(s.b,[[2,1],[1,3]]);
  if(focus==="system"){
    const rhs=Array.isArray(s.b)&&Array.isArray(s.b[0])?(s.b as number[][]).map((row)=>Number(row[0]??0)):[3,1];
    const rows=[a[0]??[1,1],a[1]??[1,-1]];
    const line=(row:number[],value:number)=>Math.abs(row[1]??0)<0.001
      ? `M ${160+(value/(row[0]||1))*20} 25 L ${160+(value/(row[0]||1))*20} 150`
      : [-5,5].map((x)=>`${160+x*20},${90-((value-(row[0]??0)*x)/(row[1]||1))*16}`).join(" ");
    const det=(rows[0]?.[0]??0)*(rows[1]?.[1]??0)-(rows[0]?.[1]??0)*(rows[1]?.[0]??0);
    const ix=det?((rhs[0]??0)*(rows[1]?.[1]??0)-(rows[0]?.[1]??0)*(rhs[1]??0))/det:0;
    const iy=det?((rows[0]?.[0]??0)*(rhs[1]??0)-(rhs[0]??0)*(rows[1]?.[0]??0))/det:0;
    return <svg viewBox="0 0 320 180" role="img" aria-label="System of two lines and their intersection" data-testid="matrix-grid-scene" className="h-auto w-full"><line x1="25" y1="90" x2="295" y2="90" stroke="#64748b"/><line x1="160" y1="25" x2="160" y2="155" stroke="#64748b"/>{rows.map((row,i)=><polyline key={i} points={line(row,rhs[i]??0)} fill="none" stroke={i?"#7c3aed":"#2563eb"} strokeWidth="3"/>)}<circle cx={160+ix*20} cy={90-iy*16} r="6" fill="#dc2626" data-testid="matrix-intersection"/></svg>;
  }
  return <svg viewBox="0 0 320 180" role="img" aria-label={`Matrix row-by-column workspace for ${focus}`} data-testid="matrix-grid-scene" className="h-auto w-full">
    <text x="80" y="28" textAnchor="middle" fontSize="12">A</text><text x="232" y="28" textAnchor="middle" fontSize="12">B</text><text x="160" y="80" textAnchor="middle" fontSize="20">×</text>
    {[{m:a,x:35},{m:b,x:174}].map(({m,x},mi)=><g key={mi}>{m.slice(0,3).map((row,i)=>row.slice(0,3).map((v,j)=><g key={`${i}-${j}`}><rect x={x+j*34} y={38+i*34} width="31" height="30" fill={mi===0&&i===0||mi===1&&j===0?"#c4b5fd":"white"} stroke="#64748b"/><text x={x+j*34+15} y={58+i*34} textAnchor="middle" fontSize={mini?10:13}>{v}</text></g>))}<path d={`M ${x-4} 36 h -6 v 70 h 6 M ${x+Math.max(1,m[0]?.length??1)*34+1} 36 h 6 v 70 h -6`} fill="none" stroke="#1f2937" strokeWidth="2"/></g>)}
    <text x="160" y="157" textAnchor="middle" fontSize={mini?10:12}>highlighted row × highlighted column</text>
  </svg>;
}
