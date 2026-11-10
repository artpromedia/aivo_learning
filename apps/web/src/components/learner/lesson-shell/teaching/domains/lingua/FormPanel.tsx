"use client";
import type { LinguaState } from "./types";

export function FormPanel({ form, caption }: { form: NonNullable<LinguaState["display"]["form"]>; caption?: string }) {
  return <div className="min-w-0 space-y-3 break-words" lang="en" data-testid="lingua-form">
    <p lang="es" className="whitespace-pre-line" data-testid="lingua-form-context">{form.context}</p>
    {!caption?.includes(form.intention) && <p>{form.intention}</p>}
    <p lang="es" data-testid="lingua-form-cue">{form.cue}</p>
    <p data-testid="lingua-form-link">{form.link}</p>
    {form.sentence && <div className="min-w-0 space-y-2 rounded-lg border p-3">
      <p lang="es" data-testid="lingua-form-sentence">{form.sentence}</p>
      <p lang="es" data-testid="lingua-form-focus"><strong>{form.focus}</strong></p>
    </div>}
    <p data-testid="lingua-form-features">{form.features}</p>
  </div>;
}
