import { CHRONO_INQUIRY_CASES, chronoSourceExample } from "./chrono-source-examples.js";
import type { ChronoSourceExample } from "./chrono-source-inquiry.js";

interface InquiryTopic { gradeBand: string; familyId: "CHR-01" | "CHR-09" | "CHR-11"; example: ChronoSourceExample }

const early = [
  ["aivo.social-studies.k.look-and-tally", "How many pots have shoots?", "Count one mark for each pot with a shoot. Two shoot marks answer the count question, not the question about why they grew."],
  ["aivo.social-studies.k.photo-drawing-sort", "Does a drawing show everything a camera saw?", "A drawing is made by a person choosing marks. A photograph records light at one moment, but neither tells us every part of the story."],
  ["aivo.social-studies.k.question-card-pick", "What could we ask about the pot with no shoot?", "Ask what, who or where before guessing why. A useful next question is: who watered each pot? The note does not tell us."],
  ["c3.k2.d1.q1", "Why might some class plants grow differently?", "This question asks about something we can investigate. First find what the note actually shows; then ask what else we need to know."],
  ["c3.k2.d1.q2", "What is our plant question about?", "Our big question is about growing conditions. Water and light are ideas to investigate; a pot count alone does not explain growth."],
  ["c3.k2.d1.q3", "Which facts help us ask about plant growth?", "The note tells us how many pots have shoots. How much water each pot got is a smaller question that still needs an answer."],
  ["c3.k2.d1.q4", "How could a water question help our plant question?", "Knowing who watered each pot could help explain a difference. Knowing the teacher's favourite colour would not answer our plant question."],
  ["c3.k2.d1.q5", "Which clue could help explain the missing shoot?", "Look for a watering record or another dated look at the pots. A guess about the window is not a watering record."],
  ["c3.k2.d3.src.1", "What can a note from the class visit tell us?", "A note made at the visit is a clue about that visit. Point to its words when you tell what the class saw."],
  ["c3.k2.d3.src.1.pick-the-source", "Which source can tell us the number of shoots?", "The class note gives a count of shoots. A picture of an empty garden would not tell us how many shoots were in these pots."],
  ["c3.k2.d3.src.2", "Is the shoot count a fact or a feeling?", "Two pots had shoots is a count we can check. I like these plants best would be a feeling, not a count."],
  ["c3.k2.d4.act.6", "What plant problem could the class look into?", "One pot has no shoot. We can look for clues about care without blaming anyone or guessing that the seed can never grow."],
  ["c3.k2.d4.act.7", "How could children help look after the pots?", "One child could check a pot with an adult. A group could keep a watering chart. Ask what the plants need before deciding to add more water."],
  ["c3.k2.d4.act.8", "How could our class choose a plant-care plan together?", "Hear each plan, let each child have a turn, and record the choice. A class choice is not proof that the plan will make every seed grow."],
  ["c3.k2.d4.com.1", "How can we share what happened on the garden visit?", "Tell the count and say it came from the class note. Keep what the class saw separate from an idea about why it happened."],
  ["c3.k2.d4.com.2", "How can we explain the garden visit in order?", "First the class looked at the pots, then counted shoots, then asked a new question. The note does not say the question has already been answered."],
  ["c3.k2.d4.com.3", "What can we put on a poster for another class?", "Show the count with pot pictures and name the class note. Say we still need a watering record, so the poster does not turn a guess into a fact."],
  ["c3.k2.d4.com.4", "How could we ask about a classmate's window claim?", "Ask which clue shows that the window helped. The note shows two shoots; it does not compare sunny and dark pots."],
  ["c3.k2.d4.com.5", "What should we ask about how the shoots appeared?", "Ask what happened before the class counted. A count tells us what was there, not all the steps that made it happen."],
] as const;

const elementary = [
  ["c3.3.d1.q1", "How could library hours better serve children after clubs?", "A focused community question names who is affected and what could change. Six club members' experiences make hours worth investigating, not settled for everyone."],
  ["c3.3.d1.q2", "What could fair access to the library mean?", "Fair access might mean equal opening hours or hours that meet different needs. Define the idea before treating a count as the whole answer."],
  ["c3.3.d1.q3", "Which library questions ask for facts and which need a judgment?", "When does the library close has a stated factual answer. Are those hours fair needs a definition of fairness and more than one viewpoint."],
  ["c3.3.d1.q4", "What do we still need to know before changing library hours?", "Closing time and club finish time show a clash. A cost question fills a different gap; asking the same time question again would not fill it."],
  ["c3.3.d1.q5", "Which two sources could help us plan library hours?", "A club survey can show needs; a staffing budget can show costs. They answer different questions and may support different choices."],
  ["c3.3.d3.evi.3", "Which notes belong on our library evidence chart?", "Tag the closing time, club finish time and six reports with their sources. Keep the librarian's earlier visits too; unrelated book-cover colours do not answer the hours question."],
  ["c3.3.d3.evi.4", "How strong a claim can we make about later opening?", "The six reports support saying some club members face a problem. The earlier visitors stop us from claiming the current hours help nobody."],
  ["c3.3.d3.src.2", "How do facts and opinions affect our use of the reports?", "The stated closing time can be checked. Later is better is an opinion needing reasons. A source can contain both; check each detail rather than trusting a whole source blindly."],
  ["c3.3.d4.act.6", "How do cost and location change our library problem?", "Hours affect when children can enter; staffing cost affects what can be offered. A time clash is an opportunity to ask about access, not proof that any plan is affordable."],
  ["c3.3.d4.act.7", "Should one child ask for help or should a group propose later opening?", "An individual request may help one visit; a group proposal might change a schedule. Both are predictions. We still need staffing and cost information."],
  ["c3.3.d4.act.8", "How can a class decide which library proposal to study?", "A proposer explains the problem, a timekeeper protects turns and a vote counter records the choice. Keep evidence separate from the popularity of a proposal."],
  ["c3.3.d4.com.1", "How could we argue for trying later library hours?", "Use both the time clash and the six reports as reasons. Acknowledge the earlier visitors and the missing cost information when answering a challenge."],
  ["c3.3.d4.com.2", "How do we explain why some club members miss the library?", "Put closing time and club finish time together before drawing a conclusion. The earlier visits are a relevant example of who the present hours do serve."],
  ["c3.3.d4.com.3", "How should we explain the library finding to families?", "A family newsletter can use a simple timetable and the source name. Keep the six reports and the cost gap unchanged when making the wording shorter."],
  ["c3.3.d4.com.4", "Does the argument that everyone needs later hours go too far?", "Its strength is evidence of six club members' difficulty. Its weakness is everyone: the source did not ask every child, and some children visited earlier."],
  ["c3.3.d4.com.5", "What is missing from an explanation that later opening will solve access?", "The time clash is supported. The jump to a complete solution skips staffing, costs and other children's needs. Add those questions rather than hiding the gap."],
  ["c3.5.d3.src.1", "Which record helps answer who cannot visit after club?", "The student report is directly relevant to club members. The librarian's before-club count checks a different part of access; neither record supplies staffing costs."],
] as const;

const middle = [
  ["c3.6.d1.q1", "What would equitable evening transport require?", "Counting buses is a narrow fact question. Equitable access also asks whose needs are heard, where routes run and how service is funded."],
  ["c3.6.d1.q2", "What can the bus inquiry agree on before debating fairness?", "A volunteer response is not a count of all riders. Agree on that sampling distinction before debating which service would be fair."],
  ["c3.6.d1.q3", "Do our supporting questions use representative consistently?", "Representative means covering the population we want to describe, not merely having many answers. Reword how popular is the bus to ask which riders the survey reached."],
  ["c3.6.d1.q4", "How should a missing district change the main bus inquiry?", "Replace another count of sports-club preferences with a question about east-district needs. That answer would sharpen what town-wide access means."],
  ["c3.6.d1.q5", "Which viewpoints should a bus-service source plan include?", "Survey riders from the missing district, inspect operator logs and ask about costs. Each source brings a different view; the sports club cannot stand for all three."],
  ["c3.6.d3.evi.3", "What limitation belongs beside the survey result?", "Twenty-eight responses support a preference among respondents. Note the volunteer sample and missing district beside that count; it cannot prove a town-wide preference."],
  ["c3.6.d3.evi.4", "What can a claim and counterclaim about a later bus each use?", "Demand among respondents supports a trial; low recorded use of one last bus raises a cost concern. Neither one survey nor one day's log settles future use."],
  ["c3.6.d3.src.1", "How should we collect bus evidence without losing its origins?", "Record who produced the survey and operator log, when and for what purpose. Seek an east-district source as a third view instead of counting repeated survey shares as new evidence."],
  ["c3.6.d3.src.2", "For which question is each bus record credible?", "The operator log can report a passenger count on Tuesday. The survey can report respondents' wishes. Using either to describe all future riders stretches its purpose."],
  ["c3.6.d4.act.6", "How could a local bus problem connect to wider transport access?", "Local schedules, regional funding and wider access goals are different scales. This local sample supplies no regional or global totals; label those as evidence still needed."],
  ["c3.6.d4.act.7", "Which transport changes can a youth group actually influence?", "A group can gather missing views and submit a proposal. It cannot itself change an operator's timetable or budget; identify who holds those decisions."],
  ["c3.6.d4.act.8", "What would a fair bus-service deliberation need?", "Use proposal, comment and decision stages with equal speaking time. Record how absent riders will be consulted; a vote among the present group is not a survey of all riders."],
  ["c3.6.d4.com.1", "How can a bus-service argument show its own limits?", "Use the twenty-eight preferences, concede the sample gap and answer the low-use counterpoint with a proposal to collect more comparable data."],
  ["c3.6.d4.com.2", "How can a transport explanation carry its data honestly?", "Put sample, result and limitation in order. Twenty-eight of forty volunteers is not twenty-eight of all riders; keep that denominator attached to the claim."],
  ["c3.6.d4.com.3", "How should the same bus finding change for a newsletter and an assembly?", "Use a short chart in print and spoken source descriptions at the assembly. Keep the missing district and volunteer sample in both versions."],
  ["c3.6.d4.com.4", "How can we critique a sweeping bus claim respectfully?", "Challenge the sample and missing voices, not the student researchers. Cite the sports-club recruitment as a specific weakness in the argument's reach."],
  ["c3.6.d4.com.5", "Where does a bus explanation make an unsupported jump?", "Moving from twenty-eight volunteers wanting a bus to all districts will benefit skips representation and service feasibility. Insert those checks before the conclusion."],
  ["c3.7.d3.src.2", "How can passenger counts and preference reports check each other?", "They concern the same service but different measures and dates. Agreement about a need is not yet agreement about likely ridership; check that point with matched evidence."],
  ["c3.8.d4.com.2", "How could a cautious evidence-based bus proposal be built?", "State a bounded claim for investigating a trial, cite both records and address the missing district. Do not turn a preference sample into proof of future demand."],
] as const;

const advanced = [
  ["c3.9-12.d1.2", "Where do the heat-policy reviewers agree and disagree?", "Both distinguish association from an isolated effect. They differ over whether current evidence warrants planting now or first matching blocks; that changes the next evidence to seek."],
  ["c3.9-12.d1.3", "What does a shade effect mean in our supporting question?", "A temperature difference between blocks is not necessarily a change caused by shade. State whether effect means observed difference or causal change before choosing a comparison."],
  ["c3.9-12.d1.4", "How should traffic differences revise the shade inquiry?", "Add a matched-traffic comparison to the supporting questions. Broaden the main inquiry from trees alone to the interaction of shade, traffic and exposure."],
  ["c3.9-12.d1.5", "Which sources could test the heat-policy explanation?", "Combine temperature records, traffic counts and residents' accounts. Sensors can measure conditions but cannot alone tell whose daily routes leave them exposed."],
  ["c3.9-12.d1.q1", "How should a compelling heat-policy question connect to testable smaller questions?", "Ask how a city could reduce unequal heat exposure; support it with questions about measured heat, traffic, shade and whose routes are represented."],
  ["c3.9-12.d1.q1.enduring-issue", "What enduring problem does the heat inquiry open?", "The recurring issue is how communities distribute protection and resources fairly. Compare who receives protection, not just whether two places have identical temperatures."],
  ["c3.9-12.d3.1", "What makes heat-policy sources capable of checking one another?", "Match dates, places and measurement methods across temperature and traffic records. A policy review is an interpretation, not an independent new set of measurements."],
  ["c3.9-12.d3.4", "How should competing heat-policy claims be bounded?", "The records support an association in ten sampled blocks over five dry days. A planting proposal and a request for stronger causal evidence should both name that limited scope."],
  ["c3.9-12.d3.evi.3", "How should traffic evidence refine a claim about shade?", "Replace shade alone caused the difference with a bounded association. Retain a plausible shade explanation while acknowledging traffic as an unresolved alternative."],
  ["c3.9-12.d3.src.2", "How credible is this heat sample for a summer-wide claim?", "The sample has recorded observations but covers only five dry days. Credibility depends on the use: observed days are supported, all summer conditions are not."],
  ["c3.9-12.d3.src.2.expert-assessment", "How can two expert concerns sharpen our source judgment?", "The first review sees a useful policy signal; the second wants matched traffic conditions. Compare their reasons, then preserve the observed association without claiming an isolated shade effect."],
  ["c3.9-12.d4.1", "How could an annotated heat-policy argument acknowledge weak evidence?", "Link the observed pattern to the sample, state the traffic counterexplanation and admit the short time window. A cautious proposal need not pretend the causal question is settled."],
  ["c3.9-12.d4.2", "How can we explain the heat finding without overstating its sequence?", "Describe collection, observed pattern and competing explanation in that order. The records show a comparison, not a before-and-after intervention."],
  ["c3.9-12.d4.4", "Does the heat-policy evidence earn a claim about all city blocks?", "Trace the claim back to ten blocks over five days. That is a genuine recorded pattern, but expanding it to the whole city requires a sampling argument not supplied here."],
  ["c3.9-12.d4.5", "What repair does a shade-only explanation need?", "Insert the traffic difference before the causal conclusion, then state the comparison needed to separate the effects. Adding a stronger adjective would not repair the reasoning gap."],
  ["c3.9-12.d4.6", "What do geography and economics each reveal about heat policy?", "Geography asks where heat and shade coincide. Economics asks about scarce funding and alternatives. This sample has spatial observations but no cost record, so an economic comparison remains open."],
  ["c3.9-12.d4.8", "How could two democratic procedures handle a heat proposal?", "A hearing gathers reasons; a recorded vote chooses an option among those authorised to decide. In either simulation, record whose evidence was heard and what follows; neither procedure proves a causal claim."],
  ["c3.9-12.d4.act.7", "What feasible civic plan follows from an incomplete heat study?", "A student group can request matched measurements, identify the city team responsible and present a bounded proposal. It should not promise an effect the study cannot isolate."],
  ["c3.9-12.d4.act.7.compare-actions", "How do personal and collective heat responses differ?", "An individual can choose a shaded route; a group can propose shade improvements. The second may reach more people but faces budget and land-use constraints; neither eliminates every heat risk."],
  ["c3.9-12.d4.com.3", "How can a precise heat-policy claim preserve uncertainty?", "Name the sampled blocks, five dry days and competing traffic explanation in the claim's scope. Precision means limiting the conclusion, not merely adding technical words."],
  ["c3.9-12.d4.com.3.audience-presentation", "How can the same heat finding reach residents and a technical panel?", "Use accessible route illustrations for residents and a measurement table for the panel. Both must preserve the sample limits and traffic alternative; changing venue must not change the evidence."],
] as const;

export const CHRONO_INQUIRY_TOPICS: Readonly<Record<string, InquiryTopic>> = Object.fromEntries([
  ...early.map(([id, question, point]) => [id, { gradeBand: "K", familyId: id.includes(".act.") ? "CHR-09" : "CHR-01", example: chronoSourceExample("Asking and answering with evidence", question, point, CHRONO_INQUIRY_CASES.early) }]),
  ...elementary.map(([id, question, point]) => [id, { gradeBand: id.startsWith("c3.5.") ? "5" : "3", familyId: id.includes(".act.") ? "CHR-09" : "CHR-01", example: chronoSourceExample("Community inquiry and explanation", question, point, CHRONO_INQUIRY_CASES.elementary) }]),
  ...middle.map(([id, question, point]) => [id, { gradeBand: id.startsWith("c3.7.") ? "7" : id.startsWith("c3.8.") ? "8" : "6", familyId: id.includes(".act.") ? "CHR-09" : "CHR-01", example: chronoSourceExample("Evaluating evidence and its limits", question, point, CHRONO_INQUIRY_CASES.middle) }]),
  ...advanced.map(([id, question, point]) => [id, { gradeBand: "9", familyId: id.includes(".act.") || id.endsWith("d4.8") ? "CHR-09" : "CHR-01", example: chronoSourceExample("Bounded arguments and competing explanations", question, point, CHRONO_INQUIRY_CASES.advanced) }]),
]);
