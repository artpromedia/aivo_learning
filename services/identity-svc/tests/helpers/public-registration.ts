import assert from "node:assert/strict";
import { eq } from "drizzle-orm";

export function assertCheckEmail(res: any): void {
  assert.equal(res.statusCode, 200, res.body);
  assert.deepEqual(res.json(), { status: "check_email" });
  assert.equal(res.headers["cache-control"], "no-store");
  assert.equal(res.headers["set-cookie"], undefined);
}

/** Test-only read through the private, synthetic fixture mailbox. */
export async function proveRegistration(app: any, email: string): Promise<void> {
  const { emailOutbox } = await import("@aivo/db");
  const [letter] = await app.db.select().from(emailOutbox).where(eq(emailOutbox.toEmail, email.toLowerCase()));
  const token = new URL(letter.templateModel.verifyUrl).searchParams.get("token");
  assert.ok(token);
  const result = await app.inject({ method: "POST", url: "/api/auth/verify-email", payload: { token } });
  assert.equal(result.statusCode, 200, result.body);
}
