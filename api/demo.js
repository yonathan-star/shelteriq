import { createHash } from 'node:crypto';
import { nodeHandler } from '../server/http-adapter.js';
import * as store from '../server/demo/store.js';
import { shouldRelayDemo, relayDemoRequest } from '../server/demo/shared-service.js';
export default nodeHandler(GET, POST);
const cookieName = 'sq_hoc_session';
const token = request => (request.headers.get('cookie') || '').match(/(?:^|;\s*)sq_hoc_session=([a-f0-9]{64})(?:;|$)/)?.[1];
const json = (value, status = 200, headers = {}) => Response.json(value, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
function errorResponse(error) { return json({ error: error.status ? error.message : 'Demo service unavailable. Please try again.' }, error.status || 503); }
export async function GET(request) {
  try {
    if (shouldRelayDemo(request)) return relayDemoRequest(request);
    const action = new URL(request.url).searchParams.get('action') || 'shelters';
    if (action === 'shelters') { const shelters = await store.listShelters(); return json({ demo: true, serverTime: new Date().toISOString(), shelters }); }
    const actor = await store.session(token(request));
    if (action === 'session') return json({ staff: actor });
    if (!actor) return json({ error: 'Sign in required.' }, 401);
    if (action === 'history') return json({ items: await store.history(actor) });
    if (action === 'policies') return json({ items: await store.policyQueue(actor) });
    return json({ error: 'Unknown demo action.' }, 404);
  } catch (error) { return errorResponse(error); }
}
export async function POST(request) {
  try {
    if (request.headers.get('origin') && request.headers.get('origin') !== new URL(request.url).origin) return json({ error: 'Origin not allowed.' }, 403);
    if (!request.headers.get('content-type')?.includes('application/json')) return json({ error: 'JSON required.' }, 415);
    const raw = await request.text();
    if (raw.length > 8000) return json({ error: 'Request too large.' }, 413);
    let input; try { input = JSON.parse(raw); } catch { return json({ error: 'Invalid request.' }, 400); }
    if (!input || typeof input !== 'object' || Array.isArray(input)) return json({ error: 'Invalid request.' }, 400);
    if (shouldRelayDemo(request)) return relayDemoRequest(request, raw);
    const action = new URL(request.url).searchParams.get('action');
    const peer = createHash('sha256').update(request.headers.get('x-forwarded-for') || 'local').digest('hex');
    if (!await store.limited(action + ':' + peer, action === 'login' ? 20 : 120)) return json({ error: 'Too many requests. Please try again later.' }, 429);
    const cookie = value => `${cookieName}=${value}; HttpOnly; SameSite=Strict; Path=/api/demo; Max-Age=${value ? 3600 : 0}${new URL(request.url).protocol === 'https:' ? '; Secure' : ''}`;
    if (action === 'login') {
      if (typeof input.email !== 'string' || input.email.length > 150 || typeof input.password !== 'string' || input.password.length > 128) return json({ error: 'Enter a valid email and password.' }, 400);
      const result = await store.login(input.email, input.password);
      return json({ staff: result.staff }, 200, { 'Set-Cookie': cookie(result.token) });
    }
    if (action === 'logout') { await store.logout(token(request)); return json({ staff: null }, 200, { 'Set-Cookie': cookie('') }); }
    const actor = await store.session(token(request));
    if (!actor) return json({ error: 'Sign in required.' }, 401);
    if (action === 'availability') return json(await store.updateAvailability(actor, input));
    if (action === 'policy') return json(await store.requestPolicy(actor, input));
    if (action === 'review') return json(await store.reviewPolicy(actor, input));
    if (action === 'reset') return json(await store.resetDemo(actor, input.confirmation));
    if (action === 'expire') return json(await store.expireDemo(actor));
    return json({ error: 'Unknown demo action.' }, 404);
  } catch (error) { return errorResponse(error); }
}
