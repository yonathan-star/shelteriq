import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { randomUUID, randomBytes, createHash } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { neon } from '@neondatabase/serverless';
import { seedShelters, demoPassword } from './seed.js';
import { validateAvailability, validatePolicy, DEMO_FRESH_MS } from '../../src/demo/model.js';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const hash = value => createHash('sha256').update(value).digest('hex');
let local, cloud;
function connection() {
  const url = process.env.HOC_DEMO_DATABASE_URL;
  if (url) {
    const demo = new URL(url), production = process.env.DATABASE_URL && new URL(process.env.DATABASE_URL);
    if (production && demo.hostname.replace('-pooler', '') === production.hostname.replace('-pooler', '') && demo.pathname === production.pathname) throw fail('The demo requires a different database from the public directory.', 503);
    cloud ||= neon(url);
    return true;
  }
  if (process.env.VERCEL) throw fail('The isolated demo database has not been configured.', 503);
  if (!local) {
    const path = process.env.HOC_DEMO_DB_PATH || resolve('.data/house-of-code.sqlite');
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
    local = new DatabaseSync(path); local.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;');
  }
  return false;
}
function localQuery(sql, args = []) {
  const translated = sql.replaceAll('hoc_demo.', 'hoc_demo_').replaceAll('::jsonb', '').replaceAll('::timestamptz', '');
  const converted = translated.replace(/\$(\d+)/g, '?');
  const bound = [...translated.matchAll(/\$(\d+)/g)].map(m => args[Number(m[1]) - 1]);
  return local.prepare(converted).all(...bound);
}
async function query(sql, args = []) {
  return connection() ? cloud.query(sql, args) : localQuery(sql, args);
}
export async function migrateDemo() {
  const pg = connection();
  if (pg) await cloud.query('CREATE SCHEMA IF NOT EXISTS hoc_demo');
  for (const sql of [
    'CREATE TABLE IF NOT EXISTS hoc_demo.shelters(id TEXT PRIMARY KEY, record JSONB NOT NULL, version INTEGER NOT NULL)',
    'CREATE TABLE IF NOT EXISTS hoc_demo.staff(id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL, shelter_id TEXT, role TEXT NOT NULL)',
    'CREATE TABLE IF NOT EXISTS hoc_demo.sessions(id TEXT PRIMARY KEY, staff_id TEXT NOT NULL, expires_at TEXT NOT NULL)',
    'CREATE TABLE IF NOT EXISTS hoc_demo.history(id TEXT PRIMARY KEY, shelter_id TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, record JSONB NOT NULL, created_at TEXT NOT NULL)',
    'CREATE TABLE IF NOT EXISTS hoc_demo.policies(id TEXT PRIMARY KEY, shelter_id TEXT NOT NULL, proposed JSONB NOT NULL, base_version INTEGER NOT NULL, state TEXT NOT NULL, actor TEXT NOT NULL)',
    'CREATE TABLE IF NOT EXISTS hoc_demo.limits(id TEXT PRIMARY KEY, bucket INTEGER NOT NULL, count INTEGER NOT NULL)',
  ]) await query(sql);
  const rows = seedShelters();
  for (const s of rows) await query('INSERT INTO hoc_demo.shelters VALUES($1,$2::jsonb,$3) ON CONFLICT(id) DO NOTHING', [s.id, JSON.stringify(s), 1]);
  const passwordHash = await bcrypt.hash(demoPassword, 10);
  for (const s of rows) await query('INSERT INTO hoc_demo.staff VALUES($1,$2,$3,$4,$5) ON CONFLICT(id) DO NOTHING', [s.id, `${s.id}@demo.shelteriq.test`, passwordHash, s.id, 'provider']);
  const admin = process.env.HOC_DEMO_ADMIN_PASSWORD;
  if (admin && admin.length >= 12) {
    const adminHash = await bcrypt.hash(admin, 12);
    await query('INSERT INTO hoc_demo.staff VALUES($1,$2,$3,$4,$5) ON CONFLICT(id) DO UPDATE SET password_hash=EXCLUDED.password_hash', ['admin', 'admin@demo.shelteriq.test', adminHash, null, 'admin']);
  }
}
let initialized;
export async function ready() {
  if (!connection()) { initialized ||= migrateDemo().catch(error => { initialized = null; throw error; }); await initialized; }
}
export async function limited(key, max, window = 900000) {
  await ready();
  const [row] = await query('INSERT INTO hoc_demo.limits VALUES($1,$2,1) ON CONFLICT(id) DO UPDATE SET bucket=EXCLUDED.bucket,count=CASE WHEN hoc_demo.limits.bucket=EXCLUDED.bucket THEN hoc_demo.limits.count+1 ELSE 1 END RETURNING count', [hash(key), Math.floor(Date.now() / window)]);
  return row.count <= max;
}
function record(row) { return typeof row.record === 'string' ? JSON.parse(row.record) : row.record; }
export async function listShelters() { await ready(); return (await query('SELECT record FROM hoc_demo.shelters ORDER BY id')).map(record); }
export async function login(email, password) {
  await ready();
  const [staff] = await query('SELECT * FROM hoc_demo.staff WHERE email=$1', [email.toLowerCase().trim()]);
  // A fixed dummy hash keeps absent accounts on the password-comparison path.
  const ok = await bcrypt.compare(password, staff?.password_hash || '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy');
  if (!staff || !ok) throw fail('Email or password is incorrect.', 401);
  const token = randomBytes(32).toString('hex');
  await query('INSERT INTO hoc_demo.sessions VALUES($1,$2,$3)', [hash(token), staff.id, new Date(Date.now() + 3600000).toISOString()]);
  return { token, staff: { id: staff.id, shelterId: staff.shelter_id, role: staff.role, email: staff.email } };
}
export async function session(token) {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  await ready();
  const [s] = await query('SELECT staff.id,staff.shelter_id,staff.role,staff.email FROM hoc_demo.sessions sessions JOIN hoc_demo.staff staff ON staff.id=sessions.staff_id WHERE sessions.id=$1 AND sessions.expires_at>$2', [hash(token), new Date().toISOString()]);
  return s ? { id: s.id, shelterId: s.shelter_id, role: s.role, email: s.email } : null;
}
export async function logout(token) { if (token) await query('DELETE FROM hoc_demo.sessions WHERE id=$1', [hash(token)]); }
function owns(actor, id) { if (!actor || (actor.role !== 'admin' && actor.shelterId !== id)) throw fail('You can update only your assigned shelter.', 403); }
function admin(actor) { if (actor?.role !== 'admin') throw fail('Demo administrator access required.', 403); }
async function writeShelter(before, after, actor, action, policyId = null) {
  const history = { before, after };
  const args = [JSON.stringify(after), after.version, before.id, before.version];
  if (connection()) {
    const result = await cloud.query("WITH pending AS (SELECT id FROM hoc_demo.policies WHERE id=$10 AND state='pending' FOR UPDATE), updated AS (UPDATE hoc_demo.shelters SET record=$1::jsonb,version=$2 WHERE id=$3 AND version=$4 AND ($10::text IS NULL OR EXISTS(SELECT 1 FROM pending)) RETURNING id), reviewed AS (UPDATE hoc_demo.policies SET state='approved' WHERE id=$10 AND EXISTS(SELECT 1 FROM updated) RETURNING id) INSERT INTO hoc_demo.history(id,shelter_id,actor,action,record,created_at) SELECT $5,id,$6,$7,$8::jsonb,$9 FROM updated RETURNING id", [...args, randomUUID(), actor.id, action, JSON.stringify(history), new Date().toISOString(), policyId]);
    if (!result.length) throw fail('This shelter changed. Refresh before saving again.', 409);
  } else {
    local.exec('BEGIN IMMEDIATE');
    try {
      if (policyId && !localQuery('SELECT id FROM hoc_demo.policies WHERE id=$1 AND state=$2', [policyId, 'pending']).length) throw fail('This proposal has already been reviewed.', 409);
      const result = localQuery('UPDATE hoc_demo.shelters SET record=$1::jsonb,version=$2 WHERE id=$3 AND version=$4 RETURNING id', args);
      if (!result.length) throw fail('This shelter changed. Refresh before saving again.', 409);
      localQuery('INSERT INTO hoc_demo.history VALUES($1,$2,$3,$4,$5::jsonb,$6)', [randomUUID(), before.id, actor.id, action, JSON.stringify(history), new Date().toISOString()]);
      if (policyId) localQuery('UPDATE hoc_demo.policies SET state=$1 WHERE id=$2', ['approved', policyId]);
      local.exec('COMMIT');
    } catch (error) { local.exec('ROLLBACK'); throw error; }
  }
  return after;
}
async function shelter(id, version) {
  const before = (await listShelters()).find(s => s.id === id);
  if (!before) throw fail('Unknown demo shelter.', 404);
  if (!Number.isInteger(version) || version !== before.version) throw fail('This shelter changed. Refresh before saving again.', 409);
  return before;
}
export async function updateAvailability(actor, input) {
  owns(actor, input.id);
  const before = await shelter(input.id, input.version);
  const changes = validateAvailability(input, before.capacity);
  const after = { ...before, ...changes, confirmedAt: new Date().toISOString(), updatedBy: actor.email, version: before.version + 1 };
  return writeShelter(before, after, actor, 'availability');
}
export async function requestPolicy(actor, input) {
  owns(actor, input.id);
  const before = await shelter(input.id, input.version), policy = validatePolicy(input.policy), id = randomUUID();
  await query('INSERT INTO hoc_demo.policies VALUES($1,$2,$3::jsonb,$4,$5,$6)', [id, before.id, JSON.stringify(policy), before.version, 'pending', actor.id]);
  return { id, state: 'pending' };
}
export async function policyQueue(actor) {
  admin(actor);
  return (await query('SELECT * FROM hoc_demo.policies WHERE state=$1', ['pending'])).map(p => ({ ...p, proposed: typeof p.proposed === 'string' ? JSON.parse(p.proposed) : p.proposed }));
}
export async function reviewPolicy(actor, input) {
  admin(actor);
  if (!['approved', 'rejected'].includes(input.decision) || typeof input.reason !== 'string' || input.reason.trim().length < 3 || input.reason.length > 500) throw fail('Choose a decision and give a review reason.');
  const [item] = await query('SELECT * FROM hoc_demo.policies WHERE id=$1 AND state=$2', [input.id, 'pending']);
  if (!item) throw fail('This proposal has already been reviewed.', 409);
  if (input.decision === 'approved') {
    const before = await shelter(item.shelter_id, item.base_version);
    const policy = validatePolicy(typeof item.proposed === 'string' ? JSON.parse(item.proposed) : item.proposed);
    await writeShelter(before, { ...before, ...policy, version: before.version + 1 }, actor, 'policy approved: ' + input.reason.trim(), item.id);
  }
  if (input.decision === 'rejected') {
    const args = [input.id, randomUUID(), item.shelter_id, actor.id, 'policy rejected: ' + input.reason.trim(), JSON.stringify({ proposal: typeof item.proposed === 'string' ? JSON.parse(item.proposed) : item.proposed }), new Date().toISOString()];
    if (connection()) {
      const result = await cloud.query("WITH reviewed AS (UPDATE hoc_demo.policies SET state='rejected' WHERE id=$1 AND state='pending' RETURNING id) INSERT INTO hoc_demo.history SELECT $2,$3,$4,$5,$6::jsonb,$7 FROM reviewed RETURNING id", args);
      if (!result.length) throw fail('This proposal has already been reviewed.', 409);
    } else {
      local.exec('BEGIN IMMEDIATE');
      try {
        if (!localQuery("UPDATE hoc_demo.policies SET state='rejected' WHERE id=$1 AND state='pending' RETURNING id", [input.id]).length) throw fail('This proposal has already been reviewed.', 409);
        localQuery('INSERT INTO hoc_demo.history VALUES($1,$2,$3,$4,$5::jsonb,$6)', args.slice(1));
        local.exec('COMMIT');
      } catch (error) { local.exec('ROLLBACK'); throw error; }
    }
  }
  return { state: input.decision };
}
export async function history(actor) {
  if (!actor) throw fail('Sign in required.', 401);
  return (await query(actor.role === 'admin' ? 'SELECT * FROM hoc_demo.history ORDER BY created_at DESC LIMIT 100' : 'SELECT * FROM hoc_demo.history WHERE shelter_id=$1 ORDER BY created_at DESC LIMIT 100', actor.role === 'admin' ? [] : [actor.shelterId])).map(h => ({ ...h, record: typeof h.record === 'string' ? JSON.parse(h.record) : h.record }));
}
export async function resetDemo(actor, confirmation) {
  admin(actor);
  if (confirmation !== 'RESET FICTIONAL NETWORK') throw fail('Confirm the fictional network reset.');
  await listShelters(); const seed = seedShelters();
  // Both stores apply the complete reset and its audit record in one transaction.
  const statements = seed.map(s => {
    return [connection() ? "UPDATE hoc_demo.shelters SET record=jsonb_set($1::jsonb,'{version}',to_jsonb(version+1)),version=version+1 WHERE id=$2" : "UPDATE hoc_demo.shelters SET record=json_set($1,'$.version',version+1),version=version+1 WHERE id=$2", [JSON.stringify(s), s.id]];
  });
  statements.push(['UPDATE hoc_demo.policies SET state=$1 WHERE state=$2', ['cancelled by reset', 'pending']]);
  statements.push(['INSERT INTO hoc_demo.history VALUES($1,$2,$3,$4,$5::jsonb,$6)', [randomUUID(), 'network', actor.id, 'reset', JSON.stringify({ count: seed.length }), new Date().toISOString()]]);
  if (connection()) await cloud.transaction(statements.map(([sql, args]) => cloud.query(sql, args)));
  else { local.exec('BEGIN IMMEDIATE'); try { for (const [sql, args] of statements) localQuery(sql, args); local.exec('COMMIT'); } catch (error) { local.exec('ROLLBACK'); throw error; } }
  return { reset: true };
}
export async function expireDemo(actor) {
  admin(actor);
  const before = (await listShelters()).find(s => s.id === 'sunrise');
  return writeShelter(before, { ...before, confirmedAt: new Date(Date.now() - DEMO_FRESH_MS - 1000).toISOString(), version: before.version + 1 }, actor, 'demonstrated expired report');
}
