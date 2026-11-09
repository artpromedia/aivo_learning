import { createRoot } from "react-dom/client";
import App from "./App";
import { installApiBase } from "@/lib/api-base";
import { installAnchorRebase } from "@/next-compat/anchors";
import { activateLocale, resolveLocale } from "@/next-compat/runtime";
import "./index.css";

// Every same-origin /api/* request (BFF, auth, support-view) is served by the
// API server under the artifact base: /control-plane/api/*.
installApiBase();
installAnchorRebase();

void activateLocale(resolveLocale()).then(() => {
  createRoot(document.getElementById("root")!).render(<App />);
});
