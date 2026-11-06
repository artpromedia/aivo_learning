"use client";

import * as React from "react";
import { resolveRegister } from "@aivo/learner-ui/presentation";
import { useTranslations } from "next-intl";
import type { SceneResponse } from "@aivo/content-pack/client";
import type { BandActivityProps } from "../index";
import { BandSupportRail } from "../BandSupportRail";
import { useSupportLadder } from "../useSupportLadder";
import { AtomBuilder } from "./AtomBuilder";
import { BondingBuilder } from "./BondingBuilder";
import { ConversionChain } from "./ConversionChain";
import { DataClaim } from "./DataClaim";
import { EquationBalancer } from "./EquationBalancer";
import { FreeBodyDiagram } from "./FreeBodyDiagram";
import { GeneticsActivity } from "./GeneticsActivity";
import { PeriodicTable } from "./PeriodicTable";
import { ScilabActivity } from "./ScilabActivity";
import type { ScienceLevel, SciencePatternProps } from "./types";
import { P3Messages } from "../P3Messages";

export interface ScienceActivityProps extends BandActivityProps {
  presentationLevel?: ScienceLevel;
  hideModelSelector?: boolean;
}

export function ScienceActivity(props: ScienceActivityProps) {
  return (
    <P3Messages>
      <ScienceActivityInner {...props} />
    </P3Messages>
  );
}

function ScienceActivityInner(props: ScienceActivityProps) {
  const t = useTranslations("learningPatterns.science");
  const {
    scene,
    learnerAgeBand,
    prefersReducedMotion,
    tutor,
    awaitingNext,
    sound,
    onSubmit,
    onLearnerEvent,
    onStuck,
    online,
    hostVerdict,
    hostUnavailable,
    hostPending,
  } = props;
  const activity = scene.scienceActivity;
  const presentationLevel = props.presentationLevel ?? "STANDARD";
  const [activeControl, setActiveControl] = React.useState(0);
  const controlsRef = React.useRef<HTMLDivElement>(null);
  const scanControl = React.useRef(-1);
  const ladder = useSupportLadder({
    scene,
    onSubmit,
    onLearnerEvent,
    onStuck,
    sound,
    online,
    hostVerdict,
    hostUnavailable,
    hostPending,
  });
  const register = resolveRegister({
    learnerAge: learnerAgeBand ?? null,
    contentBand: scene.band,
  }).register;
  const locked = ladder.pending || ladder.resolved || awaitingNext;
  const common: Omit<SciencePatternProps, "activity"> = {
    scene,
    register,
    locked,
    reducedMotion: !!prefersReducedMotion,
    presentationLevel,
    hideModelSelector: props.hideModelSelector,
    onSubmit: (response: SceneResponse) => {
      void ladder.landed(response, {
        wrongMessage: scene.oops ?? "Review the evidence and try again.",
      });
    },
  };
  let pattern = null;
  if (!activity) {
    pattern = null;
  } else if (presentationLevel === "PRE_SYMBOLIC") {
    pattern = <p role="note">{t("preSymbolicFallback")}</p>;
  } else
    switch (activity.kind) {
      case "scilab":
        pattern = (
          <ScilabActivity
            {...common}
            activity={activity}
            hideModelSelector={props.hideModelSelector}
          />
        );
        break;
      case "atom":
        pattern = <AtomBuilder {...common} activity={activity} />;
        break;
      case "periodic":
        pattern = <PeriodicTable {...common} activity={activity} />;
        break;
      case "bonding":
        pattern = <BondingBuilder {...common} activity={activity} />;
        break;
      case "balance-eq":
        pattern = <EquationBalancer {...common} activity={activity} />;
        break;
      case "stoich":
        pattern = <ConversionChain {...common} activity={activity} />;
        break;
      case "genetics":
        pattern = <GeneticsActivity {...common} activity={activity} />;
        break;
      case "vectors":
        pattern = <FreeBodyDiagram {...common} activity={activity} />;
        break;
      case "datasets":
        pattern = <DataClaim {...common} activity={activity} />;
        break;
    }
  React.useEffect(() => {
    const root = controlsRef.current;
    if (!root || presentationLevel === "PRE_SYMBOLIC") return;
    const controls = Array.from(
      root.querySelectorAll<HTMLElement>(
        "button:not([data-science-variant-control]), input, select, textarea",
      ),
    );

    if (presentationLevel === "SUPPORTED") {
      const firstEnabledControl = controls.findIndex(
        (control) => !control.matches(":disabled"),
      );
      const selectedControl =
        firstEnabledControl < 0
          ? activeControl
          : controls[activeControl]?.matches(":disabled")
            ? firstEnabledControl
            : activeControl;
      controls.forEach((control, index) => {
        if ("disabled" in control) {
          (
            control as HTMLButtonElement | HTMLInputElement | HTMLSelectElement
          ).disabled = index !== selectedControl;
        }
      });
    }
  }, [activeControl, presentationLevel, scene]);

  if (!activity) return null;
  const workedExample = (() => {
    switch (activity.kind) {
      case "scilab":
        return null;
      case "atom":
        return { input: t("particle.p"), value: activity.start?.p ?? 6 };
      case "periodic":
        return { input: t("periodicGrid"), value: 18 };
      case "bonding":
        return { input: t("bonding.title"), value: activity.ligands.length };
      case "balance-eq":
        return { input: t("balance.title"), value: 1 };
      case "stoich":
        return { input: t("factorChain"), value: 1 };
      case "genetics":
        return activity.mode === "punnett"
          ? {
              input: t("genetics.punnett"),
              value: activity.parents.join(" × "),
            }
          : activity.mode === "pedigree"
            ? {
                input: t("genetics.pedigree"),
                value: activity.individuals.length,
              }
            : { input: t("genetics.codon"), value: activity.template };
      case "vectors":
        return {
          input: t("vectors.title"),
          value: activity.forces?.length ?? 0,
        };
      case "datasets":
        return { input: t("dataTable"), value: activity.rows.length };
    }
  })();
  const advanceScan = () => {
    const root = controlsRef.current;
    if (!root) return;
    const controls = Array.from(
      root.querySelectorAll<HTMLElement>(
        "button:not([data-science-variant-control]), input, select, textarea",
      ),
    );
    if (!controls.length) return;
    controls.forEach((control) => {
      control.removeAttribute("data-science-scan-highlighted");
      control.style.outline = "";
    });
    scanControl.current = (scanControl.current + 1) % controls.length;
    root.dataset.scienceScanIndex = String(scanControl.current);
    const selected = controls[scanControl.current]!;
    selected.focus();
    selected.setAttribute("data-science-scan-highlighted", "true");
    selected.style.outline = "3px solid currentColor";
  };
  const activateScan = () => {
    const root = controlsRef.current;
    const controls = root?.querySelectorAll<HTMLElement>(
      "button:not([data-science-variant-control]), input, select, textarea",
    );
    controls?.[scanControl.current]?.click();
  };
  return (
    <div
      data-science-activity="true"
      data-register={register}
      data-content-band={scene.band}
      data-prefers-reduced-motion={!!prefersReducedMotion}
      data-presentation-level={presentationLevel}
      ref={controlsRef}
    >
      {pattern}
      {presentationLevel === "SUPPORTED" && workedExample && (
        <>
          <p data-testid="science-worked-example">
            {t("workedExample", workedExample)}
          </p>
          <button
            type="button"
            data-testid="science-supported-next"
            data-science-variant-control="true"
            className="min-h-11 rounded-md border px-3"
            onClick={() => setActiveControl((current) => current + 1)}
          >
            {t("nextInput")}
          </button>
        </>
      )}
      {presentationLevel === "NON_VERBAL" && (
        <div className="flex gap-2">
          <button
            type="button"
            data-testid="science-scan-next"
            data-science-variant-control="true"
            className="min-h-11 rounded-md border px-3"
            onClick={advanceScan}
          >
            {t("scanNext")}
          </button>
          <button
            type="button"
            data-testid="science-scan-select"
            data-science-variant-control="true"
            className="min-h-11 rounded-md border px-3"
            onClick={activateScan}
          >
            {t("select")}
          </button>
          <p>{t("partnerNote")}</p>
        </div>
      )}
      <BandSupportRail ladder={ladder} tutor={tutor} online={online} />
    </div>
  );
}

export {
  AtomBuilder,
  BondingBuilder,
  ConversionChain,
  DataClaim,
  EquationBalancer,
  FreeBodyDiagram,
  GeneticsActivity,
  PeriodicTable,
  ScilabActivity,
};
