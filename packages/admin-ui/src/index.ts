/**
 * @aivo/admin-ui: the one set of dashboard parts for the administration
 * consoles (D14, BRIEF section 4 rule 6). apps/web (/admin) and
 * apps/platform-admin both import from here, so a card or a chart is written
 * once.
 *
 * What belongs here: React components and the CSS beside them.
 * What does not:
 *   - Figures, series geometry and number or date formatting. They stay in
 *     @aivo/admin-contracts, which both apps already use.
 *   - Reads. Each app builds its own view model and passes it in.
 *   - Words. Every label, unit, state message and table heading arrives as a
 *     prop, already translated from the host app's catalogue, so this package
 *     never becomes a third message catalogue.
 *   - Anything from an app (`@/…`), from Next (`next/…`) or from next-intl.
 *     A part that needs a link or a router takes it as a prop.
 *
 * Styling: a CSS file beside the component, written against the shared design
 * token variables both apps load. Both apps compile this package from source
 * (`transpilePackages`), so a CSS import works in each.
 *
 * `src/package-contract.test.ts` holds the package to these rules and to
 * "no new runtime dependency" (BRIEF section 4 rule 5).
 *
 * Lanes: components and CSS are the design lane's; interaction hooks, in
 * files of their own, are the behaviour and input lane's; package.json,
 * tsconfig, the vitest config and the contract test are the lead's.
 */
export type * from "./types";
export { valueText } from "./values";
export * from "./ChartFrame";
export * from "./DashboardStates";
export * from "./KpiCard";
export * from "./TimeSeries";
export * from "./Breakdowns";
export * from "./Patterns";
export * from "./Casework";
