import { execFileSync } from "node:child_process";

export const shopPort = Number(process.env.E2E_SHOP_PORT ?? 3310);
export const shopBaseURL = `http://127.0.0.1:${shopPort}`;
export const shopDatabaseURL =
  "postgres://aivo_shop_e2e:shop_browser_test_only@127.0.0.1:5432/aivo_shop_e2e";
export const shopCookieSecret = "sk_test_shop_browser_only_not_a_credential";

export function shopSql(sql: string): string {
  return execFileSync("psql", ["-X", "-v", "ON_ERROR_STOP=1", "-At", shopDatabaseURL], {
    input: sql,
    encoding: "utf8",
    env: { ...process.env, PGSSLMODE: "disable" },
  }).trim();
}

export const { sealOrderToken, orderCookieName } = require("../../apps/shop/src/lib/order-status.mjs") as {
  sealOrderToken: (id: string, env: { STRIPE_SECRET_KEY: string }) => string;
  orderCookieName: (id: string) => string;
};
