import { useCallback, useEffect, useRef, useState } from 'react';
import { HouseHeart, ShieldCheck, RefreshCw, Clock, CircleCheck } from 'lucide-react';
import { demoRequest } from './api.js';
import { availability, rankShelters, groups, serviceTypes } from './model.js';
import NetworkVisitor from './NetworkVisitor.jsx';
import { networkCopy } from './networkCopy.js';
import './demo.css';

const labels = { adults: 'One adult', families: 'Family with children', veterans: 'Veteran', youth: 'Youth', shelter: 'Shelter', food: 'Food', mental_health: 'Mental health' };
function cachedNetwork() { try { const data = JSON.parse(localStorage.getItem('sq_hoc_snapshot')); return Array.isArray(data?.shelters) ? data : null; } catch { return null; } }
function useNetwork() {
  const sequence = useRef(0), inFlight = useRef(false);
  const [data, setData] = useState(cachedNetwork), [connected, setConnected] = useState(false), [error, setError] = useState(''), [now, setNow] = useState(Date.now), [offset, setOffset] = useState(0);
  const refresh = useCallback(async signal => {
    if (inFlight.current && !inFlight.current.signal?.aborted) return;
    const pending = { signal };
    inFlight.current = pending;
    const request = ++sequence.current;
    try {
      const next = await demoRequest('shelters', undefined, signal ? AbortSignal.any([signal, AbortSignal.timeout(8000)]) : AbortSignal.timeout(8000));
      if (!next.demo || !Array.isArray(next.shelters)) throw new Error('Invalid demo response.');
      if (signal?.aborted || request !== sequence.current || !navigator.onLine) return;
      setData(next); setConnected(true); setError(''); setOffset(Date.parse(next.serverTime) - Date.now());
      try { localStorage.setItem('sq_hoc_snapshot', JSON.stringify(next)); } catch { /* Public data can still be displayed without device storage. */ }
    } catch (e) { if (!signal?.aborted && request === sequence.current) { setConnected(false); setError(e.name === 'TimeoutError' ? 'The server did not respond. Counts are unconfirmed until refresh succeeds.' : e.name === 'TypeError' ? 'Connection lost. Saved counts are unconfirmed until refresh succeeds.' : e.message); } } finally { if (inFlight.current === pending) inFlight.current = false; }
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    const update = () => { if (!document.hidden) refresh(controller.signal); };
    update(); const interval = setInterval(update, 5000), clock = setInterval(() => setNow(Date.now()), 1000);
    const offline = () => { setConnected(false); setError('You are offline. Saved counts are unconfirmed.'); };
    document.addEventListener('visibilitychange', update); window.addEventListener('online', update); window.addEventListener('offline', offline);
    return () => { controller.abort(); clearInterval(interval); clearInterval(clock); document.removeEventListener('visibilitychange', update); window.removeEventListener('online', update); window.removeEventListener('offline', offline); };
  }, [refresh]);
  return { data, connected, error, now: now + offset, refresh };
}
function Status({ shelter, network }) {
  const state = availability(shelter, network.now, network.connected);
  return <span className={'hoc-status hoc-' + state}>{state === 'available' ? <CircleCheck size={14}/> : state === 'full' ? <HouseHeart size={14}/> : <Clock size={14}/>}{state === 'available' ? 'Staff-reported openings' : state === 'full' ? 'Staff reported full / admissions closed' : 'Availability unconfirmed'}</span>;
}
function ShelterEditor({ shelter, network, saved }) {
  const [draft, setDraft] = useState(shelter), [policy, setPolicy] = useState(shelter), [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [error, setError] = useState('');
  const conflict = shelter.version > draft.version;
  const run = async (action, body) => {
    setBusy(true); setError(''); setMessage('');
    try { const result = await demoRequest(action, body); if (action === 'availability') {setDraft(result); setPolicy(result);} setMessage(action === 'availability' ? 'Saved to the shared database. The visitor view will refresh within five seconds while visible.' : 'Submitted for administrator review. Published policies have not changed.'); await saved(); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const toggle = (field, value) => setPolicy(p => ({...p, [field]: p[field].includes(value) ? p[field].filter(x => x !== value) : [...p[field], value]}));
  return <section className="hoc-editor"><div className="hoc-section-head"><div><p className="hoc-eyebrow">YOUR ASSIGNED SHELTER</p><h2>{shelter.name}</h2></div><Status shelter={shelter} network={network}/></div>
    {conflict && <div className="hoc-notice" role="alert">This record changed on the server. Your unsaved input has been kept.<button className="hoc-button secondary" onClick={() => {setDraft(shelter); setPolicy(shelter); setError('');}}>Load latest record</button></div>}
    <form className="hoc-edit-form" onSubmit={e => {e.preventDefault(); run('availability', {id:shelter.id, version:draft.version, availableBeds:Number(draft.availableBeds), admissionsOpen:draft.admissionsOpen});}}><h3>Current availability</h3><p>Total configured capacity: <strong>{shelter.capacity} beds</strong></p><label>Available beds<input required type="number" min="0" max={shelter.capacity} step="1" value={draft.availableBeds ?? ''} onChange={e => setDraft({...draft, availableBeds:e.target.value})}/></label><label className="hoc-check"><input type="checkbox" checked={draft.admissionsOpen} onChange={e => setDraft({...draft, admissionsOpen:e.target.checked})}/> Admissions open</label><p className="hoc-source">Saving confirms this report for ten minutes. Reconfirm even if the count has not changed.</p><button className="hoc-button" disabled={busy || conflict || draft.availableBeds === '' || !network.connected}>Save availability</button></form>
    <details className="hoc-policy"><summary>Hours, services, eligibility & walk-in policy</summary><p>Changes to these details need administrator approval. Availability updates publish immediately.</p><form className="hoc-edit-form" onSubmit={e => {e.preventDefault(); run('policy', {id:shelter.id, version:draft.version, policy});}}><label>Intake hours<input required maxLength="200" value={policy.hours} onChange={e => setPolicy({...policy, hours:e.target.value})}/></label><label className="hoc-check"><input type="checkbox" checked={policy.walkin} onChange={e => setPolicy({...policy, walkin:e.target.checked})}/> Walk-ins accepted</label><fieldset><legend>Eligible households</legend>{groups.map(g => <label className="hoc-check" key={g}><input type="checkbox" checked={policy.groups.includes(g)} onChange={() => toggle('groups', g)}/>{labels[g]}</label>)}</fieldset><fieldset><legend>Services</legend>{serviceTypes.map(s => <label className="hoc-check" key={s}><input type="checkbox" checked={policy.services.includes(s)} onChange={() => toggle('services', s)}/>{labels[s]}</label>)}</fieldset><button className="hoc-button secondary" disabled={busy || conflict || !policy.groups.length || !policy.services.length || !network.connected}>Request policy review</button></form></details>
    {message && <p className="hoc-success" role="status">{message}</p>}{error && <p className="hoc-error" role="alert">{error}</p>}
  </section>;
}
function Admin({ saved }) {
  const [queue, setQueue] = useState([]), [reasons, setReasons] = useState({}), [confirm, setConfirm] = useState(false), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const refresh = useCallback(() => demoRequest('policies').then(d => setQueue(d.items)).catch(e => setError(e.message)), []);
  useEffect(() => { refresh(); }, [refresh]);
  const act = async (action, body) => { setBusy(true); setError(''); try {await demoRequest(action, body); setConfirm(false); await saved(); await refresh();} catch(e) {setError(e.message);} finally {setBusy(false);} };
  return <section className="hoc-editor"><h2>Presentation controls</h2><p>These controls affect only the fictional network. Reset restores all ten starting records and cancels pending policy proposals.</p><button className="hoc-button secondary" disabled={busy} onClick={() => act('expire', {})}>Show expired Sunrise report</button><label className="hoc-check"><input type="checkbox" checked={confirm} onChange={e => setConfirm(e.target.checked)}/> I want to reset the fictional network.</label><button className="hoc-button" disabled={busy || !confirm} onClick={() => act('reset', {confirmation:'RESET FICTIONAL NETWORK'})}>Reset demo network</button><div className="hoc-section-head"><h3>Policy proposals</h3><button className="hoc-text-button" onClick={refresh}>Refresh proposals</button></div>{!queue.length && <p>No pending policy proposals.</p>}{queue.map(p => <article className="hoc-review" key={p.id}><strong>{p.shelter_id} · record version {p.base_version}</strong><p>{p.proposed.hours} · {p.proposed.walkin ? 'Walk-ins' : 'Referral / appointment'}</p><p>{p.proposed.groups.map(g => labels[g]).join(', ')} · {p.proposed.services.map(s => labels[s]).join(', ')}</p><label>Review reason<input maxLength="500" value={reasons[p.id] || ''} onChange={e => setReasons({...reasons, [p.id]:e.target.value})}/></label><div className="hoc-actions">{['approved','rejected'].map(decision => <button key={decision} className="hoc-button secondary" disabled={busy || (reasons[p.id] || '').trim().length < 3} onClick={() => act('review', {id:p.id, decision, reason:reasons[p.id]})}>{decision === 'approved' ? 'Approve' : 'Reject'}</button>)}</div></article>)}{error && <p className="hoc-error" role="alert">{error}</p>}</section>;
}
function Staff({ network }) {
  const [staff, setStaff] = useState(null), [loading, setLoading] = useState(true), [email, setEmail] = useState('sunrise@demo.shelteriq.test'), [password, setPassword] = useState(''), [error, setError] = useState(''), [history, setHistory] = useState([]), [busy, setBusy] = useState(false);
  useEffect(() => { const controller = new AbortController(); demoRequest('session', undefined, controller.signal).then(d => setStaff(d.staff)).catch(e => {if(!controller.signal.aborted)setError(e.message);}).finally(() => {if(!controller.signal.aborted)setLoading(false);}); return () => controller.abort(); }, []);
  const refreshHistory = useCallback(async () => {try {setHistory((await demoRequest('history')).items);} catch(e) {setError(e.message);}}, []);
  useEffect(() => { if(!staff)return; const controller=new AbortController(); demoRequest('history', undefined, controller.signal).then(d=>setHistory(d.items)).catch(e=>{if(!controller.signal.aborted)setError(e.message);}); return()=>controller.abort(); }, [staff]);
  const saved = async () => {await network.refresh(); await refreshHistory();};
  const login = async e => {e.preventDefault(); setBusy(true); setError(''); try {setStaff((await demoRequest('login', {email,password})).staff); setPassword('');} catch(err) {setError(err.message);} finally {setBusy(false);} };
  if (loading) return <p role="status">Checking your demo session…</p>;
  if (!staff) return <section className="hoc-login"><div><ShieldCheck size={30}/><h1>Staff sign-in</h1><p>Use a fictional provider account to update its assigned shelter. Your visitor device will see the shared update.</p><details><summary>Demo provider credentials</summary><p>Choose any shelter ID shown in the network, for example <strong>sunrise</strong> or <strong>harbor</strong>.</p><p>Email: <code>sunrise@demo.shelteriq.test</code><br/>Password: <code>ShelterDemo!2027</code></p><p>These public demonstration accounts have access only to fictional data. Administrator credentials are private.</p></details></div><form onSubmit={login}><label>Email<input type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} required/></label><label>Password<input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required maxLength="128"/></label><button className="hoc-button" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>{error && <p className="hoc-error" role="alert">{error}</p>}</form></section>;
  const assigned = network.data?.shelters.find(s => s.id === staff.shelterId);
  return <><div className="hoc-section-head"><div><h1>{staff.role === 'admin' ? 'Demo administrator' : 'Provider dashboard'}</h1><p>{staff.email} · session expires after one hour</p></div><button className="hoc-button secondary" onClick={async () => {try {await demoRequest('logout', {});setStaff(null);setHistory([]);} catch(e) {setError(e.message);}}}>Sign out</button></div>{staff.role === 'admin' ? <Admin saved={saved}/> : assigned ? <ShelterEditor key={assigned.id} shelter={assigned} network={network} saved={saved}/> : <p>Loading your assigned shelter…</p>}
    <section className="hoc-editor"><div className="hoc-section-head"><h2>Update history</h2><button className="hoc-text-button" onClick={refreshHistory}>Refresh history</button></div><p>Provider accounts can view only their shelter’s changes.</p>{!history.length && <p>No changes recorded yet.</p>}{history.slice(0,20).map(h => <article className="hoc-history" key={h.id}><strong>{h.shelter_id} · {h.action}</strong><p>{h.actor} · {new Date(h.created_at).toLocaleString()}</p>{h.record.before && <p>Available beds: {h.record.before.availableBeds ?? 'unconfirmed'} → {h.record.after.availableBeds ?? 'unconfirmed'} · version {h.record.after.version}</p>}</article>)}{error && <p className="hoc-error" role="alert">{error}</p>}</section>
  </>;
}
export default function NetworkWorkspace({ language = 'en', view = 'intake', onViewChange }) {
  const network = useNetwork(), L = networkCopy(language);
  const [filters, setFilters] = useState({ group:'adults', service:'shelter', walkin:true });
  const [selectedId, setSelectedId] = useState(null);
  const shelters = rankShelters(network.data?.shelters || [], filters, network.now, network.connected);
  return <section className="network-workspace" aria-label={L.banner}>
    <div className="hoc-demo-banner">{L.banner}</div>
    <nav className="nav-tabs" aria-label={L.banner}>{Object.entries(L.tabs).map(([id, label]) => <button key={id} className={'nav-tab ' + (view === id ? 'active' : '')} aria-current={view === id ? 'page' : undefined} onClick={() => onViewChange(id)}>{label}</button>)}</nav>
    <main className="app-main"><div className="scroll-panel hoc-panel" key={view}>
      <div className="hoc-connection"><span className={network.connected ? 'online' : ''}/><span>{network.connected ? L.connected : L.disconnected}</span><button aria-label={L.refresh} onClick={() => network.refresh()}><RefreshCw size={15}/></button></div>
      {network.error && <p className="hoc-error" role="alert">{L.failed}</p>}
      {!network.data && !network.error && <p className="hoc-loading" role="status">{L.loading}</p>}
      {view === 'staff' ? <div className="hoc-staff">{language !== 'en' && <p className="hoc-source">{L.staffEnglish}</p>}<Staff network={network}/></div> : <NetworkVisitor network={network} language={language} view={view} onViewChange={onViewChange} filters={filters} setFilters={setFilters} shelters={shelters} selectedId={selectedId} setSelectedId={setSelectedId}/>}
      <p className="hoc-privacy">{L.privacy}</p>
    </div></main>
  </section>;
}
