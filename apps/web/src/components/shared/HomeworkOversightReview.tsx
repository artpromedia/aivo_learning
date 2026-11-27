"use client";

import { useState } from "react";
import { useLocale } from "next-intl";
import { getHomeworkArtifact, listHomework } from "@/lib/api";
import { getHomeworkOversight, setHomeworkTeacherSharing, homeworkBalanceLabel, homeworkPhotoUri, homeworkReviewLabels } from "@/lib/api/homework-oversight";
import { useResult } from "@/lib/api/useResult";
import { Button } from "@/components/primitives/Button";

function OriginalPhoto({ assignmentId }: { assignmentId: string }) {
  const text = homeworkReviewLabels(useLocale());
  const photo = useResult(() => getHomeworkArtifact(assignmentId), [assignmentId]);
  if (photo.status === "loading") return <p role="status">{text.loading}</p>;
  const src = homeworkPhotoUri(photo.data);
  if (!src) return <p role="alert">{text.imageError} <Button size="sm" onClick={photo.reload}>{text.retry}</Button></p>;
  // The authenticated artifact is inline. It must never pass through a public image optimizer.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={text.photo} className="h-auto max-h-96 max-w-full object-contain" />;
}

function Review({ assignmentId }: { assignmentId: string }) {
  const locale = useLocale();
  const text = homeworkReviewLabels(locale);
  const format = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });
  const result = useResult(() => getHomeworkOversight(assignmentId), [assignmentId]);
  const [showPhoto, setShowPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  async function changeSharing(shared: boolean) {
    setSaving(true);
    setSaveFailed(false);
    try {
      const change = await setHomeworkTeacherSharing(assignmentId, shared);
      if (change.status === "success") result.reload();
      else setSaveFailed(true);
    } catch {
      setSaveFailed(true);
    } finally {
      setSaving(false);
    }
  }
  if (result.status === "loading") return <p role="status">{text.loading}</p>;
  if (result.status === "error" || !result.data) return <p role="alert">{result.error?.code.includes("403") || result.error?.code === "learner_access_denied" ? text.denied : text.failure} <Button size="sm" onClick={result.reload}>{text.retry}</Button></p>;
  const data = result.data;
  return <section aria-label={text.title} className="space-y-3 rounded-card border border-subtle bg-surface p-4 text-sm text-ink">
    <p>{text.uploaded} · <time dateTime={data.createdAt}>{format.format(new Date(data.createdAt))}</time></p>
    <h3 className="font-bold">{text.problems}</h3>
    {data.problems.length ? <ol className="list-decimal space-y-1 pl-5">{data.problems.map((problem, i) => <li key={i}>{problem}</li>)}</ol> : <p>{text.noProblems}</p>}
    {data.hasPhoto && <><Button variant="secondary" size="sm" onClick={() => setShowPhoto(!showPhoto)} aria-expanded={showPhoto}>{text.photo}</Button>{showPhoto && <OriginalPhoto assignmentId={assignmentId} />}</>}
    <h3 className="font-bold">{text.help}</h3>
    {!data.sessions.length && <p>{text.noSessions}</p>}
    {data.sessions.map((session) => <div key={session.id} className="space-y-1">
      <time dateTime={session.startedAt}>{format.format(new Date(session.startedAt))}</time>
      {session.hints.length ? <ul className="list-disc pl-5">{session.hints.map((hint, i) => <li key={i}>{hint.item && `${hint.item}. `}{hint.text}</li>)}</ul> : <p>{text.noHints}</p>}
      <p>{session.solutionReveals > 0 ? text.shown : text.withheld}</p>
    </div>)}
    {data.balance && <Button variant="secondary" size="sm" disabled={saving || result.isFetching} onClick={() => void changeSharing(!data.sharedWithTeachers)}>{data.sharedWithTeachers ? text.revoke : text.share}</Button>}
    {saveFailed && <p role="alert">{text.shareFailed}</p>}
    {data.balance && <p>{text.minutes} · {homeworkBalanceLabel(data.balance, locale)}</p>}
  </section>;
}

export function HomeworkReviewButton({ assignmentId }: { assignmentId: string }) {
  const text = homeworkReviewLabels(useLocale());
  const [open, setOpen] = useState(false);
  return <div className="w-full space-y-2"><Button variant="secondary" size="sm" onClick={() => setOpen(!open)} aria-expanded={open}>{text.title}</Button>{open && <Review key={assignmentId} assignmentId={assignmentId} />}</div>;
}

export function TeacherHomeworkReviews({ learnerId }: { learnerId: string }) {
  const locale = useLocale();
  const text = homeworkReviewLabels(locale);
  const records = useResult(() => listHomework(learnerId), [learnerId]);
  if (records.status === "loading") return <p role="status">{text.loading}</p>;
  if (records.status === "error") return <p role="status">{records.error?.code.includes("403") || records.error?.code === "learner_access_denied" ? text.denied : text.failure} <Button size="sm" onClick={records.reload}>{text.retry}</Button></p>;
  return <section className="space-y-3"><h2 className="font-bold">{text.title}</h2>
    {!records.data?.length && <p>{text.noSessions}</p>}
    {records.data?.map((row) => <div key={row.id} data-testid={`teacher-uploaded-homework-${row.id}`}>{row.subject} · {new Date(row.createdAt).toLocaleDateString(locale)}<HomeworkReviewButton assignmentId={row.id} /></div>)}
  </section>;
}
