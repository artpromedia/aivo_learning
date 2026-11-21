// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import {
  Container, Eyebrow, PrimaryCta, SecondaryCta, SectionBand,
  ReferenceHeading, ParentQuote, StudentImage, FAMILY_ASSETS, STUDENT_BANDS,
} from "./index";
import styles from "./reference.module.css";

const css = readFileSync(path.resolve("src/components/marketing/reference/reference.module.css"), "utf8");
const tokens = JSON.parse(readFileSync(path.resolve("../../packages/design-tokens/tokens.json"), "utf8")).root;
afterEach(cleanup);

describe("reference marketing primitives", () => {
  it("uses the reference container and eyebrow styles while forwarding attributes", () => {
    const { container } = render(<Container id="intro" className="custom"><Eyebrow>For families</Eyebrow></Container>);
    expect(container.querySelector("#intro")?.classList.contains(styles.container)).toBe(true);
    expect(container.querySelector("#intro")?.classList.contains("custom")).toBe(true);
    expect(screen.getByText("For families").classList.contains(styles.eyebrow)).toBe(true);
    expect(css).toContain("max-width: var(--reference-container)");
    expect(css).toContain("padding-inline: clamp(1.15rem, 4.9vw, 5rem)");
    expect(tokens.reference.container).toBe("1232px");
  });

  it.each([
    ["paper", "paper"], ["white", "white"], ["sage", "sage-band"],
    ["lavender", "lavender"], ["peach", "peach-band"], ["evergreen", "evergreen"],
  ] as const)("renders the %s section band", (variant, token) => {
    render(<SectionBand variant={variant} aria-label="Learning stage"><p>Content</p></SectionBand>);
    const section = screen.getByRole("region", { name: "Learning stage" });
    expect(section.classList.contains(styles.band)).toBe(true);
    expect(section.classList.contains(styles[variant])).toBe(true);
    expect(css).toContain(`background: var(--reference-${token})`);
  });

  it("keeps evergreen text, muted text and emphasis light with AA contrast", () => {
    const luminance = (hex: string) => {
      const rgb = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255)
        .map((v) => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
      return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722;
    };
    for (const token of ["white", "paper", "lavender"]) {
      expect((luminance(tokens.reference[token]) + .05) / (luminance(tokens.reference.evergreen) + .05)).toBeGreaterThanOrEqual(4.5);
    }
    expect(css).toMatch(/\.evergreen\s*\{[^}]*--reference-text: var\(--reference-white\)/);
    expect(css).toMatch(/\.evergreen\s*\{[^}]*--reference-muted: var\(--reference-paper\)/);
    expect(css).toMatch(/\.evergreen\s*\{[^}]*--reference-accent: var\(--reference-lavender\)/);
  });

  it("renders named CTA links with the reference pill, hover and focus styling", () => {
    render(<><PrimaryCta href="/signup">Start free</PrimaryCta><SecondaryCta href="/how-it-works">Explore</SecondaryCta></>);
    const primary = screen.getByRole("link", { name: "Start free" });
    const secondary = screen.getByRole("link", { name: "Explore" });
    expect(primary.getAttribute("href")).toBe("/signup");
    expect(secondary.getAttribute("href")).toBe("/how-it-works");
    expect(primary.classList.contains(styles.primary)).toBe(true);
    expect(secondary.classList.contains(styles.secondary)).toBe(true);
    expect(primary.classList.contains(styles.cta)).toBe(true);
    expect(css).toContain("min-height: 48px");
    expect(css).toContain("border-radius: 99px");
    expect(css).toContain(".primary:hover { background: var(--reference-violet-hover); }");
    expect(css).toContain("outline: 3px solid var(--reference-violet-focus)");
  });

  it("supports heading levels, as precedence, and optional italic emphasis", () => {
    const { rerender } = render(<ReferenceHeading level={1} emphasis="with your child.">Learning</ReferenceHeading>);
    const heading = screen.getByRole("heading", { level: 1 });
    expect(heading.textContent).toBe("Learning with your child.");
    expect(heading.classList.contains(styles.h1)).toBe(true);
    expect(heading.querySelector("em")?.classList.contains(styles.emphasis)).toBe(true);
    rerender(<ReferenceHeading as="h3" level={1}>A new step</ReferenceHeading>);
    expect(screen.getByRole("heading", { level: 3 }).querySelector("em")).toBeNull();
    expect(css).toContain("clamp(3.1rem, 5.9vw, 5.65rem)");
    expect(css).toContain("clamp(2.1rem, 4vw, 3.8rem)");
    expect(css).toContain("line-height: 1.07");
    expect(css).toContain("letter-spacing: -.052em");
    expect(css).toContain("font-weight: 750");
    expect(css).toMatch(/@media \(max-width: 760px\)[\s\S]*clamp\(2.8rem, 10vw, 4.5rem\)/);
    expect(css).toMatch(/@media \(max-width: 385px\)[\s\S]*font-size: 2.85rem/);
  });

  it("isolates reference heading weight and tracking from warm global overrides", () => {
    const headingRules = css.match(/\.heading\s*\{([^}]+)\}/)?.[1];
    expect(headingRules).toContain("font-weight: 750 !important");
    expect(headingRules).toContain("letter-spacing: -.052em !important");
  });

  it("defaults to h2 and permits empty layout/heading/eyebrow slots", () => {
    const { container } = render(<Container><Eyebrow /><ReferenceHeading /></Container>);
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("");
    expect(container.querySelector("p")?.textContent).toBe("");
  });

  it("uses semantic quote markup and upright Georgia with attribution", () => {
    render(<ParentQuote attribution="A parent" cite="/family-stories">Room to try again.</ParentQuote>);
    const figure = screen.getByRole("figure");
    expect(figure.classList.contains(styles.quote)).toBe(true);
    expect(figure.querySelector("blockquote")?.textContent).toBe("Room to try again.");
    expect(figure.querySelector("blockquote")?.getAttribute("cite")).toBe("/family-stories");
    expect(figure.querySelector("figcaption")?.textContent).toBe("A parent");
    expect(css).toMatch(/\.quote blockquote\s*\{[^}]*font-family: var\(--font-editorial\);[^}]*font-style: normal/);
    expect(tokens.font.editorial).toBe("Georgia, serif");
  });

  it.each(STUDENT_BANDS)("uses manifest alt, dimensions and all responsive candidates for %s", (band) => {
    render(<StudentImage band={band} />);
    const image = screen.getByRole("img");
    const assets = FAMILY_ASSETS.filter((asset) => asset.band === band);
    const fallback = assets.find((asset) => asset.width === 1000)!;
    expect(image.getAttribute("alt")).toBe(fallback.alt);
    expect(image.getAttribute("src")).toBe(fallback.path);
    expect(image.getAttribute("srcset")).toBe(assets.map((asset) => `${asset.path} ${asset.width}w`).join(", "));
    expect(assets.map((asset) => asset.width)).toEqual([640, 1000, 1440]);
    expect(image.getAttribute("width")).toBe("1000");
    expect(image.getAttribute("height")).toBe("667");
    expect(image.getAttribute("loading")).toBe("lazy");
    expect(image.classList.contains(styles.studentImage)).toBe(true);
  });

  it("allows explicit image priority/sizes and rejects an invalid runtime band", () => {
    render(<StudentImage band="elementary" priority sizes="100vw" />);
    const image = screen.getByRole("img");
    expect(image.getAttribute("loading")).toBe("eager");
    expect(image.getAttribute("fetchpriority")).toBe("high");
    expect(image.getAttribute("sizes")).toBe("100vw");
    expect(() => StudentImage({ band: "invalid" as "elementary" })).toThrow("Unknown student image band");
  });

  it("ships exactly the manifest's assets and verifies every SHA-256", () => {
    expect(FAMILY_ASSETS).toHaveLength(25);
    expect(new Set(FAMILY_ASSETS.map((asset) => asset.key)).size).toBe(25);
    const disk = readdirSync(path.resolve("public/assets/family"), { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
    expect(disk).toHaveLength(25);
    for (const asset of FAMILY_ASSETS) {
      const bytes = readFileSync(path.resolve("public", asset.path.slice(1)));
      expect(createHash("sha256").update(bytes).digest("hex"), asset.path).toBe(asset.sha256);
      expect(asset.width).toBeGreaterThan(0);
      expect(asset.height).toBeGreaterThan(0);
      expect(asset.alt.length).toBeGreaterThan(0);
    }
  });
});
