/// <reference types="node" />

/**
 * PRANSETU Sentinel Access Protocol (PSAP) — Branded Notification Email Hook
 *
 * Uses RESEND_API_KEY + PSAP_FROM_EMAIL + PSAP_FOUNDER_EMAIL on Vercel
 * to send PRANSETU-branded HTML emails to the Founder on new access requests
 * and to applicants on authorization decisions.
 */
export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).end();

  const bearer = req.headers.authorization || '';
  if (!bearer.startsWith('Bearer ')) return res.status(401).end();

  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/$/, '');
  const anonKey = (process.env.VITE_SUPABASE_ANON_KEY || '').trim();
  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  const fromEmail = (process.env.PSAP_FROM_EMAIL || 'PRANSETU Sentinel Access <noreply@pransetu.in>').trim();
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
    const reqId = escapeHtml(body.requestId || 'PENDING');
    const jurisdiction = escapeHtml(
      [body.state, body.district, body.municipality].filter(Boolean).join(' · ') || 'Unspecified'
    );
    subject = `[Sentinel Authority] Access Request · ${String(body.requestId || '').trim()} · ${String(body.organization || 'New Applicant').trim()}`;
    html = sentinelLayout({
      badge: 'FOUNDER ACTION REQUIRED',
      badgeBg: '#fef3c7',
      badgeColor: '#92400e',
      title: 'New Command Centre Access Request',
      preview: `Review request ${reqId} from ${escapeHtml(body.fullName || user.email)} in Sentinel Authority.`,
      bodyHtml: `
        <p style="margin:0 0 16px 0;font-size:14px;line-height:1.6;color:#334155;">
          A verified applicant has submitted an authorization request for the PRANSETU Command Centre.
        </p>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;margin:0 0 22px 0;">
          <tr><td style="padding:14px 16px;font-size:13px;line-height:1.7;color:#334155;">
            <strong style="color:#0b2545;">Request ID:</strong> <span style="font-family:monospace;font-weight:700;">${reqId}</span><br/>
            <strong style="color:#0b2545;">Applicant:</strong> ${escapeHtml(body.fullName)} (${escapeHtml(user.email)})<br/>
            <strong style="color:#0b2545;">Organization:</strong> ${escapeHtml(body.organization || 'Unspecified')}<br/>
            <strong style="color:#0b2545;">Requested Role:</strong> ${escapeHtml(body.requestedRole || 'OBSERVER')}<br/>
            <strong style="color:#0b2545;">Jurisdiction:</strong> ${jurisdiction}
          </td></tr>
        </table>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
          <tr><td align="center">
            <a href="https://pransetu-command.vercel.app/#sentinel" style="display:inline-block;background-color:#1d4ed8;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;padding:14px 28px;border-radius:12px;">
              Review in Sentinel Authority →
            </a>
          </td></tr>
        </table>
      `,
    });
  } else if (type === 'decision' && body.recipientEmail) {
    const roleRes = await fetch(`${supabaseUrl}/rest/v1/rpc/command_role`, {
      method: 'POST',
      headers: { apikey: anonKey, Authorization: bearer },
    });
    if (!roleRes.ok || (await roleRes.json()) !== 'SUPER_ADMIN') {
      return res.status(403).end();
    }
    to = String(body.recipientEmail);
    const decision = String(body.decision || 'updated').toLowerCase();
    const isApproved = decision === 'approved';
    const isInfo = decision === 'info_requested';
    const label = decision.replace(/_/g, ' ').toUpperCase();
    subject = `PRANSETU Sentinel · Access Request ${label}`;
    html = sentinelLayout({
      badge: `STATUS · ${label}`,
      badgeBg: isApproved ? '#d1fae5' : isInfo ? '#fef3c7' : '#fee2e2',
      badgeColor: isApproved ? '#065f46' : isInfo ? '#92400e' : '#991b1b',
      title: isApproved
        ? 'Your Command Centre Access is Authorized'
        : isInfo
          ? 'Additional Information Requested'
          : `Access Status: ${label}`,
      preview: `Your PRANSETU Command Centre authorization status is now ${label}.`,
      bodyHtml: `
        <p style="margin:0 0 16px 0;font-size:14px;line-height:1.6;color:#334155;">
          ${isApproved
            ? 'The PRANSETU Founder has approved your access request. Your authorized desktop workspace is now ready.'
            : isInfo
              ? 'Before completing review, the PRANSETU Founder requested additional verification details.'
              : `Your PRANSETU Command Centre authorization has been updated to <strong>${escapeHtml(label)}</strong>.`}
        </p>
        ${body.note ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f8fafc;border-left:4px solid #1d4ed8;border-radius:8px;margin:0 0 20px 0;"><tr><td style="padding:12px 14px;font-size:13px;color:#1e3a8a;"><strong>Founder Note:</strong> ${escapeHtml(body.note)}</td></tr></table>` : ''}
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
          <tr><td align="center">
            <a href="https://pransetu-command.vercel.app/" style="display:inline-block;background-color:#1d4ed8;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;padding:14px 28px;border-radius:12px;">
              Open PRANSETU Command Centre →
            </a>
          </td></tr>
        </table>
      `,
    });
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

function sentinelLayout(opts: {
  badge: string;
  badgeBg: string;
  badgeColor: string;
  title: string;
  preview: string;
  bodyHtml: string;
}): string {
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/></head>
<body style="margin:0;padding:0;background-color:#06142b;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Inter,Arial,sans-serif;color:#0f172a;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${opts.preview}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#06142b;padding:32px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background-color:#ffffff;border-radius:20px;overflow:hidden;box-shadow:0 20px 50px rgba(0,0,0,0.45);">
        <tr><td style="background:linear-gradient(135deg,#0b2545 0%,#0f355f 100%);background-color:#0b2545;padding:28px 32px;border-bottom:3px solid #2dd4bf;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>
            <td width="52" valign="middle"><img src="https://pransetu-command.vercel.app/pransetu_logo.png" width="44" height="44" alt="PRANSETU" style="display:block;border-radius:10px;border:1px solid rgba(255,255,255,0.2);"/></td>
            <td valign="middle" style="padding-left:12px;">
              <div style="font-size:10px;font-weight:700;letter-spacing:2.4px;text-transform:uppercase;color:#2dd4bf;">SENTINEL ACCESS PROTOCOL</div>
              <div style="font-size:18px;font-weight:800;letter-spacing:1.2px;color:#ffffff;margin-top:2px;">PRANSETU <span style="font-weight:400;color:#cbd5e1;font-size:14px;">· ପ୍ରାଣସେତୁ</span></div>
            </td>
          </tr></table>
        </td></tr>
        <tr><td style="padding:32px;">
          <div style="display:inline-block;padding:4px 10px;border-radius:999px;background-color:${opts.badgeBg};color:${opts.badgeColor};font-size:11px;font-weight:700;letter-spacing:0.6px;text-transform:uppercase;margin-bottom:14px;">${escapeHtml(opts.badge)}</div>
          <h1 style="margin:0 0 12px 0;font-size:22px;line-height:1.3;font-weight:800;color:#0b2545;">${escapeHtml(opts.title)}</h1>
          ${opts.bodyHtml}
        </td></tr>
        <tr><td style="background-color:#f8fafc;padding:18px 32px;border-top:1px solid #e2e8f0;text-align:center;">
          <div style="font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#0b2545;">PRANSETU · One Nation · One Safety Network</div>
          <div style="font-size:11px;color:#64748b;margin-top:4px;">Automated message from PRANSETU Sentinel Access Gateway · Do not reply</div>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
