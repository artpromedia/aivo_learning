import { workshopCases } from "./muse-workshop-cases.js";
import { generateCraftModel, craftModelSchema, deriveCraft, craftAnswer, renderCraft, CRAFT_FOCUSES } from "../../src/teaching/domains/muse-craft.js";

workshopCases({ kind: "weave_loom", focuses: CRAFT_FOCUSES, generate: generateCraftModel, schema: craftModelSchema, derive: deriveCraft, answer: craftAnswer, render: renderCraft, invalidateCreate: d => { d.baseIntact = false; } });
