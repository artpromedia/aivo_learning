import * as React from "react";
import type { BatchTwoSceneProps } from "./sceneTypes";
export function TransformationScene({state:raw,mini=false}:BatchTwoSceneProps){
  const s=raw as Record<string,unknown>,points=(Array.isArray(s.points)?s.points:[]) as number[][],image=(Array.isArray(s.imagePoints)?s.imagePoints:[]) as number[][];
  const xy=(p:number[])=>`${160+p[0]*24},${90-p[1]*22}`;
  const detail=s.op==="dilate"?`center O · scale ${String(s.scale??1)}`:s.op==="reflect"?`reflection line ${String(s.axis??"x")}`:s.op==="rotate"?`center O · quarter turns ${String(s.degree??1)}`:`translation ⟨${String(s.b??0)}, ${String(s.c??0)}⟩`;
  return <svg viewBox="0 0 320 180" role="img" aria-label={`Pre-image and transformed polygon, ${s.op}`} data-testid="transformation-scene" className="h-auto w-full">
    <line x1="20" y1="90" x2="300" y2="90" stroke="#94a3b8"/><line x1="160" y1="20" x2="160" y2="160" stroke="#94a3b8"/>
    {points.length>2&&<polygon points={points.map(xy).join(" ")} fill="#93c5fd55" stroke="#2563eb" strokeWidth="3" data-testid="preimage-polygon"/>}{image.length>2&&<polygon points={image.map(xy).join(" ")} fill="#c4b5fd55" stroke="#7c3aed" strokeWidth="3" data-testid="image-polygon"/>}
    <text x="78" y="162" textAnchor="middle" fontSize={mini?10:12}>pre-image</text><text x="244" y="162" textAnchor="middle" fontSize={mini?10:12}>{String(s.op??"move")} image</text><text x="160" y="177" textAnchor="middle" fontSize="10">{detail}</text>
  </svg>;
}
