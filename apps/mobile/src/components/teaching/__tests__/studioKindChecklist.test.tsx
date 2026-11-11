import { readFileSync } from "fs";
import { resolve } from "path";
import { TEACHING_STUDIOS } from "@aivo/lesson-shell/client";
import { TEACHING_STUDIO_DOMAINS_BY_TUTOR, getTeachingStudioForSegment } from "../domains/registry";

interface Row { tutor: string; model_kind: string }
const checklist = JSON.parse(readFileSync(resolve(__dirname, "../../../../../../docs/teaching-studios/studio-kind-checklist.json"), "utf8")) as { rows: Row[] };
const domainsOf = (tutor: string) => Object.entries(TEACHING_STUDIOS).filter(([, studio]) => studio.tutor === tutor).map(([domain]) => domain);

describe("studio kind checklist (native)", () => {
  it.each(checklist.rows.map(r => [r.tutor, r.model_kind] as const))("%s %s renders with its own tutor's native studio for every domain it owns", (tutor, kind) => {
    const studio = TEACHING_STUDIO_DOMAINS_BY_TUTOR[tutor as keyof typeof TEACHING_STUDIO_DOMAINS_BY_TUTOR];
    expect(studio).toBeTruthy();
    expect(studio.kinds).toContain(kind);
    const domains = domainsOf(tutor);
    expect(domains.length).toBeGreaterThan(0);
    for (const domain of domains) expect(getTeachingStudioForSegment({ domain, model: { kind } })).toBe(studio.Studio);
  });
});
