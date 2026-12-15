import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { WEB_VARS } from "./generated/tokens";

const css = readFileSync(new URL("./generated/tokens.css", import.meta.url), "utf8");

function declarations(selector: string) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`(?:^|\\n)${escaped} \\{\\n([\\s\\S]*?)\\n\\}`, "m").exec(css);
  if (!match) throw new Error(`Missing token selector ${selector}`);
  return new Map(
    [...match[1].matchAll(/^\s+(--[\w-]+):\s*(.+);$/gm)].map(([, name, value]) => [name, value]),
  );
}

function resolveVariable(values: Map<string, string>, name: string, seen = new Set<string>()): string {
  if (seen.has(name)) throw new Error(`Cyclic CSS variable ${name}`);
  const value = values.get(name);
  if (!value) throw new Error(`Missing CSS variable ${name}`);
  const nextSeen = new Set(seen).add(name);
  return value.replace(/var\((--[\w-]+)\)/g, (_match, reference: string) =>
    resolveVariable(values, reference, nextSeen),
  );
}

function channelsAndAlpha(value: string) {
  const hex = /^#([\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i.exec(value);
  if (hex) {
    let digits = hex[1];
    if (digits.length === 3 || digits.length === 4) digits = [...digits].map((part) => `${part}${part}`).join("");
    const channels = [0, 2, 4].map((offset) => Number.parseInt(digits.slice(offset, offset + 2), 16)).join(" ");
    const alpha = digits.length === 8 ? (Number.parseInt(digits.slice(6, 8), 16) / 255).toString() : "1";
    return { channels, alpha };
  }
  const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+))?\s*\)$/i.exec(value);
  if (!rgb) return null;
  return { channels: rgb.slice(1, 4).map(Number).join(" "), alpha: rgb[4] ?? "1" };
}

describe("RGB custom properties", () => {
  it("emits RGB and alpha companions for every resolved color token", () => {
    const colors = Object.entries(WEB_VARS).filter(
      ([name, value]) =>
        !name.endsWith("-rgb") &&
        !name.endsWith("-alpha") &&
        channelsAndAlpha(value) !== null,
    );

    expect(colors.length).toBeGreaterThan(0);
    for (const [name] of colors) {
      expect(WEB_VARS[`${name}-rgb`], `${name} RGB companion`).toBeDefined();
      expect(WEB_VARS[`${name}-alpha`], `${name} alpha companion`).toBeDefined();
    }
  });

  it("keeps every generated RGB channel paired with its color in classic and warm themes", () => {
    const classic = declarations(":root");
    const warm = new Map([...classic, ...declarations(':root[data-workspace-theme="warm"]')]);
    const pairs = [...classic.keys()].filter((name) => name.endsWith("-rgb"));

    for (const values of [classic, warm]) {
      for (const rgbName of pairs) {
        const colorName = rgbName.slice(0, -4);
        const color = channelsAndAlpha(resolveVariable(values, colorName));
        expect(color, colorName).not.toBeNull();
        expect(resolveVariable(values, rgbName)).toBe(color!.channels);
        expect(resolveVariable(values, `${colorName}-alpha`)).toBe(color!.alpha);
      }
    }
  });

  it("resolves the full palette in each nested shell and keeps adult actions distinct", () => {
    const root = declarations(":root");
    const saved = ':root[data-workspace-theme="warm"]';
    for (const theme of ["", saved]) {
      for (const shell of [".theme-cool", ".theme-warm", ".theme-workspace"]) {
        const vars = new Map([
          ...root,
          ...(theme ? declarations(theme) : []),
          ...declarations(shell),
          ...(theme ? declarations(`${theme} ${shell}`) : []),
        ]);
        for (const name of vars.keys()) resolveVariable(vars, name);
        expect(resolveVariable(vars, "--access-surface")).toBe("#FFFFFF");
        expect(resolveVariable(vars, "--action-bg")).toBe(shell === ".theme-cool" ? "#6331C8" : "#28233F");
        expect(resolveVariable(vars, "--focus-ring-color")).toBe("#1649AD");
      }
    }
  });

  it("keeps the same brand ramp for both saved themes and ties warm ink to fg-1", () => {
    expect(WEB_VARS["--brand-50"]).toBe("#F5F3FF");
    expect(WEB_VARS["--brand-100"]).toBe("#EDE9FE");
    expect(WEB_VARS["--brand-200"]).toBe("#DDD6FE");
    expect(WEB_VARS["--brand-300"]).toBe("#C4B5FD");

    const warm = new Map([...declarations(":root"), ...declarations(':root[data-workspace-theme="warm"]')]);
    expect(resolveVariable(warm, "--brand-50")).toBe("#F5F3FF");
    expect(resolveVariable(warm, "--brand-100")).toBe("#EDE9FE");
    expect(resolveVariable(warm, "--brand-200")).toBe("#DDD6FE");
    expect(resolveVariable(warm, "--brand-300")).toBe("#C4B5FD");
    expect(resolveVariable(warm, "--ink")).toBe(resolveVariable(warm, "--fg-1"));
  });
});
