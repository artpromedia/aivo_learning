/**
 * Subject key → leaf under `tutors.subjects.*` (the tutor registry display
 * names). A subject key is never rendered raw: unknown keys humanize.
 */
const SUBJECT_TUTOR_LEAF: Record<string, string> = {
  math: "math",
  ela: "ela",
  reading: "ela",
  writing: "ela",
  science: "science",
  history: "history",
  social: "history",
  social_studies: "history",
  "social-studies": "history",
  coding: "coding",
  speech: "speech",
  sel: "sel",
  geography: "geography",
  music: "music",
  pe: "pe",
  languages: "languages",
  stem: "stem",
  creative: "creative",
  life_skills: "life_skills",
  "life-skills": "life_skills",
  lifeSkills: "life_skills",
  "executive-function": "life_skills",
};

export function subjectTutorLeaf(subjectKey: string): string | null {
  return SUBJECT_TUTOR_LEAF[subjectKey] ?? null;
}

export function humanizeSubjectKey(subjectKey: string): string {
  const words = subjectKey.replace(/[_-]+/g, " ").trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : subjectKey;
}
