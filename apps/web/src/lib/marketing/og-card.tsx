import * as React from "react";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { NATIVE_TOKENS } from "@aivo/design-tokens";
import messages from "../../../messages/en.json";

function message(pathKeys: string[], fallback: string): string {
  let value: unknown = messages;
  for (const key of pathKeys) {
    if (!value || typeof value !== "object" || Array.isArray(value) || !(key in value)) return fallback;
    value = (value as Record<string, unknown>)[key];
  }
  return typeof value === "string" ? value : fallback;
}

export const MARKETING_OG_COPY = {
  home: {
    title: message(["marketing", "home", "hero", "headline"], "Aivo Learning"),
    subtitle: message(["marketing", "home", "hero", "offerDetails"], "Start with Aivo Free."),
  },
  families: {
    title: message(["marketing", "families", "meta", "title"], "Aivo for Families"),
    subtitle: message(["marketing", "families", "hero", "trust"], "Aivo Free to start."),
  },
  institutions: {
    title: message(["marketing", "schools", "meta", "title"], "Aivo for Schools & Districts"),
    subtitle: message(["marketing", "schools", "hero", "trust"], "Support for schools and districts."),
  },
  pricing: {
    title: message(["marketing", "pricing", "audienceSplit", "familyTitle"], "Simple pricing for families"),
    subtitle: message(["marketing", "pricing", "audienceSplit", "familySubtitle"], "Start with Free."),
  },
  trust: {
    title: message(["marketing", "legal", "trust", "title"], "Trust Center"),
    subtitle: message(["marketing", "gtm", "trustEvidence", "meta", "description"], "Evidence and outcomes."),
  },
  tour: {
    title: message(["marketing", "gtm", "tour", "hero", "title"], "Product tour"),
    subtitle: message(["marketing", "gtm", "tour", "hero", "note"], "A guided product tour."),
  },
} as const;

async function logoDataUri(): Promise<string> {
  const candidates = [
    path.join(process.cwd(), "public", "assets", "aivo-logo-purple-sm.png"),
    path.join(process.cwd(), "apps", "web", "public", "assets", "aivo-logo-purple-sm.png"),
  ];
  for (const file of candidates) {
    try {
      const image = await readFile(file);
      return `data:image/png;base64,${image.toString("base64")}`;
    } catch {
      continue;
    }
  }
  throw new Error("Could not read the small Aivo logo for the Open Graph card.");
}

export async function marketingOgCard(title: string, subtitle: string): Promise<ImageResponse> {
  const logo = await logoDataUri();
  return new ImageResponse(
    <div
      style={{
        position: "relative",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        width: "100%",
        height: "100%",
        padding: "64px 72px 82px",
        backgroundColor: NATIVE_TOKENS.workspaceWarm.canvas,
        color: NATIVE_TOKENS.workspaceWarm.ink,
      }}
    >
      <img src={logo} alt="" aria-hidden width={216} height={88} style={{ objectFit: "contain", objectPosition: "left center" }} />
      <h1 style={{ maxWidth: 1056, margin: "36px 0 0", fontSize: 54, lineHeight: 1.08, fontWeight: 700 }}>
        {title}
      </h1>
      <p style={{ maxWidth: 1056, margin: "22px 0 0", fontSize: 25, lineHeight: 1.25, color: NATIVE_TOKENS.workspaceWarm.muted }}>
        {subtitle}
      </p>
      <div style={{ position: "absolute", right: 0, bottom: 0, left: 0, height: 8, borderRadius: 8, backgroundColor: NATIVE_TOKENS.workspace.actionBg }} />
    </div>,
    { width: 1200, height: 630 },
  );
}
