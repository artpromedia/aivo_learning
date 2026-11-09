"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import {
  readReleaseManifestFile,
  RELEASE_MANIFEST_COMMAND,
  type ReleaseManifest,
} from "@/lib/platform-api/release-evidence";

export function ManifestFacts({ manifest }: { manifest: ReleaseManifest }) {
  const t = useTranslations("platformB.compliance.manifest");
  return (
    <div className="space-y-3">
      <p role="status">
        {t("verdict")}: <strong>{manifest.verdict}</strong>{" "}
        {t.has(`verdicts.${manifest.verdict}`) ? (
          <span>({t(`verdicts.${manifest.verdict}`)})</span>
        ) : null}
      </p>
      <p>
        {manifest.schema} · {manifest.generatedAt}
      </p>
      <h3 className="font-bold">{t("sections")}</h3>
      <pre className="whitespace-pre-wrap break-words">
        {JSON.stringify(manifest.sections, null, 2)}
      </pre>
      <h3 className="font-bold">{t("blockers")}</h3>
      <pre className="whitespace-pre-wrap break-words">
        {JSON.stringify(manifest.blockers, null, 2)}
      </pre>
    </div>
  );
}

export function ReleaseEvidence() {
  const t = useTranslations("platformB.compliance.manifest");
  const [manifest, setManifest] = useState<ReleaseManifest | null>(null);
  const [state, setState] = useState<"empty" | "reading" | "invalid" | "ok">(
    "empty",
  );
  const generation = useRef(0);
  return (
    <section aria-label={t("title")} className="my-6 space-y-3 text-sm">
      <h2 className="text-lg font-bold text-ink">{t("title")}</h2>
      <p>{t("localWarning")}</p>
      <p>{t("unavailable")}</p>
      <code className="block whitespace-pre-wrap break-words">
        {RELEASE_MANIFEST_COMMAND}
      </code>
      <label className="block">
        {t("file")}
        <input
          type="file"
          accept=".json,application/json"
          className="mt-2 block max-w-full"
          onChange={async (event) => {
            const mine = ++generation.current;
            const file = event.currentTarget.files?.[0];
            setManifest(null);
            if (!file) {
              setState("empty");
              return;
            }
            setState("reading");
            try {
              const value = await readReleaseManifestFile(file);
              if (mine !== generation.current) return;
              setManifest(value);
              setState("ok");
            } catch {
              if (mine === generation.current) setState("invalid");
            }
          }}
        />
      </label>
      {state === "invalid" ? (
        <p role="alert">{t("invalid")}</p>
      ) : state === "reading" ? (
        <p role="status">{t("reading")}</p>
      ) : null}
      {manifest ? <ManifestFacts manifest={manifest} /> : null}
    </section>
  );
}
