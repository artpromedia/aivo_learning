/**
 * The anonymous option source — no account, tenant or policy data; publicly cacheable;
 * localized exonyms; never empty. This endpoint is what makes "a 401 from the account API
 * means anonymous mode, not a broken picker" true on every public surface.
 */
import { describe, it, expect } from "vitest";
import { SUPPORTED_LOCALES } from "@aivo/i18n-contract";
import { localeOptionSchema } from "@aivo/i18n-contract/schema";
import { GET } from "../locale-options/route";

const call = async (query = "") => {
  const res = GET(new Request(`http://localhost/api/public/locale-options${query}`));
  const body = (await res.json()) as { status: string; data: { options: unknown[] } };
  return { res, body };
};

describe("GET /api/public/locale-options", () => {
  it("answers every supported locale, contract-shaped, without any auth", async () => {
    const { res, body } = await call();
    expect(res.status).toBe(200);
    expect(body.status).toBe("ok");
    expect(body.data.options).toHaveLength(SUPPORTED_LOCALES.length);
    for (const option of body.data.options) {
      // Contract-schema-valid rows: tags, endonyms, direction, readiness, disabledReason.
      expect(() => localeOptionSchema.parse(option)).not.toThrow();
    }
  });

  it("is publicly cacheable — safe because it carries no account or tenant data", async () => {
    const { res, body } = await call();
    expect(res.headers.get("Cache-Control")).toContain("public");
    const serialized = JSON.stringify(body);
    for (const forbidden of ["tenant", "organizationPolicy", "userId", "capabilities"]) {
      expect(serialized).not.toContain(forbidden);
    }
  });

  it("localizes the exonym line to displayLocale and falls back for junk", async () => {
    const { body: es } = await call("?displayLocale=es");
    const de = (es.data.options as Array<{ tag: string; displayName: string }>).find(
      (o) => o.tag === "de",
    )!;
    expect(de.displayName.toLowerCase()).toContain("alem");

    const { res } = await call("?displayLocale=xx-junk");
    expect(res.status).toBe(200);
  });

  it("never marks an anonymous row org-disabled", async () => {
    const { body } = await call();
    for (const option of body.data.options as Array<{ enabledForOrg: boolean }>) {
      expect(option.enabledForOrg).toBe(true);
    }
  });
});
