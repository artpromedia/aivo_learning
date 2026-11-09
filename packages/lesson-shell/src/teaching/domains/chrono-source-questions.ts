import type { ChronoSourceAction, ChronoSourceExample } from "./chrono-source-inquiry.js";

export function chronoSourceQuestions(id: string, example: ChronoSourceExample, gradeBand?: string): ChronoSourceExample {
  let guided: ChronoSourceAction = "choose-support";
  let fresh: ChronoSourceAction = "identify-limit";
  if (/\.d1\.|question-card-pick|\.his\.12$/.test(id)) { guided = "choose-follow-up"; fresh = "choose-follow-up"; }
  else if (/\.his\.11$|\.d3\.src\.1(?:\.|$)/.test(id)) { guided = "read-provenance"; fresh = "choose-support"; }
  else if (/\.his\.(?:10|13)$|\.d4\.(?:com\.4|com\.5|4|5)$|\.d3\.evi\.4$|current-event-roots|historiography-shift/.test(id)) { guided = "identify-limit"; fresh = "choose-follow-up"; }
  else if (/\.d3\.src\.2$|\.his\.9$|long-ago-today-objects|photo-drawing-sort/.test(id)) { guided = "classify-statement"; fresh = "classify-statement"; }
  return { ...example, guidedAction: guided, freshAction: fresh, languageStyle: gradeBand && ["PRE_K", "K", "1", "2"].includes(gradeBand) ? "early" : example.languageStyle };
}
