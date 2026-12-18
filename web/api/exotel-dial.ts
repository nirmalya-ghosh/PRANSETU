/// <reference types="node" />
export default async function handler(req: any, res: any) {
  // CORS Headers
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader('Access-Control-Allow-Headers', 'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') return res.status(405).end();
  const bearer = req.headers.authorization || '';
  if (!bearer.startsWith('Bearer ')) return res.status(401).end();
  const url = process.env.VITE_SUPABASE_URL;
  const apikey = process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !apikey) return res.status(503).json({error:'Operator verification unavailable'});
  const verified = await fetch(url + '/auth/v1/user', {headers: {apikey, Authorization: bearer}});
  if (!verified.ok || (await verified.json()).app_metadata?.pransetu_role !== 'SUPER_ADMIN')
    return res.status(403).end();
  const {EXOTEL_ACCOUNT_SID:accountSid,EXOTEL_API_KEY:apiKey,EXOTEL_API_TOKEN:apiToken,
    EXOTEL_EXOPHONE:callerId,EXOTEL_APP_ID:appId} = process.env;
  if (!accountSid || !apiKey || !apiToken || !callerId || !appId)
    return res.status(503).json({error:'Voice service not configured'});
  const body = req.body || {};
  const requested = body.phoneNumbers || body.phones;
  if (!Array.isArray(requested) || requested.length===0 || requested.length>100 ||
      requested.some(p=>typeof p!=='string' || !/^\+91[0-9]{10}$/.test(p)))
    return res.status(400).json({error:'Provide 1–100 verified phone numbers'});
  const phoneNumbers = Array.from(new Set<string>(requested));
  const registry = await fetch(url + '/rest/v1/citizen_presence?select=phone_number&phone_number=in.(' +
    encodeURIComponent(phoneNumbers.join(',')) + ')',{headers:{apikey, Authorization:bearer}});
  if (!registry.ok) return res.status(503).end();
  const allowed = new Set((await registry.json()).map((c:{phone_number:string})=>c.phone_number));
  if (!phoneNumbers.every(phone=>allowed.has(phone))) return res.status(403).end();
  const campaignTitle = body.campaignTitle || body.title || 'PRANSETU Emergency Broadcast';

  const results: any[] = [];
  const authHeader = 'Basic ' + Buffer.from(`${apiKey}:${apiToken}`).toString('base64');
  const exotelEndpoint = `https://api.exotel.com/v1/Accounts/${accountSid}/Calls/connect.json`;
  const appUrl = `http://my.exotel.com/${accountSid}/exoml/start_voice/${appId}`;

  for (const rawPhone of phoneNumbers) {
    let cleanPhone = String(rawPhone).trim().replace(/\s+/g, '').replace(/-/g, '');
    if (cleanPhone.startsWith('+91')) {
      cleanPhone = cleanPhone.slice(3);
    }
    if (!cleanPhone.startsWith('0') && cleanPhone.length === 10) {
      cleanPhone = `0${cleanPhone}`;
    }

    const params = new URLSearchParams();
    params.append('From', cleanPhone);
    params.append('CallerId', callerId);
    params.append('Url', appUrl);
    params.append('CallType', 'trans');
    params.append('CustomField', campaignTitle);

    try {
      const response = await fetch(exotelEndpoint, {
        method: 'POST',
        headers: {
          'Authorization': authHeader,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: params.toString(),
      });

      const data = await response.json();
      results.push({
        phone: cleanPhone,
        status: response.ok ? 'SUCCESS' : 'FAILED',
        statusCode: response.status,
        callSid: data?.Call?.Sid || null,
        data,
      });
    } catch (err: any) {
      results.push({
        phone: cleanPhone,
        status: 'ERROR',
        error: err.message,
      });
    }
  }

  return res.status(200).json({
    status: 'success',
    dispatchedCount: results.filter(r => r.status === 'SUCCESS').length,
    totalTargeted: phoneNumbers.length,
    results,
  });
}
