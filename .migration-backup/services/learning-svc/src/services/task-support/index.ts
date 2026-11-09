/**
 * task-support@v1 reviewed-pending content set (server-held: answer keys
 * live here and in `domain_items.answer_key`, never in a client bundle).
 */
import type { TaskSupportItemDraft } from "@aivo/lesson-shell";
import { LANGUAGE_ITEMS } from "./content-language.js";
import { WORD_PROBLEM_ITEMS } from "./content-word-problems.js";

export const TASK_SUPPORT_ITEMS: readonly TaskSupportItemDraft[] = [...WORD_PROBLEM_ITEMS, ...LANGUAGE_ITEMS];

export { LANGUAGE_ITEMS, WORD_PROBLEM_ITEMS };
