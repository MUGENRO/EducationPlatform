import { createClient } from '@supabase/supabase-js';
import type { Registration } from './registration';
export async function saveRegistration(registration: Registration): Promise<void> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error('Registration service is not configured');
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await client.rpc('submit_registration', { payload: registration }).abortSignal(AbortSignal.timeout(10000));
  if (error) throw new Error(`Registration service error ${error.code || 'without a code'}`);
}
