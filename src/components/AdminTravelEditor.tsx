import { useCallback, useEffect, useState } from 'react';
import { inviteErrorText } from '../lib/inviteErrors';
import { isTravelling } from '../lib/regions';
import { supabase } from '../lib/supabase';
import type { PublicInvitation } from '../lib/types';
import Travel, { adminTravelApi } from './invite/Travel';

/**
 * Admin editor for an invitation's (or public RSVP's) flights and accommodation.
 * Uses the same forms guests see, saved through the admin-only database functions.
 */
export default function AdminTravelEditor({ invitationId, onChanged }: { invitationId: string; onChanged?: () => void }) {
  const [inv, setInv] = useState<PublicInvitation | null>(null);
  const [error, setError] = useState('');
  const [show, setShow] = useState(false);

  const load = useCallback(async () => {
    const { data, error: e } = await supabase.rpc('admin_get_invitation', { p_invitation: invitationId });
    if (e || !data) { setError(e ? inviteErrorText(e.message) : 'Travel details could not be loaded.'); return; }
    const d = data as Partial<PublicInvitation>;
    setInv({
      ...d, invitation_type: d.invitation_type ?? 'chapter', claimants: d.claimants ?? [],
      flights: d.flights ?? [], stays: (d.stays ?? []).map((s) => ({ ...s, accommodation_type: s.accommodation_type ?? 'other' })),
      history: d.history ?? [], chapters: d.chapters ?? [],
    } as PublicInvitation);
  }, [invitationId]);
  useEffect(() => { void load(); }, [load]);

  if (error) return <p className="card text-sm text-red-700" role="alert">{error}</p>;
  if (!inv) return <p className="card text-sm text-muted">Loading travel…</p>;

  const local = !isTravelling(inv.region);
  const empty = inv.flights.length === 0 && inv.stays.length === 0;
  if (local && empty && !show) {
    return (
      <div className="card flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">Davao Region: guests are not asked for travel details.</p>
        <button className="btn btn-ghost" onClick={() => setShow(true)}>Add travel anyway</button>
      </div>
    );
  }
  return (
    // The guest forms use the dark site theme; "gala" applies it inside the admin page.
    <div className="gala rounded-2xl bg-mist p-3 text-ink sm:p-4">
      <Travel inv={inv} api={adminTravelApi(invitationId)} errorText={inviteErrorText}
        onChanged={() => { void load(); onChanged?.(); }} />
    </div>
  );
}
