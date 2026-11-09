import { spawn } from "node:child_process";
import { platformRuntime, serviceDatabaseUrl } from "./platform-runtime.mjs";

const env = platformRuntime();
if (env.NODE_ENV !== "production") env.DATABASE_URL = serviceDatabaseUrl(env.DATABASE_URL);
const services = [["identity-svc", 3011], ["admin-svc", 3012], ["billing-svc", 3013]];
const children = [];
let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill("SIGTERM");
  setTimeout(() => process.exit(code), 1500).unref();
}
for (const [name, port] of services) {
  const child = spawn("pnpm", ["--filter", `@aivo/${name}`, "run", "dev"], {
    env: { ...env, PORT: String(port) }, stdio: "inherit",
  });
  children.push(child);
  child.on("exit", code => {
    if (!stopping) {
      console.error(`${name} exited (${code}); stopping dependent platform services.`);
      stop(code || 1);
    }
  });
}
process.on("SIGTERM", () => stop());
process.on("SIGINT", () => stop());
