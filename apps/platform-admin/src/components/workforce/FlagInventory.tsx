import { getTranslations } from "next-intl/server";
import type { PlatformSession } from "@/lib/auth/claims";
import { readFlagInventory, rolloutGap } from "@/lib/platform-api/flag-inventory";

export async function flagInventoryPanel(session: PlatformSession) {
  const read = await readFlagInventory(session);
  if (!read) return undefined;
  const { rows, state, ...access } = read;
  const t = await getTranslations("platformB.featureFlags");
  const status = await getTranslations("platformB.pipeline");
  const gap = rolloutGap();
  return {
    ...access,
    panel: (
      <section data-state={state}>
        <h2>{t("title")}</h2>
        <p>{t("inventory")}</p>
        {rows?.length ? (
          <details>
            <summary>
              {t("flags")} ({rows.length})
            </summary>
            <table>
              <caption>{t("inventory")}</caption>
              <thead>
                <tr>
                  <th scope="col">{t("flags")}</th>
                  <th scope="col">{status("state")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.key}>
                    <th scope="row">
                      <bdi>{row.key}</bdi>
                    </th>
                    <td>{row.active ? t("enabled") : t("disabled")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        ) : (
          <p role="status">{status(state)}</p>
        )}
        <p data-state={gap.state}>{t("rolloutGap")}</p>
      </section>
    ),
  };
}
