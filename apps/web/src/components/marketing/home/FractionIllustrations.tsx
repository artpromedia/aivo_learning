"use client";

import * as React from "react";

/**
 * Rich, classroom-friendly vector SVG fraction illustrations for the Aivo
 * marketing homepage:
 *   - Equal-radius illustrated pizzas (exact angular sectors: 3/4 = 270 deg, 2/3 = 240 deg)
 *   - 3D frosted layered cake sliced into 4 equal quarters (3 present, 1 removed)
 *   - Centroid-split equilateral triangle divided into 3 equal-area thirds (2 shaded, 1 unshaded)
 *   - Stacked textbook fraction notation (numerator over vinculum over denominator)
 */

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: Number((cx + r * Math.cos(rad)).toFixed(2)),
    y: Number((cy + r * Math.sin(rad)).toFixed(2)),
  };
}

function sectorPath(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const start = polarToCartesian(cx, cy, r, startDeg);
  const end = polarToCartesian(cx, cy, r, endDeg);
  const sweep = endDeg - startDeg;
  const largeArc = sweep > 180 ? 1 : 0;
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 1 ${end.x} ${end.y} Z`;
}

export function StackedFraction({
  numerator,
  denominator,
  accent = "plum",
  size = "md",
}: {
  numerator: number;
  denominator: number;
  accent?: "plum" | "emerald";
  size?: "sm" | "md";
}) {
  const numCls = size === "sm" ? "text-base" : "text-xl";
  const barCls = size === "sm" ? "w-5" : "w-7";
  const colorCls = accent === "plum" ? "text-primary" : "text-emerald-700";
  const barColorCls = accent === "plum" ? "bg-primary" : "bg-emerald-700";

  return (
    <span
      className={`inline-flex flex-col items-center justify-center rounded-lg border border-subtle bg-card px-2 py-1 font-heading font-extrabold leading-none shadow-xs ${colorCls}`}
      aria-label={`${numerator}/${denominator}`}
    >
      <span className={numCls}>{numerator}</span>
      <span className={`my-1 h-[2.5px] rounded-full ${barCls} ${barColorCls}`} aria-hidden />
      <span className={numCls}>{denominator}</span>
    </span>
  );
}

/**
 * Illustrated top-down pizza with mathematically exact radial slices.
 * Both 3/4 and 2/3 share the exact same radius (r = 48 in a 128x128 viewBox),
 * so 3/4 (270 deg) visibly covers 30 deg (1/12 of the whole) more than 2/3 (240 deg).
 */
export function IllustratedPizzaSvg({
  numerator,
  denominator,
  showTwelfths = false,
  accentStroke = "#6D28D9",
  testId,
}: {
  numerator: number;
  denominator: number;
  showTwelfths?: boolean;
  accentStroke?: string;
  testId?: string;
}) {
  const uid = React.useId().replace(/:/g, "");
  const cx = 64;
  const cy = 64;
  const outerR = 49;
  const sauceR = 41;
  const cheeseR = 38.5;
  const sliceAngle = 360 / denominator;
  const presentSweep = numerator * sliceAngle;
  const presentPath =
    numerator >= denominator
      ? `M ${cx} ${cy - outerR} A ${outerR} ${outerR} 0 1 1 ${cx - 0.01} ${cy - outerR} Z`
      : sectorPath(cx, cy, outerR, 0, presentSweep);
  const missingPath =
    numerator < denominator ? sectorPath(cx, cy, outerR, presentSweep, 360) : null;

  // Deterministic toppings placed around all 360 deg, clipped cleanly to the present slices.
  const tomatoAngles = [24, 72, 118, 165, 214, 256, 305, 344];
  const pepperAngles = [48, 140, 232, 326];
  const mushroomAngles = [12, 96, 190, 282];
  const oliveAngles = [36, 84, 152, 204, 248, 294, 336];
  const herbAngles = [60, 126, 178, 266, 316];

  const missingMidAngle = presentSweep + (360 - presentSweep) / 2;
  const missingLabelPt = polarToCartesian(cx, cy, 26, missingMidAngle);

  return (
    <svg
      viewBox="0 0 128 128"
      className="size-[104px] shrink-0 sm:size-[116px]"
      data-testid={testId}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`crust-${uid}`} cx="45%" cy="40%" r="60%">
          <stop offset="0%" stopColor="#F2B45A" />
          <stop offset="72%" stopColor="#DC8930" />
          <stop offset="100%" stopColor="#B8621B" />
        </radialGradient>
        <radialGradient id={`cheese-${uid}`} cx="42%" cy="38%" r="65%">
          <stop offset="0%" stopColor="#FFF0A6" />
          <stop offset="68%" stopColor="#FAD25A" />
          <stop offset="100%" stopColor="#EBB434" />
        </radialGradient>
        <clipPath id={`present-${uid}`}>
          <path d={presentPath} />
        </clipPath>
      </defs>

      {/* Subtle plate shadow */}
      <circle cx={cx} cy={cy + 2} r={outerR + 5} fill="#0F172A" opacity="0.06" />
      {/* Serving plate rim */}
      <circle cx={cx} cy={cy} r={outerR + 4} fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.5" />

      {/* Optional 1/12 rim ticks showing 3/4 = 9/12 (270 deg) vs 2/3 = 8/12 (240 deg) */}
      {showTwelfths && (
        <g data-testid={testId ? `${testId}-twelfths` : undefined}>
          {Array.from({ length: 12 }, (_, idx) => {
            const deg = idx * 30;
            const inner = polarToCartesian(cx, cy, outerR + 1, deg);
            const outer = polarToCartesian(cx, cy, outerR + 7.5, deg);
            const active = deg <= presentSweep;
            return (
              <line
                key={idx}
                x1={inner.x}
                y1={inner.y}
                x2={outer.x}
                y2={outer.y}
                stroke={active ? accentStroke : "#94A3B8"}
                strokeWidth={idx === 0 || deg === presentSweep ? "2" : "1.2"}
                opacity={active ? 0.9 : 0.45}
              />
            );
          })}
        </g>
      )}

      {/* Ghosted missing wedge so equal whole size stays unmistakably clear */}
      {missingPath && (
        <g>
          <path
            d={missingPath}
            fill="#F8FAFC"
            stroke="#94A3B8"
            strokeWidth="1.5"
            strokeDasharray="4 3"
          />
          <text
            x={missingLabelPt.x}
            y={missingLabelPt.y + 3}
            textAnchor="middle"
            fontSize="10"
            fontWeight="700"
            fill="#64748B"
          >
            1/{denominator}
          </text>
        </g>
      )}

      {/* Present illustrated pizza slices clipped to exact numerator/denominator sweep */}
      <g clipPath={`url(#present-${uid})`} data-testid={testId ? `${testId}-present` : undefined}>
        {/* Golden crust */}
        <circle cx={cx} cy={cy} r={outerR} fill={`url(#crust-${uid})`} />
        {/* Toasted crust bubbles */}
        {[18, 62, 108, 154, 200, 245, 290, 332].map((deg) => {
          const p = polarToCartesian(cx, cy, outerR - 4, deg);
          return <circle key={deg} cx={p.x} cy={p.y} r="2.1" fill="#A95314" opacity="0.38" />;
        })}
        {/* Marinara sauce ring */}
        <circle cx={cx} cy={cy} r={sauceR} fill="#D94436" />
        {/* Melted cheese */}
        <circle cx={cx} cy={cy} r={cheeseR} fill={`url(#cheese-${uid})`} />
        {/* Subtle melted cheese spots */}
        {[40, 110, 185, 255].map((deg) => {
          const p = polarToCartesian(cx, cy, 22, deg);
          return <circle key={deg} cx={p.x} cy={p.y} r="5.5" fill="#F4B62A" opacity="0.32" />;
        })}

        {/* Tomato slices */}
        {tomatoAngles.map((deg, idx) => {
          const p = polarToCartesian(cx, cy, idx % 2 === 0 ? 27 : 18, deg);
          return (
            <g key={`tom-${deg}`} transform={`translate(${p.x} ${p.y}) rotate(${deg})`}>
              <path d="M -6 -2 A 6.5 6.5 0 0 1 6 -2 L 4 4 Q 0 5.5 -4 4 Z" fill="#DC2626" stroke="#991B1B" strokeWidth="0.7" />
              <path d="M -3.5 -0.5 Q 0 2 3.5 -0.5" fill="none" stroke="#FCA5A5" strokeWidth="1" strokeLinecap="round" />
            </g>
          );
        })}

        {/* Green bell pepper rings */}
        {pepperAngles.map((deg) => {
          const p = polarToCartesian(cx, cy, 24, deg);
          return (
            <g key={`pep-${deg}`} transform={`translate(${p.x} ${p.y}) rotate(${deg + 20})`}>
              <path
                d="M -5 -2 Q -2 -6 2 -4 Q 6 -2 4 3 Q 1 6 -3 4 Q -6 2 -5 -2 Z"
                fill="none"
                stroke="#2F8F46"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
            </g>
          );
        })}

        {/* Sliced mushrooms */}
        {mushroomAngles.map((deg) => {
          const p = polarToCartesian(cx, cy, 28, deg);
          return (
            <g key={`mush-${deg}`} transform={`translate(${p.x} ${p.y}) rotate(${deg - 25})`}>
              <path d="M -5 0 A 5 4.2 0 0 1 5 0 L 2.2 0.8 L 1.8 4.2 L -1.8 4.2 L -2.2 0.8 Z" fill="#EFE4D2" stroke="#8C735B" strokeWidth="0.8" />
            </g>
          );
        })}

        {/* Black olives */}
        {oliveAngles.map((deg, idx) => {
          const p = polarToCartesian(cx, cy, idx % 2 === 0 ? 15 : 31, deg);
          return (
            <circle
              key={`oli-${deg}`}
              cx={p.x}
              cy={p.y}
              r="2.6"
              fill="#27242C"
              stroke="#524C5C"
              strokeWidth="0.6"
            />
          );
        })}

        {/* Fresh basil leaves */}
        {herbAngles.map((deg) => {
          const p = polarToCartesian(cx, cy, 19, deg);
          return (
            <ellipse
              key={`herb-${deg}`}
              cx={p.x}
              cy={p.y}
              rx="3.4"
              ry="1.7"
              transform={`rotate(${deg + 35} ${p.x} ${p.y})`}
              fill="#3EA352"
            />
          );
        })}

        {/* Crisp outer rim on present slices */}
        <circle cx={cx} cy={cy} r={outerR} fill="none" stroke="#8C4310" strokeWidth="1.6" />
      </g>

      {/* Bold slice divider lines for every equal part */}
      {Array.from({ length: denominator }, (_, idx) => {
        const deg = idx * sliceAngle;
        const edge = polarToCartesian(cx, cy, outerR, deg);
        const onPresentEdge = idx <= numerator;
        return (
          <line
            key={`cut-${idx}`}
            x1={cx}
            y1={cy}
            x2={edge.x}
            y2={edge.y}
            stroke={onPresentEdge ? "#1E1B24" : "#94A3B8"}
            strokeWidth={onPresentEdge ? "2" : "1.4"}
            strokeDasharray={onPresentEdge ? undefined : "3 3"}
            strokeLinecap="round"
          />
        );
      })}
      <circle cx={cx} cy={cy} r="2.2" fill="#1E1B24" />
    </svg>
  );
}

/**
 * Illustrated 3D frosted layered cake sliced into 4 equal quarters (3/4):
 * 3 intact frosted chocolate-and-cream cake quarters + 1 cleanly removed quarter
 * showing the exact missing 1/4 of the whole cake.
 */
export function IllustratedLayeredCakeSvg({ testId }: { testId?: string }) {
  const uid = React.useId().replace(/:/g, "");
  const cx = 64;
  const topCy = 52;
  const rx = 44;
  const ry = 30;
  const wallH = 24;

  // Quarter ellipse helper (clockwise from 12 o'clock: Q0 top-right, Q1 bottom-right, Q2 bottom-left, Q3 top-left)
  // Present slices for 3/4: top-left (180..270 in standard SVG angles -> 9..12), bottom-left (90..180 -> 6..9), bottom-right (0..90 -> 3..6).
  // Missing slice: top-right (270..360 -> 12..3) — matching the exact visual silhouette of the reference cake!
  return (
    <svg
      viewBox="0 0 128 118"
      className="size-[104px] shrink-0 sm:size-[116px]"
      data-testid={testId}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`frost-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#F0C0F5" />
          <stop offset="55%" stopColor="#D794E6" />
          <stop offset="100%" stopColor="#B96FD0" />
        </linearGradient>
        <linearGradient id={`sponge-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#5C3422" />
          <stop offset="44%" stopColor="#4A2718" />
          <stop offset="45%" stopColor="#FFF4DF" />
          <stop offset="58%" stopColor="#FCE7C2" />
          <stop offset="59%" stopColor="#4A2718" />
          <stop offset="100%" stopColor="#3B1D11" />
        </linearGradient>
      </defs>

      {/* Cake stand shadow */}
      <ellipse cx={cx} cy={topCy + wallH + 8} rx={rx + 6} ry={ry * 0.72} fill="#0F172A" opacity="0.07" />

      {/* Ghosted missing top-right 1/4 slice */}
      <g transform="translate(3 -3)">
        <path
          d={`M ${cx} ${topCy} L ${cx} ${topCy - ry} A ${rx} ${ry} 0 0 1 ${cx + rx} ${topCy} Z`}
          fill="#F8FAFC"
          stroke="#94A3B8"
          strokeWidth="1.5"
          strokeDasharray="4 3"
        />
        <text x={cx + 18} y={topCy - 9} textAnchor="middle" fontSize="10" fontWeight="700" fill="#64748B">
          1/4
        </text>
      </g>

      {/* Top-left quarter (1/4) — slight separation for crisp slice lines */}
      <g transform="translate(-2 -2)">
        {/* Cut side wall visible on the right edge (facing the missing top-right quarter) */}
        <path
          d={`M ${cx} ${topCy - ry} L ${cx} ${topCy} L ${cx} ${topCy + wallH} L ${cx} ${topCy - ry + wallH} Z`}
          fill={`url(#sponge-${uid})`}
          stroke="#3B1D11"
          strokeWidth="1"
        />
        {/* Outer left curved wall */}
        <path
          d={`M ${cx - rx} ${topCy} L ${cx - rx} ${topCy + wallH} A ${rx} ${ry} 0 0 0 ${cx} ${topCy + ry + wallH} L ${cx} ${topCy + ry} A ${rx} ${ry} 0 0 1 ${cx - rx} ${topCy} Z`}
          fill="none"
        />
        {/* Frosted top-left sector */}
        <path
          d={`M ${cx} ${topCy} L ${cx - rx} ${topCy} A ${rx} ${ry} 0 0 1 ${cx} ${topCy - ry} Z`}
          fill={`url(#frost-${uid})`}
          stroke="#7E3B98"
          strokeWidth="1.4"
        />
        {/* Inner front cut wall along horizontal split */}
        <rect x={cx - rx} y={topCy} width={rx} height={wallH} fill={`url(#sponge-${uid})`} stroke="#3B1D11" strokeWidth="1" />
        {/* Frosting drip edge */}
        <line x1={cx - rx + 1} y1={topCy + 1.5} x2={cx - 1} y2={topCy + 1.5} stroke="#E4A8F0" strokeWidth="2.5" strokeLinecap="round" />
        {/* Sprinkles */}
        <circle cx={cx - 22} cy={topCy - 10} r="1.4" fill="#FFFFFF" opacity="0.75" />
        <circle cx={cx - 12} cy={topCy - 17} r="1.2" fill="#FDE68A" opacity="0.85" />
        <circle cx={cx - 30} cy={topCy - 6} r="1.2" fill="#F9A8D4" opacity="0.85" />
      </g>

      {/* Bottom-left quarter (2/4) */}
      <g transform="translate(-2 2.5)">
        {/* Curved front-left cake wall */}
        <path
          d={`M ${cx - rx} ${topCy} L ${cx - rx} ${topCy + wallH} A ${rx} ${ry} 0 0 0 ${cx} ${topCy + ry + wallH} L ${cx} ${topCy + ry} A ${rx} ${ry} 0 0 1 ${cx - rx} ${topCy} Z`}
          fill={`url(#sponge-${uid})`}
          stroke="#3B1D11"
          strokeWidth="1.3"
        />
        {/* Frosted top sector */}
        <path
          d={`M ${cx} ${topCy} L ${cx} ${topCy + ry} A ${rx} ${ry} 0 0 1 ${cx - rx} ${topCy} Z`}
          fill={`url(#frost-${uid})`}
          stroke="#7E3B98"
          strokeWidth="1.4"
        />
        {/* Sprinkles */}
        <circle cx={cx - 18} cy={topCy + 11} r="1.4" fill="#FFFFFF" opacity="0.75" />
        <circle cx={cx - 28} cy={topCy + 7} r="1.2" fill="#FDE68A" opacity="0.85" />
        <circle cx={cx - 10} cy={topCy + 19} r="1.3" fill="#F9A8D4" opacity="0.85" />
      </g>

      {/* Bottom-right quarter (3/4) */}
      <g transform="translate(2.5 2.5)">
        {/* Exposed back-cut wall facing missing top-right quarter */}
        <rect x={cx} y={topCy} width={rx} height={wallH} fill={`url(#sponge-${uid})`} opacity="0.25" />
        {/* Curved front-right cake wall */}
        <path
          d={`M ${cx} ${topCy + ry} L ${cx} ${topCy + ry + wallH} A ${rx} ${ry} 0 0 0 ${cx + rx} ${topCy + wallH} L ${cx + rx} ${topCy} A ${rx} ${ry} 0 0 1 ${cx} ${topCy + ry} Z`}
          fill={`url(#sponge-${uid})`}
          stroke="#3B1D11"
          strokeWidth="1.3"
        />
        {/* Frosted top sector */}
        <path
          d={`M ${cx} ${topCy} L ${cx + rx} ${topCy} A ${rx} ${ry} 0 0 1 ${cx} ${topCy + ry} Z`}
          fill={`url(#frost-${uid})`}
          stroke="#7E3B98"
          strokeWidth="1.4"
        />
        {/* Sprinkles */}
        <circle cx={cx + 16} cy={topCy + 12} r="1.4" fill="#FFFFFF" opacity="0.75" />
        <circle cx={cx + 27} cy={topCy + 7} r="1.2" fill="#FDE68A" opacity="0.85" />
        <circle cx={cx + 10} cy={topCy + 20} r="1.3" fill="#F9A8D4" opacity="0.85" />
      </g>
    </svg>
  );
}

/**
 * Equilateral triangle divided from its exact centroid G into 3 mathematically
 * equal-area thirds (each = 1/3 of the triangle): 2 shaded, 1 crisp white,
 * echoing the geometric 2/3 triangle from classic animated math lessons.
 */
export function IllustratedTriangleFractionSvg({ testId }: { testId?: string }) {
  const uid = React.useId().replace(/:/g, "");
  // Equilateral triangle: side = 104, height = 90.07
  const ax = 64;
  const ay = 14;
  const bx = 12;
  const by = 104;
  const cx = 116;
  const cy = 104;
  // Exact centroid G = ((A + B + C) / 3) => all 3 sub-triangles have identical area 1/3
  const gx = 64;
  const gy = 74;

  return (
    <svg
      viewBox="0 0 128 118"
      className="size-[104px] shrink-0 sm:size-[116px]"
      data-testid={testId}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`tri-right-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#34D399" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>
        <linearGradient id={`tri-bottom-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#10B981" />
          <stop offset="100%" stopColor="#047857" />
        </linearGradient>
      </defs>

      {/* Soft grounding shadow */}
      <polygon points={`${ax},${ay + 3} ${bx},${by + 3} ${cx},${cy + 3}`} fill="#0F172A" opacity="0.06" />

      {/* 1/3 Left third (unshaded white) */}
      <polygon points={`${ax},${ay} ${bx},${by} ${gx},${gy}`} fill="#FFFFFF" />
      {/* 2/3 Right third (shaded emerald) */}
      <polygon points={`${ax},${ay} ${cx},${cy} ${gx},${gy}`} fill={`url(#tri-right-${uid})`} />
      {/* 3/3 Bottom third (shaded deeper emerald for crisp 3D facet depth) */}
      <polygon points={`${bx},${by} ${cx},${cy} ${gx},${gy}`} fill={`url(#tri-bottom-${uid})`} />

      {/* Crisp internal centroid divider lines */}
      <line x1={gx} y1={gy} x2={ax} y2={ay} stroke="#DC2626" strokeWidth="1.8" strokeLinecap="round" />
      <line x1={gx} y1={gy} x2={bx} y2={by} stroke="#DC2626" strokeWidth="1.8" strokeLinecap="round" />
      <line x1={gx} y1={gy} x2={cx} y2={cy} stroke="#DC2626" strokeWidth="1.8" strokeLinecap="round" />

      {/* Bold outer triangle frame */}
      <polygon
        points={`${ax},${ay} ${bx},${by} ${cx},${cy}`}
        fill="none"
        stroke="#1E1B24"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />

      {/* Subtle 1/3 labels inside each equal third */}
      <text x={45} y={67} textAnchor="middle" fontSize="10" fontWeight="800" fill="#64748B">
        1/3
      </text>
      <text x={83} y={67} textAnchor="middle" fontSize="10" fontWeight="800" fill="#FFFFFF">
        1/3
      </text>
      <text x={64} y={96} textAnchor="middle" fontSize="10" fontWeight="800" fill="#FFFFFF">
        1/3
      </text>
    </svg>
  );
}
