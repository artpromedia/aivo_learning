import { getCurrentUser } from '@/lib/auth/session';
import { notFound, redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function StudioSlicePreviewPage() {
  if (process.env.NODE_ENV !== 'development' || process.env.AIVO_STUDIO_PREVIEW !== '1') notFound();
  if (!await getCurrentUser()) redirect('/signin');
  const { default: StudioSlicePreview } = await import('./StudioSlicePreview');
  return <StudioSlicePreview />;
}
