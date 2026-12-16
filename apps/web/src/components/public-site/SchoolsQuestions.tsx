"use client";

import Link from "next/link";
import { useState } from "react";
import { support } from "@/components/gate3/institutionsContent";
import styles from "./Schools.module.css";

export function SchoolQuestions() {
  const [ids, setIds] = useState<string[]>([]);
  return (
    <fieldset className={styles.questions}>
      <legend>Choose questions to review in the school request.</legend>
      {support.map(({ id, label, question }) => (
        <label key={id}>
          <input
            type="checkbox"
            checked={ids.includes(id)}
            onChange={() => setIds((previous) => previous.includes(id)
              ? previous.filter((item) => item !== id)
              : [...previous, id])}
          />
          <span><strong>{label}</strong>{question}</span>
        </label>
      ))}
      <p aria-live="polite">{ids.length} of {support.length} selected</p>
      <Link
        className={styles.primary}
        href={`/institutions/discovery?questions=${ids.join(",")}#intake`}
        aria-disabled={ids.length ? undefined : true}
        tabIndex={ids.length ? undefined : -1}
        onClick={(event) => { if (!ids.length) event.preventDefault(); }}
      >
        Use selected questions
      </Link>
    </fieldset>
  );
}
