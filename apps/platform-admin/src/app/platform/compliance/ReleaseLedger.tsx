import { useTranslations } from "next-intl";
import type { D05Read } from "@/lib/platform-api/d05-read-state";
import {
  releaseStage,
  type ReleaseBlockers,
  type ReleaseCandidate,
  type ReleaseCandidates,
} from "@/lib/platform-api/release-evidence";

export function ReleaseLedger({
  candidates,
  selected,
  blockers,
}: {
  candidates: D05Read<ReleaseCandidates>;
  selected?: ReleaseCandidate;
  blockers?: D05Read<ReleaseBlockers>;
}) {
  const t = useTranslations("d05Operations");
  return (
    <section className="my-6 space-y-3 text-sm">
      <h2 className="text-lg font-bold">{t("releaseLedger")}</h2>
      <p>{t("noCiSubstitute")}</p>
      {candidates.state === "ok" ? (
        candidates.data.candidates.length ? (
          <form
            action="/platform/compliance"
            method="get"
            className="flex flex-wrap items-end gap-2"
          >
            <label>
              {t("candidate")}
              <select
                name="candidate"
                defaultValue={selected?.id ?? ""}
                className="ml-2 max-w-full rounded border p-2"
              >
                <option value="">—</option>
                {candidates.data.candidates.map((candidate) => (
                  <option value={candidate.id} key={candidate.id}>
                    {candidate.id} · {candidate.gitSha}
                  </option>
                ))}
              </select>
            </label>
            <button className="rounded border p-2" type="submit">
              {t("submit")}
            </button>
          </form>
        ) : (
          <p role="status">{t("noEvidence")}</p>
        )
      ) : (
        <p role="status">
          {t(
            candidates.state === "permission_limited"
              ? "permission"
              : "releaseUnavailable",
          )}
        </p>
      )}
      {selected ? (
        <>
          <p className="break-all">
            {selected.id} · {selected.gitSha} · {selected.createdAt}
          </p>
          <pre className="whitespace-pre-wrap break-words">
            {JSON.stringify(selected.digests, null, 2)}
          </pre>
          {blockers?.state === "ok" ? (
            (["staging", "production"] as const).map((stage) => {
              const result = releaseStage(
                selected,
                blockers.data,
                stage,
                blockers.readAt,
              );
              return (
                <article key={stage} className="space-y-2 rounded border p-4">
                  <h3>
                    {stage} — {t(`releaseStates.${result.state}`)}
                  </h3>
                  {result.missing.length ? (
                    <p role="status">
                      {t("missingKinds")}: {result.missing.join(", ")}
                    </p>
                  ) : null}
                  <ul>
                    {result.blockers.map((item) => (
                      <li className="my-3 break-words" key={item.id}>
                        <p>
                          {item.kind} — {t(`releaseStates.${item.assessment}`)}
                        </p>
                        <p>
                          {item.scope} · {item.owner ?? "—"}
                        </p>
                        <p>
                          {item.source.system} · {item.source.ref} ·{" "}
                          {item.source.url ?? "—"}
                        </p>
                        <p>
                          {item.observedAt} · {item.expiresAt ?? "—"}
                        </p>
                        <p>{item.detail}</p>
                      </li>
                    ))}
                  </ul>
                  <p>{blockers.data.asOf}</p>
                </article>
              );
            })
          ) : (
            <p role="status">
              {t(
                blockers?.state === "permission_limited"
                  ? "permission"
                  : "releaseUnavailable",
              )}
            </p>
          )}
        </>
      ) : candidates.state === "ok" && candidates.data.candidates.length ? (
        <p role="status">{t("selectCandidate")}</p>
      ) : null}
    </section>
  );
}
