"use client";

import type { SceneBandActivity } from "@aivo/content-pack/client";
import { circuitState } from "@aivo/content-pack/client";
import { registerTarget } from "../kit/kitStyles";
import { P4ActivityWorkbench, type P4ActivityWorkbenchProps } from "./P4ActivityWorkbench";
import { P4Button, P4Panel, P4Select, type P4ModelProps } from "./P4ModelKit";

type Activity = Extract<SceneBandActivity, { kind: "circuit" }>;
type Props = Omit<P4ActivityWorkbenchProps, "activity" | "kind" | "derive" | "children">;
type Part = "battery" | "bulb" | "switch" | "wire" | "gap" | "buzzer";
type Branch = "main" | "a" | "b";

function CircuitModel({ activity, config, values, setField, register, locked, translate }: P4ModelProps<Activity>) {
  const parallel = activity.layout === "parallel";
  const currentParts = config.parts;
  const branches: Array<{ id: Branch; parts: Part[] }> = parallel
    ? (["main", "a", "b"] as const).map((id) => ({
        id,
        parts: Array.isArray((currentParts as Record<string, unknown> | undefined)?.[id])
          ? (currentParts as Record<string, Part[]>)[id]!
          : [],
      }))
    : [{ id: "main", parts: Array.isArray(currentParts) ? currentParts as Part[] : [] }];
  const updatePart = (branch: Branch, index: number, value: string) => {
    if (parallel) {
      const current = currentParts as Record<Branch, Part[]>;
      setField("parts", { ...current, [branch]: current[branch].map((part, i) => i === index ? value as Part : part) });
    } else {
      setField("parts", (currentParts as Part[]).map((part, i) => i === index ? value as Part : part));
    }
  };
  const litBulbs = Math.max(0, values?.lit ?? 0);
  const bulbLights = new Map<string, boolean>();
  let bulbIndex = 0;
  branches.forEach(({ id, parts }) => parts.forEach((part, index) => {
    if (part === "bulb") {
      bulbLights.set(`${id}-${index}`, values?.closed === 1 && bulbIndex < litBulbs);
      bulbIndex += 1;
    }
  }));
  const isLit = (branch: Branch, index: number) => bulbLights.get(`${branch}-${index}`) ?? false;
  const branchLabels: Record<Branch, string> = {
    main: translate("common.mainPath"),
    a: translate("common.branchA"),
    b: translate("common.branchB"),
  };
  const partGlyphs: Record<Part, string> = { battery: "＋−", bulb: "○", switch: "—/—", wire: "────", gap: "…", buzzer: ")))" };
  const slotChoices = activity.palette.map((part) => ({
    value: part,
    label: translate(`common.parts.${part}`),
    glyph: partGlyphs[part],
  }));

  return (
    <div style={{ display: "grid", gap: "var(--space-3)" }}>
      <P4Panel register={register} label={translate("common.circuitLoop")}>
        <h3 style={{ margin: 0 }}>{translate(parallel ? "common.parallel" : "common.series")}</h3>
        <svg viewBox="0 0 320 160" role="img" aria-label={translate("common.circuitLoop")} style={{ display: "block", width: "100%" }}>
          <path
            d={parallel
              ? "M38 28 H80 M240 28 H282 V132 H240 M80 132 H38 Z M38 28 V132 M80 28 V132 M240 28 V132 M80 72 H240 M80 108 H240"
              : "M38 28 H282 V132 H38 Z"}
            fill="none"
            stroke="var(--brand-600)"
            strokeWidth="5"
          />
          {branches.map(({ id, parts }) => parts.map((part, index) => {
            const bulbIsLit = isLit(id, index);
            const x = parallel
              ? id === "main" ? 38 : 80 + ((index + 1) * 160) / (parts.length + 1)
              : 38 + ((index + 1) * 244) / (parts.length + 1);
            const y = parallel
              ? id === "main" ? 38 + ((index + 1) * 84) / (parts.length + 1) : id === "a" ? 72 : 108
              : 28;
            const label = translate(`common.parts.${part}`);
            return (
              <g key={`${id}-visual-${index}`} transform={`translate(${x} ${y})`}>
                <title>{part === "bulb" ? `${label}: ${translate(bulbIsLit ? "common.lit" : "common.unlit")}` : label}</title>
                {part === "battery" && (
                  <>
                    <rect x="-13" y="-15" width="26" height="30" rx="3" fill="var(--card)" stroke="var(--ink)" strokeWidth="2" />
                    <path d="M-5 -10 V10 M5 -6 V6" stroke="var(--ink)" strokeWidth="3" />
                  </>
                )}
                {part === "bulb" && (
                  <>
                    <circle r="14" fill={bulbIsLit ? "var(--brand-wash)" : "var(--card)"} stroke="var(--brand-700)" strokeWidth="3" />
                    {bulbIsLit && <path d="M-7 -7 L7 7 M7 -7 L-7 7" stroke="var(--ink)" strokeWidth="2" />}
                  </>
                )}
                {part === "switch" && (
                  <>
                    <circle cx="-9" r="3" fill="var(--card)" stroke="var(--ink)" strokeWidth="2" />
                    <circle cx="9" r="3" fill="var(--card)" stroke="var(--ink)" strokeWidth="2" />
                    <path d={config.switchesClosed ? "M-9 0 H9" : "M-9 0 L7 -8"} stroke="var(--ink)" strokeWidth="3" />
                  </>
                )}
                {part === "wire" && <path d="M-15 0 H15" stroke="var(--ink)" strokeWidth="4" />}
                {part === "gap" && (
                  <>
                    <rect x="-18" y="-12" width="36" height="24" fill="var(--card)" />
                    <path d="M-15 0 H-6 M6 0 H15" stroke="var(--ink)" strokeWidth="4" />
                    <circle cx="-6" r="3" fill="var(--card)" stroke="var(--ink)" strokeWidth="2" />
                    <circle cx="6" r="3" fill="var(--card)" stroke="var(--ink)" strokeWidth="2" />
                  </>
                )}
                {part === "buzzer" && (
                  <>
                    <circle r="5" fill="var(--card)" stroke="var(--ink)" strokeWidth="2" />
                    <path d="M7 -8 Q17 0 7 8 M12 -13 Q27 0 12 13" fill="none" stroke="var(--ink)" strokeWidth="2" />
                  </>
                )}
              </g>
            );
          }))}
        </svg>
        <P4Button
          register={register}
          disabled={locked}
          pressed={Boolean(config.switchesClosed)}
          ariaLabel={translate("common.toggleSwitch")}
          onClick={() => setField("switchesClosed", !config.switchesClosed)}
        >
          {translate(config.switchesClosed ? "common.closedSwitch" : "common.openSwitch")}
        </P4Button>
      </P4Panel>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 15rem), 1fr))", gap: "var(--space-3)" }}>
        {branches.map(({ id, parts }) => (
          <P4Panel key={id} register={register} label={branchLabels[id]}>
            <h3 style={{ margin: 0 }}>{branchLabels[id]}</h3>
            {parts.map((part, index) => {
              return (
                <div key={`${id}-${index}`}>
                  <P4Select
                    id={`circuit-${id}-${index}`}
                    label={translate("common.slot", { number: index + 1 })}
                    value={part}
                    choices={slotChoices}
                    register={register}
                    locked={locked || Boolean(activity.fixed?.[parallel ? `${id}.${index}` : String(index)])}
                    onChange={(value) => updatePart(id, index, value)}
                  />
                </div>
              );
            })}
          </P4Panel>
        ))}
      </div>
    </div>
  );
}

export function Circuit(props: Props) {
  const activity = props.scene.bandActivity?.kind === "circuit" ? props.scene.bandActivity : null;
  if (!activity) return null;
  return (
    <P4ActivityWorkbench {...props} activity={activity} kind="circuit" derive={(model, config) => circuitState(model as Activity, config)}>
      {(model) => <CircuitModel {...model} activity={activity} />}
    </P4ActivityWorkbench>
  );
}
