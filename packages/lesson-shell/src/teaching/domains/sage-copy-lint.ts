export function sageCopyIssues(text: string, earlyCaption = false): string[] {
  const issues: string[] = [];
  const normalized = text.replace(/[“”]/g, '"');
  if (/"([^"]+)"\s+means\s+"\1"/i.test(normalized) || /\b([a-z]+)\s+means\s+"\1"/i.test(normalized)) issues.push("self-gloss");
  if (earlyCaption && /\/[^/\n]+\//.test(text) && !/\/[^/\n]+\/\s+\(“[^”]+ in [^”]+”\)/.test(text)) issues.push("sound-without-plain-cue");
  return issues;
}
