const { AndroidConfig, withAndroidStyles } = require("expo/config-plugins");

// Android's splash has its own theme. androidStatusBar configures only the activity theme.
module.exports = function withLaunchStatusBar(config) {
  return withAndroidStyles(config, (mod) => {
    const parent = { name: "Theme.App.SplashScreen", parent: "Theme.SplashScreen" };
    for (const [name, value] of [
      ["android:windowLightStatusBar", "true"],
      ["android:statusBarColor", "@color/splashscreen_background"],
    ]) {
      mod.modResults = AndroidConfig.Styles.assignStylesValue(mod.modResults, {
        add: true,
        parent,
        name,
        value,
      });
    }
    return mod;
  });
};
