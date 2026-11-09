export function sageCopyIssues(text: string, earlyCaption = false): string[] {
  const issues: string[] = [];
  if (/I choose:|Look at the marked words|Trace it back/i.test(text)) issues.push("stock-reasoning");
  const normalized = text.replace(/[“”]/g, '"');
  if (/"([^"]+)"\s+means\s+"\1"/i.test(normalized) || /\b([a-z]+)\s+means\s+"\1"/i.test(normalized)) issues.push("self-gloss");
  if (earlyCaption && /\/[^/\n]+\//.test(text) && !/\/[^/\n]+\/\s+\(“[^”]+ in [^”]+”\)/.test(text)) issues.push("sound-without-plain-cue");
  return issues;
}
