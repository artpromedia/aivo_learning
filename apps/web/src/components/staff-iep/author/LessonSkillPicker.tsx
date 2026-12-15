"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import {
  STAFF_HINT,
  STAFF_INPUT,
  STAFF_LABEL,
  STAFF_QUIET_BUTTON,
  STAFF_SECONDARY_BUTTON,
} from "@/components/staff-iep/ui/StaffPage";
import {
  listPlanServingSkills,
  resolvePlanServingSkillRefs,
  type ResolvedLessonSkillRefWire,
  type ServingLessonSkillWire,
  type ServingLessonSkillsPageWire,
} from "@/lib/api/iepCanonical";
import type { GoalSkillRefWire } from "../decide/canonicalWire";

function refKey(ref: GoalSkillRefWire) {
  return JSON.stringify([ref.skillGraphId, ref.skillId]);
}

const schoolOrder = ["PRE_K", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "ADULT"];

function gradeName(band: string, t: ReturnType<typeof useTranslations<"staffIep.author.edit.goals.picker">>) {
  return /^\d+$/.test(band) ? t("grade", { band }) : t(`gradeBands.${band}`);
}

function SkillLabel({ skill, descriptionId }: { descriptionId?: string; skill: ServingLessonSkillWire | ResolvedLessonSkillRefWire }) {
  const t = useTranslations("staffIep.author.edit.goals.picker");
  return (
    <div className="min-w-0 break-words">
      <bdi className={STAFF_LABEL}>{skill.title}</bdi>
      <p className={STAFF_HINT} id={descriptionId}>
        {skill.gradeBand && <>{gradeName(skill.gradeBand, t)} · </>}
        {skill.standardCodes.length ? <bdi>{skill.standardCodes.join(", ")}</bdi> : t("noStandards")}
      </p>
    </div>
  );
}

function SkillSearch({ planId, selected, onChoose, replacing }: {
  planId: string;
  selected: Set<string>;
  onChoose: (skill: ServingLessonSkillWire) => void;
  replacing?: string;
}) {
  const t = useTranslations("staffIep.author.edit.goals.picker");
  const search = React.useRef<HTMLInputElement>(null);
  const id = React.useId();
  const [query, setQuery] = React.useState({ subject: "", gradeBand: "", q: "", offset: 0 });
  const [page, setPage] = React.useState<ServingLessonSkillsPageWire>();
  const [status, setStatus] = React.useState<"loading" | "ready" | "failed">("loading");

  React.useEffect(() => {
    search.current?.focus();
  }, [replacing]);

  function change(patch: Partial<typeof query>) {
    if (patch.offset !== undefined) search.current?.focus();
    setStatus("loading");
    setQuery((prev) => ({ ...prev, offset: 0, ...patch }));
  }

  React.useEffect(() => {
    let current = true;
    async function load() {
      try {
        const result = await listPlanServingSkills(planId, {
          subject: query.subject || undefined,
          gradeBand: query.gradeBand || undefined,
          q: query.q.trim() || undefined,
          limit: 10,
          offset: query.offset,
        });
        if (!current) return;
        if (result.status === "success" && result.data) {
          setPage(result.data);
          setStatus("ready");
          return;
        }
      } catch {
        // A transport failure is recoverable in place, just like an error result.
      }
      if (current) setStatus("failed");
    }
    const timer = query.q ? setTimeout(load, 200) : undefined;
    if (!query.q) void load();
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [planId, query]);

  const results = status === "ready" ? page : undefined;
  return (
    <div className="mt-2 space-y-2">
      {replacing !== undefined && <p className={STAFF_LABEL}>{t("replacing", { title: replacing })}</p>}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <label className={STAFF_LABEL}>
          {t("subject")}
          <select className={STAFF_INPUT} value={query.subject} onChange={(e) => change({ subject: e.target.value })}>
            <option value="">{t("allSubjects")}</option>
            {page?.subjects.map((subject) => (
              <option key={subject} value={subject}>{t(`subjects.${subject}`)}</option>
            ))}
          </select>
        </label>
        <label className={STAFF_LABEL}>
          {t("band")}
          <select className={STAFF_INPUT} value={query.gradeBand} onChange={(e) => change({ gradeBand: e.target.value })}>
            <option value="">{t("allBands")}</option>
            {page?.gradeBands.slice().sort((a, b) => schoolOrder.indexOf(a) - schoolOrder.indexOf(b)).map((band) => (
              <option key={band} value={band}>{gradeName(band, t)}</option>
            ))}
          </select>
        </label>
      </div>
      <label className={`block ${STAFF_LABEL}`}>
        {t("search")}
        <input
          ref={search}
          type="search"
          aria-describedby={`${id}-status`}
          className={STAFF_INPUT}
          value={query.q}
          onChange={(e) => change({ q: e.target.value })}
        />
      </label>
      <p id={`${id}-status`} role="status" aria-atomic="true" className={STAFF_HINT}>
        {status === "loading" && t("loading")}
        {status === "failed" && t("unavailable")}
        {results && (results.skills.length ? t("count", {
          first: results.offset + 1,
          last: results.offset + results.skills.length,
          total: results.total,
        }) : t("none"))}
      </p>
      {status === "failed" && (
        <button type="button" className={STAFF_SECONDARY_BUTTON} onClick={() => change({ offset: query.offset })}>
          {t("retry")}
        </button>
      )}
      {results && results.skills.length > 0 && (
        <ul aria-label={t("results")} className="divide-y divide-subtle">
          {results.skills.map((skill, index) => {
            const descriptionId = `${id}-result-${index}`;
            const key = refKey(skill);
            const chosen = selected.has(key);
            return (
              <li key={key} className="flex items-center justify-between gap-2 py-2">
                <SkillLabel skill={skill} descriptionId={descriptionId} />
                <button
                  type="button"
                  disabled={chosen}
                  aria-describedby={descriptionId}
                  className={STAFF_SECONDARY_BUTTON}
                  aria-label={chosen ? t("selectedTitle", { title: skill.title }) : t("addTitle", { title: skill.title })}
                  onClick={() => {
                    onChoose(skill);
                    search.current?.focus();
                  }}
                >
                  {chosen ? t("selected") : t("add")}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {results && (results.offset > 0 || results.total > results.limit) && (
        <div className="flex flex-wrap justify-between gap-2">
          <button
            type="button"
            disabled={results.offset === 0}
            className={STAFF_SECONDARY_BUTTON}
            onClick={() => change({ offset: Math.max(0, results.offset - results.limit) })}
          >
            {t("previous")}
          </button>
          <button
            type="button"
            disabled={results.offset + results.limit >= results.total}
            className={STAFF_SECONDARY_BUTTON}
            onClick={() => change({ offset: results.offset + results.limit })}
          >
            {t("next")}
          </button>
        </div>
      )}
    </div>
  );
}

export function LessonSkillPicker({ planId, value, onChange, readOnly, rejected }: {
  planId: string;
  value: GoalSkillRefWire[];
  onChange: (refs: GoalSkillRefWire[]) => void;
  readOnly: boolean;
  rejected?: GoalSkillRefWire[];
}) {
  const g = useTranslations("staffIep.author.edit.goals");
  const t = useTranslations("staffIep.author.edit.goals.picker");
  const [open, setOpen] = React.useState(false);
  const [replacing, setReplacing] = React.useState<number>();
  const [announcement, setAnnouncement] = React.useState("");
  const [known, setKnown] = React.useState(new Map<string, ResolvedLessonSkillRefWire>());
  const [retry, setRetry] = React.useState(0);
  const [failed, setFailed] = React.useState(false);
  const missing = React.useMemo(() => value.filter((ref) => !known.has(refKey(ref))), [value, known]);

  // Resolve labels separately. These reads never rewrite or normalize the stored pairs.
  React.useEffect(() => {
    if (!missing.length) return;
    let current = true;
    setFailed(false);
    async function resolve() {
      const labels = new Map<string, ResolvedLessonSkillRefWire>();
      try {
        for (let start = 0; start < missing.length; start += 200) {
          const refs = missing.slice(start, start + 200);
          const result = await resolvePlanServingSkillRefs(planId, refs);
          if (!current) return;
          if (result.status !== "success" || !result.data) return setFailed(true);
          for (const row of result.data.resolved) labels.set(refKey(row), row);
          if (refs.some((ref) => !labels.has(refKey(ref)))) return setFailed(true);
        }
        setKnown((previous) => new Map([...previous, ...labels]));
      } catch {
        if (current) setFailed(true);
      }
    }
    void resolve();
    return () => { current = false; };
  }, [missing, planId, retry]);

  const selected = new Set(value.map(refKey));
  const invalid = new Set(rejected?.map(refKey));
  const label = (ref: GoalSkillRefWire) =>
    known.get(refKey(ref))?.title ?? `${ref.skillGraphId} / ${ref.skillId}`;

  function choose(skill: ServingLessonSkillWire) {
    const ref = { skillGraphId: skill.skillGraphId, skillId: skill.skillId };
    setKnown((previous) => new Map(previous).set(refKey(ref), { ...skill, valid: true }));
    onChange(replacing === undefined ? [...value, ref] : value.map((old, i) => i === replacing ? ref : old));
    setAnnouncement(replacing === undefined ? t("added", { title: skill.title }) : t("replaced", { title: skill.title }));
    setReplacing(undefined);
  }

  return (
    <fieldset className="mt-2.5 min-w-0 rounded-md border border-default bg-surface/60 p-2.5">
      <legend className={STAFF_LABEL}>{g("skillsLabel")}</legend>
      {!value.length && <p className={STAFF_HINT}>{g("noSkills")}</p>}
      {missing.length > 0 && (
        <div role="status" className={STAFF_HINT}>
          {failed ? t("unverified") : t("checking")}
          {failed && (
            <button type="button" className={STAFF_QUIET_BUTTON} onClick={() => setRetry((n) => n + 1)}>
              {t("retry")}
            </button>
          )}
        </div>
      )}
      <ul className="divide-y divide-subtle">
        {value.map((ref, index) => {
          const key = refKey(ref);
          const skill = known.get(key);
          if (!skill && !failed && !invalid.has(key)) return null;
          return (
            <li key={`${key}:${index}`} className="py-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {skill?.valid ? <SkillLabel skill={skill} /> : (
                  <div className="min-w-0 break-words">
                    {skill?.valid === false && <p className={STAFF_LABEL}>{t("legacy")}</p>}
                    <bdi className="whitespace-pre-wrap text-sm text-ink">{label(ref)}</bdi>
                    {skill?.valid === false && <p className={STAFF_HINT}>{t("legacyHint")}</p>}
                  </div>
                )}
                {!readOnly && (
                  <div className="flex flex-wrap gap-1">
                    <button
                      type="button"
                      className={STAFF_QUIET_BUTTON}
                      aria-label={t("replaceTitle", { title: label(ref) })}
                      onClick={() => { setReplacing(index); setOpen(true); }}
                    >
                      {t("replace")}
                    </button>
                    <button
                      type="button"
                      className={STAFF_QUIET_BUTTON}
                      aria-label={t("removeTitle", { title: label(ref) })}
                      onClick={() => {
                        setReplacing(undefined);
                        setAnnouncement("");
                        onChange(value.filter((_, i) => i !== index));
                      }}
                    >
                      {g("removeLink")}
                    </button>
                  </div>
                )}
              </div>
              {invalid.has(key) && <p role="alert" className="text-sm text-journey-status-failure-fg">{t("refused")}</p>}
            </li>
          );
        })}
      </ul>
      {rejected && !value.some((ref) => invalid.has(refKey(ref))) && (
        <p role="alert" className="text-sm text-journey-status-failure-fg">{t("saveError")}</p>
      )}
      {!readOnly && (
        <>
          <button
            type="button"
            aria-expanded={open}
            className={STAFF_SECONDARY_BUTTON}
            onClick={() => { setReplacing(undefined); setOpen(!open); setAnnouncement(""); }}
          >
            {open ? (replacing === undefined ? t("close") : g("cancel")) : g("addSkill")}
          </button>
          <span role="status" className="sr-only">{announcement}</span>
          {open && (
            <SkillSearch
              planId={planId}
              selected={selected}
              onChoose={choose}
              replacing={replacing !== undefined && value[replacing] ? label(value[replacing]) : undefined}
            />
          )}
        </>
      )}
    </fieldset>
  );
}
