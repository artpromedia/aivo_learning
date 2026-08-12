/**
 * Ambient declaration for the `pdf-parse` inner-module path (same
 * convention as services/assessment-svc/src/types/pdf-parse.d.ts): the
 * inner path skips the package's debug-mode top-level fixture load.
 */
declare module "pdf-parse/lib/pdf-parse.js" {
  interface PdfParseResult {
    numpages: number;
    numrender: number;
    info: Record<string, unknown>;
    metadata: unknown;
    text: string;
    version: string;
  }
  type PdfParseFn = (
    dataBuffer: Buffer | Uint8Array,
    options?: Record<string, unknown>,
  ) => Promise<PdfParseResult>;
  const pdfParse: PdfParseFn;
  export default pdfParse;
}
