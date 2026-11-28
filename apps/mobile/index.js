import { releaseNative } from "./src/launch/nativeLaunch";
import { View } from "react-native";
import { registerRootComponent } from "expo";
import * as React from "react";
import App from "./App";

let Root = App;
if (__DEV__ && process.env.EXPO_PUBLIC_DESIGN_GALLERY === "adaptive-approvals") {
  const Gallery = React.lazy(async () => {
    const { default: AdaptiveApprovalsApp } = await import("./src/design-gallery/AdaptiveApprovalsApp");
    return { default: () => React.createElement(View, { style: { flex: 1 }, onLayout: releaseNative }, React.createElement(AdaptiveApprovalsApp)) };
  });
  Root = function AdaptiveGalleryRoot() {
    return React.createElement(React.Suspense, { fallback: null }, React.createElement(Gallery));
  };
}
registerRootComponent(Root);
