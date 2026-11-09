"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { initialBandConfig, type ClientSceneSpec, type SceneBandActivity } from "@aivo/content-pack/client";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import type { TutorShellIdentity } from "@aivo/lesson-shell/client";
import { WorkbenchFrame } from "../kit/WorkbenchFrame";
import { SimControls } from "../kit/SimControls";
import type { SupportLadder } from "./useSupportLadder";
import { P4Button, p4PartLabel, type P4Activity, type P4Derived, type P4ModelContext, type P4Translate } from "./P4ModelKit";

type P4Kind = P4Activity["kind"];
type DeriveActivity = (activity: P4Activity, config: unknown) => P4Derived | null;

export interface P4ActivityWorkbenchProps {
  scene: ClientSceneSpec;
  activity: P4Activity;
  kind: P4Kind;
  derive: DeriveActivity;
  register: AgeBand;
  prefersReducedMotion?: boolean;
  tutor: TutorShellIdentity;
  awaitingNext: boolean;
  sound: {
    cue: (name: "pick" | "snap" | "tap" | "tick" | "soft" | "chime" | "win") => void;
    count: (n: number) => void;
    note: (freq: number) => void;
  };
  ladder: SupportLadder;
  children: (context: P4ModelContext) => React.ReactNode;
}

function valuesFromConfig(config: unknown): Record<string, unknown> {
  return config && typeof config === "object" ? config as Record<string, unknown> : {};
}

function summaryText(
  activity: P4Activity,
  derived: P4Derived | null,
  config: unknown,
  translate: P4Translate,
  locale: string,
): string {
  if (!derived) return translate("common.invalidState");
  if (activity.kind === "labeldiagram" || activity.kind === "observe") {
    const labels = valuesFromConfig(config).labels;
    const selected = labels && typeof labels === "object" ? labels as Record<string, number> : {};
    return activity.parts.map((part, index) => {
      const selectedIndex = Number(selected[part.id] ?? 0);
      const selectedLabel = Number.isInteger(selectedIndex) && selectedIndex >= 0
        ? activity.labels[selectedIndex]
        : undefined;
      const label = selectedLabel ?? activity.labels[0] ?? p4PartLabel(part);
      return translate("common.partChoice", {
        part: index + 1,
        label: `${p4PartLabel(part)} — ${label}`,
      });
    }).join(" ");
  }
  const number = (value: unknown) => new Intl.NumberFormat(locale).format(Number(value ?? 0));
  if (activity.kind === "linkdiagram") {
    return translate("common.linkCount", { count: derived.count ?? 0 });
  }
  if (activity.kind === "forces") {
    const direction = derived.dir === 0
      ? translate("common.balanced")
      : translate(derived.dir !== undefined && derived.dir < 0 ? "common.leftward" : "common.rightward");
    const values = [
      `${translate("common.fields.net")}: ${number(Math.abs(derived.net ?? 0))} N`,
      `${translate("common.fields.dir")}: ${direction}`,
    ];
    if (activity.ask === "accel") {
      values.push(`${translate("common.fields.accel")}: ${number(derived.accel)} m/s²`);
    }
    return translate("common.summary", { values: values.join("; ") });
  }
  if (activity.kind === "wave") {
    return translate("common.summary", {
      values: `${translate("common.fields.amplitude")}: ${number(derived.amplitude)}; ${translate("common.fields.wavelength")}: ${number(derived.wavelength)}`,
    });
  }
  if (activity.kind === "particles") {
    const state = ["solid", "liquid", "gas"][Math.max(0, Math.min(2, derived.state ?? 0))] ?? "solid";
    return translate("common.summary", {
      values: `${translate("common.fields.state")}: ${translate(`common.states.${state}`)}; ${translate("common.fields.temp")}: ${number(valuesFromConfig(config).temp)} °C`,
    });
  }
  if (activity.kind === "atoms") {
    return translate(derived.balanced ? "common.balanced" : "common.notBalanced");
  }
  if (activity.kind === "circuit") {
    return translate("common.summary", {
      values: `${translate(derived.closed ? "common.circuitClosed" : "common.circuitOpen")}; ${translate("common.bulbStatus", { lit: derived.lit ?? 0 })}`,
    });
  }
  if (activity.kind === "fairtest") {
    const trials = Array.isArray(valuesFromConfig(config).trials)
      ? valuesFromConfig(config).trials as Array<Record<string, number>>
      : [];
    const latest = trials.at(-1);
    if (!latest) return translate("common.noTrials");
    const outcome = activity.outcomes.find(({ when }) =>
      Object.entries(when).every(([key, value]) => Number(latest[key]) === value),
    )?.value;
    return translate("common.summary", {
      values: `${translate("common.trial", { number: trials.length })}; ${activity.outcomeLabel}: ${number(outcome)} ${activity.unit}`,
    });
  }
  if (activity.kind === "design") {
    const tests = Array.isArray(valuesFromConfig(config).tests) ? valuesFromConfig(config).tests as unknown[] : [];
    return tests.length
      ? translate("common.summary", { values: `${translate("common.testLog")}: ${translate("common.trial", { number: tests.length })}` })
      : translate("common.noTests");
  }
  if (activity.kind === "lever") {
    return translate("common.summary", {
      values: `${translate("common.fields.position")}: ${number(valuesFromConfig(config).pos)}; ${translate("common.fields.weight")}: ${number(valuesFromConfig(config).weight)}; ${translate("common.fields.torque")}: ${number(derived.torque)}`,
    });
  }
  if (activity.kind === "orbit") {
    if (activity.mode === "seasons") {
      const season = ["winter", "spring", "summer", "autumn"][derived.season ?? 0] ?? "winter";
      return translate("common.summary", {
        values: `${translate("common.fields.season")}: ${translate(`common.seasons.${season}`)} · ${translate("common.northernHemisphere")}`,
      });
    }
    if (activity.mode === "phases") {
      const phase = ["new", "waxingCrescent", "firstQuarter", "waxingGibbous", "full", "waningGibbous", "lastQuarter", "waningCrescent"][derived.phase ?? 0] ?? "new";
      return translate("common.summary", {
        values: `${translate("common.fields.phase")}: ${translate(`common.phases.${phase}`)}`,
      });
    }
    return translate(derived.eclipse ? "common.alignedEclipse" : "common.noEclipse");
  }
  if (activity.kind === "punnett") {
    const cells = Array.isArray(valuesFromConfig(config).cells) ? valuesFromConfig(config).cells as string[] : [];
    const values = cells.map((cell, index) => `${translate("common.cell", { number: index + 1 })}: ${cell}`).join("; ");
    return translate("common.summary", { values });
  }
  return translate("common.invalidState");
}

export function P4ActivityWorkbench({
  scene,
  activity,
  kind,
  derive,
  register,
  prefersReducedMotion,
  tutor,
  awaitingNext,
  sound,
  ladder,
  children,
}: P4ActivityWorkbenchProps) {
  const translate = useTranslations("learningPatterns.p4") as unknown as P4Translate;
  const kitText = useTranslations("learner.lesson.stage.kit");
  const locale = useLocale();
  const reducedMotion = prefersReducedMotion ?? true;
  const [config, setConfig] = React.useState<unknown>(() => initialBandConfig(activity));
  const [simulationStep, setSimulationStep] = React.useState(0);
  const [resetVersion, setResetVersion] = React.useState(0);
  const [status, setStatus] = React.useState("");
  const hostLandingSeq = ladder.hostLanding?.seq ?? 0;
  const hostLandingMessage = ladder.hostLanding?.message;
  React.useEffect(() => {
    if (hostLandingMessage) setStatus(hostLandingMessage);
  }, [hostLandingSeq, hostLandingMessage]);

  const values = derive(activity, config);
  const summary = summaryText(activity, values, config, translate, locale);
  const locked = ladder.resolved || awaitingNext || ladder.pending;
  const setField = (field: string, value: unknown) => {
    setConfig((current: unknown) => ({ ...valuesFromConfig(current), [field]: value }));
  };
  const reset = () => {
    setConfig(initialBandConfig(activity));
    setSimulationStep(0);
    setResetVersion((version) => version + 1);
    setStatus("");
  };
  const advanceParticles = () => {
    if (activity.kind !== "particles") return;
    setConfig((current: unknown) => {
      const currentConfig = valuesFromConfig(current);
      const temperature = Number(currentConfig.temp ?? activity.start);
      return { ...currentConfig, temp: Math.min(activity.max, temperature + activity.step) };
    });
  };
  const check = () => {
    if (locked) return;
    const wrongMessage = scene.oops ?? translate("common.tryAgain");
    const before = status;
    sound.cue("tap");
    setStatus(translate("common.checking"));
    void ladder.landed({ values: values ?? {}, bandConfig: config }, { wrongMessage }).then((landing) => {
      if (landing === "dropped") {
        setStatus(before);
        return;
      }
      setStatus(
        landing === "right"
          ? (ladder.serverFeedback() ?? translate("common.complete"))
          : landing === "unverified"
            ? ladder.unverifiedMessage
            : wrongMessage,
      );
    });
  };
  const nudge = () => {
    if (locked) return;
    void ladder.stuck();
  };

  const context: P4ModelContext = {
    config: valuesFromConfig(config),
    values,
    setField,
    reset,
    register,
    locked,
    translate,
    reducedMotion,
    resetVersion,
    rtl: locale === "ar",
  };

  return (
    <WorkbenchFrame register={register} title={translate(`kinds.${kind}.title`)}>
      <p>{translate(`kinds.${kind}.prompt`)}</p>
      <p>{translate("common.modelNote")}</p>
      {children(context)}
      <p aria-live="polite" role="status">{summary}</p>
      {kind === "particles" && (
        <SimControls
          register={register}
          totalSteps={8}
          reducedMotion={reducedMotion}
          disabled={locked}
          onStep={(step) => {
            setSimulationStep(step);
            advanceParticles();
          }}
          onPlay={advanceParticles}
          onReset={reset}
        />
      )}
      {status && <p aria-live="polite" role="status">{status}</p>}
      <div style={{ display: "flex", flexWrap: "wrap", gap: `var(--register-${register}-gap)`, marginBlockStart: "var(--space-3)" }}>
        <P4Button register={register} disabled={locked} onClick={nudge}>
          {translate("common.hint")}
        </P4Button>
        <P4Button register={register} disabled={locked} onClick={check}>
          {translate("common.check")}
        </P4Button>
        {kind !== "particles" && (
          <P4Button register={register} disabled={locked} onClick={reset}>
            {kitText("reset")}
          </P4Button>
        )}
      </div>
    </WorkbenchFrame>
  );
}

export type { P4Activity, P4Derived, P4Translate } from "./P4ModelKit";
