import { registerRootComponent } from "expo";
import * as React from "react";
import App from "./App";

let Root = App;
if (__DEV__ && process.env.EXPO_PUBLIC_DESIGN_GALLERY === "adaptive-approvals") {
  const Gallery = React.lazy(() => import("./src/design-gallery/AdaptiveApprovalsApp"));
  Root = function AdaptiveGalleryRoot() {
    return React.createElement(React.Suspense, { fallback: null }, React.createElement(Gallery));
  };
}
registerRootComponent(Root);
