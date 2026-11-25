import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { test } from "node:test";

const { PGlite } = await import(process.env.PGLITE_MODULE ? pathToFileURL(resolve(process.env.PGLITE_MODULE)) : "@electric-sql/pglite");
const migrationDirectory = new URL("../drizzle/", import.meta.url);
const approved = ["0436_staff_audit_ledger", "0437_workforce_authority", "0438_workforce_refunds", "0439_workforce_reports",
  "0440_marketing_consent_intents","0441_staff_evidence_exports","0442_workforce_session_commands","0445_marketing_delivery","0446_enterprise_workforce"];

test("staff migrations apply in registered order, reverse on empty workforce data and preserve existing identities", async () => {
  const db = new PGlite();
  const existing = "804d907e-c798-4ed0-a508-d130bc5858ac";
  try {
    // Minimal pre-existing FK targets; a complete production-schema restore requires separate verification.
    await db.exec(`create table users(id uuid primary key, deactivated_at timestamptz, role text);
      create table sessions(id uuid primary key, user_id uuid references users, provider text, expires_at timestamptz, authenticated_at timestamptz);
      create table security_incidents(id uuid primary key,status text,resolved_at timestamptz,commander_user_id uuid);
      create table invoices(id uuid primary key);`);
    const suppressionSource = await readFile(new URL("0341_email_suppressions.sql", migrationDirectory),"utf8");
    for (const step of suppressionSource.split("--> statement-breakpoint")) if (step.trim()) await db.exec(step);
    await db.query("insert into users values ($1, null,'TEACHER')", [existing]);
    const journal = JSON.parse(await readFile(new URL("meta/_journal.json", migrationDirectory),"utf8"));
    const entries = journal.entries.filter(entry => approved.includes(entry.tag));
    assert.deepEqual(entries.map(entry=>entry.tag), approved);
    assert.ok(entries.every((entry,i)=>i===0 || entry.when>entries[i-1].when));
    async function apply(tag, down) {
      const file = down ? "down/"+tag+".down.sql" : tag+".sql";
      const script = await readFile(new URL(file, migrationDirectory),"utf8");
      await db.transaction(async tx => { for (const chunk of script.split("--> statement-breakpoint")) if (chunk.trim()) await tx.exec(chunk); });
    }
    for(const tag of approved) await apply(tag,false);
    assert.equal((await db.query("select count(*) from workforce_identities")).rows[0].count,0);
    for(const tag of [...approved].reverse()) await apply(tag,true);
    assert.deepEqual((await db.query("select id,role from users")).rows,[{id:existing,role:"TEACHER"}]);
    for(const tag of approved) await apply(tag,false);
    assert.equal((await db.query("select count(*) from workforce_assignments")).rows[0].count,0);
  } finally { await db.close(); }
});
