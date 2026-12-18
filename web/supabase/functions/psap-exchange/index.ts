import "jsr:@supabase/functions-js/edge-runtime.d.ts";

/**
 * PRANSETU Sentinel Access Protocol (PSAP) — Atomic Desktop Session Exchange
 *
 * Deployed as a Supabase Edge Function so SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY
 * are injected automatically by Supabase — no secret copying to Vercel required.
 *
 * Security:
 * - verify_jwt=false because the initiating desktop browser does NOT yet hold a session JWT.
 * - Authenticates exclusively via possession of the 256-bit browser-held desktopSecret,
 *   SHA-256 matched atomically inside pransetu_private via psap_consume_transaction().
 * - Single-use, replay-proof, 10-minute TTL, explicit mobile confirm required.
 */

const ALLOWED_ORIGIN_PATTERNS = [
  /^https:\/\/pransetu-command\.vercel\.app$/,
  /^https:\/\/pransetu-v1\.vercel\.app$/,
  /^https:\/\/[a-z0-9-]+-typhooncoder2007s-projects\.vercel\.app$/,
  /^http:\/\/localhost:\d+$/,
];

function corsHeaders(origin: string | null): Record<string, string> {
  const allowed =
    origin && ALLOWED_ORIGIN_PATTERNS.some((re) => re.test(origin))
      ? origin
      : "https://pransetu-command.vercel.app";
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, apikey, x-client-info",
    "Cache-Control": "no-store, max-age=0",
    "X-Content-Type-Options": "nosniff",
    "Vary": "Origin",
  };
}

function json(status: number, body: unknown, origin: string | null): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");

  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }
  if (req.method !== "POST") {
    return json(405, { error: "Method not allowed" }, origin);
  }

  const supabaseUrl = (Deno.env.get("SUPABASE_URL") || "").trim().replace(/\/$/, "");
  const serviceRoleKey = (Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "").trim();

  if (!supabaseUrl || !serviceRoleKey) {
    return json(503, { error: "service_role_missing", message: "Server configuration missing." }, origin);
  }

  let body: { txId?: unknown; desktopSecret?: unknown };
  try {
    body = await req.json();
  } catch {
    return json(400, { error: "Invalid JSON body" }, origin);
  }

  const txId = typeof body.txId === "string" ? body.txId.trim() : "";
  const desktopSecret = typeof body.desktopSecret === "string" ? body.desktopSecret.trim() : "";

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(txId)) {
    return json(400, { error: "Invalid transaction ID" }, origin);
  }
  if (desktopSecret.length < 32 || desktopSecret.length > 256) {
    return json(400, { error: "Invalid transaction proof" }, origin);
  }

  try {
    // 1. Atomically consume confirmed transaction via service_role RPC
    const consumeRes = await fetch(`${supabaseUrl}/rest/v1/rpc/psap_consume_transaction`, {
      method: "POST",
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ p_tx_id: txId, p_desktop_secret: desktopSecret }),
    });

    if (!consumeRes.ok) {
      const status = consumeRes.status === 401 || consumeRes.status === 403 ? 403 : 409;
      return json(
        status,
        {
          error: "exchange_rejected",
          message: "Transaction cannot be exchanged (expired, replayed, or invalid proof).",
        },
        origin
      );
    }

    const txData = (await consumeRes.json()) as {
      tx_id: string;
      account: string;
      email: string;
      is_founder: boolean;
    };

    if (!txData?.email || !txData?.account) {
      return json(500, { error: "Incomplete transaction record" }, origin);
    }

    // 2. Mint single-use server-side magic-link hashed_token (never emailed)
    const linkRes = await fetch(`${supabaseUrl}/auth/v1/admin/generate_link`, {
      method: "POST",
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ type: "magiclink", email: txData.email }),
    });

    if (!linkRes.ok) {
      return json(502, { error: "Unable to mint desktop verification token" }, origin);
    }

    const linkData = (await linkRes.json()) as {
      hashed_token?: string;
      properties?: { hashed_token?: string };
    };
    const tokenHash = linkData.hashed_token || linkData.properties?.hashed_token;

    if (!tokenHash) {
      return json(502, { error: "Auth provider did not return token_hash" }, origin);
    }

    return json(
      200,
      {
        tokenHash,
        email: txData.email,
        isFounder: Boolean(txData.is_founder),
        txId: txData.tx_id,
      },
      origin
    );
  } catch {
    return json(500, { error: "Session exchange error" }, origin);
  }
});
