// The already-provisioned fictional-data service. This is a public service
// address, never a database credential. Browsers still use /api/demo locally.
const backend = 'https://shelteriq-house-of-code.vercel.app';
const publicHost = 'shelteriq-five.vercel.app';
const cookieName = 'sq_hoc_session';
const actions = {
  GET: new Set(['shelters', 'session', 'history', 'policies']),
  POST: new Set(['login', 'logout', 'availability', 'policy', 'review', 'reset', 'expire']),
};
const json = (data, status = 200, headers = {}) => Response.json(data, {
  status, headers: { 'Cache-Control': 'no-store', ...headers },
});

export function shouldRelayDemo(request, env = process.env) {
  if (!env.VERCEL || env.HOC_DEMO_DATABASE_URL) return false;
  const hostname = new URL(request.url).hostname;
  return hostname === publicHost || env.VERCEL_PROJECT_PRODUCTION_URL === publicHost;
}

export async function relayDemoRequest(request, body, fetchImpl = fetch) {
  const source = new URL(request.url), method = request.method;
  const action = source.searchParams.get('action') || (method === 'GET' ? 'shelters' : '');
  if (!actions[method]?.has(action)) return json({ error:'Unknown demo action.' }, 404);
  if (method === 'POST' && request.headers.get('origin') && request.headers.get('origin') !== source.origin) return json({ error:'Origin not allowed.' }, 403);
  const target = new URL('/api/demo', backend);
  target.searchParams.set('action', action);
  const headers = { Accept:'application/json', Origin:backend };
  if (method === 'POST') headers['Content-Type'] = 'application/json';
  // Do not transmit other ShelterIQ cookies, credentials, or request headers.
  const session = (request.headers.get('cookie') || '').match(/(?:^|;\s*)sq_hoc_session=([a-f0-9]{64})(?:;|$)/)?.[1];
  if (session) headers.Cookie = `${cookieName}=${session}`;
  try {
    const response = await fetchImpl(target, {
      method, headers, ...(method === 'POST' ? {body} : {}),
      cache:'no-store', redirect:'error', signal:AbortSignal.timeout(7000),
    });
    if (!response.headers.get('content-type')?.includes('application/json')) throw new Error('Invalid service response');
    if (![200,400,401,403,404,409,413,415,429,503].includes(response.status)) throw new Error('Invalid service status');
    const text = await response.text();
    if (text.length > 512000) throw new Error('Invalid service response');
    const data = JSON.parse(text);
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid service response');
    if (action === 'shelters' && response.ok && (data.demo !== true || !Array.isArray(data.shelters))) throw new Error('Invalid demo records');
    const outgoing = {};
    // Reissue only the known session cookie on this site's host. Its token is
    // still authenticated, expired, and revoked by the existing shared store.
    if (action === 'login' || action === 'logout') {
      const value = response.headers.get('set-cookie')?.match(/^sq_hoc_session=([a-f0-9]{64}|);/)?.[1];
      if (value !== undefined) outgoing['Set-Cookie'] = `${cookieName}=${value}; HttpOnly; SameSite=Strict; Path=/api/demo; Max-Age=${value ? 3600 : 0}${source.protocol === 'https:' ? '; Secure' : ''}`;
    }
    return json(data, response.status, outgoing);
  } catch {
    return json({ error:'Demo service unavailable. Please try again.' }, 503);
  }
}
