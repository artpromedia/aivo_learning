/**
 * Resolved instead of `@aivo/content-variants/server` under the `browser`
 * and `react-native` export conditions. Variant data and the code that
 * reads it are server-only: a client receives one prepared lesson in one
 * language, never the variant files.
 */
throw new Error(
  "@aivo/content-variants/server is server-only. Import types from @aivo/content-variants; resolve variants on the server.",
);

export {};
