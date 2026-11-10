"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import type { Balance, Cell, Decision, Effort, Labels, Movement, Rhythm, Tactics, Trajectory, VigorKind, VigorState } from "./vigor-types";

const coordinates = (cells: Cell[]) => cells.map(c => `(${c.x + 1}, ${c.y + 1})`).join(" → ");
const xy = (c: Cell) => `${24 + c.x * 36},${24 + c.y * 36}`;
function Grid({ cols, rows }: { cols: number; rows: number }) {
  return <g stroke="currentColor" opacity=".15">{Array.from({ length: cols + 1 }, (_, x) => <path key={`x${x}`} d={`M${6 + x * 36},6v${rows * 36}`} />)}{Array.from({ length: rows + 1 }, (_, y) => <path key={`y${y}`} d={`M6,${6 + y * 36}h${cols * 36}`} />)}</g>;
}
function Path({ cells }: { cells: Cell[] }) { return <polyline points={cells.map(xy).join(" ")} fill="none" stroke="currentColor" strokeWidth="3" />; }
function Marker({ cell, children }: { cell: Cell; children: React.ReactNode }) { return <g transform={`translate(${24 + cell.x * 36},${24 + cell.y * 36})`}><circle r="13" fill="white" stroke="currentColor" strokeWidth="2" /><text textAnchor="middle" y="5" fontSize="13" fill="currentColor">{children}</text></g>; }
function Plot({ label, children, cols = 8, rows = 6 }: { label: string; children: React.ReactNode; cols?: number; rows?: number }) {
  return <svg role="img" aria-label={label} viewBox={`0 0 ${cols * 36 + 12} ${rows * 36 + 12}`} className="block w-full max-w-[360px]" style={{ direction: "ltr" }}><Grid cols={cols} rows={rows} />{children}</svg>;
}
export function MovementScene({ state: s }: { state: Movement }) {
  const t = useTranslations("learner.lesson.teaching.domains.vigor");
  return <><Plot label={s.title} cols={s.cols} rows={s.rows}><Path cells={s.derived.visited} />{s.blocked.map((b, i) => <Marker cell={b} key={i}>×</Marker>)}<Marker cell={s.start}>S</Marker><Marker cell={s.goal}>G</Marker></Plot><p>{t("start")} S ({s.start.x + 1}, {s.start.y + 1}) · {t("goal")} G ({s.goal.x + 1}, {s.goal.y + 1})</p><p className="sr-only">{t("path", { cells: coordinates(s.derived.visited) })}</p><ul>{s.blocked.map((b, i) => <li key={i}>× {b.label} ({b.x + 1}, {b.y + 1})</li>)}</ul></>;
}
export function RhythmScene({ state: s }: { state: Rhythm }) {
  const t = useTranslations("learner.lesson.teaching.domains.vigor");
  return <ol className="flex flex-wrap gap-2" aria-label={t("timeline")}>{Array.from({ length: s.derived.totalCounts }, (_, i) => <li className="min-w-16 rounded border-2 p-2 text-center" key={i}><strong>{i + 1}</strong><p>{s.derived.landings.find(l => l.count === i + 1)?.move ?? "—"}</p></li>)}</ol>;
}
export function ObjectScene({ state: s }: { state: Trajectory }) {
  const t = useTranslations("learner.lesson.teaching.domains.vigor");
  return <><Plot label={s.title} rows={10}><rect x={10 + s.target.center.x * 36} y={10 + s.target.center.y * 36} width="28" height="28" fill="none" stroke="currentColor" strokeDasharray="4 2" /><Path cells={s.derived.path} />{s.obstacle && <Marker cell={s.obstacle.cell}>×</Marker>}<Marker cell={s.derived.landing}>●</Marker></Plot><p className="sr-only">{t("path", { cells: coordinates(s.derived.path) })}</p><p>{t("goal")}: {s.target.label} ({s.target.center.x + 1}, {s.target.center.y + 1})</p><p>{s.object} · {s.sendType} · {s.force} · {s.direction} · {s.releaseHeight} · {s.surface}</p>{s.obstacle && <p>× {s.obstacle.label}</p>}</>;
}
export function TacticsScene({ state: s }: { state: Tactics }) {
  const t = useTranslations("learner.lesson.teaching.domains.vigor"), players = [...s.ownTeam, ...s.opponents];
  return <><Plot label={s.title} cols={s.cols} rows={s.rows}>{s.derived.openSpace.map((c, i) => <circle key={i} cx={24 + c.x * 36} cy={24 + c.y * 36} r="2" fill="currentColor" opacity=".25" />)}{s.derived.lanes.map(l => <Path key={l.teammate} cells={l.cells} />)}<g strokeDasharray="5 3"><Path cells={s.derived.defensiveLaneCells ?? []} /></g><Marker cell={s.goal}>G</Marker>{[...s.supportCandidates, ...s.defenseCandidates].map((c, i) => <rect key={i} x={9 + c.cell.x * 36} y={9 + c.cell.y * 36} width="30" height="30" fill="none" stroke="currentColor" strokeDasharray="3 3" />)}{players.map((p, i) => <Marker key={p.id} cell={p.cell}>{i + 1}</Marker>)}</Plot><p className="sr-only">{t("path", { cells: coordinates(s.derived.defensiveLaneCells ?? []) })}</p><ul className="sr-only">{s.derived.lanes.map(l => <li key={l.teammate}>{players.find(p => p.id === l.teammate)?.name}: {t("path", { cells: coordinates(l.cells) })}</li>)}</ul><p>· {t("openSpace")} · {t("goal")} ({s.goal.x + 1}, {s.goal.y + 1})</p><ul>{players.map((p, i) => <li key={p.id}>{i + 1}. {p.name} ({p.cell.x + 1}, {p.cell.y + 1}) {p.id === s.ballHolder && <strong>● {t("ball")}</strong>} {"turns" in p && typeof p.turns === "number" && <span> · {t("turns", { n: p.turns })}</span>}</li>)}</ul></>;
}
export function BalanceScene({ state: s }: { state: Balance }) {
  const t = useTranslations("learner.lesson.teaching.domains.vigor");
  return <div className="grid gap-3">{s.positions.map(p => {
    const width = { narrow: 40, medium: 90, wide: 160 }[p.baseWidth], height = { low: 70, middle: 45, high: 20 }[p.centerHeight];
    return <figure className="rounded border p-2" key={p.id}><figcaption>{p.shape}</figcaption><svg role="img" aria-label={p.shape} viewBox="0 0 240 110" className="w-full max-w-[240px]"><path d={`M${120 - width / 2},95h${width}`} stroke="currentColor" strokeWidth="5" /><circle cx={p.centerOverBase ? 120 : 220} cy={height} r="9" fill="currentColor" /><path d={`M${p.centerOverBase ? 120 : 220},${height}V95`} stroke="currentColor" strokeDasharray="3 3" /></svg><p>{t("contacts", { n: s.derived.positions.find(d => d.id === p.id)!.contactCount })}: {p.basePoints.join(", ")}</p><p>{p.baseWidth} · {p.centerHeight}</p><p>{t("center", { value: t(p.centerOverBase ? "yes" : "no") })}</p></figure>;
  })}</div>;
}
export function EffortScene({ state: s, task }: { state: Effort; task: boolean }) {
  const t = useTranslations("learner.lesson.teaching.domains.vigor");
  return <div className="space-y-3"><p>{s.character} · {t("fictional")}</p>{s.mode !== "body" && <><p>{t("goalPlan", { components: s.goal.components.join(", "), days: s.goal.minRestDays })}</p><div className="grid gap-2 sm:grid-cols-2">{s.weeklyPlan.map(c => <article key={c.day} className="min-w-0 rounded border p-2"><strong>{c.day}</strong><p>{c.activity}</p><p>{c.component} · {c.intensity}</p><p>{t("minutes", { n: c.minutes })}</p></article>)}</div><p>{t("reference", { n: s.referenceMinutes })}</p></>}<article className="space-y-2 rounded border p-3"><h5>{t("body")}</h5><p>{t(`activity.${s.bodyActivity}`)}</p><p>{s.bodySystem} · {t("pulse", { before: s.fictionalPulse.before, after: s.fictionalPulse.after })}</p><p>{t(`talk.${s.talkEvidence}`)}</p><ul>{s.derived.talkScale?.map(v => <li key={v.level}>{v.level}: {t(`talk.${v.evidence}`)}</li>)}</ul><p>{t(`warmup.${s.warmupStage}`)}</p><p>{s.fittEdit.text}</p><p>{s.derived.bodySignalText}</p><p>{s.conditions} · {t("water")}: {t(s.waterAvailable ? "yes" : "no")} · {t("shade")}: {t(s.shadeAvailable ? "yes" : "no")}</p>{!task && <p>{s.derived.bodyEffect}</p>}</article></div>;
}
export function LabelScene({ state: s }: { state: Labels }) {
  const t = useTranslations("learner.lesson.teaching.domains.vigor");
  return <div className="overflow-x-auto"><table className="w-full border-collapse text-start"><caption>{s.nutrient} ({s.nutrient === "sodium" ? "mg" : "g"})</caption><thead><tr><th className="p-2" />{s.foods.map(f => <th className="p-2" key={f.name}>{f.name}</th>)}</tr></thead><tbody>{[t("serving"), t("pack"), t("eaten")].map((label, row) => <tr className="border-t" key={row}><th className="p-2 text-start">{label}</th>{s.foods.map((f, i) => <td className="p-2" key={i}>{row === 0 ? f.perServing[s.nutrient] : row === 1 ? s.derived.packTotals[i]![s.nutrient] : s.derived.eatenTotals[i]![s.nutrient]}<p>{row === 0 ? f.servingLabel : t("servings", { n: row === 1 ? f.servingsPerPack : f.servingsEaten })}</p></td>)}</tr>)}</tbody></table></div>;
}
export function DecisionScene({ state: s, task }: { state: Decision; task: boolean }) {
  return <><p>{s.setting}</p><ul className="grid gap-2">{s.cues.map(c => <li key={c.id} className="rounded border-2 p-3">{c.text}</li>)}</ul>{!task && <ul>{s.derived.flaggedCueTexts.map((text, i) => <li key={i}>{text}</li>)}</ul>}</>;
}
export function VigorScene({ kind, state, task = false }: { kind: VigorKind; state: VigorState; task?: boolean }) {
  return <figure className="min-w-0 space-y-2" data-testid={`vigor-scene-${kind}`}><figcaption className="font-bold">{state.title}</figcaption>{kind === "movement_pathway" ? <MovementScene state={state as Movement} /> : kind === "rhythm_sequence" ? <RhythmScene state={state as Rhythm} /> : kind === "object_trajectory" ? <ObjectScene state={state as Trajectory} /> : kind === "tactics_board" ? <TacticsScene state={state as Tactics} /> : kind === "balance_base" ? <BalanceScene state={state as Balance} /> : kind === "effort_planner" ? <EffortScene state={state as Effort} task={task} /> : kind === "label_compare" ? <LabelScene state={state as Labels} /> : <DecisionScene state={state as Decision} task={task} />}</figure>;
}
