import { FormEvent, useState } from 'react';
import { CATEGORIES } from '../../lib/categories';
import { supabase } from '../../lib/supabase';
import type { Invitation } from '../../lib/types';

export function saveError(raw: string) {
  const over = raw.match(/over_capacity:(\d+)/);
  if (over) return `Not enough capacity. Only ${over[1]} seat(s) are available for this invitation.`;
  const below = raw.match(/slots_below_claimed:(\d+)/);
  if (below) return `${below[1]} slot(s) are already claimed. Slots cannot go below that.`;
  if (raw.includes('invalid_email')) return 'Contact email is not valid.';
  if (raw.includes('invalid_group')) return 'Enter the Local Organization or group name.';
  return raw;
}

/** Create (no `inv`) or edit an invitation. Calls onSaved with the invitation id. */
export default function InvitationForm({ inv, onSaved, onCancel }: { inv?: Invitation; onSaved: (id: string) => void; onCancel?: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true); setError('');
    const { data, error: err } = await supabase.rpc('admin_save_invitation', {
      p_id: inv?.id ?? null, p_group: String(f.get('group')), p_category: String(f.get('category')),
      p_contact_name: String(f.get('contact_name')), p_contact_email: String(f.get('contact_email')),
      p_slots: Number(f.get('slots')), p_notes: String(f.get('notes')),
    });
    setBusy(false);
    if (err) { setError(saveError(err.message)); return; }
    onSaved(data as string);
  }

  return (
    <form onSubmit={submit} className="card space-y-4">
      <h2 className="text-lg">{inv ? 'Edit invitation' : 'New invitation'}</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label className="label" htmlFor="group">Local Organization / group</label>
          <input id="group" name="group" className="input" required minLength={2} maxLength={160} defaultValue={inv?.group_name} placeholder="e.g. JCI Cebu" /></div>
        <div><label className="label" htmlFor="category">Category</label>
          <select id="category" name="category" className="input" defaultValue={inv?.category ?? 'visiting_chapter'}>
            {CATEGORIES.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select></div>
        <div><label className="label" htmlFor="contact_name">Contact person</label>
          <input id="contact_name" name="contact_name" className="input" maxLength={120} defaultValue={inv?.contact_name ?? ''} /></div>
        <div><label className="label" htmlFor="contact_email">Contact email</label>
          <input id="contact_email" name="contact_email" type="email" className="input" maxLength={200} defaultValue={inv?.contact_email ?? ''} placeholder="Where the link is sent" /></div>
        <div><label className="label" htmlFor="slots">Slots</label>
          <input id="slots" name="slots" type="number" min={1} max={1000} className="input" required defaultValue={inv?.slots ?? 5} /></div>
        <div><label className="label" htmlFor="notes">Notes <span className="font-normal text-muted">(admins only)</span></label>
          <input id="notes" name="notes" className="input" maxLength={1000} defaultValue={inv?.notes ?? ''} /></div>
      </div>
      <p className="text-xs text-muted">The full slot count is held from event capacity while the invitation is active.</p>
      {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
      <div className="flex gap-3">
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : inv ? 'Save changes' : 'Create invitation'}</button>
        {onCancel && <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}
