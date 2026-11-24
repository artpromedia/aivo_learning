import 'server-only';
import type { SessionData } from '@/lib/auth/session';
import type { WebAdultSession } from './AdultWorkspace';

export async function webAdultSession(session: SessionData): Promise<WebAdultSession | null> {
  const { role } = session;
  if (role !== 'parent' && role !== 'caregiver' && role !== 'teacher' && role !== 'therapist') return null;
  let emailVerified = false;
  // The legacy session does not expose email verification. An email string is insufficient.
  if (session.provider === 'clerk' && session.clerk && session.email) {
    try {
      const { currentUser } = await import('@clerk/nextjs/server');
      const user = await currentUser();
      emailVerified = Boolean(user && user.id === session.clerk.subject && user.emailAddresses.some(
        address => address.emailAddress.trim().toLowerCase() === session.email!.trim().toLowerCase()
          && address.verification?.status === 'verified',
      ));
    } catch {
      emailVerified = false;
    }
  }
  return { role, principalId: session.userId, tenantId: session.tenantId, provider: session.provider, displayName: session.name?.trim() || 'My account', emailVerified };
}
