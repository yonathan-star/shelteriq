import { RegionPicker, RegionBar, RegionalSearch } from './components/RegionalSearch.jsx';
import { getDistanceMiles } from './lib/geo.js';
import { broward } from './lib/regions.js';
import { uiCopy } from './lib/uiCopy.js';
import { PrivacyControls } from './components/PrivacyControls.jsx';
import { validService } from './lib/storage.js';
import { localStore as localStorage,sessionStore as sessionStorage } from './lib/storage.js';
import { PreventionIntake } from "./components/PreventionIntake";
import { ActionPlan } from "./components/ActionPlan";
import { DisasterCenter } from "./components/DisasterCenter";
import { ProviderReviewQueue } from "./components/ProviderReviewQueue";
import { refreshServices, logRequest } from "./lib/serviceRepository";
import { releaseCopy } from "./lib/releaseCopy";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { networkLocation, networkUrl } from './demo/navigation.js';
import { networkCopy } from './demo/networkCopy.js';
import { LocateFixed } from 'lucide-react';
import { IntakeForm } from "./components/IntakeForm";
import { ResultsPanel } from "./components/ResultsPanel";
import { MapView } from "./components/MapView";
import { OutreachMode } from "./components/OutreachMode";
import { LanguageToggle } from "./components/LanguageToggle";
import { OfflineBanner } from "./components/OfflineBanner";
import { HomePage } from "./components/HomePage";
import { CrisisBanner } from "./components/CrisisBanner";
import { filterServices, enrichResults } from "./lib/matching";
import { runComplexIntake } from "./lib/gemini";
import { recordAttempt, resetMemory, getMemorySummary } from "./lib/triageMemory";
import { useGeolocation } from "./hooks/useGeolocation";

const NetworkWorkspace = lazy(() => import('./demo/DemoApp.jsx'));

// Remove old ChatInterface session storage key — can cause Gemini history errors
sessionStorage.removeItem("shelteriq_greeting");

function loadSavedResults() {
  try { const value=JSON.parse(localStorage.getItem("sq_results") || "null");return Array.isArray(value)&&value.every(validService)?value:null; } catch { return null; }
}

export default function App() {
  const [networkOpen, setNetworkOpen] = useState(() => Boolean(networkLocation(window.location)));
  const [networkView, setNetworkView] = useState(() => networkLocation(window.location)?.view || 'intake');
  const [region,setRegion]=useState(null);
  const [showHome, setShowHome] = useState(() => !networkLocation(window.location));
  useEffect(() => {
    const syncNetwork = () => {
      const entry = networkLocation(window.location);
      setNetworkOpen(Boolean(entry));
      setNetworkView(entry?.view || 'intake');
      setShowHome(!entry);
    };
    window.addEventListener('popstate', syncNetwork);
    return () => window.removeEventListener('popstate', syncNetwork);
  }, []);
  const changeNetworkView = next => {
    if (window.location.pathname + window.location.search !== networkUrl(next)) window.history.pushState({}, '', networkUrl(next));
    setNetworkView(next);
  };
  const openNetwork = () => { changeNetworkView('intake'); setNetworkOpen(true); setShowHome(false); };
  const goHome = () => {
    if (networkOpen) window.history.pushState({}, '', '/');
    setNetworkOpen(false);
    setShowHome(true);
  };
  const [language, updateLanguage] = useState(()=>["en","es","ht"].includes(localStorage.getItem("sq_language"))?localStorage.getItem("sq_language"):"en");
  const setLanguage=value=>{updateLanguage(value);localStorage.setItem("sq_language",value);};
  const R=releaseCopy(language),U=uiCopy(language);
  const [storageError,setStorageError]=useState(false);
  useEffect(()=>{document.documentElement.lang=language;},[language]);
  useEffect(()=>{const failed=()=>setStorageError(true);window.addEventListener("sq-storage-error",failed);return()=>window.removeEventListener("sq-storage-error",failed);},[]);
  const [directoryVersion,setDirectoryVersion]=useState(0);
  useEffect(()=>{let active=true;const refresh=()=>refreshServices().then(()=>{if(active)setDirectoryVersion(v=>v+1);});refresh();const timer=setInterval(refresh,60000);return()=>{active=false;clearInterval(timer);};},[]);
  const [view, setView] = useState(() => loadSavedResults() ? "results" : "intake");
  const tabsRef = useRef(null);
  useEffect(() => {
    tabsRef.current?.querySelector('.nav-tab.active')?.scrollIntoView({block:'nearest', inline:'nearest'});
  }, [view, language, networkOpen, showHome]);
  const [lastStandardView, setLastStandardView] = useState(() => loadSavedResults() ? "results" : "intake");
  const [results, setResults] = useState(() => loadSavedResults() || []);
  const [navTarget, setNavTarget] = useState(null);
  const [mapMode, setMapMode] = useState("services");
  const [intakeMeta, setIntakeMeta] = useState(() => {
    try { return JSON.parse(localStorage.getItem("sq_meta") || "{}"); } catch { return {}; }
  });
  const [loading, setLoading] = useState(false);
  const [searchMessage, setSearchMessage] = useState("");
  const [crisis, setCrisis] = useState(null); // { type, situation }
  const [locationRequest, setLocationRequest] = useState(0);
  const locationEnabled = locationRequest > 0;
  const requestLocation = () => setLocationRequest(n => Math.abs(n) + 1);
  const { coords:fix, heading, speed, accuracy,error:locationError } = useGeolocation(locationEnabled, locationRequest);

  const coords=locationEnabled?fix:null;
  const setStandardView = (nextView) => {
    setLastStandardView(nextView);
    setView(nextView);
  };
  const resetSearchMap = () => {
    setNavTarget(null);
    setMapMode("services");
  };
  const openResultsMap = () => {
    resetSearchMap();
    setStandardView("map");
  };

  const handleSimpleSubmit = async (need, who, area) => {
    if (loading) return;
    setLoading(true);
    try {
      await refreshServices();
      setSearchMessage("");
      const matched = filterServices(need, who, area, coords,undefined,language);
      const meta = { need, who, area };
      logRequest(need,area,matched.length,language,matched.map(s=>s.id),who);
      setResults(matched);
      resetSearchMap();
      setIntakeMeta(meta);
      recordAttempt({ query: `${need} · ${who} · ${area}`, resultsShown: matched });
      localStorage.setItem("sq_results", JSON.stringify(matched));
      localStorage.setItem("sq_meta", JSON.stringify(meta));
      localStorage.removeItem("sq_qa");
      setStandardView("results");
    } finally { setLoading(false); }
  };

  const handleComplexSubmit = async (situation) => {
    if (loading) return;
    setSearchMessage("");
    setLoading(true);
    try {
      await refreshServices();
      const response = await runComplexIntake(situation, language);
      if (response.type === "results") {
        const matched = enrichResults(response.data.matches, response.data.reasons, coords,language);
        setIntakeMeta({ complex: true, ...response.meta });
        logRequest(response.meta?.need || "other",response.meta?.area || "unsure",matched.length,language,matched.map(s=>s.id));
        setSearchMessage(response.notice || "");
        recordAttempt({ query: situation, resultsShown: matched });
        setResults(matched);
        resetSearchMap();
        localStorage.setItem("sq_results", JSON.stringify(matched));
        localStorage.setItem("sq_meta", JSON.stringify({ complex: true, ...response.meta }));
        localStorage.removeItem("sq_qa");
        setStandardView("results");
      } else { setSearchMessage(response.text); }
    } catch {
      setSearchMessage(language === "es" ? "No se pudo buscar. Use el formulario rápido o inténtelo de nuevo." : language === "ht" ? "Rechèch la pa mache. Sèvi ak fòm rapid la oswa eseye ankò." : "Search could not finish. Use the quick form or try again.");
    } finally { setLoading(false); }
  };

  const handleSuggestNext = async () => {
    const summary = getMemorySummary();
    if (!summary || loading) return;
    setLoading(true);
    try {
      const situation = `${summary.lastQuery || "shelter"}. Please find different options.`;
      const response = await runComplexIntake(situation, language, summary);
      if (response.type === "results") {
        const matched = enrichResults(response.data.matches, response.data.reasons, coords,language);
        recordAttempt({ query: summary.lastQuery || "shelter", resultsShown: matched });
        setSearchMessage(response.notice || "");
        setIntakeMeta({ complex: true, ...response.meta });
        setResults(matched);
        resetSearchMap();
        localStorage.setItem("sq_results", JSON.stringify(matched));
        localStorage.setItem("sq_meta", JSON.stringify({ complex: true, ...response.meta }));
        localStorage.removeItem("sq_qa");
        setStandardView("results");
      }
      else { setSearchMessage(response.text); }
    } catch {
      setSearchMessage("Search could not finish. Please try again.");
    }
    setLoading(false);
  };

  const handleCrisisDetected = (type, situation) => {
    setCrisis({ type, situation });
    setView("crisis");
  };

  const handleCrisisDismiss = async () => {
    // After dismissing crisis banner, run the intake as normal
    const pendingSituation = crisis?.situation;
    setCrisis(null);
    setStandardView("intake");
    if (pendingSituation) {
      await handleComplexSubmit(pendingSituation);
    }
  };

  const handleReset = () => {
    setResults([]);
    setIntakeMeta({});
    setSearchMessage("");
    setCrisis(null);
    setNavTarget(null);
    resetMemory();
    localStorage.removeItem("sq_results");
    localStorage.removeItem("sq_meta");
    localStorage.removeItem("sq_qa");
    setStandardView("intake");
  };

  const searching = ['intake','map','results'].includes(view) && !(view==='map'&&mapMode==='hazards');
  const changeRegion=()=>{
    setLocationRequest(n=>-Math.abs(n));
    setNavTarget(null);
    setMapMode('services');
    setRegion(null);
    setSearchMessage('');
    setStandardView('intake');
  };
  if (showHome) {
    return (
      <HomePage
        language={language}
        onNetwork={openNetwork}
        onPrevention={()=>{setRegion(broward);setShowHome(false);setStandardView("prevention");}}
        onDisaster={()=>{setShowHome(false);setStandardView("disaster");}}
        onPlan={()=>{setRegion(broward);setShowHome(false);setStandardView("plan");}}
        onUserMode={() => { setShowHome(false); changeRegion(); }}
        onOutreachMode={() => { setRegion(broward); setShowHome(false); setView("outreach"); }}
      />
    );
  }

  const outside=locationEnabled && searching && region?.id==='broward' && coords && getDistanceMiles(coords,broward)>50;
  const selectRegion=place=>{
    setLocationRequest(n=>-Math.abs(n));
    setRegion(place);
    setMapMode('services');
    setNavTarget(null);
    setStandardView('intake');
  };
  const regional=searching && (region?.id!=='broward'||outside);
  const isOutreach = view === "outreach";

  const handleNavigateToService = (service, activeResults) => {
    if(activeResults)setResults(activeResults);
    setMapMode("services");
    setNavTarget(service);
    setStandardView("map");
  };

  return (
    <div className="app-shell">
      <header>
        <div>
          <button className="logo logo-home" onClick={goHome} aria-label={R.home}>ShelterIQ</button>
        </div>
        <div className="header-actions">
          <LanguageToggle current={language} onChange={setLanguage} />
          <button
            onClick={() => {
              if (networkOpen) { goHome(); return; }
              if (view === "outreach") {
                setView(lastStandardView);
                return;
              }
              setView("outreach");
            }}
            className="btn-mode"
          >
            {networkOpen ? networkCopy(language).exit : isOutreach ? U.user : U.outreach}
          </button>
        </div>
      </header>

      <OfflineBanner language={language} />
      {storageError&&<p className="search-notice" role="alert">{U.storageError}</p>}

      {networkOpen ? <Suspense fallback={<main className="app-main"><p role="status">{networkCopy(language).loading}</p></main>}><NetworkWorkspace language={language} view={networkView} onViewChange={changeNetworkView}/></Suspense> : <>{regional ? !region ? <main className="app-main"><div className="scroll-panel">
        <RegionPicker language={language} choose={selectRegion}/>
      </div></main> : outside ? <main className="app-main"><RegionBar region={region} language={language} change={changeRegion}/>
        <div className="scroll-panel"><RegionPicker language={language} choose={selectRegion}/></div></main> :
        <RegionalSearch region={region} language={language} change={changeRegion} userCoords={locationEnabled?coords:null}
          userHeading={heading} userAccuracy={accuracy} locationError={locationError}
          locating={locationEnabled&&!locationError&&!coords} onRequestLocation={requestLocation}/> : <>
      {searching && region && <RegionBar region={region} language={language} change={changeRegion}/>}
      {!isOutreach && view !== "crisis" && (
        <div className="nav-tabs" ref={tabsRef}>
          {[
            { id: "intake", label: U.intake },
            { id: "results", label: U.results },
            { id: "map", label: U.map },
            { id: "prevention", label: language==="es"?"Vivienda":language==="ht"?"Lojman":"Housing" },
            { id: "disaster", label: language==="es"?"Desastres":language==="ht"?"Dezas":"Disaster" },
            { id: "plan", label: R.plan },
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setStandardView(tab.id)}
              className={`nav-tab ${view === tab.id ? "active" : ""}`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      <main className="app-main" data-directory-version={directoryVersion}>
        {view==="prevention"&&<div className="tab-content scroll-panel"><PreventionIntake language={language} onPlan={()=>setStandardView("plan")} onShelter={()=>setStandardView("intake")}/></div>}
        {view==="plan"&&<div className="tab-content scroll-panel"><ActionPlan language={language} onPrevention={()=>setStandardView("prevention")}/></div>}
        {view==="disaster"&&<div className="tab-content scroll-panel"><DisasterCenter language={language} onOpenMap={()=>{setNavTarget(null);setMapMode("hazards");setStandardView("map");}}/></div>}
        {view==="review"&&<div className="tab-content scroll-panel"><ProviderReviewQueue language={language}/></div>}
        {searchMessage && !isOutreach && view !== "crisis" && <p className="search-notice" role="status">{searchMessage}</p>}
        {view === "crisis" && crisis && (
          <div className="tab-content scroll-panel">
            <CrisisBanner
              crisisType={crisis.type}
              language={language}
              onDismiss={handleCrisisDismiss}
            />
          </div>
        )}
        {view === "intake" && (
          <div className="tab-content scroll-panel">
            <IntakeForm
              language={language}
              onSimpleSubmit={handleSimpleSubmit}
              onComplexSubmit={handleComplexSubmit}
              onCrisisDetected={handleCrisisDetected}
              loading={loading}
            />
          </div>
        )}
        {view === "results" && (
          <div className="tab-content scroll-panel">
            <ResultsPanel
              key={results.map(service => service.id).join(",")}
              loading={loading}
              results={results}
              onReset={handleReset}
              language={language}
              need={intakeMeta.need}
              who={intakeMeta.who}
              onSuggestNext={handleSuggestNext}
              onViewMap={results.length > 0 ? openResultsMap : undefined}
              onNavigateService={handleNavigateToService} onCrisisDetected={handleCrisisDetected}
            />
          </div>
        )}
        {view === "map" && (
          <div className="tab-content map-panel">
            {(!locationEnabled || locationError) && !(navTarget && mapMode === "services") && <button className="map-location-prompt" aria-label={language==="es"?"Usar mi ubicación":language==="ht"?"Sèvi ak kote mwen ye":"Use my location"} title={language==="es"?"Usar mi ubicación":language==="ht"?"Sèvi ak kote mwen ye":"Use my location"} onClick={requestLocation}><LocateFixed size={17}/></button>}
            {locationEnabled && locationError && (!navTarget || coords || mapMode !== "services") && <p className="location-notice" role="status">{language==='es'?'Ubicación no disponible. Puede explorar el mapa.':language==='ht'?'Kote ou ye pa disponib. Ou ka eksplore kat la.':'Location unavailable. You can still explore the map.'}</p>}
            <MapView
              mapMode={mapMode}
              onMapModeChange={setMapMode}
              onNavigateService={handleNavigateToService}
              services={results.length > 0 ? results : []}
              onRequestLocation={requestLocation}
              locating={locationEnabled && !locationError && !coords}
              locationError={locationError}
              userCoords={locationEnabled?coords:null}
              userHeading={heading}
              userSpeed={speed}
              userAccuracy={accuracy}
              language={language}
              navTarget={navTarget}
              onClearNavTarget={() => setNavTarget(null)}
            />
          </div>
        )}
        {view === "outreach" && (
          <div className="tab-content scroll-panel">
            <button className="review-entry" onClick={()=>setView("review")}>{R.review}</button>
            <OutreachMode language={language} onNavigateService={handleNavigateToService} onCrisisDetected={handleCrisisDetected} />
          </div>
        )}
      </main>
      </>}</>}
      <PrivacyControls language={language}/>
    </div>
  );
}
