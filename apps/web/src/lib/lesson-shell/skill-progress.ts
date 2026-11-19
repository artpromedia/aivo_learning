export interface LearnerSkillProgress {
  skillId: string;
  subject: string;
  label: string | null;
  state: "practised" | "emerging" | "reviewed" | "demonstrated";
}
