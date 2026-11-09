import { CONTEXT_FOCUSES, generateContextModel, deriveContext, contextAnswer, renderContext, contextModelSchema } from "../../src/teaching/domains/muse-context.js";
import { workshopCases } from "./muse-workshop-cases.js";

workshopCases({ kind: "artwork_context", focuses: CONTEXT_FOCUSES, generate: generateContextModel, schema: contextModelSchema, derive: deriveContext, answer: contextAnswer, render: renderContext, invalidateCreate: d => { d.works[d.selected].attribution = false; } });
