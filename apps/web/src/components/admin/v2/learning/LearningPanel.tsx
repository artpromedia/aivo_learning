import Link from "next/link";
import { readMastery } from "./readMastery";
import { learningCopy } from "./labels";
import { MasteryTable } from "./MasteryTable";
import styles from "./learning.module.css";

type Props = { role: string; locale: string; school?: string };

export async function LearningPanel({ role, locale, school }: Props) {
  const copy = learningCopy(locale);
  const result = await readMastery(role, school);
  if (result.state === "permission_limited")
    return <p role="status">{copy.permission_limited}</p>;
  const district = role === "district_admin";
  return (
    <div className={styles.split}>
      <section className={styles.card} aria-labelledby="mastery-title">
        <h2 id="mastery-title">{copy.title}</h2>
        {result.state !== "ready" ? (
          <p role="status">{copy[result.state]}</p>
        ) : (
          <>
            <div className={styles.meta}>
              <span>{copy.source}</span>
              <time dateTime={result.generatedAt}>
                {new Intl.DateTimeFormat(locale, {
                  dateStyle: "medium",
                  timeStyle: "short",
                  timeZone: "UTC",
                }).format(new Date(result.generatedAt))}{" "}
                UTC
              </time>
              {result.delayed && <strong>{copy.delayed}</strong>}
              {result.partial && <strong>{copy.partial}</strong>}
            </div>
            <p>{copy.explain}</p>
            <MasteryTable
              copy={copy}
              locale={locale}
              rows={result.rows}
              district={district}
            />
          </>
        )}
      </section>
      <div className={styles.aside}>
        <section className={styles.card}>
          <h2>{copy.progress}</h2>
          <strong>{copy.unavailable}</strong>
          <p>{copy.limits}</p>
        </section>
        <section className={styles.card}>
          <h2>{copy.lesson}</h2>
          <p>{copy.quality}</p>
          {district && (
            <Link href="/admin/district/corrections">{copy.review}</Link>
          )}
        </section>
      </div>
    </div>
  );
}
