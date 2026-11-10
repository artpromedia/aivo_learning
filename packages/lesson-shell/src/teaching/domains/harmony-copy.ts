import type { HarmonyTeachingSegment } from "./harmony-model.js";
export function actionSentence(person: string, text: string, other?: string): string {
  if (text.startsWith(`${person} `) || (other && text.startsWith(`${other} `)) || /^(I|We|They|Both|The|A|An|My|Our)\b/.test(text)) return text;
  const action = text.replace(/[.!?]+$/, "");
  return `${person} chooses to ${action[0]!.toLowerCase()}${action.slice(1)}.`;
}
export function harmonyScriptLines(segment: HarmonyTeachingSegment): string[] {
  const m = segment.model, c = m.misconception;
  const tasks = [m.guided, c.fresh];
  return [m.construct, ...m.beats.flatMap(b => [b.caption, ...(b.why ? [b.why] : [])]),
    ...tasks.flatMap(t => [t.prompt, ...t.choices.map(choice => choice.label), ...t.hints, t.right]),
    c.prompt, c.feedbackYes, c.feedbackNo, ...c.reteach.flatMap(b => [b.caption, ...(b.why ? [b.why] : [])]),
    ...(m.practice ? [m.practice.prompt] : []), ...(m.bridges ?? []).map(b => b.caption), ...(m.support ? [m.support] : [])];
}
export function harmonyCopyIssues(segment: HarmonyTeachingSegment): string[] {
  const issues: string[] = [];
  for (const line of harmonyScriptLines(segment)) {
    if (/“[^”]*“|«[^»]*«/.test(line)) issues.push(`Nested quotes: ${line}`);
    if (/^[\s“"']*[a-z]|[.!?][”"')]*\s+[“"']*[a-z]/.test(line)) issues.push(`Lowercase sentence: ${line}`);
    if (/\b\w+_\w+\b|\baivo\.|\bhar-\d+\b|[✓✔✅]|\bcorrect (answer|option)\b|right answer/i.test(line)) issues.push(`Internal identifier or answer mark: ${line}`);
    if (/\bknows:|\bneed:| — /.test(line)) issues.push(`Machine-like copy: ${line}`);
  }
  const c = segment.model.misconception, right = segment.model.guided.right.trim().toLowerCase();
  for (const feedback of [c.feedbackYes, c.feedbackNo, ...c.reteach.map(b => b.why ?? "")]) {
    if (feedback.trim().toLowerCase().includes(right)) issues.push(`Repeated right text: ${feedback}`);
    const sentences = [...feedback.matchAll(/[.!?][”"')]*(?:\s+|$)/g)].length;
    if (sentences < 1 || sentences > 2) issues.push(`Feedback needs one or two sentences: ${feedback}`);
  }
  for (const task of [segment.model.guided, c.fresh]) for (const choice of task.choices) {
    if (/^(Say|Ask|Use|Try|Finish|Choose|Start|Share|Tell|Remove|Check|Observe|Wait|Run|Leave|Make|Take|Read|Write)\b/.test(choice.label)) issues.push(`Subjectless choice: ${choice.label}`);
  }
  return issues;
}
export function needSentence(person: string, need: string): string {
  const verb = /^(draw|choose|place|add|sort|finish|have|stamp|roll|check|count|help|restore|keep|use|see|read|stay|record|test|photograph|show|receive|prepare|book|stop|protect|write|ask|complete|supply|secure|confirm|own|know|document|verify|correct|approve|replace|get|cap|cover|retain|return|credit|play|review|explain|fill|reach|send|stick|take)\b/.test(need);
  return `${person} wants ${verb ? "to " : ""}${need}.`;
}
