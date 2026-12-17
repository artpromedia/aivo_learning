"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import {
  accessibleComparisonDescription,
  checkFractionComparisonModel,
  commonDenominatorParts,
  wallOccupiedUnits,
  type ComparisonRepresentation,
  type FractionComparisonModel,
  type FractionWallConstructionState,
  type WallPiecePlacement,
} from "@aivo/lesson-shell/client";
import styles from "./RelationalFractionModel.module.css";

function sectorPath(cx: number, cy: number, r: number, from: number, to: number): string {
  const a0 = (from - 0.25) * 2 * Math.PI;
  const a1 = (to - 0.25) * 2 * Math.PI;
  const x0 = cx + r * Math.cos(a0);
  const y0 = cy + r * Math.sin(a0);
  const x1 = cx + r * Math.cos(a1);
  const y1 = cy + r * Math.sin(a1);
  const large = to - from > 0.5 ? 1 : 0;
  return `M ${cx} ${cy} L ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)} Z`;
}

function AreaCircleSvg({
  numerator,
  denominator,
  equalDenominator,
  equalNumerator,
  fillVar,
  hatchId,
  label,
}: {
  numerator: number;
  denominator: number;
  equalDenominator: number | null;
  equalNumerator: number | null;
  fillVar: string;
  hatchId: string;
  label: string;
}) {
  const parts = equalDenominator ?? denominator;
  const filled = equalNumerator ?? numerator;
  return (
    <svg viewBox="0 0 200 200" className={styles.svg} role="img" aria-label={label}>
      <defs>
        <pattern id={hatchId} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="8" height="8" fill="var(--stage-color-card)" />
          <line x1="0" y1="0" x2="0" y2="8" stroke="var(--stage-color-line)" strokeWidth="2" />
        </pattern>
      </defs>
      {Array.from({ length: parts }, (_, i) => {
        const from = i / parts;
        const to = (i + 1) / parts;
        const isFilled = i < filled;
        return (
          <path
            key={i}
            data-part={i}
            data-shaded={isFilled ? "true" : "false"}
            d={sectorPath(100, 100, 86, from, to)}
            fill={isFilled ? fillVar : `url(#${hatchId})`}
            stroke="var(--stage-color-ink)"
            strokeWidth={2}
          />
        );
      })}
    </svg>
  );
}

function StripSvg({
  numerator,
  denominator,
  equalDenominator,
  equalNumerator,
  fillVar,
  hatchId,
  label,
}: {
  numerator: number;
  denominator: number;
  equalDenominator: number | null;
  equalNumerator: number | null;
  fillVar: string;
  hatchId: string;
  label: string;
}) {
  const parts = equalDenominator ?? denominator;
  const filled = equalNumerator ?? numerator;
  const width = 480;
  const partW = width / parts;
  return (
    <svg viewBox="0 0 500 76" className={styles.svgWide} role="img" aria-label={label}>
      <defs>
        <pattern id={hatchId} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="8" height="8" fill="var(--stage-color-card)" />
          <line x1="0" y1="0" x2="0" y2="8" stroke="var(--stage-color-line)" strokeWidth="2" />
        </pattern>
      </defs>
      {Array.from({ length: parts }, (_, i) => {
        const isFilled = i < filled;
        return (
          <rect
            key={i}
            data-part={i}
            data-shaded={isFilled ? "true" : "false"}
            x={10 + i * partW}
            y={12}
            width={partW}
            height={52}
            fill={isFilled ? fillVar : `url(#${hatchId})`}
            stroke="var(--stage-color-ink)"
            strokeWidth={2}
          />
        );
      })}
    </svg>
  );
}

function NumberLineSvg({
  left,
  right,
  showEqualParts,
  commonDen,
  label,
}: {
  left: FractionComparisonModel["left"];
  right: FractionComparisonModel["right"];
  showEqualParts: boolean;
  commonDen: number;
  label: string;
}) {
  const startX = 36;
  const endX = 484;
  const span = endX - startX;
  const leftX = startX + (left.numerator / left.denominator) * span;
  const rightX = startX + (right.numerator / right.denominator) * span;
  const ticks = showEqualParts ? commonDen : Math.max(left.denominator, right.denominator);
  return (
    <svg viewBox="0 0 520 148" className={styles.svgWide} role="img" aria-label={label}>
      <line x1={startX} y1={74} x2={endX} y2={74} stroke="var(--stage-color-ink)" strokeWidth={3} />
      {Array.from({ length: ticks + 1 }, (_, i) => {
        const x = startX + (i / ticks) * span;
        const major = i === 0 || i === ticks;
        return (
          <g key={i}>
            <line
              x1={x}
              y1={major ? 58 : 66}
              x2={x}
              y2={major ? 90 : 82}
              stroke="var(--stage-color-ink)"
              strokeWidth={major ? 2.5 : 1.5}
            />
            {major && (
              <text x={x} y={114} textAnchor="middle" fill="var(--stage-color-ink)" fontSize="16" fontWeight="700">
                {i === 0 ? "0" : "1"}
              </text>
            )}
          </g>
        );
      })}
      <circle cx={leftX} cy={74} r={9} fill="var(--stage-color-modelA)" stroke="var(--stage-color-ink)" strokeWidth={2.5} />
      <text x={leftX} y={40} textAnchor="middle" fill="var(--stage-color-ink)" fontSize="15" fontWeight="700">
        {left.label} ({left.numerator}/{left.denominator})
      </text>
      <circle cx={rightX} cy={74} r={9} fill="var(--stage-color-modelB)" stroke="var(--stage-color-ink)" strokeWidth={2.5} />
      <text x={rightX} y={136} textAnchor="middle" fill="var(--stage-color-ink)" fontSize="15" fontWeight="700">
        {right.label} ({right.numerator}/{right.denominator})
      </text>
    </svg>
  );
}

export interface RelationalFractionModelProps {
  model: FractionComparisonModel;
  /** Optional learner-controlled representation switch; preserves parent draft state. */
  allowRepresentationSwitch?: boolean;
  onRepresentationChange?: (next: ComparisonRepresentation) => void;
  /** Optional interactive equal-whole wall construction state (interest-based workspace). */
  wallState?: FractionWallConstructionState;
  availablePieces?: readonly number[];
  onPlacePiece?: (side: "left" | "right", piece: WallPiecePlacement) => void;
  onUndoPiece?: (side: "left" | "right") => void;
}

/**
 * Reusable exact-geometry fraction comparison & construction visual grounded
 * in `@aivo/lesson-shell/client`'s checked `FractionComparisonModel`.
 *
 * - Rejects invalid proposals (unequal wholes, bad numerators/denominators) cleanly.
 * - Derives SVG geometry, captions, and screen-reader labels from the same numeric values.
 * - Supports `Original cuts` vs `Equal parts` (disabled during independent checks).
 * - Supports keyboard/switch equal-length construction when `wallState` is supplied.
 */
export function RelationalFractionModel({
  model,
  allowRepresentationSwitch = false,
  onRepresentationChange,
  wallState,
  availablePieces = [1, 2, 3, 4],
  onPlacePiece,
  onUndoPiece,
}: RelationalFractionModelProps) {
  const t = useTranslations("learner.lesson.stage.fractionModel");
  const tCanvas = useTranslations("learnerStageCanvas");
  const uid = React.useId().replace(/:/g, "");
  const [showEqualParts, setShowEqualParts] = React.useState(false);
  const [representation, setRepresentation] = React.useState<ComparisonRepresentation>(model.representation);

  React.useEffect(() => {
    setRepresentation(model.representation);
  }, [model.representation]);

  const issues = checkFractionComparisonModel(model);
  if (issues.length > 0) {
    return (
      <div role="alert" data-testid="fraction-model-invalid" className={styles.card}>
        <p className={styles.caption}>{t("invalid")}</p>
      </div>
    );
  }

  const eq = commonDenominatorParts(model);
  const equalActive = showEqualParts && !model.independentCheck;
  const fullA11y = accessibleComparisonDescription(model, { showEqualParts: equalActive });

  const switchRep = (next: ComparisonRepresentation) => {
    setRepresentation(next);
    onRepresentationChange?.(next);
  };

  if (representation === "brick_wall" && wallState) {
    const sides = [
      { key: "left" as const, side: wallState.left, keyClass: styles.keyA, fillVar: "var(--stage-color-modelA)", badge: "A" },
      { key: "right" as const, side: wallState.right, keyClass: styles.keyB, fillVar: "var(--stage-color-modelB)", badge: "B" },
    ];
    return (
      <section className={styles.card} data-testid="relational-fraction-wall" aria-label={fullA11y}>
        <div className={styles.header}>
          <h2 className={styles.title}>{t("buildFrames")}</h2>
        </div>
        <div className={`${styles.board} ${styles.boardSingle}`}>
          {sides.map(({ key, side, keyClass, fillVar, badge }) => {
            const occupied = wallOccupiedUnits(side);
            return (
              <div key={side.id} className={styles.tile} data-testid={`wall-side-${key}`}>
                <div className={styles.tileHeader}>
                  <span className={keyClass}>{badge}</span>
                  <span>{side.label}</span>
                  <span className={styles.caption}>
                    {t("unitsFilled", { occupied, total: wallState.frameUnits })}
                  </span>
                </div>
                <StripSvg
                  numerator={occupied}
                  denominator={wallState.frameUnits}
                  equalDenominator={null}
                  equalNumerator={null}
                  fillVar={fillVar}
                  hatchId={`${uid}-wall-${key}`}
                  label={t("unitsFilledLabel", { label: side.label, occupied, total: wallState.frameUnits })}
                />
                {onPlacePiece && (
                  <div className={styles.wallControls} role="group" aria-label={t("addPieces", { label: side.label })}>
                    {availablePieces.map((units) => (
                      <button
                        key={units}
                        type="button"
                        className={styles.pieceBtn}
                        disabled={occupied + units > wallState.frameUnits}
                        onClick={(e) =>
                          onPlacePiece(key, {
                            id: `${key}-${side.pieces.length}-${units}`,
                            units,
                            inputMethod: e.detail === 0 ? "keyboard" : "mouse",
                          })
                        }
                      >
                        {t("addUnits", { units })}
                      </button>
                    ))}
                    {onUndoPiece && (
                      <button
                        type="button"
                        className={styles.pieceBtn}
                        disabled={side.pieces.length === 0}
                        onClick={() => onUndoPiece(key)}
                      >
                        {tCanvas("undo")}
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    );
  }

  return (
    <section className={styles.card} data-testid="relational-fraction-model" aria-label={fullA11y}>
      <div className={styles.header}>
        <h2 className={styles.title}>{t("explore")}</h2>
        <div className="flex flex-wrap items-center gap-2">
          {!model.independentCheck && (
            <div className={styles.segmented} role="group" aria-label={t("partitionView")}>
              <button
                type="button"
                aria-pressed={!equalActive}
                onClick={() => setShowEqualParts(false)}
              >
                {t("originalCuts")}
              </button>
              <button
                type="button"
                aria-pressed={equalActive}
                onClick={() => setShowEqualParts(true)}
              >
                {t("equalParts")}
              </button>
            </div>
          )}
          {allowRepresentationSwitch && (
            <div className={styles.segmented} role="group" aria-label={t("visualModel")}>
              {(["area_circle", "strip", "number_line"] as const).map((rep) => (
                <button
                  key={rep}
                  type="button"
                  aria-pressed={representation === rep}
                  onClick={() => switchRep(rep)}
                >
                  {rep === "area_circle" ? t("circles") : rep === "strip" ? t("strips") : t("numberLine")}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {representation === "number_line" ? (
        <div className={`${styles.board} ${styles.boardSingle}`}>
          <div className={styles.tile}>
            <NumberLineSvg
              left={model.left}
              right={model.right}
              showEqualParts={equalActive}
              commonDen={eq.denominator}
              label={fullA11y}
            />
            <p className={styles.caption} data-testid="fraction-accessible-summary">
              {fullA11y}
            </p>
          </div>
        </div>
      ) : (
        <div className={`${styles.board} ${representation === "strip" ? styles.boardSingle : ""}`}>
          {[
            {
              operand: model.left,
              eqNum: eq.leftNumerator,
              badge: "A",
              keyClass: styles.keyA,
              fillVar: "var(--stage-color-modelA)",
            },
            {
              operand: model.right,
              eqNum: eq.rightNumerator,
              badge: "B",
              keyClass: styles.keyB,
              fillVar: "var(--stage-color-modelB)",
            },
          ].map(({ operand, eqNum, badge, keyClass, fillVar }) => {
            const shownNum = equalActive ? eqNum : operand.numerator;
            const shownDen = equalActive ? eq.denominator : operand.denominator;
            const aria = t("tileLabel", { label: operand.label, numerator: shownNum, denominator: shownDen });
            return (
              <div key={operand.id} className={styles.tile} data-testid={`fraction-tile-${operand.id}`}>
                <div className={styles.tileHeader}>
                  <span className={keyClass}>{badge}</span>
                  <span>{operand.label}</span>
                </div>
                {representation === "area_circle" ? (
                  <AreaCircleSvg
                    numerator={operand.numerator}
                    denominator={operand.denominator}
                    equalDenominator={equalActive ? eq.denominator : null}
                    equalNumerator={equalActive ? eqNum : null}
                    fillVar={fillVar}
                    hatchId={`${uid}-${operand.id}`}
                    label={aria}
                  />
                ) : (
                  <StripSvg
                    numerator={operand.numerator}
                    denominator={operand.denominator}
                    equalDenominator={equalActive ? eq.denominator : null}
                    equalNumerator={equalActive ? eqNum : null}
                    fillVar={fillVar}
                    hatchId={`${uid}-${operand.id}`}
                    label={aria}
                  />
                )}
                <div className={styles.readout} data-testid={`fraction-readout-${operand.id}`}>
                  {shownNum}/{shownDen}
                </div>
                <p className={styles.caption}>{t("ofOneWhole")}</p>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
