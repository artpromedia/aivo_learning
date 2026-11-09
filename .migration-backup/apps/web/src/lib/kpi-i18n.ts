/**
 * Backend KPI labels → catalog keys.
 *
 * family-svc composite endpoints return display labels (e.g. "Avg mastery")
 * that the web must translate. Rendering `t(`kpis.${label}`)` with the raw
 * label produced missing-key paths in the UI ("teacher.home.kpis.Students").
 * This maps every known backend label to its catalog key; unknown labels fall
 * back to the raw label so a new backend KPI degrades readably, never to a
 * key path.
 */
const KPI_LABEL_KEYS: Record<string, string> = {
  // teacher home
  "Students": "students",
  "On IEP": "onIep",
  "Avg mastery": "avgMastery",
  "Active today": "activeToday",
  // teacher reports
  "Reports": "reports",
  "Students covered": "studentsCovered",
  // therapist home
  "Caseload": "caseload",
  "Active goals": "activeGoals",
  "Sessions today": "sessionsToday",
  "Sessions (30d)": "sessions30d",
};

/** Translate a backend KPI label via the given `kpis.*` namespace translator. */
export function kpiLabel(t: (key: string) => string, label: string): string {
  const key = KPI_LABEL_KEYS[label];
  return key ? t(`kpis.${key}`) : label;
}
