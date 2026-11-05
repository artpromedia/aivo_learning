import { createDb } from "./index.js";
import { tenants, users } from "./schema/index.js";
import { sql } from "drizzle-orm";
import crypto from "crypto";
import { assertDemoSeedEnvironment, demoSecret, generateDemoPassword } from "./demo-seed-guard.js";

async function seed() {
  // SEC-3: demo accounts only in an explicitly local environment.
  assertDemoSeedEnvironment("db:seed");
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL not set");
    process.exit(1);
  }
  const db = createDb(url);

  const existing = await db.select().from(tenants).limit(1);
  if (existing.length > 0) {
    console.log("Database already seeded. Skipping.");
    process.exit(0);
  }

  const [tenant] = await db
    .insert(tenants)
    .values({
      name: "AIVO Demo Family",
      type: "B2C_FAMILY",
    })
    .returning();

  // SEC-3: no fixed admin password — generated per seed (AIVO_DEMO_ADMIN_PASSWORD
  // pins it for a reproducible local run). db:seed:demo re-hashes it with argon2.
  const adminPassword = demoSecret("AIVO_DEMO_ADMIN_PASSWORD", generateDemoPassword);
  const passwordHash = crypto.createHash("sha256").update(adminPassword).digest("hex");

  await db.insert(users).values({
    tenantId: tenant.id,
    email: "admin@aivo.dev",
    passwordHash,
    name: "AIVO Admin",
    role: "PLATFORM_ADMIN",
    emailVerified: true,
  });

  console.log("Seed complete. Tenant:", tenant.id);
  console.log("admin@aivo.dev password (this seed only):", adminPassword);
  process.exit(0);
}

seed().catch(console.error);
