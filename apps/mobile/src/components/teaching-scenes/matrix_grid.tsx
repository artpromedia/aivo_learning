import * as React from "react";
import { Circle, G, Line, Path, Polyline, Rect, Text } from "react-native-svg";
import type { BatchTwoNativeSceneProps } from "./types";
export function MatrixGridSceneNative({state:raw,mini=false}:BatchTwoNativeSceneProps){
  const s=raw as Record<string,unknown>,matrix=(v:unknown,f:number[][])=>Array.isArray(v)&&Array.isArray(v[0])?v as number[][]:f,a=matrix(s.a,[[1,1],[1,-1]]),b=matrix(s.b,[[3],[1]]),focus=String(s.focus??s.op??"multiply");
  if(focus==="system"){
    const rows=[a[0]??[1,1],a[1]??[1,-1]],rhs=b.map((row)=>Number(row[0]??0));
    const line=(row:number[],c:number)=>Math.abs(row[1]??0)<.001?`${160+c/(row[0]||1)*20},25 ${160+c/(row[0]||1)*20},150`:[-5,5].map(x=>`${160+x*20},${90-((c-(row[0]??0)*x)/(row[1]||1))*16}`).join(" ");
    const det=(rows[0]?.[0]??0)*(rows[1]?.[1]??0)-(rows[0]?.[1]??0)*(rows[1]?.[0]??0),ix=det?((rhs[0]??0)*(rows[1]?.[1]??0)-(rows[0]?.[1]??0)*(rhs[1]??0))/det:0,iy=det?((rows[0]?.[0]??0)*(rhs[1]??0)-(rhs[0]??0)*(rows[1]?.[0]??0))/det:0;
    return <G testID="matrix-grid-scene"><Line x1="25" y1="90" x2="295" y2="90" stroke="#64748B"/><Line x1="160" y1="25" x2="160" y2="155" stroke="#64748B"/>{rows.map((r,i)=><Polyline key={i} points={line(r,rhs[i]??0)} fill="none" stroke={i?"#7C3AED":"#2563EB"} strokeWidth="3"/>)}<Circle cx={160+ix*20} cy={90-iy*16} r="6" fill="#DC2626" testID="matrix-intersection"/></G>;
  }
  const right=matrix(s.b,[[2,1],[1,3]]);
  return <G testID="matrix-grid-scene"><Text x="80" y="28" textAnchor="middle">A</Text><Text x="232" y="28" textAnchor="middle">B</Text><Text x="160" y="80" textAnchor="middle" fontSize="20">×</Text>{[{m:a,x:35},{m:right,x:174}].map(({m,x},mi)=><G key={mi}>{m.slice(0,3).map((row,i)=>row.slice(0,3).map((v,j)=><G key={`${i}-${j}`}><Rect x={x+j*34} y={38+i*34} width="31" height="30" fill={mi===0&&i===0||mi===1&&j===0?"#C4B5FD":"white"} stroke="#64748B"/><Text x={x+j*34+15} y={58+i*34} textAnchor="middle" fontSize={mini?10:13}>{v}</Text></G>))}<Path d={`M${x-4} 36h-6v70h6m${Math.max(1,m[0]?.length??1)*34+5} -70h6v70h-6`} fill="none" stroke="#1F2937" strokeWidth="2"/></G>)}</G>
}
