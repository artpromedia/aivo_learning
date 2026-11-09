"use client";

import type { SceneBandActivity } from "@aivo/content-pack/client";
import { atomBalance } from "@aivo/content-pack/client";
import { Stepper } from "../kit/Stepper";
import { registerTarget } from "../kit/kitStyles";
import { P4ActivityWorkbench, type P4ActivityWorkbenchProps } from "./P4ActivityWorkbench";
import { P4Panel, type P4ModelProps } from "./P4ModelKit";

type Activity = Extract<SceneBandActivity, { kind: "atoms" }>;
type Props = Omit<P4ActivityWorkbenchProps, "activity" | "kind" | "derive" | "children">;

function AtomsModel({ activity, config, values, setField, register, locked, translate }: P4ModelProps<Activity>) {
  const molecules = [...activity.reactants, ...activity.products];
  const coefficients = Array.isArray(config.coefs) ? config.coefs as number[] : [];
  const reactantCounts: Record<string, number> = {};
  const productCounts: Record<string, number> = {};
  const countSide = (side: Activity["reactants"], offset: number, counts: Record<string, number>) => {
    side.forEach((molecule, index) => {
      Object.entries(molecule.atoms).forEach(([element, count]) => {
        counts[element] = (counts[element] ?? 0) + count * Number(coefficients[offset + index] ?? 1);
      });
    });
  };
  countSide(activity.reactants, 0, reactantCounts);
  countSide(activity.products, activity.reactants.length, productCounts);
  const elements = [...new Set([...Object.keys(reactantCounts), ...Object.keys(productCounts)])];

  return (
    <div style={{ display: "grid", gap: "var(--space-3)" }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 16rem), 1fr))", gap: "var(--space-3)" }}>
        {[
          { label: translate("common.atomReactants"), side: activity.reactants, offset: 0 },
          { label: translate("common.atomProducts"), side: activity.products, offset: activity.reactants.length },
        ].map(({ label, side, offset }) => (
          <P4Panel key={label} register={register} label={label}>
            <h3 style={{ margin: 0 }}>{label}</h3>
            {side.map((molecule, index) => {
              const coefficientIndex = offset + index;
              return (
                <div key={`${molecule.label}-${index}`} style={{ display: "grid", gap: "var(--space-2)" }}>
                  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "var(--space-2)" }}>
                    <strong>{Number(coefficients[coefficientIndex] ?? 1)} × {molecule.label}</strong>
                    <Stepper
                      register={register}
                      value={Number(coefficients[coefficientIndex] ?? 1)}
                      min={0}
                      max={activity.maxCoef}
                      label={`${translate("common.fields.coefficient")}: ${molecule.label}`}
                      disabled={locked}
                      onChange={(value) => setField("coefs", molecules.map((_, i) => i === coefficientIndex ? value : Number(coefficients[i] ?? 1)))}
                    />
                  </div>
                  <div aria-hidden="true" style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)" }}>
                    {Object.entries(molecule.atoms).map(([element, count]) =>
                      Array.from({ length: count }, (_, atomIndex) => (
                        <span
                          key={`${element}-${atomIndex}`}
                          style={{
                            display: "grid",
                            placeItems: "center",
                            minWidth: registerTarget(register),
                            minHeight: registerTarget(register),
                            border: "1px solid var(--border-default)",
                            borderRadius: "var(--radius-card)",
                            color: "var(--ink)",
                            backgroundColor: "var(--brand-wash)",
                          }}
                        >
                          {element}
                        </span>
                      )),
                    )}
                  </div>
                </div>
              );
            })}
          </P4Panel>
        ))}
      </div>
      <P4Panel register={register} label={translate("common.atomCountHeader")}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <caption style={{ textAlign: "start" }}>{translate("common.atomCountHeader")}</caption>
          <thead>
            <tr>
              <th scope="col" style={{ textAlign: "start" }}>{translate("common.atomElement")}</th>
              <th scope="col" style={{ textAlign: "start" }}>{translate("common.atomReactantCount")}</th>
              <th scope="col" style={{ textAlign: "start" }}>{translate("common.atomProductCount")}</th>
            </tr>
          </thead>
          <tbody>
            {elements.map((element) => (
              <tr key={element}>
                <th scope="row" style={{ textAlign: "start" }}>{element}</th>
                <td>{reactantCounts[element] ?? 0}</td>
                <td>{productCounts[element] ?? 0}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </P4Panel>
    </div>
  );
}

export function Atoms(props: Props) {
  const activity = props.scene.bandActivity?.kind === "atoms" ? props.scene.bandActivity : null;
  if (!activity) return null;
  return (
    <P4ActivityWorkbench {...props} activity={activity} kind="atoms" derive={(model, config) => atomBalance(model as Activity, config)}>
      {(model) => <AtomsModel {...model} activity={activity} />}
    </P4ActivityWorkbench>
  );
}
