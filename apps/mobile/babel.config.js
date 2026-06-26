// Expo + module-resolver so the mobile app reuses the repo's single source of
// truth: @/* -> ../../apps/web/src/* (lib/api, contracts), @messages -> the i18n
// catalog, @assets -> shared images, @mobile -> this app's own src.
module.exports = function babelConfig(api) {
  api.cache(true);
  return {
    presets: ["babel-preset-expo"],
    plugins: [
      [
        "module-resolver",
        {
          alias: {
            "@": "../../apps/web/src",
            "@messages": "../../apps/web/messages",
            "@assets": "../../apps/web/public/assets",
            "@mobile": "./src",
            // Canonical locale registry (zero-dependency source) — the same single source of
            // truth the web app and backend services consume, aliased to source so Metro
            // transpiles it like any other app file (mirrors the @messages pattern).
            "@aivo/i18n-contract": "../../packages/i18n-contract/src/index",
          },
          extensions: [".ts", ".tsx", ".js", ".jsx", ".json", ".png", ".jpg"],
        },
      ],
    ],
  };
};
