/**
 * Native report-file delivery — the mobile counterpart of the web's
 * client-side PDF download (apps/web/src/lib/download.ts → downloadPdf).
 *
 * buildReportPdf REPLICATES the pure text→PDF composition from
 * apps/web/src/lib/download.ts (downloadPdf). That helper is not exportable as
 * a pure byte/string builder — it composes the PDF string inline and hands it
 * straight to a DOM anchor via downloadBlob, which needs `document` — so the
 * composition is mirrored here verbatim (same objects, stream, xref, trailer).
 * If the web layout changes, keep the two in sync.
 *
 * Delivery: the PDF string is written to the app's cache directory via
 * expo-file-system and handed to the OS share sheet via expo-sharing (save to
 * Files / mail / print — the phone's "download"). Both are Expo-AUTOLINKED
 * NATIVE modules: a binary built before they were added to package.json does
 * not contain them, so they are loaded with a guarded require (the same
 * pattern push.ts uses for expo-notifications) and every native call is
 * wrapped. When the modules are unavailable the report is shared as PLAIN
 * TEXT through React Native's built-in Share instead — the caller receives
 * kind: "text" and MUST label that outcome honestly (never "Downloaded").
 */
import { Share } from "react-native";

/**
 * Minimal but valid single-page PDF containing the given lines of text.
 * Mirrors apps/web/src/lib/download.ts downloadPdf exactly (see module doc).
 */
export function buildReportPdf(title: string, lines: string[]): string {
  const esc = (s: string) => s.replace(/([\\()])/g, "\\$1");
  const body: string[] = [];
  body.push("BT", "/F1 18 Tf", "72 720 Td", `(${esc(title)}) Tj`, "0 -28 Td", "/F1 11 Tf");
  for (const line of lines) {
    body.push(`(${esc(line)}) Tj`, "0 -16 Td");
  }
  body.push("ET");
  const stream = body.join("\n");

  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  objs.forEach((o, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) pdf += `${String(off).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;

  return pdf;
}

/** The slice of expo-file-system this module uses (typed locally so the
 *  guarded require needs no static import of the package's types). */
interface FileSystemModule {
  cacheDirectory: string | null;
  writeAsStringAsync(
    fileUri: string,
    contents: string,
    options?: { encoding?: "utf8" | "base64" },
  ): Promise<void>;
}

/** The slice of expo-sharing this module uses. */
interface SharingModule {
  isAvailableAsync(): Promise<boolean>;
  shareAsync(
    url: string,
    options?: { mimeType?: string; dialogTitle?: string; UTI?: string },
  ): Promise<void>;
}

/** Guarded load — never let an absent native module crash the screen. */
function loadPdfModules(): { fs: FileSystemModule; sharing: SharingModule } | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const fs = require("expo-file-system") as FileSystemModule;
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const sharing = require("expo-sharing") as SharingModule;
    if (typeof fs?.writeAsStringAsync !== "function" || typeof sharing?.shareAsync !== "function") {
      return null;
    }
    return { fs, sharing };
  } catch {
    return null; // module not in this binary → PDF path unavailable, app unaffected
  }
}

/**
 * The honest outcome of a share attempt. Callers must only render
 * "Downloaded/Shared" copy AFTER this promise resolves, and must pick the
 * copy by `kind` — "text" means the PDF path was unavailable and the report
 * went out as plain text.
 */
export type ReportShareOutcome =
  | { ok: true; kind: "pdf" }
  | { ok: true; kind: "text" }
  | { ok: false };

/**
 * Compose the report PDF, write it to the app cache, and hand it to the OS
 * share sheet. Resolves only after the write + share sheet have completed
 * (or after the plain-text fallback share resolves).
 */
export async function shareReportPdf(
  filename: string,
  title: string,
  lines: string[],
): Promise<ReportShareOutcome> {
  const native = loadPdfModules();
  if (native && native.fs.cacheDirectory) {
    try {
      const safeName = filename.replace(/[^A-Za-z0-9._-]+/g, "-");
      const fileUri = native.fs.cacheDirectory + safeName;
      await native.fs.writeAsStringAsync(fileUri, buildReportPdf(title, lines), { encoding: "utf8" });
      if (await native.sharing.isAvailableAsync()) {
        await native.sharing.shareAsync(fileUri, {
          mimeType: "application/pdf",
          dialogTitle: title,
          UTI: "com.adobe.pdf",
        });
        return { ok: true, kind: "pdf" };
      }
    } catch {
      // Native write/share failed in THIS binary — fall through to the honest
      // text fallback rather than claiming a file was produced.
    }
  }
  try {
    await Share.share({ title, message: [title, "", ...lines].join("\n") });
    return { ok: true, kind: "text" };
  } catch {
    return { ok: false };
  }
}

export type JsonExportShareOutcome =
  | { ok: true; kind: "json" }
  | { ok: true; kind: "text" }
  | { ok: false };

/**
 * Persist a JSON learner-record export to the app cache and open the OS share
 * sheet (save to Files / AirDrop / mail), falling back to Share.share text if
 * the native file-sharing modules are unavailable in an older binary.
 */
export async function shareJsonExport(
  filename: string,
  title: string,
  payload: unknown,
): Promise<JsonExportShareOutcome> {
  const serialized = JSON.stringify(payload, null, 2);
  const native = loadPdfModules();
  if (native && native.fs.cacheDirectory) {
    try {
      const safeName = filename.replace(/[^A-Za-z0-9._-]+/g, "-");
      const fileUri = native.fs.cacheDirectory + safeName;
      await native.fs.writeAsStringAsync(fileUri, serialized, { encoding: "utf8" });
      if (await native.sharing.isAvailableAsync()) {
        await native.sharing.shareAsync(fileUri, {
          mimeType: "application/json",
          dialogTitle: title,
          UTI: "public.json",
        });
        return { ok: true, kind: "json" };
      }
    } catch {
      // Fall through to Share.share text fallback rather than silently discarding.
    }
  }
  try {
    await Share.share({ title, message: serialized });
    return { ok: true, kind: "text" };
  } catch {
    return { ok: false };
  }
}
