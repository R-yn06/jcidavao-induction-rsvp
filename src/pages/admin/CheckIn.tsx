import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import CameraScanner from '../../components/CameraScanner';
import { fmtStamp } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import type { CheckinResult } from '../../lib/types';

const LOOK: Record<CheckinResult['result'], [string, string]> = {
  admitted: ['ADMIT', 'border-green-600 bg-green-50 text-green-800'],
  already_used: ['ALREADY CHECKED IN', 'border-orange bg-orange/10 text-[#a8590c]'],
  revoked: ['TICKET REVOKED', 'border-red-400 bg-red-50 text-red-800'],
  invalid: ['INVALID TICKET', 'border-red-400 bg-red-50 text-red-800'],
};

export default function CheckIn() {
  const input = useRef<HTMLInputElement>(null);
  const busy = useRef(false);
  const [res, setRes] = useState<CheckinResult | null>(null);
  const [error, setError] = useState('');
  const [log, setLog] = useState<(CheckinResult & { at: string })[]>([]);
  const [counts, setCounts] = useState({ in: 0, total: 0 });
  const [checking, setChecking] = useState(false);
  const [mode, setMode] = useState<'device' | 'camera'>(() => { try { return localStorage.getItem('jci-scan-mode') === 'camera' ? 'camera' : 'device'; } catch { return 'device'; } });
  function chooseMode(m: 'device' | 'camera') {
    setMode(m);
    try { localStorage.setItem('jci-scan-mode', m); } catch { /* ignore */ }
    if (m === 'device') setTimeout(() => input.current?.focus(), 50);
  }

  const loadCounts = useCallback(async () => {
    const { data } = await supabase.from('tickets').select('checked_in_at').eq('status', 'valid');
    setCounts({ in: (data ?? []).filter((t) => t.checked_in_at).length, total: data?.length ?? 0 });
  }, []);
  useEffect(() => { void loadCounts(); if (mode === 'device') input.current?.focus(); }, [loadCounts]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Shared by the scanner device, typed codes and the camera. */
  async function check(code: string) {
    code = code.trim();
    if (!code || busy.current) return;
    busy.current = true; setChecking(true); setError('');
    const { data, error: err } = await supabase.rpc('checkin_ticket', { p_code: code });
    busy.current = false; setChecking(false);
    const row = (Array.isArray(data) ? data[0] : data) as CheckinResult | undefined;
    if (err || !row) { setError('Check-in failed. Check your connection and scan again.'); return; }
    setRes(row);
    setLog((l) => [{ ...row, at: new Date().toISOString() }, ...l].slice(0, 15));
    void loadCounts();
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const code = input.current?.value ?? '';
    if (input.current) input.current.value = '';
    void check(code);
  }

  const look = res ? LOOK[res.result] : null;
  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div className="flex items-end justify-between">
        <div><h1 className="text-2xl">Check-in</h1><p className="text-sm text-muted">{mode === 'camera' ? 'Point the camera at a ticket QR code.' : 'Scan a ticket with the QR scanner device. The cursor stays in the box below.'}</p></div>
        <div className="text-right"><div className="text-3xl font-bold text-cyan">{counts.in}<span className="text-lg text-muted"> / {counts.total}</span></div><div className="text-xs text-muted">checked in</div></div>
      </div>
      <div className="flex gap-1 rounded-md border border-line bg-surface p-1" role="tablist" aria-label="Scan with">
        {([['device', 'Scanner device'], ['camera', 'Camera']] as const).map(([m, l]) => (
          <button key={m} role="tab" aria-selected={mode === m} onClick={() => chooseMode(m)}
            className={`flex-1 rounded px-3 py-2 text-sm font-semibold ${mode === m ? 'bg-navy text-white' : 'text-muted hover:text-ink'}`}>{l}</button>))}
      </div>
      {mode === 'camera' && <CameraScanner onCode={(c) => void check(c)} paused={checking} />}
      <form onSubmit={submit} className="flex gap-2">
        <input ref={input} className="input !py-3 font-mono" placeholder={mode === 'camera' ? 'Or type the ticket code' : 'Scan QR code or type the ticket code'} aria-label="Ticket code"
          autoComplete="off" autoCapitalize="off" spellCheck={false} onBlur={() => setTimeout(() => {
            // Keep the cursor here for the scanner device; not in camera mode (it would open the phone keyboard).
            const a = document.activeElement; if (mode === 'device' && (!a || a === document.body)) input.current?.focus();
          }, 150)} />
        <button className="btn btn-primary">Check in</button>
      </form>
      <div aria-live="assertive">
        {error && <p className="card text-red-700">{error}</p>}
        {look && res && (
          <div className={`rounded-xl border-2 p-6 text-center ${look[1]}`}>
            <div className="text-4xl font-bold">{look[0]}</div>
            {res.attendee && <div className="mt-3 text-2xl font-semibold">{res.attendee}</div>}
            {res.attendee_position && <div className="text-sm">{res.attendee_position}</div>}
            {res.org && <div className="text-sm">{res.org}{res.grp && res.grp !== res.org ? ` · ${res.grp}` : ''}</div>}
            {res.seat_label && <div className="mt-2 text-2xl">Seat {res.seat_label}</div>}
            {res.result === 'already_used' && res.checked_in_at && <div className="mt-2 text-sm">First scanned {fmtStamp(res.checked_in_at)}</div>}
          </div>)}
      </div>
      {log.length > 0 && (
        <div className="card !p-0">
          <div className="border-b border-line px-4 py-2 text-xs font-semibold uppercase tracking-wide text-muted">Recent scans</div>
          <ul className="divide-y divide-line text-sm">
            {log.map((l, i) => (
              <li key={i} className="flex justify-between px-4 py-2"><span>{l.attendee ?? 'Unknown code'}{l.attendee_position && <span className="block text-xs text-muted">{l.attendee_position}</span>}</span>
                <span className="text-muted">{LOOK[l.result][0].toLowerCase()} · {new Date(l.at).toLocaleTimeString('en-PH')}</span></li>))}
          </ul>
        </div>)}
    </div>
  );
}
