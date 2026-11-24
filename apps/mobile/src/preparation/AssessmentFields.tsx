import * as React from "react";
import { View } from "react-native";
import {
  EDUCATION_SUBJECTS,
  KNOWLEDGE_STATES,
  SUPPORT_OPTIONS,
  WHEN_OPTIONS,
  academicYearOptions,
  settingsFor,
  type ConstructAnswer,
  type ConstructQuestion,
  type Task,
} from "@aivo/prelearner";
import {
  SchoolStep,
  type CollectedSchoolBinding,
} from "@mobile/components/onboarding/SchoolStep";
import {
  parseSchoolBinding,
  parseSubjectMap,
} from "@mobile/components/assessment/EducationContextStep";
import { useTranslations } from "@mobile/i18n";
import { Body, Field, Fold, H2, Option, s } from "./Parts";

function SchoolBinding({
  task,
  value,
  mode,
  change,
}: {
  task: Task;
  value: string;
  mode: string;
  change: (binding: string) => void;
}) {
  // The existing school picker hydrates its selection on mount. Passing its own
  // output back as new initial state would erase drafts while resolving a match.
  const [initial] = React.useState(() => parseSchoolBinding(value));
  const latest = React.useRef(change);
  latest.current = change;
  const serialized = React.useRef(value);
  serialized.current = value;
  const collect = React.useCallback(
    (binding: CollectedSchoolBinding | null) => {
      const next = binding ? JSON.stringify(binding) : "";
      if (next !== serialized.current) latest.current(next);
    },
    [],
  );
  return (
    <SchoolStep
      variant="collect"
      fixedMode={mode === "hybrid" ? "hybrid" : "in_school"}
      learnerId={task.learnerId}
      who={task.learnerName}
      initialBinding={initial}
      onCollect={collect}
    />
  );
}
function toggle(a: string[], v: string) {
  return a.includes(v) ? a.filter((x) => x !== v) : [...a, v];
}
type Props = {
  q: ConstructQuestion;
  task: Task;
  mode: string;
  cell: ConstructAnswer;
  update: (a: ConstructAnswer) => void;
};
export function AssessmentFields({ q, task, mode, cell, update }: Props) {
  const t = useTranslations("mobilePreparation.fields");
  const scalar = typeof cell.v === "string" ? cell.v : "";
  const choose = (v: string | string[]) => update({ ...cell, v, k: null });
  const selected = Array.isArray(cell.v) ? cell.v : [];
  let input: React.ReactNode;
  if (q.id === "EDU-SCHOOL") {
    input = (
      <SchoolBinding task={task} value={scalar} mode={mode} change={choose} />
    );
  } else if (q.id === "EDU-SUBJECTS") {
    const map = parseSubjectMap(scalar);
    input = EDUCATION_SUBJECTS.map((subject) => (
      <View key={subject} style={s.divider}>
        <Body>{subject.replace(/_/g, " ")}</Body>
        {(["school", "home", ""] as const).map((source) => (
          <Option
            key={source}
            label={
              source === "school"
                ? "School"
                : source === "home"
                  ? "Home"
                  : "Not specified"
            }
            radio
            checked={
              (map.find((x) => x.subject === subject)?.source ?? "") === source
            }
            act={() => {
              const rest = map.filter((x) => x.subject !== subject);
              if (source) rest.push({ subject, source });
              choose(rest.length ? JSON.stringify(rest) : "");
            }}
          />
        ))}
      </View>
    ));
  } else if (q.id === "EDU-YEAR") {
    input = academicYearOptions().map((year) => (
      <Option
        key={year}
        radio
        label={year}
        checked={scalar === year}
        act={() => choose(year)}
      />
    ));
  } else if (q.type === "text") {
    input = (
      <Field
        label={t("yourResponse")}
        value={scalar}
        onChange={choose}
        multiline
        maxLength={1200}
      />
    );
  } else {
    input = q.opts?.map((v) => (
      <Option
        key={v}
        label={q.optLabels?.[v] ?? v}
        checked={q.type === "multi" ? selected.includes(v) : scalar === v}
        radio={q.type !== "multi"}
        act={() => choose(q.type === "multi" ? toggle(selected, v) : v)}
      />
    ));
  }
  return (
    <>
      <H2>{q.stem}</H2>
      <Body small>
        {q.optional ? "Optional" : "Required"}
        {q.type === "multi" ? " · Select all that apply" : ""}
      </Body>
      {input}
      <Fold label={t("cantAnswer")} initial={!!cell.k}>
        {KNOWLEDGE_STATES.map((o) => (
          <Option
            key={o.id}
            label={o.label}
            checked={o.id === cell.k}
            radio
            act={() => update({ ...cell, v: null, k: o.id })}
          />
        ))}
      </Fold>
      <Fold
        label={t("observationDetails")}
        initial={
          !!(cell.when || cell.example || cell.settings?.length || cell.support)
        }
      >
        <Body>Where did you observe this?</Body>
        {settingsFor(task.role).map((v) => (
          <Option
            key={v}
            label={v}
            checked={!!cell.settings?.includes(v)}
            act={() =>
              update({ ...cell, settings: toggle(cell.settings ?? [], v) })
            }
          />
        ))}
        <Body>When</Body>
        {WHEN_OPTIONS.map((o) => (
          <Option
            key={o.id}
            label={o.label}
            radio
            checked={cell.when === o.id}
            act={() =>
              update({ ...cell, when: cell.when === o.id ? undefined : o.id })
            }
          />
        ))}
        <Body>Help given</Body>
        {SUPPORT_OPTIONS.map((o) => (
          <Option
            key={o.id}
            label={o.label}
            radio
            checked={cell.support === o.id}
            act={() =>
              update({
                ...cell,
                support: cell.support === o.id ? undefined : o.id,
              })
            }
          />
        ))}
        <Field
          label={t("whatNoticed")}
          multiline
          value={cell.example ?? ""}
          maxLength={800}
          onChange={(example) => update({ ...cell, example })}
        />
      </Fold>
    </>
  );
}
