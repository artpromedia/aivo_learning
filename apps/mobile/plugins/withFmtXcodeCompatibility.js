const { withPodfile } = require("expo/config-plugins");

const MARKER = "AIVO_FMT_XCODE_COMPATIBILITY";
const REACT_NATIVE_POST_INSTALL = `    react_native_post_install(
      installer,
      config[:reactNativePath],
      :mac_catalyst_enabled => false,
      :ccache_enabled => ccache_enabled?(podfile_properties),
    )`;

module.exports = function withFmtXcodeCompatibility(config) {
  return withPodfile(config, (cfg) => {
    const podfile = cfg.modResults.contents;
    if (podfile.includes(MARKER)) return cfg;
    if (!podfile.includes(REACT_NATIVE_POST_INSTALL)) {
      throw new Error("withFmtXcodeCompatibility: React Native post_install block not found");
    }

    const compatibilitySettings = `${REACT_NATIVE_POST_INSTALL}

    # ${MARKER}: Xcode 26 rejects fmt 11's C++20 consteval parser.
    installer.pods_project.targets.each do |target|
      next unless target.name == 'fmt'

      target.build_configurations.each do |build_config|
        build_config.build_settings['CLANG_CXX_LANGUAGE_STANDARD'] = 'c++17'
      end
    end`;

    cfg.modResults.contents = podfile.replace(
      REACT_NATIVE_POST_INSTALL,
      compatibilitySettings,
    );
    return cfg;
  });
};