"use client";

import { histogram, mathRows, sampleFunction, summarizeData, type MathModel } from "@aivo/content-pack/client";

export function MathDiagram({ model, work, description }: { model: MathModel; work: Record<string, number>; description: string }) {
  const rows = mathRows(model, work);
  const px = (x: number) => 160 + x * 22;
  const py = (y: number) => 160 - y * 22;
  const samples = model.mode === "function" ? sampleFunction(model.family, work.a ?? 1, work.b ?? 1, work.h ?? 0, work.k ?? 0) : [];
  const paths: string[] = [];
  let segment: string[] = [];
  for (const point of samples) {
    if (point.y === null || Math.abs(point.y) > 6 || Math.abs(point.x) > 6) {
      if (segment.length) paths.push(segment.join(" "));
      segment = [];
    } else segment.push(`${segment.length ? "L" : "M"}${px(point.x)},${py(point.y)}`);
  }
  if (segment.length) paths.push(segment.join(" "));
  const max = Math.max(1, ...rows.map(row => Math.abs(row.y ?? 0)));
  const stats = model.mode === "statistics" ? summarizeData(model.data) : null;
  const sx = (value: number) => 40 + (value-(stats?.min??0))/Math.max(1,(stats?.max??1)-(stats?.min??0))*240;
  return <svg viewBox="0 0 320 320" role="img" aria-label={description} style={{ width: "100%", maxWidth: "28rem", color: "var(--ink)" }}>
    <rect x="1" y="1" width="318" height="318" rx="12" fill="var(--card)" stroke="var(--border-default)" />
    {model.mode === "function" ? <>
      <path d="M28 160H292M160 28V292" stroke="currentColor" />
      {paths.map((path, i) => <path key={i} d={path} fill="none" stroke="var(--brand-600)" strokeWidth="3" />)}
      {model.points.map(([x,y],i) => <rect key={i} x={px(x)-4} y={py(y)-4} width="8" height="8" fill="none" stroke="currentColor" strokeWidth="2" />)}
    </> : model.mode === "ratio" ? <>
      <path d="M30 100H290M30 220H290" stroke="currentColor" strokeWidth="2" />
      {[...new Set([0,1,2,3,work.factor??4])].map(i=>{const x=30+i*260/Math.max(3,work.factor??4);return <g key={i}><path d={`M${x} 90V110M${x} 210V230`} stroke="currentColor" /><circle cx={x} cy="100" r="4" fill="currentColor" /><circle cx={x} cy="220" r="4" fill="var(--brand-600)" /><text x={x} y="80" textAnchor="middle" fill="currentColor">{i*model.first}</text><text x={x} y="250" textAnchor="middle" fill="currentColor">{i*model.second}</text></g>;})}
    </> : model.mode === "statistics" && stats ? <>
      <path d="M30 270H290" stroke="currentColor" />
      {model.plot === "box" ? <>
        <line x1={sx(stats.min)} x2={sx(stats.max)} y1="160" y2="160" stroke="currentColor" />
        <rect x={sx(stats.q1)} y="115" width={Math.max(1,sx(stats.q3)-sx(stats.q1))} height="90" fill="var(--brand-wash)" stroke="currentColor" />
        <path d={`M${sx(stats.min)} 140V180M${sx(stats.max)} 140V180M${sx(stats.median)} 115V205`} stroke="currentColor" strokeWidth="3" />
      </> : model.plot === "histogram" ? histogram(model.data).map((bin,i,bins)=><rect key={i} x={40+i*240/bins.length} width={240/bins.length} y={270-bin.count*180/Math.max(...bins.map(b=>b.count))} height={bin.count*180/Math.max(...bins.map(b=>b.count))} fill="var(--brand-wash)" stroke="currentColor" />) : [...model.data].sort((a,b)=>a-b).map((value,i,all)=><circle key={i} cx={sx(value)} cy={250-all.slice(0,i).filter(v=>v===value).length*20} r="7" fill="none" stroke="currentColor" strokeWidth="2" />)}
    </> : model.mode === "trigonometry" ? <>
      <circle cx="160" cy="160" r="100" fill="none" stroke="currentColor" />
      <path d="M40 160H280M160 40V280" stroke="var(--border-default)" />
      <line x1="160" y1="160" x2={160 + 100 * Math.cos((work.angle ?? 0)*Math.PI/180)} y2={160 - 100 * Math.sin((work.angle ?? 0)*Math.PI/180)} stroke="var(--brand-600)" strokeWidth="3" />
      <circle cx={160 + 100 * Math.cos((work.angle ?? 0)*Math.PI/180)} cy={160 - 100 * Math.sin((work.angle ?? 0)*Math.PI/180)} r="5" fill="currentColor" />
    </> : model.mode === "geometry" ? <>
      {model.shape === "rightTriangle" ? <path d="M55 65V255H255ZM55 235H75V255" stroke="currentColor" strokeWidth="3" fill="var(--brand-wash)" /> : model.shape === "circle" || model.shape === "cylinder" ? <>
        <ellipse cx="160" cy="90" rx="90" ry="35" fill="var(--brand-wash)" stroke="currentColor" />
        {model.shape === "cylinder" && <path d="M70 90V230C70 275 250 275 250 230V90" stroke="currentColor" fill="none" strokeWidth="3" />}
      </> : <path d="M90 100H230V230H90ZM90 100L140 60H280V190L230 230M230 100L280 60M280 190H230" stroke="currentColor" fill="var(--brand-wash)" strokeWidth="3" />}
    </> : model.mode === "rational" ? <>
      <path d="M30 190H290" stroke="currentColor" />
      {Array.from({length:21},(_,i)=><line key={i} x1={30+i*13} x2={30+i*13} y1="185" y2="195" stroke="currentColor" />)}
      <path d={`M160 150H${160+model.left*13}V165M${160+model.left*13} 110H${160+(model.left+model.right)*13}V125`} fill="none" stroke="var(--brand-600)" strokeWidth="3" />
    </> : <>
      <path d="M30 270H290" stroke="currentColor" />
      {rows.map((row,i) => <rect key={i} x={32+i*(256/rows.length)} y={270-Math.abs(row.y??0)/max*210} width={Math.max(2,240/rows.length)} height={Math.abs(row.y??0)/max*210} fill="var(--brand-wash)" stroke="currentColor" />)}
    </>}
  </svg>;
}
