import IepInputRequestClient from "@/components/therapist/IepInputRequestClient";

export default async function TherapistIepInputPage({ params }: { params: Promise<{ requestId: string }> }) {
  const { requestId } = await params;
  return <IepInputRequestClient requestId={requestId} />;
}
