"use client";

/**
 * D07 — the tutor tile. Identity comes ONLY from the typed manifest
 * (@aivo/lesson-shell TUTOR_TILES): a reserved 52px art box (art today is
 * null everywhere — rights pending — so the documented fallback paints: the
 * initial on the tutor tint), the name + subject text and the colour bar,
 * always. The emoji may decorate (aria-hidden, never the sole identity);
 * selection is aria-pressed; the accessible name is "{name}, {subject}
 * tutor" via tutorTile.accessibleName. No animation under reduced motion.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { TUTOR_TILES, getTutorShell, type TutorKey } from "@aivo/lesson-shell";

/** The manifest's reserved art box alone (art → initial-on-tint fallback;
 *  a broken image falls back the same way). Decorative — the parent surface
 *  supplies the name/subject text beside it. */
export function TutorTileBox({ tutorKey, size = 52, locked = false }: { tutorKey: TutorKey | string; size?: number; locked?: boolean }) {
  const tile = TUTOR_TILES[tutorKey as TutorKey];
  const shell = getTutorShell(tutorKey);
  const name = tile?.name ?? shell?.name ?? String(tutorKey);
  const color = tile?.color ?? shell?.color ?? "#7C3AED";
  const [artFailed, setArtFailed] = React.useState(false);
  const showArt = tile?.art && !artFailed;
  return (
    <span
      aria-hidden
      className="grid shrink-0 place-items-center overflow-hidden rounded-2xl font-heading font-extrabold"
      style={{
        width: size,
        height: size,
        background: showArt ? "transparent" : `color-mix(in srgb, ${color} 18%, #fff)`,
        border: `1.5px solid ${color}55`,
        opacity: locked ? 0.55 : undefined,
      }}
    >
      {showArt ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={tile.art!} alt="" width={size} height={size} onError={() => setArtFailed(true)} />
      ) : (
        <span style={{ color, fontSize: Math.round(size * 0.42) }}>{name.slice(0, 1).toUpperCase()}</span>
      )}
    </span>
  );
}

export function TutorTile({
  tutorKey,
  selected = false,
  onSelect,
  compact = false,
}: {
  tutorKey: TutorKey | string;
  /** Pressed state (aria-pressed); when onSelect is set the tile is a button. */
  selected?: boolean;
  onSelect?: () => void;
  compact?: boolean;
}) {
  const t = useTranslations("tutorTile");
  const tile = TUTOR_TILES[tutorKey as TutorKey];
  const shell = getTutorShell(tutorKey);
  const name = tile?.name ?? shell?.name ?? String(tutorKey);
  const subject = tile?.subject ?? "";
  const color = tile?.color ?? shell?.color ?? "#7C3AED";
  const [artFailed, setArtFailed] = React.useState(false);
  const showArt = tile?.art && !artFailed;
  const accessibleName = t("accessibleName", { name, subject });

  const box = (
    <span
      aria-hidden={showArt ? undefined : true}
      className="grid shrink-0 place-items-center overflow-hidden rounded-2xl font-heading font-extrabold text-white"
      style={{
        width: 52,
        height: 52,
        background: showArt ? "transparent" : `color-mix(in srgb, ${color} 18%, #fff)`,
        border: `1.5px solid ${color}55`,
      }}
    >
      {showArt ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={tile.art!} alt="" width={52} height={52} onError={() => setArtFailed(true)} />
      ) : (
        <span style={{ color }}>{name.slice(0, 1).toUpperCase()}</span>
      )}
    </span>
  );

  const body = (
    <>
      {box}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13.5px] font-extrabold text-ink">{name}</span>
        {!compact ? <span className="block truncate text-[11.5px] font-semibold text-muted">{subject}</span> : null}
      </span>
      <span aria-hidden className="h-8 w-1.5 shrink-0 rounded-full" style={{ background: color }} />
    </>
  );

  const cls =
    "inline-flex items-center gap-3 rounded-2xl bg-white px-3 py-2 text-left " +
    "motion-reduce:transition-none transition-colors " +
    (selected ? "ring-2 ring-violet-500" : "border border-slate-200");

  if (onSelect) {
    return (
      <button type="button" aria-label={accessibleName} aria-pressed={selected} onClick={onSelect} className={cls} data-testid={`tutor-tile-${tutorKey}`}>
        {body}
      </button>
    );
  }
  return (
    <span aria-label={accessibleName} className={cls} data-testid={`tutor-tile-${tutorKey}`}>
      {body}
    </span>
  );
}
