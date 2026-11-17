// Probe @aivo/grade-placement at the age bounds. Run: npx tsx <this file> from packages/grade-placement
const gp = await import("/home/user/AIVO-LEARNING-ENTERPRISE-READY/packages/grade-placement/src/index.ts");
const today = new Date();
const y = today.getUTCFullYear(), m = String(today.getUTCMonth() + 1).padStart(2, "0"), d = String(today.getUTCDate()).padStart(2, "0");
const iso = (dt: Date) => dt.toISOString().slice(0, 10);
const plusDays = (s: string, n: number) => { const t = new Date(s + "T00:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return iso(t); };
const cases: Record<string, string> = {
  "today": `${y}-${m}-${d}`,
  "tomorrow": plusDays(`${y}-${m}-${d}`, 1),
  "age 2 exactly today": `${y - 2}-${m}-${d}`,
  "age 2 tomorrow (1y364d)": plusDays(`${y - 2}-${m}-${d}`, 1),
  "age 3": `${y - 3}-${m}-${d}`,
  "age 4": `${y - 4}-06-15`,
  "age 5": `${y - 5}-06-15`,
  "age 13 today": `${y - 13}-${m}-${d}`,
  "age 12 (13 tomorrow)": plusDays(`${y - 13}-${m}-${d}`, 1),
  "age 18": `${y - 18}-06-15`,
  "age 19": `${y - 19}-06-15`,
  "age 21": `${y - 21}-06-15`,
  "age 22 (23 tomorrow)": plusDays(`${y - 23}-${m}-${d}`, 1),
  "age 23 today": `${y - 23}-${m}-${d}`,
  "feb 29 non-leap": "2019-02-29",
  "feb 29 leap": "2020-02-29",
  "2-digit year": "19-06-15",
  "slashes": "06/15/2019",
  "padded spaces": " 2019-06-15 ",
  "datetime": "2019-06-15T00:00:00Z",
};
for (const [label, dob] of Object.entries(cases)) {
  for (const location of [{ zip: "90210" }, null]) {
    const r = gp.resolveGradeForCreate({ dateOfBirth: dob, grade: undefined, location });
    const s = gp.suggestGrade ? (() => { try { return gp.suggestGrade({ dateOfBirth: dob, location }); } catch (e) { return "THROW " + (e as Error).message; } })() : null;
    console.log(JSON.stringify({ label, dob, loc: location ? "CA" : "none", create: r.ok ? { g: r.value.gradeLevel, src: r.value.gradeSource, confirm: r.value.needsGradeConfirmation } : r.error, u13: (() => { try { return gp.isUnder13(dob); } catch (e) { return "THROW"; } })(), suggest: s && typeof s === "object" ? { ok: (s as any).ok, g: (s as any).value?.suggestedGrade ?? (s as any).suggestedGrade, c: (s as any).value?.confidence ?? (s as any).confidence, r: (s as any).value?.reason ?? (s as any).reason, err: (s as any).error } : s }));
  }
}
