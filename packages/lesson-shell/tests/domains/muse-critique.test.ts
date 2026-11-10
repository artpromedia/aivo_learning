import { CRITIQUE_FOCUSES, generateCritiqueModel, deriveCritique, critiqueAnswer, renderCritique, critiqueModelSchema } from "../../src/teaching/domains/muse-critique.js";
import { workshopCases } from "./muse-workshop-cases.js";

workshopCases({ kind: "critique_board", focuses: CRITIQUE_FOCUSES, generate: generateCritiqueModel, schema: critiqueModelSchema, derive: deriveCritique, answer: critiqueAnswer, render: renderCritique, invalidateCreate: d => { d.compared = false; } });
