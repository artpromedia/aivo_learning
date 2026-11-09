"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import type { HarmonySceneModel } from "../../../../../../../../../packages/lesson-shell/src/teaching/domains/harmony-model";

type Kind = HarmonySceneModel["kind"];
type State = HarmonySceneModel["guided"]["state"];
type Workspace = { [K in Kind]: { kind: K; state: Extract<HarmonySceneModel, { kind: K }>["guided"]["state"] } }[Kind];

function List({ label, items }: { label: string; items: readonly string[] }) {
  return <div><h4 className="font-bold">{label}</h4><ul className="list-inside list-disc space-y-1">{items.map((item, i) => <li key={i}>{item}</li>)}</ul></div>;
}

export function HarmonySceneView({ kind, state, reveal = false }: { kind: Kind; state: State; reveal?: boolean }) {
  const t = useTranslations("learner.lesson.teaching.domains.harmony");
  const p = { kind, state } as Workspace;
  const yesNo = (value: boolean) => t(value ? "yes" : "no");
  const date = (day: number) => `${[t("monday"), t("tuesday"), t("wednesday"), t("thursday"), t("friday"), t("saturday"), t("sunday")][day % 7]} · ${t("week", { value: Math.floor(day / 7) + 1 })}`;
  let content: React.ReactNode;
  switch (p.kind) {
    case "feeling_explorer": {
      const s = p.state;
      content = <><List label={t("clues")} items={s.clues.map(c => c.text)} /><List label={t("candidates")} items={s.candidates.map(c => c.word)} />
        {reveal && <><List label={t("plausible")} items={s.plausibleWords} />{s.candidates.map(c => <div key={c.word}><h4 className="font-bold">{c.word}</h4><List label={t("supports")} items={c.supportedBy.map(id => s.clues.find(x => x.id === id)!.text)} /><List label={t("contradicts")} items={c.contradictedBy.map(id => s.clues.find(x => x.id === id)!.text)} /></div>)}</>}
        <p>{s.clarifyingQuestion}</p>{s.intensity && <p>{t("intensity")}: {t(s.intensity)}</p>}</>;
      break;
    }
    case "support_menu": {
      const s = p.state;
      content = <><p>{t("need")}: {s.need}</p><List label={t("available")} items={s.allowances.map(a => t(a))} /><List label={t("options")} items={s.strategies.map(o => o.label)} />
        {reveal && <List label={t("fitting")} items={s.fittingIds.map(id => s.strategies.find(o => o.id === id)!.label)} />}<p>{s.optOut}</p><p>{s.helpRoute}</p></>;
      break;
    }
    case "strength_evidence": {
      const s = p.state;
      content = <><List label={t("evidence")} items={s.evidence.map(e => e.text)} /><List label={t("statements")} items={s.statements.map(c => c.text)} />{reveal && <List label={t("supported")} items={s.supportedIds.map(id => s.statements.find(c => c.id === id)!.text)} />}</>;
      break;
    }
    case "goal_plan": {
      const s = p.state;
      content = <><p>{t("goal")}: {s.goal}</p><p>{t("measure")}: {s.measure.target} {s.measure.unit}</p><p>{t("deadline")}: {date(s.deadline)}</p>
        {reveal && <><ol className="list-inside list-decimal space-y-2" aria-label={t("timeline")}>{s.plan.steps.map((step, i) => <li key={i}>{date(step.day)}: {step.action}</li>)}</ol><p>{t("review")}: {s.plan.checkpoint === null ? t("notSet") : date(s.plan.checkpoint)}</p><List label={t("recovery")} items={s.plan.recoveryDays.map(date)} /><p>{s.plan.support}</p><p>{t("workable")}: {yesNo(s.planWorks)}</p><List label={t("reviewNotes")} items={s.planIssues} /></>}</>;
      break;
    }
    case "consent_check": {
      const s = p.state;
      content = <><p>{t("request")}: {s.ask}</p><p>{t("answer")}: {t(s.answer === "none" ? "noAnswer" : s.answer)}</p><p>{t("pressure")}: {yesNo(s.pressure)}</p><p>{t("harm")}: {yesNo(s.harm)}</p>{reveal && <List label={t("safeRoutes")} items={s.validActions.map(a => t(a))} />}</>;
      break;
    }
    case "conversation_repair": {
      const s = p.state;
      content = <><ol className="space-y-2" aria-label={t("transcript")}>{s.turns.map(turn => <li key={turn.id}><strong>{turn.speaker}</strong> ({t(turn.modality === "AAC" ? "aac" : turn.modality)}): {turn.text}</li>)}</ol><p>{t("intended")}: {s.intended}</p><p>{t("understood")}: {s.understood}</p><p>{t("mismatch")}: {s.mismatch}</p>{reveal && <List label={t("clarifying")} items={s.clarifyingIds.map(id => s.repairs.find(r => r.id === id)!.text)} />}</>;
      break;
    }
    case "perspective_board": {
      const s = p.state, records = [...s.facts, ...s.assumptions];
      content = <><p>{s.people.find(person => person.id === s.focusPerson)!.name}</p><List label={t("statements")} items={records.map(r => r.text)} />{reveal && <div className="grid gap-3 sm:grid-cols-3"><List label={t("known")} items={s.knownIds.map(id => records.find(r => r.id === id)!.text)} /><List label={t("unknown")} items={s.unknownIds.map(id => records.find(r => r.id === id)!.text)} /><List label={t("assumed")} items={s.assumedIds.map(id => records.find(r => r.id === id)!.text)} /></div>}</>;
      break;
    }
    case "negotiation_table": {
      const s = p.state;
      content = <>{s.parties.map(person => <List key={person.id} label={person.name} items={person.needs.map(n => n.text)} />)}<List label={t("options")} items={s.options.map(o => o.label)} /><p>{t("unsafe")}: {yesNo(s.unsafe)}</p><p>{t("unequalPower")}: {yesNo(s.powerImbalance)}</p>{reveal && <><List label={t("fitting")} items={s.fittingIds.map(id => s.options.find(o => o.id === id)!.label)} /><List label={t("repair")} items={s.options.flatMap(o => o.repairAction ? [o.repairAction] : [])} /></>}</>;
      break;
    }
    case "decision_board": {
      const s = p.state;
      content = <><table className="w-full table-fixed border-collapse text-start"><caption className="text-start font-bold">{t("criteria")}</caption><thead><tr><th scope="col" className="p-2 text-start">{t("condition")}</th><th scope="col" className="p-2 text-start">{t("priority")}</th></tr></thead><tbody>{s.criteria.map(c => <tr key={c.id}><td className="border p-2">{c.text}</td><td className="border p-2">{t(c.priority)}</td></tr>)}</tbody></table>
        {s.options.map(o => <div key={o.id} className="space-y-1 rounded-lg border p-3"><h4 className="font-bold">{o.label}</h4><p>{t("shortTerm")}: {o.shortTerm}</p><p>{t("longTerm")}: {o.longTerm}</p><List label={t("affected")} items={o.affected} />{reveal && <p>{t("matched")}: {s.matchedCounts.find(c => c.optionId === o.id)!.count}</p>}</div>)}
        {s.phase === "after" && s.evidence && <p>{t("newEvidence")}: {s.evidence.text}</p>}{reveal && <><List label={t("feasible")} items={s.feasibleIds.map(id => s.options.find(o => o.id === id)!.label)} /><List label={t("preferred")} items={s.preferredIds.map(id => s.options.find(o => o.id === id)!.label)} /></>}</>;
      break;
    }
    case "request_composer": {
      const s = p.state;
      content = <><p>{t("need")}: {s.need}</p><ul className="space-y-3" aria-label={t("helperMap")}>{s.helpers.map(h => <li key={h.id}><strong>{h.role}</strong><p>{t("available")}: {yesNo(h.available)}</p><List label={t("canHelp")} items={h.canHelpWith} /></li>)}</ul>{reveal && <><p>{t("request")}: {s.parts.ask}</p><p>{t("when")}: {s.parts.when}</p><p>{t("complete")}: {yesNo(s.complete)}</p><List label={t("capable")} items={s.capableIds.map(id => s.helpers.find(h => h.id === id)!.role)} /></>}<p>{t("alternative")}: {s.helpers.find(h => h.id === s.alternativeId)!.role}</p><p>{s.escalation}</p></>;
      break;
    }
    case "share_check": {
      const s = p.state;
      content = <><p>{t("fictionalOnly")}</p><p>{t("audience")}: {s.audience}</p><ul aria-label={t("checklist")} className="space-y-2"><li>{t("harm")}: {yesNo(s.harmful)}</li>{s.items.map(i => <li key={i.id}>{i.label} · {t("private")}: {yesNo(i.private)}</li>)}{s.people.map(person => <li key={person.id}>{person.name} · {t("permission")}: {t(person.consent)}</li>)}</ul>{s.context && <><p>{t("selectedMoment")}: {s.context.selected}</p><p>{t("fullerAccount")}: {s.context.fuller}</p></>}{reveal && <><p>{t("nextAction")}: {t(s.requiredAction)}</p><List label={t("privateDetails")} items={s.privateIds.map(id => s.items.find(i => i.id === id)!.label)} /><List label={t("missingPermission")} items={s.missingConsentIds.map(id => s.people.find(person => person.id === id)!.name)} /></>}</>;
      break;
    }
    case "setting_guide": {
      const s = p.state;
      content = <><p>{s.setting}</p><ul aria-label={t("expectations")} className="space-y-2">{s.expectations.map(e => <li key={e.id}>{e.text}<p>{t(e.source)} · {t("verified")}: {yesNo(e.verified)}</p></li>)}</ul><List label={t("options")} items={s.actions.map(a => a.label)} />{reveal && <List label={t("fitting")} items={s.fittingIds.map(id => s.actions.find(a => a.id === id)!.label)} />}</>;
      break;
    }
  }
  return <section data-testid="harmony-scene" data-kind={kind} aria-label={t("workspace")} className="min-w-0 space-y-3 rounded-xl border border-slate-300 bg-slate-50 p-3 [overflow-wrap:anywhere]"><p>{state.scene}</p>{content}</section>;
}
