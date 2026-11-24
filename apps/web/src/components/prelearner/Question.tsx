import * as React from "react";
import {
  EDUCATION_SUBJECTS,
  KNOWLEDGE_STATES,
  SUPPORT_OPTIONS,
  WHEN_OPTIONS,
  academicYearOptions,
  type ConstructAnswer,
  type ConstructQuestion,
} from "@aivo/prelearner/constructs";
import { settingsFor, type Task } from "@aivo/prelearner";
import {
  SchoolAffiliationForm,
  type CollectedSchoolBinding,
} from "@/components/parent/curriculum/SchoolAffiliationForm";
import { parseSubjectMap } from "@/components/assessment/EducationContextSection";
export function EvidenceLine({ cell }: { cell?: ConstructAnswer }) {
  const parts = [
    ...(cell?.settings ?? []),
    WHEN_OPTIONS.find((x) => x.id === cell?.when)?.label,
    SUPPORT_OPTIONS.find((x) => x.id === cell?.support)?.label,
    cell?.example,
  ].filter(Boolean);
  return parts.length ? <small>{parts.join(" · ")}</small> : null;
}
function Select({
  label,
  value,
  items,
  change,
  empty = "Choose an option",
}: {
  label: string;
  value: string;
  items: { id: string; label: string }[];
  change: (v: string) => void;
  empty?: string;
}) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => change(e.target.value)}>
        <option value="">{empty}</option>
        {items.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
function SchoolPicker({
  task,
  mode,
  value,
  change,
}: {
  task: Task;
  mode?: string;
  value: ConstructAnswer;
  change: (cell: ConstructAnswer) => void;
}) {
  const [initial] = React.useState(() => {
    if (typeof value.v !== "string") return null;
    try {
      const v = JSON.parse(value.v);
      return v && typeof v === "object" && !Array.isArray(v) ? v : null;
    } catch {
      return null;
    }
  });
  const update = (binding: CollectedSchoolBinding | null) => {
    const text = binding ? JSON.stringify(binding) : null;
    if (text !== value.v && (binding || value.v))
      change({ ...value, v: text, k: null });
  };
  return (
    <SchoolAffiliationForm
      variant="collect"
      fixedMode={mode}
      learnerId={task.learnerId}
      learnerName={task.learnerName}
      initial={initial}
      onCollect={update}
    />
  );
}
export function Question({
  q,
  cell,
  task,
  mode,
  idx,
  total,
  section,
  edit,
}: {
  q: ConstructQuestion;
  cell: ConstructAnswer;
  task: Task;
  mode?: string;
  idx: number;
  total: number;
  section: string;
  edit: (v: ConstructAnswer) => void;
}) {
  const group = React.useId();
  const setValue = (v: ConstructAnswer["v"]) => edit({ ...cell, v, k: null });
  const toggle = (old: string[], v: string) =>
    old.includes(v) ? old.filter((x) => x !== v) : [...old, v];
  let content: React.ReactNode;
  if (q.id === "EDU-YEAR") {
    content = (
      <Select
        label="Academic year"
        value={typeof cell.v === "string" ? cell.v : ""}
        items={academicYearOptions().map((y) => ({ id: y, label: y }))}
        change={setValue}
      />
    );
  } else if (q.id === "EDU-SCHOOL") {
    content = (
      <SchoolPicker task={task} mode={mode} value={cell} change={edit} />
    );
  } else if (q.id === "EDU-SUBJECTS") {
    const mapped = parseSubjectMap(cell.v);
    content = EDUCATION_SUBJECTS.map((sub) => (
      <div className="pf-subject" key={sub}>
        <Select
          label={sub.replaceAll("_", " ")}
          value={mapped.find((v) => v.subject === sub)?.source || ""}
          items={[
            { id: "school", label: "School" },
            { id: "home", label: "Home" },
          ]}
          empty="Not specified"
          change={(source) => {
            const entries = mapped.filter((v) => v.subject !== sub);
            if (source === "school" || source === "home")
              entries.push({ subject: sub, source });
            setValue(entries.length ? JSON.stringify(entries) : null);
          }}
        />
      </div>
    ));
  } else if (q.type === "text") {
    content = (
      <label>
        Your response
        <textarea
          rows={3}
          maxLength={1200}
          value={typeof cell.v === "string" ? cell.v : ""}
          onChange={(e) => setValue(e.target.value)}
        />
      </label>
    );
  } else {
    content = (q.opts || []).map((v) => (
      <label key={v} className="pf-opt">
        <input
          name={group + "-value"}
          type={q.type === "multi" ? "checkbox" : "radio"}
          checked={
            !cell.k &&
            (Array.isArray(cell.v) ? cell.v.includes(v) : cell.v === v)
          }
          onChange={() =>
            setValue(
              q.type === "multi"
                ? toggle(Array.isArray(cell.v) ? cell.v : [], v)
                : v,
            )
          }
        />
        <span>{q.optLabels?.[v] || v}</span>
      </label>
    ));
  }
  const context = Boolean(
    cell.settings?.length || cell.when || cell.support || cell.example,
  );
  const headingRef = React.useRef<HTMLHeadingElement>(null);
  React.useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, [q.id]);
  return (
    <div className="pf-q">
      <div className="eyebrow">
        {section} · {idx + 1} / {total}
      </div>
      <h2 ref={headingRef} tabIndex={-1}>
        {q.stem}
      </h2>
      <fieldset>
        <legend>
          {q.optional ? "Optional" : "Required"}
          {q.type === "multi" ? " · Select all that apply" : ""}
        </legend>
        <div className="pf-options">{content}</div>
      </fieldset>
      <details
        className="pf-knowledge"
        key={q.id + "-k"}
        open={cell.k ? true : undefined}
      >
        <summary>Can’t answer from your experience?</summary>
        <div className="pf-options">
          {KNOWLEDGE_STATES.map((o) => (
            <label key={o.id} className="pf-opt">
              <input
                type="radio"
                name={group + "-knowledge"}
                checked={cell.k === o.id}
                onChange={() => edit({ ...cell, k: o.id, v: null })}
              />
              <span>{o.label}</span>
            </label>
          ))}
        </div>
      </details>
      <details
        className="pf-context"
        key={q.id + "-evidence"}
        open={context ? true : undefined}
      >
        <summary>Observation details (optional)</summary>
        <fieldset>
          <legend>Where did you observe this?</legend>
          <div className="pf-options">
            {settingsFor(task.role).map((x) => (
              <label key={x} className="pf-opt">
                <input
                  type="checkbox"
                  checked={cell.settings?.includes(x) ?? false}
                  onChange={() =>
                    edit({ ...cell, settings: toggle(cell.settings || [], x) })
                  }
                />
                <span>{x}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <Select
          label="When"
          value={cell.when || ""}
          items={WHEN_OPTIONS}
          change={(v) => edit({ ...cell, when: v })}
        />
        <Select
          label="Help given"
          value={cell.support || ""}
          items={SUPPORT_OPTIONS}
          change={(v) => edit({ ...cell, support: v })}
        />
        <label>
          What did you notice?
          <textarea
            rows={2}
            maxLength={800}
            value={cell.example || ""}
            onChange={(e) => edit({ ...cell, example: e.target.value })}
          />
        </label>
      </details>
    </div>
  );
}
