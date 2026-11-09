import type { ChronoClaimExample, ChronoClaimState } from "./chrono-claim-check.js";

type Message = readonly [string, string, ChronoClaimState["records"][number]["role"], readonly ChronoClaimState["records"][number]["tactics"][number][]];
function message(title: string, action: ChronoClaimState["action"], entry: Message): ChronoClaimState {
  return { title, action, context: "These are made-up messages and senders for practice, not a live advertisement, election or financial offer.", view: "messages", target: "message", records: [{ id: "message", sender: entry[0], original: entry[1], role: entry[2], tactics: [...entry[3]], date: "Fictional practice edition, 2026", citation: "Made-up practice message; not an authentic historical source" }] };
}
export const CHRONO_CLAIM_TOPICS: Readonly<Record<string, { familyId: "CHR-12"; example: ChronoClaimExample }>> = {
  "aivo.social-studies.4.ad-tricks-spot": { familyId: "CHR-12", example: {
    construct: "Persuasion versus product facts", point: "Only today pressures a quick choice; everyone has one appeals to fitting in. Neither checks the bag's quality. The stated capacity is a separate fact to verify.",
    demo: message("A backpack advertisement", "identify-tactic", ["Fictional Sunbag shop", "Only today! Everyone has one! Our backpack holds 12 litres and costs 24 credits.", "seller", ["urgency", "popularity", "checkable-detail"]]),
    guided: message("A trainers advertisement", "identify-tactic", ["Fictional Trailshoe shop", "Do not miss tonight's deal! These trainers cost 35 credits and come in sizes 3 to 8.", "seller", ["urgency", "checkable-detail"]]),
    fresh: message("A water-bottle advertisement", "identify-tactic", ["Fictional Clearcup shop", "All your teammates want this bottle! Its stated capacity is 600 millilitres, and it costs 9 credits.", "seller", ["popularity", "checkable-detail"]]),
  } },
  "aivo.social-studies.8.scam-red-flags": { familyId: "CHR-12", example: {
    construct: "Fraud signals and independent verification", point: "Urgency and a request for private account information are reasons to pause. Verify through a route you already know; a logo or a reply address in the message does not authenticate it.",
    demo: message("An unverified account alert", "identify-tactic", ["Unverified sender claiming to be a bank", "Your account will close in ten minutes. Send your password to keep it open.", "unverified", ["urgency", "credential-request"]]),
    guided: message("An unverified prize notice", "choose-verification", ["Unverified sender claiming to run a prize draw", "Keep this secret and send your payment-card details now to release your prize.", "unverified", ["credential-request", "urgency"]]),
    fresh: message("An unverified investment pitch", "choose-verification", ["Unverified investment promoter", "Guaranteed returns with no risk. Transfer your savings today before this private offer disappears.", "unverified", ["guaranteed-return", "urgency"]]),
  } },
  "aivo.social-studies.9.election-influencers": { familyId: "CHR-12", example: {
    construct: "Campaign, advocacy and reporting on one issue", point: "These composed messages concern the same fictional bus-service election issue. A candidate asks for votes, an advocacy group urges a position, and a report attributes what happened. Role and tactic are different from truth or popularity.",
    demo: message("A candidate's bus-service message", "identify-role", ["Fictional candidate Mira's campaign", "Vote for Mira on practice election day. Our campaign proposes a later bus trial; the council has not yet costed it.", "campaign", ["checkable-detail"]]),
    guided: message("A bus-access group's message", "identify-role", ["Fictional Riders Together advocacy group", "Ask candidates to support a later bus trial. Our group favours the trial and is collecting signatures.", "advocacy", ["checkable-detail"]]),
    fresh: message("A local report about the bus proposal", "identify-role", ["Fictional Town Ledger reporter", "At the practice debate, Mira proposed a later bus trial. The council's cost estimate is still pending; the reporter has not endorsed a candidate.", "reporting", ["checkable-detail"]]),
  } },
};
