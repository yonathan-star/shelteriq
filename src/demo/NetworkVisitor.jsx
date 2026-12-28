import { useCallback } from 'react';
import { ChevronDown, CircleCheck, Clock, HouseHeart, MapPinned, Search, TriangleAlert } from 'lucide-react';
import { ServiceMap } from '../components/ServiceMap.jsx';
import { availability, groups, serviceTypes } from './model.js';
import { networkCopy } from './networkCopy.js';

const demoOrigin = { lat: 26.14, lng: -80.15 };

export function NetworkStatus({ shelter, network, language = 'en' }) {
  const L = networkCopy(language), state = availability(shelter, network.now, network.connected);
  const Icon = state === 'available' ? CircleCheck : state === 'full' ? HouseHeart : Clock;
  return <span className={`hoc-status hoc-${state}`}><Icon size={14} aria-hidden="true"/>{L[state]}</span>;
}

function ShelterCard({ shelter: s, rank, network, language, selected, select }) {
  const L = networkCopy(language), state = availability(s, network.now, network.connected);
  return <article className={`service-card hoc-card${selected ? ' selected' : ''}`} data-shelter={s.id}>
    <div className="service-top"><span className={`rank-badge rank-${rank}`}>{rank}</span><div><h3 className="service-name">{s.name}</h3><p className="service-distance">{L.miles(s.distance)}</p></div></div>
    <NetworkStatus shelter={s} network={network} language={language}/>
    <div className="hoc-bed-count"><strong>{state === 'unconfirmed' || !s.admissionsOpen ? '—' : s.availableBeds}</strong><span>{state === 'unconfirmed' ? L.unknown : !s.admissionsOpen ? L.closed : L.capacity(s.capacity)}</span></div>
    <p>{s.walkin ? L.walkins : L.referral}</p><p>{s.hours}</p>
    <div className="hoc-tags">{s.groups.map(g => <span key={g}>{L.labels[g]}</span>)}</div>
    <p className="hoc-source">{s.confirmedAt ? `${L.confirmed}: ${new Date(s.confirmedAt).toLocaleTimeString(language === 'ht' ? 'fr-HT' : language)}` : L.never}. {L.expires}</p>
    <button className="hoc-button secondary" onClick={() => select(s.id)}><MapPinned size={16} aria-hidden="true"/>{L.select}</button>
  </article>;
}

export default function NetworkVisitor({ network, language, view, onViewChange, filters, setFilters, shelters, selectedId, setSelectedId }) {
  const selectMap = useCallback(s => setSelectedId(s.id), [setSelectedId]);
  const L = networkCopy(language);
  const selected = network.data?.shelters.find(s => s.id === selectedId);
  const selectedUnavailable = selected && (availability(selected, network.now, network.connected) !== 'available' || !shelters.some(s => s.id === selected.id));
  const activeCount = shelters.filter(s => availability(s, network.now, network.connected) === 'available').length;
  const select = id => { setSelectedId(id); onViewChange('map'); };
  if (view === 'intake') return <form className="intake-form hoc-intake" onSubmit={e => {e.preventDefault(); onViewChange('results');}}>
    <p className="hoc-eyebrow">HOUSE OF CODE · DEMO</p><h1 className="intake-heading">{L.heading}</h1><p className="intake-subheading">{L.intro}</p>
    {[['group', L.who, groups], ['service', L.service, serviceTypes]].map(([key, label, values]) => <label className="form-group" key={key}><span className="form-label">{label}</span><span className="select-wrap"><select className="form-select" value={filters[key]} onChange={e => setFilters({...filters, [key]: e.target.value})}>{values.map(value => <option key={value} value={value}>{L.labels[value]}</option>)}</select><ChevronDown className="select-icon" size={18} aria-hidden="true"/></span></label>)}
    <label className="hoc-check"><input type="checkbox" checked={filters.walkin} onChange={e => setFilters({...filters, walkin:e.target.checked})}/>{L.walkin}</label>
    <button className="btn-submit" disabled={!network.data}><Search size={18} aria-hidden="true"/>{L.find}</button>
    <p className="hoc-source hoc-intake-note">{L.mapNote}</p>
  </form>;
  return <div className="hoc-visitor">
    <div className="hoc-section-head"><div><h1>{view === 'map' ? L.map : L.matches}</h1><p>{L.labels[filters.group]} · {L.labels[filters.service]}{filters.walkin ? ` · ${L.walkin}` : ''}</p></div><button className="btn-reset" onClick={() => onViewChange('intake')}>{L.change}</button></div>
    <p className="hoc-result-summary" role="status">{L.count(shelters.length)} · {L.openings(activeCount)}</p>
    {selectedUnavailable && <div className="hoc-notice" role="status"><TriangleAlert size={20} aria-hidden="true"/><div><strong>{L.changed}</strong><p>{selected.name}. {L.changedText}</p><button className="hoc-text-button" onClick={() => setSelectedId(null)}>{L.clear}</button></div></div>}
    {view === 'map' ? <>
      <p className="hoc-map-warning">{L.mapNote}</p>
      <div className="hoc-map"><ServiceMap scoped selectionOnly selectionLabel={L.select} center={demoOrigin} services={shelters.map(s => ({...s, publicStatus:'unknown', name:`${s.name} · ${availability(s, network.now, network.connected) === 'available' ? L.beds(s.availableBeds, s.capacity) : L[availability(s, network.now, network.connected)]}`}))} language={language} navTarget={null} onNavigate={selectMap} getMarkerStyle={s => ({color:availability(s, network.now, network.connected) === 'available' ? '#1a7a4a' : availability(s, network.now, network.connected) === 'full' ? '#a63d3d' : '#a87812', radius:s.id === selectedId ? 11 : 7})}/></div>
      <div className="hoc-legend">{['available','full','unconfirmed'].map(state => <span key={state}><i className={`hoc-dot hoc-dot-${state}`} aria-hidden="true"/>{L[state]}</span>)}</div>
      {selected && <section className="release-card"><p className="hoc-eyebrow">{L.selected}</p><h2>{selected.name}</h2><NetworkStatus shelter={selected} network={network} language={language}/><button className="hoc-text-button" onClick={() => setSelectedId(null)}>{L.clear}</button></section>}
      <button className="hoc-button secondary" onClick={() => onViewChange('results')}>{L.results}</button>
    </> : <>
      <p className="hoc-source">{L.ranking}</p><button className="hoc-button secondary hoc-map-link" onClick={() => onViewChange('map')}><MapPinned size={16} aria-hidden="true"/>{L.map}</button>
      <div className="hoc-results">{shelters.map((s, i) => <ShelterCard key={s.id} shelter={s} rank={i+1} network={network} language={language} selected={selectedId === s.id} select={select}/>)}</div>
    </>}
    {!shelters.length && network.data && <p className="hoc-empty">{L.empty}</p>}
    <p className="hoc-source hoc-intake-note">{L.caution}</p>
  </div>;
}
