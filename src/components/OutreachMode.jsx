import { detectCrisis } from '../lib/crisis.js';
import { uiCopy } from '../lib/uiCopy.js';
import { sessionStore as sessionStorage } from '../lib/storage.js';
import { releaseCopy } from "../lib/releaseCopy";
import { useEffect, useRef, useState } from "react";
import { OUTREACH_STATE_KEY, outreachNeeds, readOutreachState } from '../lib/outreachState.js';
import { runOutreachLookup } from "../lib/gemini";
import { enrichResults } from "../lib/matching";
import { logSearch } from "../lib/searchIntelligence";
import { ServiceCard, SkeletonCard } from "./ServiceCard";
import { IntelligenceDashboard } from "./IntelligenceDashboard";
import { useGeolocation } from "../hooks/useGeolocation";
import { t } from "../lib/i18n";

export function OutreachMode({ language, onNavigateService, onCrisisDetected }) {
  const R=releaseCopy(language),U=uiCopy(language);
  const [search, setSearch] = useState(() => readOutreachState(sessionStorage.getItem(OUTREACH_STATE_KEY)));
  const {requestedNeed, broadArea, activeTab, query, results, hasSearched, notice} = search;
  const active = useRef(true);
  useEffect(() => {active.current=true;return () => {active.current=false;};}, []);
  useEffect(() => {sessionStorage.setItem(OUTREACH_STATE_KEY, JSON.stringify(search));}, [search]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const { coords } = useGeolocation();
  const L = t(language);

  const changeSearch = (field, value) => {
    setSearch(previous => ({...previous, [field]:value, results:[], notice:'', hasSearched:false}));
    setError('');
  };

  const handleSearch = async () => {
    if (!query.trim() || loading) return;
    const crisis=detectCrisis(query);if(crisis&&onCrisisDetected){onCrisisDetected(crisis,query);return;}
    setLoading(true);
    setError("");
    setSearch(previous => ({...previous, notice:''}));
    try {
      const response = await runOutreachLookup(query, language,{need:requestedNeed,area:broadArea});
      if (!active.current) return;
      if (response.type !== "results") { setSearch(previous => ({...previous, notice:response.text, results:[], hasSearched:true})); return; }
      const enriched = enrichResults(response.data.matches, response.data.reasons, coords,language);
      setSearch(previous => ({...previous, results:enriched, notice:response.notice || '', hasSearched:true}));
      logSearch({
        requestedNeed:response.meta?.need||requestedNeed,broadArea:response.meta?.area||broadArea,language,
        resultsCount: enriched.length, serviceIds: enriched.map(s=>s.id),
        serviceTypes: enriched.flatMap(s => s.type)
      });
    } catch {
      if (!active.current) return;
      setError(L.outreachError);
      setSearch(previous => ({...previous, results:[], hasSearched:true}));
    } finally { if (active.current) setLoading(false); }
  };

  return (
    <div className="outreach-panel">
      <p className="outreach-header">{L.outreachTitle}</p>

      <div className="outreach-tabs">
        <button
          className={`outreach-tab${activeTab === "search" ? " active" : ""}`}
          data-tab="search"
          onClick={() => {
            setSearch(previous => ({...previous, activeTab:'search'}));
          }}
        >
          {U.search}
        </button>
        <button
          className={`outreach-tab${activeTab === "intelligence" ? " active" : ""}`}
          data-tab="intelligence"
          onClick={() => {
            setSearch(previous => ({...previous, activeTab:'intelligence'}));
          }}
        >
          {U.intelligence}
        </button>
      </div>

      {activeTab === "search" && (
        <>
          <div className="release-panel"><label>{R.need}<select value={requestedNeed} disabled={loading} onChange={e=>changeSearch('requestedNeed',e.target.value)}>{outreachNeeds.map(n=><option key={n} value={n}>{L.typeBadge[n]||(n==="other"?(language==="es"?"Otro / no sé":language==="ht"?"Lòt / pa konnen":"Other / not sure"):n)}</option>)}</select></label><label>{R.area}<select value={broadArea} disabled={loading} onChange={e=>changeSearch('broadArea',e.target.value)}>{["unsure","north","central","south"].map(a=><option key={a} value={a}>{R[a]}</option>)}</select></label></div>
          <div className="outreach-form">
            <input
              aria-label={U.query}
              maxLength={3000}
              value={query}
              disabled={loading}
              onChange={e => {
                changeSearch('query', e.target.value);
              }}
              onKeyDown={e => e.key === "Enter" && handleSearch()}
              placeholder={L.outreachPlaceholder}
              className="outreach-input"
            />
            <button onClick={handleSearch} disabled={loading || !query.trim()} className="btn-outreach-search">
              {loading ? "..." : L.outreachSearch}
            </button>
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          {notice && <p className="search-notice" role="status">{notice}</p>}
          {!loading && !error && !notice && hasSearched && results.length === 0 && <p>{L.noResultsTitle}</p>}
          {loading
            ? [0, 1, 2].map(i => <SkeletonCard key={i} />)
            : results.map((service, i) => (
              <ServiceCard
                key={`${service.id}:${language}:${service.version || 1}`}
                service={service}
                rank={i + 1}
                need={requestedNeed}
                language={language}
                onNavigate={service=>onNavigateService(service,results)}
              />
            ))}
        </>
      )}

      {activeTab === "intelligence" && <IntelligenceDashboard language={language} />}
    </div>
  );
}
