/// <reference types="node" />

/**
 * PRANSETU Sentinel Access Protocol (PSAP) — Email Notification Hook
 *
 * Uses optional RESEND_API_KEY + PSAP_FROM_EMAIL + PSAP_FOUNDER_EMAIL
 * on Vercel to email the founder on new access requests and applicants
 * on approval/rejection. Gracefully skips when email env vars are unset.
 */
export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).end();

  const bearer = req.headers.authorization || '';
  if (!bearer.startsWith('Bearer ')) return res.status(401).end();

  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/$/, '');
  const anonKey = (process.env.VITE_SUPABASE_ANON_KEY || '').trim();
  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  const fromEmail = (process.env.PSAP_FROM_EMAIL || 'PRANSETU Sentinel <noreply@pransetu.in>').trim();
  const founderEmail = (process.env.PSAP_FOUNDER_EMAIL || 'nirmalyaghosh2127@gmail.com').trim();

  if (!supabaseUrl || !anonKey) return res.status(503).json({ skipped: true });

  const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: { apikey: anonKey, Authorization: bearer },
  });
  if (!userRes.ok) return res.status(401).end();
  const user = await userRes.json();

  if (!resendKey) {
    return res.status(200).json({ skipped: true, reason: 'RESEND_API_KEY not configured' });
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const type = String(body.type || '');

  let to = '';
  let subject = '';
  let html = '';

  if (type === 'request_submitted') {
    to = founderEmail;
    subject = `[PRANSETU Sentinel] New Access Request ${body.requestId || ''}`;
    html = `<p>A new Command Centre access request was submitted.</p>
      <ul>
        <li><strong>Request ID:</strong> ${escapeHtml(body.requestId)}</li>
        <li><strong>Applicant:</strong> ${escapeHtml(body.fullName)} (${escapeHtml(user.email)})</li>
        <li><strong>Organization:</strong> ${escapeHtml(body.organization)}</li>
        <li><strong>Role Requested:</strong> ${escapeHtml(body.requestedRole)}</li>
        <li><strong>Jurisdiction:</strong> ${escapeHtml([body.state, body.district, body.municipality].filter(Boolean).join(' · ') || 'Unspecified')}</li>
      </ul>
      <p>Review it exclusively in <strong>Sentinel Authority</strong> at https://pransetu-command.vercel.app/#sentinel</p>`;
  } else if (type === 'decision' && body.recipientEmail) {
    const roleRes = await fetch(`${supabaseUrl}/rest/v1/rpc/command_role`, {
      method: 'POST',
      headers: { apikey: anonKey, Authorization: bearer },
    });
    if (!roleRes.ok || (await roleRes.json()) !== 'SUPER_ADMIN') {
      return res.status(403).end();
    }
    to = String(body.recipientEmail);
    const decision = String(body.decision || 'updated');
    subject = `[PRANSETU Sentinel] Access Request ${decision.toUpperCase()}`;
    html = `<p>Your PRANSETU Command Centre access request has been updated to: <strong>${escapeHtml(decision.toUpperCase())}</strong>.</p>
      ${body.note ? `<p><strong>Note:</strong> ${escapeHtml(body.note)}</p>` : ''}
      <p>Sign in from your desktop browser at https://pransetu-command.vercel.app/</p>`;
  } else {
    return res.status(400).json({ error: 'Invalid notification type' });
  }

  const mailRes = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${resendKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from: fromEmail, to, subject, html }),
  });

  if (!mailRes.ok) {
    return res.status(502).json({ sent: false });
  }
  return res.status(200).json({ sent: true });
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
