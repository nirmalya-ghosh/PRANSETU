/// <reference types="node" />

/**
 * PRANSETU Sentinel Access Protocol (PSAP) — Atomic Desktop Session Exchange
 *
 * Consumes a confirmed cross-device authentication transaction using the
 * initiating browser's secret proof (SHA-256 matched server-side), then
 * generates a single-use Supabase magic-link token_hash strictly for the
 * desktop browser to establish its own authenticated session via verifyOtp().
 *
 * Requires Vercel server-side environment variables:
 *   - VITE_SUPABASE_URL (or SUPABASE_URL)
 *   - SUPABASE_SERVICE_ROLE_KEY (server-only, NEVER expose to frontend!)
 */
export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    return res.status(200).end();
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/$/, '');
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

  if (!supabaseUrl || !serviceRoleKey) {
    return res.status(503).json({
      error: 'service_role_missing',
      message: 'Desktop session exchange requires SUPABASE_SERVICE_ROLE_KEY on the server.',
    });
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const txId = typeof body.txId === 'string' ? body.txId.trim() : '';
  const desktopSecret = typeof body.desktopSecret === 'string' ? body.desktopSecret.trim() : '';

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(txId)) {
    return res.status(400).json({ error: 'Invalid transaction ID' });
  }
  if (desktopSecret.length < 32 || desktopSecret.length > 256) {
    return res.status(400).json({ error: 'Invalid transaction proof' });
  }

  try {
    // 1. Atomically consume the confirmed transaction via service_role RPC
    const consumeRes = await fetch(`${supabaseUrl}/rest/v1/rpc/psap_consume_transaction`, {
      method: 'POST',
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        p_tx_id: txId,
        p_desktop_secret: desktopSecret,
      }),
    });

    if (!consumeRes.ok) {
      const errText = await consumeRes.text().catch(() => '');
      const status = consumeRes.status === 401 || consumeRes.status === 403 ? 403 : 409;
      return res.status(status).json({
        error: 'exchange_rejected',
        message: 'Transaction cannot be exchanged (expired, replayed, or invalid proof).',
        detail: process.env.NODE_ENV === 'production' ? undefined : errText,
      });
    }

    const txData = (await consumeRes.json()) as {
      tx_id: string;
      account: string;
      email: string;
      is_founder: boolean;
    };

    if (!txData?.email || !txData?.account) {
      return res.status(500).json({ error: 'Incomplete transaction record' });
    }

    // 2. Generate a single-use server-side magic-link token_hash (never emailed)
    const linkRes = await fetch(`${supabaseUrl}/auth/v1/admin/generate_link`, {
      method: 'POST',
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        type: 'magiclink',
        email: txData.email,
      }),
    });

    if (!linkRes.ok) {
      return res.status(502).json({ error: 'Unable to mint desktop verification token' });
    }

    const linkData = (await linkRes.json()) as {
      hashed_token?: string;
      properties?: { hashed_token?: string };
    };
    const tokenHash = linkData.hashed_token || linkData.properties?.hashed_token;

    if (!tokenHash) {
      return res.status(502).json({ error: 'Auth provider did not return token_hash' });
    }

    // Set HttpOnly acknowledgement cookie bound to this desktop browser
    res.setHeader(
      'Set-Cookie',
      `psap_tx=${txData.tx_id}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=600`
    );

    return res.status(200).json({
      tokenHash,
      email: txData.email,
      isFounder: Boolean(txData.is_founder),
      txId: txData.tx_id,
    });
  } catch {
    return res.status(500).json({ error: 'Session exchange error' });
  }
}
