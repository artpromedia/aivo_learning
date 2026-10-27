import { EmptyState } from "@/components/states/EmptyState";

export default async function TeacherAccessPage({
  searchParams,
}: {
  searchParams: Promise<{ learner?: string; grant?: string }>;
}) {
  const params = await searchParams;
  return (
    <EmptyState
      title="Teacher access notice is unavailable"
      body={`The exact access record could not be read for learner ${params.learner ?? "unknown"} and grant ${params.grant ?? "unknown"}. No other learner or grant was opened.`}
    />
  );
}
