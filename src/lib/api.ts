import { supabase } from './supabase';

/** Calls an admin-only Vercel function with the current session token. */
export async function adminApi<T = unknown>(path: string, body: unknown): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token ?? ''}` },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((json as { error?: string }).error ?? `Request failed (${res.status})`);
  return json as T;
}

export interface ApproveResult { ok: true; emailSent: boolean; emailError?: string }
export const approveReservation = (id: string) => adminApi<ApproveResult>('/api/approve', { id });
export const sendInvitationEmail = (id: string) => adminApi<{ ok: true }>('/api/send-invite', { id });
