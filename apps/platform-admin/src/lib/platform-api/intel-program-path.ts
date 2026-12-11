import { controlPlaneEnabled } from "@/lib/control-plane";
import { serviceBaseUrl } from "./service-registry";

// The status readers already include this mount. These three legacy readers
// historically relied on an environment-specific path in the service URL.
export function programReadPath(path: `/model-program/${string}`): string {
  if (!controlPlaneEnabled()) return path;
  const base = serviceBaseUrl("model-serving");
  return base?.endsWith("/api/model-serving") ? path : `/api/model-serving${path}`;
}
