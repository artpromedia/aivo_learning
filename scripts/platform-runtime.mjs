import fs from "node:fs";
import path from "node:path";
import { generateKeyPairSync, hkdfSync } from "node:crypto";
let root = process.cwd();
while (!fs.existsSync(path.join(root, "pnpm-workspace.yaml"))) {
  const parent = path.dirname(root);
  if (parent === root) throw new Error("Cannot locate the platform workspace.");
  root = parent;
}

/** Application runtime configuration, never a replacement for production secrets. */
export function platformRuntime(environment = process.env) {
  const env = { ...environment };
  if (env.NODE_ENV === "production") return env;
  if (!env.SESSION_SECRET) throw new Error("SESSION_SECRET is required for local platform services.");
  const derive = context => Buffer.from(hkdfSync("sha256", env.SESSION_SECRET, "aivo-local-platform", context, 32)).toString("hex");
  for (const key of ["AUTH_SECRET", "COOKIE_SECRET", "PLATFORM_SESSION_KEY", "INTERNAL_SERVICE_KEY", "INTERNAL_SERVICE_TOKEN", "AIVO_INTERNAL_SECRET"]) {
    env[key] ||= derive(key);
  }
  const keyDir = path.join(root, ".local", "platform-jwt");
  fs.mkdirSync(keyDir, { recursive: true, mode: 0o700 });
  const privateFile = path.join(keyDir, "private.pem");
  const publicFile = path.join(keyDir, "public.pem");
  if (!fs.existsSync(privateFile) || !fs.existsSync(publicFile)) {
    const keys = generateKeyPairSync("rsa", {
      modulusLength: 2048,
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
      publicKeyEncoding: { type: "spki", format: "pem" },
    });
    fs.writeFileSync(privateFile, keys.privateKey, { mode: 0o600 });
    fs.writeFileSync(publicFile, keys.publicKey, { mode: 0o600 });
  }
  env.JWT_PRIVATE_KEY ||= fs.readFileSync(privateFile, "utf8");
  env.JWT_PUBLIC_KEY ||= fs.readFileSync(publicFile, "utf8");
  env.JWT_KEY_DIR = keyDir;
  env.IDENTITY_SVC_URL ||= "http://127.0.0.1:3011";
  env.ADMIN_SVC_URL ||= "http://127.0.0.1:3012";
  env.BILLING_SVC_URL ||= "http://127.0.0.1:3013";
  env.SERVICE_HOST = "127.0.0.1";
  return env;
}

/** Keep canonical UUID service data separate from the imported web BFF schema. */
export function serviceDatabaseUrl(url) {
  if (!url) throw new Error("DATABASE_URL is required.");
  const parsed = new URL(url);
  parsed.searchParams.set("options", "-c search_path=aivo_platform,pg_catalog");
  return parsed.toString();
}
