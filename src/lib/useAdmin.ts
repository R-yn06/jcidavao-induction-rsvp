import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { rememberAdminVerification } from './adminVerificationCache';
import { supabase } from './supabase';

export type AdminState = { loading: true } | { loading: false; session: Session | null; isAdmin: boolean; error?: string };

export function useAdmin(): AdminState {
  const [state, setState] = useState<AdminState>({ loading: true });
  useEffect(() => {
    let alive = true;
    async function resolve(session: Session | null) {
      let isAdmin = false;
      let error: string | undefined;
      if (session) {
        const { data, error: e } = await supabase.from('admins').select('user_id').eq('user_id', session.user.id).maybeSingle();
        isAdmin = Boolean(data);
        if (e) error = e.message;
        if (isAdmin) rememberAdminVerification(session.user.id);
      }
      if (alive) setState({ loading: false, session, isAdmin, error });
    }
    supabase.auth.getSession().then(({ data }) => resolve(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      // Defer: calling supabase inside this callback can deadlock the auth lock.
      setTimeout(() => resolve(session), 0);
    });
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, []);
  return state;
}
