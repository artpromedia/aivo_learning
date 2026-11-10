import { z } from "zod";
import { ECHO_REVIEWED_WORDS } from "./echo-awareness-engine.js";
const text = (max=120) => z.string().min(1).max(max);
const refs = z.array(text(40)).max(12);
const unique = (a: unknown[]) => new Set(a).size === a.length;
export const soundStateSchema = z.object({ situation: text(200), wordIds: refs.min(2), targetSound: text(8), position: z.enum(["start","middle","end"]), goal: z.object({ mode: z.enum(["sound","syllables","word"]), syllables: z.number().int().min(1).max(8), word: text(40) }).strict(), selectedWord: text(40).nullable() }).strict().superRefine((s,c) => {
  if (!unique(s.wordIds) || s.wordIds.some(id => !ECHO_REVIEWED_WORDS[id]) || !s.wordIds.includes(s.goal.word) || s.selectedWord !== null && !s.wordIds.includes(s.selectedWord)) c.addIssue({ code:"custom",message:"Use reviewed word references only" });
});
const pauses = z.array(z.number().int().positive()).max(8);
export const contourStateSchema = z.object({ situation:text(200), fictional:z.literal(true), phraseWords:z.array(text(24)).min(2).max(12), meanings:z.array(z.object({ stressIndex:z.number().int().nonnegative(),text:text(60) }).strict()).min(1).max(12), supports:z.array(z.object({ id:text(40),text:text(60),need:text(120) }).strict()).max(4), plans:z.array(z.object({ id:text(40),stressIndex:z.number().int().nonnegative(),pauses,ending:z.enum(["rise","fall"]),support:text(40).nullable() }).strict()).min(2).max(4), goal:z.object({ mode:z.enum(["stress","pause","support"]),stressIndex:z.number().int().nonnegative(),pauses,need:text(120) }).strict(), selectedPlan:text(40).nullable() }).strict().superRefine((s,c) => {
  const validPauses = (p:number[]) => unique(p) && p.every((n,i) => n<s.phraseWords.length && (i===0 || n>p[i-1]!));
  if (!unique(s.plans.map(p=>p.id)) || !unique(s.supports.map(p=>p.id)) || !unique(s.meanings.map(m=>m.stressIndex)) || s.meanings.some(m=>m.stressIndex>=s.phraseWords.length) || !validPauses(s.goal.pauses) || s.goal.stressIndex>=s.phraseWords.length || s.plans.some(p=>!validPauses(p.pauses) || !s.meanings.some(m=>m.stressIndex===p.stressIndex) || s.goal.mode==="support" && !s.supports.some(a=>a.id===p.support)) || s.selectedPlan!==null && !s.plans.some(p=>p.id===s.selectedPlan)) c.addIssue({code:"custom",message:"Invalid contour references"});
});
export const composerStateSchema = z.object({ situation:text(200),recipient:text(60),purpose:text(60),simulation:z.literal(true),privacy:z.literal("fictional_only"),delivery:z.literal("preview_only"),requiredSlots:refs.min(1),parts:z.array(z.object({id:text(40),text:text(60),slot:text(40),private:z.boolean()}).strict()).min(2).max(8),selectedParts:refs }).strict().superRefine((s,c)=>{
  if (!unique(s.parts.map(p=>p.id)) || !unique(s.requiredSlots) || !unique(s.selectedParts) || s.selectedParts.some(id=>!s.parts.some(p=>p.id===id)) || s.requiredSlots.some(slot=>!s.parts.some(p=>p.slot===slot))) c.addIssue({code:"custom",message:"Invalid composer references"});
  if (/@|\b\d{3}[- .]\d{3}[- .]\d{4}\b|https?:\/\//i.test(JSON.stringify(s))) c.addIssue({code:"custom",message:"Use fictional role labels, never contact details"});
});
