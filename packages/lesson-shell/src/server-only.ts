/**
 * Web-only guard for `@aivo/lesson-shell/server` (BK-F1).
 *
 * package.json maps the `browser` export condition of `./server` here, so a
 * Next.js client component that imports the server entry fails `next build`
 * ("You're importing a component that needs server-only"). Server layers
 * (`react-server`), the SSR layer, Node services and tests resolve
 * `server.ts` and never load this file: the `server-only` package throws on
 * every condition except `react-server`, so importing it from `server.ts`
 * itself would break them.
 */
import "server-only";

export * from "./server.js";
