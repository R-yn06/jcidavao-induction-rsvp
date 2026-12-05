import { useCallback, useEffect, useState } from 'react';
import { configured, supabase } from './supabase';
import type { PublicEvent } from './types';

// Shared across pages so navigating between sections does not refetch.
let cache: PublicEvent | null = null;
let inflight: Promise<PublicEvent | null> | null = null;

async function fetchEvent(): Promise<PublicEvent | null> {
  if (!configured) return null;
  const { data, error } = await supabase.rpc('get_public_event');
  if (error || !data) return null;
  cache = data as PublicEvent;
  return cache;
}

export function useEvent() {
  const [ev, setEv] = useState<PublicEvent | null>(cache);
  const [error, setError] = useState(false);

  const reload = useCallback(async () => {
    const next = await fetchEvent();
    if (next) { setEv(next); setError(false); } else if (!cache) setError(true);
  }, []);

  useEffect(() => {
    if (cache) return;
    inflight ??= fetchEvent().finally(() => { inflight = null; });
    inflight.then((next) => { if (next) setEv(next); else setError(true); });
  }, []);

  return { ev, error, reload };
}
