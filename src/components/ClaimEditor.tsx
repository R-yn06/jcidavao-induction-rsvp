import { FormEvent, useState } from 'react';
import { getEditorName, saveEditorName } from '../lib/editor';
import { supabase } from '../lib/supabase';
import type { PublicChapter, PublicClaimant } from '../lib/types';
import ChapterSelect, { LockedChapter } from './ChapterSelect';

type Claimant = PublicClaimant;

/** Inline edit / cancel panel for one claim, used by anyone holding the invitation link. */
export default function ClaimEditor({ inviteId, code, shortCode, claimant, chapters, chapterLocked = false, invitationType, mode, onDone, onClose, errorText }: {
  inviteId: string; code: string; claimant: Claimant; chapters: PublicChapter[]; chapterLocked?: boolean;
  shortCode?: string; invitationType?: 'chapter' | 'individual'; mode: 'edit' | 'cancel';
  onDone: (message: string) => void; onClose: () => void; errorText: (raw: string) => string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [name, setName] = useState(claimant.name);
  const [email, setEmail] = useState(claimant.email);
  const personChanged = name.trim().toLowerCase() !== claimant.name.toLowerCase() || email.trim().toLowerCase() !== claimant.email.toLowerCase();

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const editor = String(f.get('editor')).trim();
    saveEditorName(editor);
    setBusy(true); setError('');
    if (mode === 'cancel') {
      const { error: err } = await supabase.rpc(shortCode ? 'cancel_invitation_claim_short' : 'cancel_invitation_claim', {
        ...(shortCode ? { p_short_code: shortCode } : { p_id: inviteId, p_code: code }),
        p_reservation: claimant.id, p_editor: editor, p_reason: String(f.get('reason') ?? ''),
      });
      setBusy(false);
      if (err) { setError(errorText(err.message)); return; }
      onDone(`${claimant.name}'s slot was cancelled and is open again.`);
      return;
    }
    const { data, error: err } = await supabase.rpc(shortCode ? 'edit_invitation_claim_short' : 'edit_invitation_claim', {
      ...(shortCode ? { p_short_code: shortCode } : { p_id: inviteId, p_code: code }),
      p_reservation: claimant.id, p_editor: editor,
      p_name: name, p_email: email, p_position: String(f.get('position')), p_chapter: String(f.get('chapter') ?? ''),
      p_chapter_id: String(f.get('chapter_id') ?? '') || null,
      p_mobile: String(f.get('mobile')), p_messenger: String(f.get('messenger')),
    });
    setBusy(false);
    if (err) { setError(errorText(err.message)); return; }
    const r = data as { changed: boolean; needs_review: boolean };
    onDone(!r.changed ? 'Nothing was changed.'
      : r.needs_review ? 'Saved. Because the attendee changed, the previous QR ticket no longer works. The new attendee gets a ticket after JCI Davao approves.'
      : 'Changes saved.');
  }

  const savedEditor = getEditorName();

  return (
    <form onSubmit={submit} className="mt-3 space-y-3 rounded-lg border border-line bg-mist p-4">
      <div>
        <label className="label" htmlFor={`editor-${claimant.id}`}>Your name <span className="font-normal text-muted">(shown in the history)</span></label>
        <input id={`editor-${claimant.id}`} name="editor" className="input" required minLength={2} maxLength={120} defaultValue={savedEditor} autoComplete="name" />
      </div>
      {mode === 'cancel' ? (
        <>
          <div><label className="label" htmlFor={`reason-${claimant.id}`}>Reason <span className="font-normal text-muted">(optional)</span></label>
            <input id={`reason-${claimant.id}`} name="reason" className="input" maxLength={300} placeholder="e.g. wrong person, can no longer attend" /></div>
          <p className="text-sm text-muted">This frees the slot so someone else can claim it. Any QR ticket already sent to {claimant.name} stops working.</p>
        </>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="label" htmlFor={`name-${claimant.id}`}>Full name</label>
              <input id={`name-${claimant.id}`} className="input" required minLength={2} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></div>
            <div><label className="label" htmlFor={`email-${claimant.id}`}>Email</label>
              <input id={`email-${claimant.id}`} type="email" className="input" required maxLength={200} value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          </div>
          <p className="text-xs text-muted">
            {personChanged
              ? 'You are replacing the attendee. Fill in all of the new person\'s details below. Their RSVP will be reviewed again, and any QR ticket already sent stops working.'
              : 'Leave a field blank to keep what is on file. Mobile and Messenger are not shown here for privacy.'}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="label" htmlFor={`position-${claimant.id}`}>Position</label>
              <input id={`position-${claimant.id}`} name="position" className="input" maxLength={120} required={personChanged} placeholder={personChanged ? '' : 'Keep current'} /></div>
            {invitationType !== 'individual' && <div><label className="label" htmlFor={`chapter-${claimant.id}`}>Chapter</label>
              {chapterLocked
                ? <LockedChapter id={`chapter-${claimant.id}`} name={claimant.chapter} />
                : <ChapterSelect id={`chapter-${claimant.id}`} chapters={chapters} keepLabel={`Keep current (${claimant.chapter})`} />}</div>}
            <div><label className="label" htmlFor={`mobile-${claimant.id}`}>Mobile number</label>
              <input id={`mobile-${claimant.id}`} name="mobile" type="tel" className="input" maxLength={25} pattern="\+?[0-9][0-9 ()\-]{6,24}" required={personChanged} placeholder={personChanged ? '0917 123 4567' : 'Keep current'} /></div>
            <div><label className="label" htmlFor={`messenger-${claimant.id}`}>Messenger link <span className="font-normal text-muted">(optional)</span></label>
              <input id={`messenger-${claimant.id}`} name="messenger" type="url" className="input" maxLength={300} placeholder={personChanged ? 'https://m.me/yourname' : 'Keep current'} /></div>
          </div>
        </>
      )}
      {error && <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
      <div className="flex gap-2">
        <button className={`btn ${mode === 'cancel' ? 'btn-danger' : 'btn-primary'}`} disabled={busy}>
          {busy ? 'Saving…' : mode === 'cancel' ? 'Cancel this slot' : 'Save changes'}</button>
        <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>Close</button>
      </div>
    </form>
  );
}
