/**
 * Authoring decisions behind the draft supplements that the coverage
 * ledger cannot infer from content alone: where a level was deliberately
 * NOT authored because the subject does not honestly allow it, and where
 * the skill graph itself limits what "unrelated objectives" can mean.
 * The ledger prints these beside the computed gaps; every entry is owned by
 * Curriculum review.
 */
import type { TutorFunctioningLevel } from "@aivo/tutor-sdk";

export interface DraftCoverageNote {
  tutorKey: string;
  /** Omitted = applies to the tutor as a whole. */
  level?: TutorFunctioningLevel;
  code: "not_honest_at_level" | "graph_single_strand" | "graph_single_root" | "target_language";
  note: string;
}

export const DRAFT_COVERAGE_NOTES: readonly DraftCoverageNote[] = [
  {
    tutorKey: "forge",
    level: "PRE_SYMBOLIC",
    code: "not_honest_at_level",
    note: "Planning a fair test (ETS1-3) needs symbolic comparison of two set-ups, so the second engineering objective is not claimed at PRE_SYMBOLIC; only the define-the-problem objective (K.ETS1) is authored there.",
  },
  {
    tutorKey: "forge",
    code: "graph_single_strand",
    note: "Every Forge graph holds one strand (NGSS ETS1 engineering design) and the K–2 graph is a single chain; the two objectives are different design practices in different graphs (define the problem vs. plan a fair test), not different strands.",
  },
  {
    tutorKey: "atlas",
    code: "graph_single_root",
    note: "Every ncge-geography-k2 skill descends from S1.1 (maps and globes), so the reviewed S1.1 loop cannot pair with an unrelated objective; the drafts complete S3.1 and S4.1, which sit on different branches.",
  },
  {
    tutorKey: "lingua",
    code: "graph_single_strand",
    note: "The K–5 world-languages graph is one communication chain (K → 1 → 2 …), so the K pack's two draft-completed objectives are related; the unrelated pair (greetings vs. cultural products) lives in the grade-6 Novice-Low starter.",
  },
  {
    tutorKey: "lingua",
    code: "target_language",
    note: "Both reviewed Lingua packs teach Spanish (the 'nl' in the starter id is ACTFL Novice Low), so all draft target-language content is Spanish.",
  },
  {
    tutorKey: "echo",
    code: "not_honest_at_level",
    note: "Articulation (asha.early.artic.initial) measures speech production and is not extended to NON_VERBAL or PRE_SYMBOLIC; the communication objectives authored there are requesting and turn-taking.",
  },
];
