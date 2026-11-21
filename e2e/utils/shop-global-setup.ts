import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { shopSql } from "./shop";

// E2E_SHOP_ADMIN_URL is for a local Postgres administrator with CREATEDB/CREATEROLE.
// Without it, use the local Linux peer-authenticated postgres account.
function adminSql(sql: string): string {
  const url = process.env.E2E_SHOP_ADMIN_URL;
  if (url && !["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname)) {
    throw new Error("Shop browser setup only provisions local PostgreSQL.");
  }
  const args = [
    "-X", "-v", "ON_ERROR_STOP=1", "-At",
    ...(url ? ["-d", url] : ["-h", "/var/run/postgresql", "-p", "5432", "-U", "postgres", "-d", "postgres"]),
  ];
  return execFileSync(url ? "psql" : "sudo", url ? args : ["-n", "-u", "postgres", "psql", ...args], {
    input: sql,
    encoding: "utf8",
    env: { ...process.env, PGSSLMODE: "disable" },
  }).trim();
}

export default function globalSetup() {
  if (!adminSql("SELECT 1 FROM pg_roles WHERE rolname='aivo_shop_e2e'")) {
    adminSql("CREATE ROLE aivo_shop_e2e LOGIN PASSWORD 'shop_browser_test_only'");
  }
  if (!adminSql("SELECT 1 FROM pg_database WHERE datname='aivo_shop_e2e'")) {
    adminSql("CREATE DATABASE aivo_shop_e2e OWNER aivo_shop_e2e");
  }
  shopSql(readFileSync(path.join(__dirname, "../../apps/shop/db/001_shop.sql"), "utf8"));
}
