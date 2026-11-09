import { createRoot } from "react-dom/client";
import App from "./App";
import { activateLocale, resolveLocale } from "@/next-compat/runtime";
import "./index.css";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
const path = window.location.pathname.slice(BASE.length) || "/";

void activateLocale(resolveLocale(path)).then(() => {
  createRoot(document.getElementById("root")!).render(<App />);
});
