// Expo + module-resolver so the mobile app reuses the repo's single source of
// truth: @/* -> ../../src/* (lib/api, contracts), @messages -> the i18n catalog,
// @assets -> shared images, @mobile -> this app's own src.
module.exports = function (api) {
  api.cache(true);
  return {
    presets: ["babel-preset-expo"],
    plugins: [
      [
        "module-resolver",
        {
          alias: {
            "@": "../../src",
            "@messages": "../../messages",
            "@assets": "../../public/assets",
            "@mobile": "./src",
          },
          extensions: [".ts", ".tsx", ".js", ".jsx", ".json", ".png", ".jpg"],
        },
      ],
    ],
  };
};
