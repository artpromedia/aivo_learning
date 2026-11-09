import { SAGE_PLAN_ROLES } from "./sage-content-writing.js";

export function sageCopyIssues(text: string, earlyCaption = false): string[] {
  const issues: string[] = [];
  if (/\bSAGE\b/i.test(text)) issues.push("internal-name");
  const slots = new Set(Object.values(SAGE_PLAN_ROLES).flat().map((role) => role.toLowerCase()));
  if ([...text.matchAll(/“([^”]+)”|"([^"]+)"|‘([^’]+)’|'([^']+)'/g)].some((match) => match.slice(1).some((value) => value && slots.has(value.toLowerCase())))) issues.push("quoted-slot-enum");
  if (/I choose:|Look at the marked words|Trace it back/i.test(text)) issues.push("stock-reasoning");
  const normalized = text.replace(/[“”]/g, '"');
  if (/"([^"]+)"\s+means\s+"\1"/i.test(normalized) || /\b([a-z]+)\s+means\s+"\1"/i.test(normalized)) issues.push("self-gloss");
  if (earlyCaption && /\/[^/\n]+\//.test(text) && !/\/[^/\n]+\/\s+\(“[^”]+ in [^”]+”\)/.test(text)) issues.push("sound-without-plain-cue");
  return issues;
}

export function sageWhyIssues(beats: readonly { caption: string; why?: string }[]): string[] {
  const captions = new Set(beats.map((beat) => beat.caption.trim()));
  return beats.some((beat) => beat.why && captions.has(beat.why.trim())) ? ["why-repeats-caption"] : [];
}
