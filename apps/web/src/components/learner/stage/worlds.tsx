"use client";

/**
 * Theme world layers — the CSS-drawn Space / Ocean / Dinosaur scenes
 * ported from the design prototype (`AivoLearnerStage.dc.html`). World art
 * only; tutor identity never lives here (ADR-001). Crossfaded by opacity
 * (700 ms, gated by the motion register).
 */
import * as React from "react";
import type { StageThemePack } from "@aivo/stage-engine";

function SpaceWorld() {
  return (
    <div className="absolute inset-0" style={{ background: "linear-gradient(180deg,#0B1026 0%,#1E1B4B 44%,#312E81 76%,#3730A3 100%)" }}>
      {[
        ["8%", "12%", 3, 0.8], ["22%", "7%", 2, 0.5], ["37%", "15%", 3, 0.7], ["55%", "9%", 2, 0.6],
        ["70%", "6%", 3, 0.8], ["88%", "14%", 2, 0.5], ["47%", "26%", 2, 0.4], ["63%", "33%", 2, 0.35],
      ].map(([left, top, size, opacity], i) => (
        <span key={i} className="absolute rounded-full bg-white" style={{ left: left as string, top: top as string, width: size as number, height: size as number, opacity: opacity as number }} />
      ))}
      <span className="absolute text-[13px]" style={{ left: "15%", top: "30%", color: "rgba(255,255,255,.55)" }}>✦</span>
      <span className="absolute text-[10px]" style={{ left: "79%", top: "24%", color: "rgba(255,255,255,.45)" }}>✦</span>
      <div className="absolute rounded-full" style={{ right: "9%", top: "9%", width: 74, height: 74, background: "radial-gradient(circle at 34% 30%,#FDE68A,#F59E0B 58%,#B45309)", opacity: 0.9, boxShadow: "0 0 40px rgba(245,158,11,.35)" }} />
      <div className="absolute rounded-full" style={{ left: "31%", top: "5%", width: 34, height: 34, background: "radial-gradient(circle at 35% 30%,#A5F3FC,#06B6D4 65%,#0E7490)", opacity: 0.8 }} />
      <div className="absolute" style={{ left: "-8%", right: "-8%", bottom: "-14%", height: "34%", borderRadius: "100% 100% 0 0", background: "linear-gradient(180deg,#CBD5E1,#64748B)" }}>
        <div className="absolute rounded-full" style={{ left: "18%", top: "26%", width: 52, height: 20, background: "rgba(71,85,105,.35)" }} />
        <div className="absolute rounded-full" style={{ left: "58%", top: "40%", width: 34, height: 13, background: "rgba(71,85,105,.3)" }} />
        <div className="absolute rounded-full" style={{ left: "80%", top: "20%", width: 24, height: 10, background: "rgba(71,85,105,.3)" }} />
      </div>
    </div>
  );
}

function OceanWorld() {
  return (
    <div className="absolute inset-0" style={{ background: "linear-gradient(180deg,#083344 0%,#155E75 42%,#0E7490 72%,#0891B2 100%)" }}>
      <div className="absolute" style={{ left: "18%", top: "-20%", width: 120, height: "70%", background: "linear-gradient(180deg,rgba(255,255,255,.10),rgba(255,255,255,0))", transform: "rotate(14deg)", filter: "blur(6px)" }} />
      <div className="absolute" style={{ left: "44%", top: "-20%", width: 80, height: "60%", background: "linear-gradient(180deg,rgba(255,255,255,.08),rgba(255,255,255,0))", transform: "rotate(10deg)", filter: "blur(6px)" }} />
      {[
        ["12%", "38%", 10, 0.3], ["9%", "28%", 6, 0.25], ["71%", "20%", 8, 0.3], ["87%", "42%", 12, 0.22], ["52%", "12%", 7, 0.25],
      ].map(([left, top, size, opacity], i) => (
        <span key={i} className="absolute rounded-full" style={{ left: left as string, top: top as string, width: size as number, height: size as number, border: `2px solid rgba(255,255,255,${opacity})` }} />
      ))}
      <div className="absolute" style={{ left: "-8%", right: "-8%", bottom: "-16%", height: "30%", borderRadius: "100% 100% 0 0", background: "linear-gradient(180deg,#0E7490,#155E75)" }} />
      <div className="absolute" style={{ left: "7%", bottom: "6%", width: 16, height: 90, borderRadius: 10, background: "#047857", transform: "rotate(-8deg)" }} />
      <div className="absolute" style={{ left: "11%", bottom: "5%", width: 14, height: 70, borderRadius: 10, background: "#059669", transform: "rotate(7deg)" }} />
      <div className="absolute" style={{ right: "14%", bottom: "4%", width: 54, height: 34, borderRadius: "26px 26px 6px 6px", background: "#BE185D", opacity: 0.85 }} />
      <div className="absolute" style={{ right: "20%", bottom: "5%", width: 34, height: 46, borderRadius: "20px 20px 4px 4px", background: "#EC4899", opacity: 0.75 }} />
    </div>
  );
}

function DinosaurWorld() {
  return (
    <div className="absolute inset-0" style={{ background: "linear-gradient(180deg,#065F46 0%,#047857 40%,#059669 74%,#10B981 105%)" }}>
      <div className="absolute rounded-full" style={{ left: "10%", top: "8%", width: 64, height: 64, background: "radial-gradient(circle at 35% 30%,#FEF3C7,#FDE68A 55%,#F59E0B)", opacity: 0.85, boxShadow: "0 0 44px rgba(253,230,138,.4)" }} />
      <div className="absolute" style={{ right: "6%", top: "16%", width: 0, height: 0, borderLeft: "90px solid transparent", borderRight: "90px solid transparent", borderBottom: "120px solid #064E3B", opacity: 0.8 }} />
      <div className="absolute rounded-full" style={{ right: "12.4%", top: "15.5%", width: 26, height: 16, background: "#FB923C", opacity: 0.7 }} />
      <div className="absolute" style={{ left: "-8%", right: "-8%", bottom: "-16%", height: "32%", borderRadius: "100% 100% 0 0", background: "linear-gradient(180deg,#065F46,#064E3B)" }} />
      <div className="absolute" style={{ left: "4%", bottom: "8%", width: 110, height: 26, borderRadius: "20px 60px 4px 20px", background: "#047857", transform: "rotate(-24deg)", opacity: 0.9 }} />
      <div className="absolute" style={{ left: "2%", bottom: "3%", width: 120, height: 26, borderRadius: "20px 60px 4px 20px", background: "#065F46", transform: "rotate(-6deg)" }} />
      <div className="absolute" style={{ right: "3%", bottom: "4%", width: 110, height: 24, borderRadius: "60px 20px 20px 4px", background: "#065F46", transform: "rotate(14deg)" }} />
    </div>
  );
}

/** All three worlds mounted, crossfaded by opacity (design: .7s ease). */
export function StageWorlds({ activeKey, crossfadeMs }: { activeKey: StageThemePack["key"]; crossfadeMs: number }) {
  const worlds: Array<[StageThemePack["key"], React.ReactNode]> = [
    ["space", <SpaceWorld key="space" />],
    ["ocean", <OceanWorld key="ocean" />],
    ["dinosaurs", <DinosaurWorld key="dinosaurs" />],
  ];
  return (
    <>
      {worlds.map(([key, node]) => (
        <div
          key={key}
          aria-hidden
          className="absolute inset-0"
          style={{ opacity: activeKey === key ? 1 : 0, transition: `opacity ${crossfadeMs}ms ease`, pointerEvents: "none" }}
        >
          {node}
        </div>
      ))}
    </>
  );
}
