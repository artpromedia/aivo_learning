"use client";
import * as React from "react";
import { useTranslations } from "next-intl";
import { createP3Scene, GALLERY_CARD_PATTERN_IDS, P3_MODES, P3_SKILLS, type P3Mode } from "@aivo/content-pack/gallery";
import { evaluateSceneAnswer } from "@aivo/content-pack/client";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import { MathWorkbench } from "@/components/learner/stage/band/MathWorkbench";
import { P3Messages } from "@/components/learner/stage/band/P3Messages";

export function P3Gallery(props: {
  register: AgeBand;
  level: string;
  pattern: string;
  locale: string;
  reducedMotion: boolean;
  lowStimulation: boolean;
}) {
  return (
    <P3Messages>
      <P3GalleryInner {...props} />
    </P3Messages>
  );
}
function P3GalleryInner(props: Parameters<typeof P3Gallery>[0]) {
  const t = useTranslations("learningPatterns.p3");
  const [band, setBand] = React.useState<"6-8" | "9-12">("9-12");
  return (
    <section
      aria-label="Nova"
      style={{ display: "grid", gap: "var(--space-4)" }}
    >
      <label>
        {t("contentBand")}
        <select
          value={band}
          onChange={(event) => setBand(event.target.value as "6-8" | "9-12")}
          style={{ minHeight: `var(--register-${props.register}-target)` }}
        >
          <option value="6-8">6–8</option>
          <option value="9-12">9–12</option>
        </select>
      </label>
      {P3_MODES.filter(
        (mode) =>
          props.pattern === "all" ||
          props.pattern === "p3" ||
          props.pattern === `p3-${mode}`,
      ).map((mode) => (
        <MathCard
          key={mode + props.register + props.locale + props.level + band}
          {...props}
          band={band}
          mode={mode}
        />
      ))}
      <p>{t("unverified")}</p>
    </section>
  );
}
function MathCard({
  mode,
  register,
  level,
  reducedMotion,
  lowStimulation,
  band,
}: {
  mode: P3Mode;
  register: AgeBand;
  level: string;
  reducedMotion: boolean;
  lowStimulation: boolean;
  band: "6-8" | "9-12";
}) {
  const t = useTranslations("learningPatterns.p3");
  const scene = createP3Scene(mode, band, (key) => t(key));
  const [status, setStatus] = React.useState(t("unverified"));
  const [hints, setHints] = React.useState(0);
  const activity = scene.bandActivity;
  if (activity?.kind !== "mathlab") return null;
  const patternIds = GALLERY_CARD_PATTERN_IDS[`p3-${mode}`] ?? [];
  return (
    <article
      data-pattern={`p3-${mode}`}
      data-content-band={band}
      data-reduced-motion={reducedMotion}
      data-low-stimulation={lowStimulation}
      style={{ minWidth: 0 }}
    >
      <p>{P3_SKILLS[mode] ?? "—"}</p>
      {patternIds.length > 0 && (
        <div
          role="group"
          aria-label="Served patterns"
          style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)" }}
        >
          {patternIds.map((id) => (
            <span key={id}>{id}</span>
          ))}
        </div>
      )}
      <MathWorkbench
        activity={activity}
        register={register}
        level={level}
        prompt={scene.prompt}
        status={status}
        previewPhases
        onHint={() => {
          setHints(hints + 1);
          setStatus(
            hints === 0
              ? (scene.nudge ?? scene.prompt)
              : (scene.another ?? scene.prompt),
          );
        }}
        onSubmit={(response) =>
          setStatus(
            evaluateSceneAnswer(scene, response) === "correct"
              ? t("verified")
              : t("retry"),
          )
        }
      />
    </article>
  );
}
