import { createJourneyPort, type Route } from '@aivo/adult-journeys';
import { describe, expect, it, vi } from 'vitest';

// PR 538 review: family-svc bounds the recipient's invitation listing to the
// open and the newest ended rows. A link that names one invitation by id must
// ask for it by id, or an older invitation reads as "not yours".
const invitationId = '3f1c2b7e-8a4d-4c1e-9b2f-6d5e4c3b2a10';
const learnerId = '7a6b5c4d-3e2f-4a1b-8c9d-0e1f2a3b4c5d';

function openPort(listMyInvitations: (options?: { status?: 'all'; id?: string }) => Promise<unknown>) {
  return createJourneyPort({
    t: (key) => key,
    getSession: async () => ({ principalId: 'synthetic-adult', role: 'caregiver', displayName: 'Synthetic Adult', emailVerified: true }),
    listMyInvitations,
  });
}

describe('adult-workspace invitation lookup by record id', () => {
  it('asks the recipient listing for the named invitation by id and opens it', async () => {
    const listMyInvitations = vi.fn(async () => ({
      invitations: [{ id: invitationId, publicRef: 'ref-1', learnerId, relationship: 'caregiver', status: 'ACCEPTED' }],
    }));
    const route: Route = { screen: 'INV3', recordId: invitationId };

    const result = await openPort(listMyInvitations).load(route);

    expect(listMyInvitations).toHaveBeenCalledWith({ status: 'all', id: invitationId });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.invitations).toMatchObject({ kind: 'notice', recordId: invitationId, revision: 'ref-1', link: 'consumed' });
  });

  it('still matches the id on the rows it gets, so a listing that ignores the filter cannot open another invitation', async () => {
    const listMyInvitations = vi.fn(async () => ({
      invitations: [{ id: '0b1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e', publicRef: 'ref-2', learnerId, relationship: 'caregiver', status: 'PENDING' }],
    }));

    const result = await openPort(listMyInvitations).load({ screen: 'INV3', recordId: invitationId });

    expect(result.ok).toBe(false);
  });
});
