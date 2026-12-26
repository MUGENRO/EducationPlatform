import { after } from 'next/server';
import { buildRegistration, notificationText, type Draft, type Registration } from '../../../lib/registration';
import { saveRegistration } from '../../../lib/supabase';
import { sendTelegram } from '../../../lib/telegram';

const MAX_BODY_BYTES = 4096;

export async function POST(request: Request) {
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) return Response.json({ ok: false }, { status: 413 });
  let registration: Registration;
  try {
    const body = (await request.json()) as { requestId: string; draft: Draft };
    registration = buildRegistration(body.draft, body.requestId);
  } catch {
    return Response.json({ ok: false }, { status: 400 });
  }
  try {
    await saveRegistration(registration);
  } catch (error) {
    // Only the reason is logged, never applicant data.
    console.error('Registration was not saved:', error instanceof Error ? error.message : 'unknown error');
    return Response.json({ ok: false }, { status: 502 });
  }
  // The registration is already stored, so a Telegram failure must not fail the request.
  after(() => sendTelegram(notificationText(registration)));
  return Response.json({ ok: true });
}
