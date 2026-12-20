import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import CameraScanner from '../../components/CameraScanner';
import {
  CHECKIN_CHANNEL,
  CHECKIN_EVENT,
  publishLocalCheckinWelcome,
  readCheckinWelcome,
} from '../../lib/checkinRealtime';
import {
  queueCheckin,
  queueUndo,
  readCachedRoster,
  readCheckinQueue,
  removeQueuedItem,
  replaceCachedRoster,
  saveCachedTicket,
  updateQueuedItem,
  type CachedCheckinTicket,
  type CheckinQueueItem,
} from '../../lib/offlineCheckin';
import { fmtStamp } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import type { CheckinResult } from '../../lib/types';
import type { RealtimeChannel } from '@supabase/supabase-js';

const LOOK: Record<CheckinResult['result'], [string, string]> = {
  admitted: ['ADMIT', 'border-green-600 bg-green-50 text-green-800'],
  already_used: ['ALREADY CHECKED IN', 'border-orange bg-orange/10 text-[#a8590c]'],
  revoked: ['TICKET REVOKED', 'border-red-400 bg-red-50 text-red-800'],
  invalid: ['INVALID TICKET', 'border-red-400 bg-red-50 text-red-800'],
};

type ScanMode = 'device' | 'camera';
type ViewMode = 'scanner' | 'checked-in';
type ScanLog = CheckinResult & { at: string; ticketId?: string };

function resultFromTicket(ticket: CachedCheckinTicket): CheckinResult {
  return {
    result: ticket.status === 'revoked' ? 'revoked' : ticket.checked_in_at ? 'already_used' : 'admitted',
    attendee: ticket.attendee,
    attendee_position: ticket.attendee_position,
    org: ticket.org,
    grp: ticket.grp,
    seat_label: ticket.seat_label,
    checked_in_at: ticket.checked_in_at,
  };
}

function applyQueue(rows: CachedCheckinTicket[], queue: CheckinQueueItem[]): CachedCheckinTicket[] {
  const byId = new Map(rows.map((ticket) => [ticket.id, { ...ticket }]));
  for (const item of queue) {
    const ticket = byId.get(item.ticketId);
    if (!ticket) continue;
    ticket.checked_in_at = item.kind === 'undo' ? null : ticket.checked_in_at ?? item.createdAt;
    ticket.result = ticket.status === 'revoked' ? 'revoked' : ticket.checked_in_at ? 'already_used' : 'admitted';
  }
  return [...byId.values()];
}

export default function CheckIn() {
  const input = useRef<HTMLInputElement>(null);
  const busy = useRef(false);
  const syncBusy = useRef(false);
  const liveRpcBusy = useRef(false);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const channelStatusRef = useRef<'connecting' | 'connected' | 'error'>('connecting');
  const rosterRef = useRef<CachedCheckinTicket[]>([]);
  const selectedTicketRef = useRef<string | undefined>();
  const [roster, setRoster] = useState<CachedCheckinTicket[]>([]);
  const [queue, setQueue] = useState<CheckinQueueItem[]>([]);
  const [res, setRes] = useState<CheckinResult | null>(null);
  const [selectedTicketId, setSelectedTicketId] = useState<string>();
  const [error, setError] = useState('');
  const [syncError, setSyncError] = useState('');
  const [log, setLog] = useState<ScanLog[]>([]);
  const [checking, setChecking] = useState(false);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [loadingRoster, setLoadingRoster] = useState(true);
  const [rosterError, setRosterError] = useState('');
  const [realtimeStatus, setRealtimeStatus] = useState<'connecting' | 'connected' | 'error'>('connecting');
  const [realtimeError, setRealtimeError] = useState('');
  const [search, setSearch] = useState('');
  const [view, setView] = useState<ViewMode>('scanner');
  const [syncing, setSyncing] = useState(false);
  const [mode, setMode] = useState<ScanMode>(() => {
    try { return localStorage.getItem('jci-scan-mode') === 'camera' ? 'camera' : 'device'; } catch { return 'device'; }
  });

  const setRosterRows = useCallback((rows: CachedCheckinTicket[]) => {
    rosterRef.current = rows;
    setRoster(rows);
  }, []);

  const refreshRoster = useCallback(async () => {
    const { data, error: loadError } = await supabase
      .from('tickets')
      .select('id,reservation_id,code,seat_label,status,checked_in_at,ticket_no,reservations(name,position,local_org,invitations(group_name))');
    if (loadError || !data) {
      setRosterError('Could not refresh the guest roster. Using the last saved copy.');
      return;
    }

    const rows = data.map((raw) => {
      const ticket = raw as unknown as {
        id: string; reservation_id: string; code: string; seat_label: string | null;
        status: 'valid' | 'revoked'; checked_in_at: string | null;
        reservations?: {
          name?: string; position?: string; local_org?: string;
          invitations?: { group_name?: string } | { group_name?: string }[] | null;
        } | null;
      };
      const reservation = ticket.reservations ?? {};
      const invitation = Array.isArray(reservation.invitations) ? reservation.invitations[0] : reservation.invitations;
      const row: CachedCheckinTicket = {
        id: ticket.id,
        reservation_id: ticket.reservation_id,
        code: ticket.code.toLowerCase(),
        seat_label: ticket.seat_label,
        status: ticket.status,
        checked_in_at: ticket.checked_in_at,
        attendee: reservation.name ?? null,
        attendee_position: reservation.position ?? null,
        org: reservation.local_org ?? null,
        grp: invitation?.group_name ?? null,
        result: ticket.status === 'revoked' ? 'revoked' : ticket.checked_in_at ? 'already_used' : 'admitted',
      };
      return row;
    });

    try {
      const pending = await readCheckinQueue();
      const overlaid = applyQueue(rows, pending);
      setRosterRows(overlaid);
      await replaceCachedRoster(overlaid);
      setQueue(pending);
      setRosterError('');
    } catch {
      setRosterRows(rows);
      setRosterError('The guest roster loaded, but this browser could not save an offline copy.');
    }
  }, [setRosterRows]);

  const sendWelcome = useCallback(async (result: CheckinResult): Promise<boolean> => {
    if (result.result !== 'admitted') return true;
    const channel = channelRef.current;
    if (!channel || channelStatusRef.current !== 'connected') return false;
    try {
      const status = await channel.send({
        type: 'broadcast',
        event: CHECKIN_EVENT,
        payload: {
          attendee: result.attendee,
          attendee_position: result.attendee_position,
          org: result.org,
          grp: result.grp,
        },
      });
      if (status === 'ok') return true;
    } catch {
      // Keep the welcome in the local queue and retry when connectivity returns.
    }
    return false;
  }, []);

  const syncQueue = useCallback(async () => {
    if (syncBusy.current || !navigator.onLine) return;
    syncBusy.current = true;
    setSyncing(true);
    try {
      const pending = await readCheckinQueue();
      setQueue(pending);
      for (const item of pending) {
        if (item.kind === 'undo') {
          const { error: undoError } = await supabase
            .from('tickets')
            .update({ checked_in_at: null, checked_in_by: null })
            .eq('id', item.ticketId);
          if (undoError) {
            setSyncError('Some check-in changes are waiting for a connection. They will retry automatically.');
            return;
          }
          await removeQueuedItem(item.id);
          setQueue((current) => current.filter((entry) => entry.id !== item.id));
          continue;
        }

        let currentItem = item;
        if (!item.synced) {
          const { data, error: rpcError } = await supabase.rpc('checkin_ticket', { p_code: item.code });
          const row = (Array.isArray(data) ? data[0] : data) as CheckinResult | undefined;
          if (rpcError || !row) {
            setSyncError('Some check-in changes are waiting for a connection. They will retry automatically.');
            return;
          }

          const previous = rosterRef.current.find((ticket) => ticket.id === item.ticketId);
          if (previous) {
            const updated: CachedCheckinTicket = {
              ...previous,
              ...row,
              status: row.result === 'revoked' ? 'revoked' : previous.status,
              checked_in_at: row.checked_in_at,
            };
            const updatedRows = rosterRef.current.map((ticket) => ticket.id === item.ticketId ? updated : ticket);
            setRosterRows(updatedRows);
            try { await saveCachedTicket(updated); } catch { /* The server has accepted the operation. */ }
          }
          if (selectedTicketRef.current === item.ticketId) setRes(row);
          if (row.result === 'admitted') {
            currentItem = { ...item, synced: true };
            await updateQueuedItem(currentItem);
            setQueue((entries) => entries.map((entry) => entry.id === item.id ? currentItem : entry));
          } else {
            await removeQueuedItem(item.id);
            setQueue((entries) => entries.filter((entry) => entry.id !== item.id));
            continue;
          }
        }

        const ticket = rosterRef.current.find((entry) => entry.id === item.ticketId);
        const welcome: CheckinResult = ticket ? { ...resultFromTicket(ticket), result: 'admitted' } : {
          result: 'admitted', attendee: null, attendee_position: null, org: null, grp: null, seat_label: null, checked_in_at: null,
        };
        if (await sendWelcome(welcome)) {
          await removeQueuedItem(item.id);
          setQueue((entries) => entries.filter((entry) => entry.id !== item.id));
        } else {
          setSyncError('Check-in is synced; the welcome display will update when its connection is restored.');
          return;
        }
      }
      setSyncError('');
    } catch {
      setSyncError('Some check-in changes are waiting for a connection. They will retry automatically.');
    } finally {
      syncBusy.current = false;
      setSyncing(liveRpcBusy.current);
    }
  }, [sendWelcome, setRosterRows]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [cached, pending] = await Promise.all([readCachedRoster(), readCheckinQueue()]);
        if (!active) return;
        const overlaid = applyQueue(cached, pending);
        setRosterRows(overlaid);
        setQueue(pending);
      } catch {
        if (active) setRosterError('Offline storage is unavailable in this browser.');
      }
      if (active && navigator.onLine) {
        await refreshRoster();
        if (active) void syncQueue();
      }
      if (active) setLoadingRoster(false);
    })();

    const channel = supabase.channel(CHECKIN_CHANNEL, { config: { private: true, broadcast: { self: false } } })
      .on('broadcast', { event: CHECKIN_EVENT }, ({ payload }) => {
        const welcome = readCheckinWelcome(payload);
        if (!welcome) return;
        const remote: CheckinResult = { ...welcome, result: 'admitted', seat_label: null, checked_in_at: null };
        setRes(remote);
        setSelectedTicketId(undefined);
        selectedTicketRef.current = undefined;
        setLog((entries) => [{ ...remote, at: new Date().toISOString() }, ...entries].slice(0, 15));
      });
    channelRef.current = channel;
    channel.subscribe((status) => {
      if (!active) return;
      if (status === 'SUBSCRIBED') {
        channelStatusRef.current = 'connected';
        setRealtimeStatus('connected');
        setRealtimeError('');
        void syncQueue();
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        channelStatusRef.current = 'error';
        setRealtimeStatus('error');
        const message = 'The welcome display channel is unavailable. Check-in will still work.';
        setRealtimeError(message);
      } else {
        channelStatusRef.current = 'connecting';
        setRealtimeStatus('connecting');
      }
    });

    const onOnline = () => {
      setOnline(true);
      void refreshRoster().then(() => syncQueue());
    };
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    const refreshTimer = window.setInterval(() => {
      if (navigator.onLine) void refreshRoster();
    }, 60_000);
    const syncTimer = window.setInterval(() => { if (navigator.onLine) void syncQueue(); }, 8_000);
    return () => {
      active = false;
      channelRef.current = null;
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.clearInterval(refreshTimer);
      window.clearInterval(syncTimer);
      void supabase.removeChannel(channel);
    };
  }, [refreshRoster, setRosterRows, syncQueue]);

  useEffect(() => {
    if (mode === 'device' && view === 'scanner') input.current?.focus();
  }, [mode, view]);

  function chooseScanMode(next: ScanMode) {
    setMode(next);
    try { localStorage.setItem('jci-scan-mode', next); } catch { /* ignore */ }
    if (next === 'device') window.setTimeout(() => input.current?.focus(), 50);
  }

  function appendLog(result: CheckinResult, ticketId?: string) {
    setLog((entries) => [{ ...result, ticketId, at: new Date().toISOString() }, ...entries].slice(0, 15));
  }

  async function check(code: string) {
    const normalized = code.trim().toLowerCase();
    if (!normalized || busy.current) return;
    busy.current = true;
    setChecking(true);
    setError('');
    const ticket = rosterRef.current.find((row) => row.code === normalized);

    if (!ticket) {
      const invalid: CheckinResult = {
        result: 'invalid', attendee: null, attendee_position: null, org: null, grp: null, seat_label: null, checked_in_at: null,
      };
      setRes(invalid);
      setSelectedTicketId(undefined);
      selectedTicketRef.current = undefined;
      appendLog(invalid);
      busy.current = false;
      setChecking(false);
      if (navigator.onLine) {
        liveRpcBusy.current = true;
        setSyncing(true);
        void resolveUnknownCode(normalized).finally(() => {
          liveRpcBusy.current = false;
          setSyncing(syncBusy.current);
        });
      }
      return;
    }

    const result = resultFromTicket(ticket);
    setSelectedTicketId(ticket.id);
    selectedTicketRef.current = ticket.id;
    setRes(result);
    appendLog(result, ticket.id);
    if (result.result === 'admitted') {
      const at = new Date().toISOString();
      const optimistic = { ...ticket, checked_in_at: at, result: 'already_used' as const };
      setRosterRows(rosterRef.current.map((row) => row.id === ticket.id ? optimistic : row));
      publishLocalCheckinWelcome({
        attendee: ticket.attendee,
        attendee_position: ticket.attendee_position,
        org: ticket.org,
        grp: ticket.grp,
      });
      try {
        const item = await queueCheckin(optimistic, at);
        setQueue((entries) => [...entries, item]);
      } catch {
        setError('This browser could not save the check-in offline. Keep this page open and reconnect before leaving.');
      }
      void syncQueue();
    }
    busy.current = false;
    setChecking(false);
  }

  async function resolveUnknownCode(code: string) {
    const { data, error: rpcError } = await supabase.rpc('checkin_ticket', { p_code: code });
    const row = (Array.isArray(data) ? data[0] : data) as CheckinResult | undefined;
    if (rpcError || !row) return;
    if (row.result !== 'invalid') {
      setRes(row);
      appendLog(row);
      if (row.result === 'admitted') {
        publishLocalCheckinWelcome({
          attendee: row.attendee, attendee_position: row.attendee_position, org: row.org, grp: row.grp,
        });
        void sendWelcome(row);
      }
    }
    void refreshRoster();
  }

  async function undo(ticket: CachedCheckinTicket) {
    const updated = { ...ticket, checked_in_at: null, result: 'admitted' as const };
    setRosterRows(rosterRef.current.map((row) => row.id === ticket.id ? updated : row));
    setLog((entries) => entries.filter((entry) => entry.ticketId !== ticket.id));
    if (selectedTicketRef.current === ticket.id) setRes(null);
    try {
      await queueUndo(updated, new Date().toISOString());
      const pending = await readCheckinQueue();
      setQueue(pending);
      void syncQueue();
    } catch {
      setError('Undo is visible, but could not be saved for sync. Reconnect before closing this page.');
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const code = input.current?.value ?? '';
    if (input.current) input.current.value = '';
    void check(code);
  }

  const validTickets = roster.filter((ticket) => ticket.status === 'valid');
  const checkedIn = validTickets.filter((ticket) => Boolean(ticket.checked_in_at));
  const visibleCheckedIn = checkedIn.filter((ticket) => {
    const term = search.trim().toLowerCase();
    return !term || [ticket.attendee, ticket.attendee_position, ticket.org, ticket.grp, ticket.code, ticket.seat_label]
      .some((value) => value?.toLowerCase().includes(term));
  });
  const pendingIds = new Set(queue.map((item) => item.ticketId));
  const look = res ? LOOK[res.result] : null;

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Door operations</p>
          <h1 className="mt-1 text-2xl">Check-in</h1>
          <p className="mt-1 text-sm text-muted">
            {mode === 'camera' ? 'Point the camera at a ticket QR code.' : 'Scan or enter a ticket code. The scanner cursor stays ready.'}
          </p>
        </div>
        <div className="flex items-center gap-4">
          <div className="text-right">
            <div className="text-3xl font-bold tabular-nums text-cyan">{checkedIn.length}<span className="text-lg text-muted"> / {validTickets.length}</span></div>
            <div className="text-xs text-muted">checked in</div>
          </div>
          <button type="button" className="btn btn-ghost !px-3 !py-2 text-xs" onClick={() => window.open('/admin/checkin-display', '_blank', 'noopener,noreferrer')}>
            Open welcome display
          </button>
        </div>
      </header>

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface px-4 py-3" aria-label="Connection status">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <span className={`inline-flex items-center gap-2 font-semibold ${online ? 'text-green-700' : 'text-red-700'}`}>
            <span className={`h-2.5 w-2.5 rounded-full ${online ? 'bg-green-600' : 'bg-red-600'}`} />
            {online ? 'Online' : 'Offline'}
          </span>
          <span className="text-muted">{loadingRoster ? 'Loading guest roster…' : `${roster.length.toLocaleString()} guests cached`}</span>
          <span className={`font-semibold ${queue.length ? 'text-[#a8590c]' : 'text-muted'}`} role="status">
            {queue.length ? `${queue.length} pending sync` : 'All changes synced'}
          </span>
        </div>
        <button type="button" className="text-xs font-semibold text-cyan underline-offset-2 hover:underline disabled:opacity-50" onClick={() => { void refreshRoster(); void syncQueue(); }} disabled={!online}>
          Refresh roster
        </button>
      </section>
      {(rosterError || syncError || realtimeError || error) && (
        <div className="space-y-1 rounded-md border border-orange/40 bg-orange/10 px-3 py-2 text-sm text-[#8b4b08]" role="status">
          {rosterError && <p>{rosterError}</p>}
          {syncError && <p>{syncError}</p>}
          {realtimeError && <p>{realtimeError}</p>}
          {error && <p>{error}</p>}
        </div>
      )}
      {!realtimeError && realtimeStatus === 'connecting' && (
        <p className="text-xs text-muted" role="status">Connecting to the welcome display channel…</p>
      )}

      <div className="rounded-lg border border-line bg-white px-4 py-3 text-xs font-semibold text-muted">
        Live check-in · scans are saved locally and synced in the background
      </div>

      <div className="flex gap-1 border-b border-line" role="tablist" aria-label="Check-in view">
        <button type="button" role="tab" aria-selected={view === 'scanner'} onClick={() => setView('scanner')}
          className={`border-b-2 px-4 py-3 text-sm font-semibold ${view === 'scanner' ? 'border-cyan text-navy' : 'border-transparent text-muted hover:text-ink'}`}>
          Scanner
        </button>
        <button type="button" role="tab" aria-selected={view === 'checked-in'} onClick={() => setView('checked-in')}
          className={`border-b-2 px-4 py-3 text-sm font-semibold ${view === 'checked-in' ? 'border-cyan text-navy' : 'border-transparent text-muted hover:text-ink'}`}>
          Checked in <span className="ml-1 rounded bg-mist px-1.5 py-0.5 text-xs tabular-nums">{checkedIn.length}</span>
        </button>
      </div>

      {view === 'scanner' ? (
        <section className="space-y-4" aria-label="Ticket scanner">
          <div className="flex gap-1 rounded-md border border-line bg-surface p-1" role="tablist" aria-label="Scan with">
            {([['device', 'Scanner device'], ['camera', 'Camera']] as const).map(([scanMode, label]) => (
              <button key={scanMode} type="button" role="tab" aria-selected={mode === scanMode} onClick={() => chooseScanMode(scanMode)}
                className={`flex-1 rounded px-3 py-2 text-sm font-semibold ${mode === scanMode ? 'bg-navy text-white' : 'text-muted hover:text-ink'}`}>
                {label}
              </button>
            ))}
          </div>
          {mode === 'camera' && <CameraScanner onCode={(code) => void check(code)} paused={checking} />}
          <form onSubmit={submit} className="flex gap-2">
            <input ref={input} className="input !py-3 font-mono" placeholder={mode === 'camera' ? 'Or type the ticket code' : 'Scan QR code or type the ticket code'} aria-label="Ticket code"
              autoComplete="off" autoCapitalize="off" spellCheck={false} onBlur={() => window.setTimeout(() => {
                const active = document.activeElement;
                if (mode === 'device' && (!active || active === document.body)) input.current?.focus();
              }, 150)} />
            <button className="btn btn-primary" disabled={checking}>{checking ? 'Checking…' : 'Check in'}</button>
          </form>

          <div aria-live="assertive" aria-atomic="true">
            {look && res ? (
              <div className={`rounded-xl border-2 p-6 text-center ${look[1]}`}>
                <div className="text-4xl font-bold">{look[0]}</div>
                {res.attendee && <div className="mt-3 text-2xl font-semibold">{res.attendee}</div>}
                {res.attendee_position && <div className="text-sm">{res.attendee_position}</div>}
                {res.org && <div className="text-sm">{res.org}{res.grp && res.grp !== res.org ? ` · ${res.grp}` : ''}</div>}
                {res.seat_label && <div className="mt-2 text-2xl">Seat {res.seat_label}</div>}
                {res.result === 'already_used' && res.checked_in_at && <div className="mt-2 text-sm">First scanned {fmtStamp(res.checked_in_at)}</div>}
                {selectedTicketId && pendingIds.has(selectedTicketId) && (
                  <p className="mt-3 text-xs font-semibold">Saved on this device · waiting to sync</p>
                )}
              </div>
            ) : loadingRoster ? (
              <div className="rounded-xl border border-dashed border-line bg-surface px-5 py-8 text-center text-sm text-muted">Preparing the guest roster…</div>
            ) : (
              <div className="rounded-xl border border-dashed border-line bg-surface px-5 py-8 text-center text-sm text-muted">
                Ready to scan · {roster.length ? 'guest lookup is available on this device' : 'connect to load the guest roster'}
              </div>
            )}
          </div>

          {log.length > 0 && (
            <div className="card !p-0">
              <div className="border-b border-line px-4 py-2 text-xs font-semibold uppercase tracking-wide text-muted">Recent scans</div>
              <ul className="divide-y divide-line text-sm">
                {log.map((entry, index) => (
                  <li key={`${entry.at}-${index}`} className="flex flex-wrap justify-between gap-x-3 gap-y-1 px-4 py-2">
                    <span>{entry.attendee ?? 'Unknown code'}{entry.attendee_position && <span className="block text-xs text-muted">{entry.attendee_position}</span>}</span>
                    <span className="text-muted">{LOOK[entry.result][0].toLowerCase()} · {new Date(entry.at).toLocaleTimeString('en-PH')}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      ) : (
        <section className="space-y-3" aria-label="Checked-in guests">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">Checked-in guests</h2>
              <p className="text-sm text-muted">Undo takes effect on this device immediately; server sync continues in the background.</p>
            </div>
            <span className="text-sm font-bold tabular-nums text-cyan">{checkedIn.length} guests</span>
          </div>
          <input className="input" type="search" value={search} onChange={(event) => setSearch(event.target.value)}
            placeholder="Search name, organization, seat or ticket code" aria-label="Search checked-in guests" />
          {visibleCheckedIn.length ? (
            <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-white">
              {visibleCheckedIn.map((ticket) => (
                <li key={ticket.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{ticket.attendee ?? 'Guest'}</p>
                    <p className="text-sm text-muted">
                      {[ticket.attendee_position, ticket.org, ticket.grp && ticket.grp !== ticket.org ? ticket.grp : null, ticket.seat_label ? `Seat ${ticket.seat_label}` : null]
                        .filter(Boolean).join(' · ') || ticket.code}
                    </p>
                    <p className="mt-0.5 text-xs text-muted">{ticket.checked_in_at ? fmtStamp(ticket.checked_in_at) : 'Pending check-in sync'}{pendingIds.has(ticket.id) ? ' · pending sync' : ''}</p>
                  </div>
                  <button type="button" className="btn btn-ghost !px-3 !py-2 text-sm text-red-700" onClick={() => void undo(ticket)}>
                    Undo
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="rounded-lg border border-dashed border-line bg-surface px-5 py-10 text-center">
              <p className="font-semibold">{search ? 'No matching guests' : 'No guests checked in yet'}</p>
              <p className="mt-1 text-sm text-muted">{search ? 'Try another name, organization or code.' : 'Successful live scans will appear here.'}</p>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
