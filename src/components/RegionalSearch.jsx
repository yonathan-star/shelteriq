import { globalDirectories, localReferral } from '../lib/globalDirectories.js';
import { useEffect, useState } from 'react';
import { broward, dc, mexico, regionAt, dcServices } from '../lib/regions.js';
import { getDistanceMiles } from '../lib/geo.js';
import { routingCopy } from '../lib/routingCopy.js';
import { ServiceMap } from './ServiceMap.jsx';

const words={
 en:['Where do you need help?','City and state or country','Find city','Change area','Near me','City searches use Photon. Nearby searches share a rounded location with Photon and, for UK food searches, Give Food.','No map listings found nearby. Try another city or use the links here.','Search unavailable. Try again or use a directory below.','Shelter','Food','With children','Men','Women','Call first to confirm eligibility and availability.','Directory listings only. Confirm eligibility, hours and availability before travel.','Family intake for DC residents. Assessment required.','DC shelter hotline','View source','US services','Mexico services','Searching…','Search Google Maps','Location unavailable. Enter your city.','City information','Recheck your area before starting a long trip.'],
 es:['¿Dónde necesitas ayuda?','Ciudad, estado o país','Buscar ciudad','Cambiar zona','Cerca de mí','Photon busca ciudades y recibe una ubicación aproximada en búsquedas locales. Give Food también la recibe al buscar comida en el Reino Unido.','Sin lugares en el mapa. Prueba otra ciudad o usa estos enlaces.','Búsqueda no disponible. Inténtalo de nuevo o usa un directorio.','Albergue','Comida','Con niños','Hombres','Mujeres','Llama antes para confirmar requisitos y disponibilidad.','Confirma los requisitos, el horario y la disponibilidad antes de ir.','Evaluación obligatoria para familias residentes de DC.','Línea de albergues de DC','Ver fuente','Servicios en EE. UU.','Servicios en México','Buscando…','Buscar en Google Maps','Ubicación no disponible. Escribe tu ciudad.','Información municipal','Revisa la zona antes de viajar lejos.'],
 ht:['Ki kote ou bezwen èd?','Vil, eta oswa peyi','Chèche vil','Chanje zòn','Toupre mwen','Photon chèche vil epi resevwa yon pozisyon apwoksimatif pou rechèch lokal. Give Food resevwa l tou pou manje nan Wayòm Ini.','Pa gen rezilta sou kat la. Eseye yon lòt vil oswa sèvi ak lyen sa yo.','Rechèch la pa mache. Eseye ankò oswa itilize yon anyè.','Abri','Manje','Avèk timoun','Gason','Fanm','Rele anvan pou konfime kondisyon ak disponiblite.','Verifye kondisyon yo, lè sèvis la ak disponiblite anvan ou ale.','Fanmi ki rete DC dwe fè yon evalyasyon.','Liy abri DC','Gade sous','Sèvis Ozetazini','Sèvis Meksik','N ap chèche…','Chèche sou Google Maps','Pozisyon pa disponib. Antre vil ou.','Enfòmasyon vil la','Tcheke zòn nan anvan yon vwayaj long.']
};
async function lookup(params,signal) {
 const response=await fetch('/api/places?'+new URLSearchParams(params),{signal});
 if(!response.ok) throw Error();
 return response.json();
}
function directories(t) {
 return <div className="region-links"><a href="https://211.org/about-us/your-local-211" target="_blank" rel="noreferrer">{t[18]} · 211</a>
 <a href="https://www.gob.mx/difnacional/documentos/directorio-nacional-de-instituciones-de-asistencia-social?idiom=es" target="_blank" rel="noreferrer">{t[19]} · DIF</a></div>;
}
export function RegionPicker({language,choose}) {
 const t=words[language], [city,setCity]=useState(''),[items,setItems]=useState([]),[status,setStatus]=useState(null);
 const busy=status===20;
 async function search(e) {
  e.preventDefault();
  const value=city.trim();
  if(value.length<2 || busy)return;
  const normalized=value.toLowerCase().replace(/[.,]/g,'').replace(/\s+/g,' ');
  if(['dc','washington dc','district of columbia'].includes(normalized))return choose(dc);
  if(['cdmx','mexico city','ciudad de méxico','ciudad de mexico'].includes(normalized))return choose(mexico);
  if(['broward','broward county','broward county fl','fort lauderdale fl'].includes(normalized))return choose(broward);
  setStatus(20);setItems([]);
  try {
   const list=await lookup({city:value},AbortSignal.timeout(9500));
   setItems(list);setStatus(list.length?null:6);
  }catch{setStatus(7);}
 }
 function gps(){
  if(!navigator.geolocation)return setStatus(22);
  setStatus(20);
  navigator.geolocation.getCurrentPosition(({coords:c})=>{
   const region=regionAt({lat:c.latitude,lng:c.longitude},t[4]);
   choose(region);
  },()=>setStatus(22),{timeout:10000,maximumAge:0});
 }
 return <div className="intake-form region-panel">
  <h2 className="intake-heading">{t[0]}</h2>
  <button className="btn-submit" disabled={busy} onClick={gps}>{routingCopy(language).useLocation}</button>
  <form onSubmit={search}><label className="form-label" htmlFor="city">{t[1]}</label>
   <input className="form-select" id="city" value={city} disabled={busy} maxLength={80} placeholder="Chicago, IL" onChange={e=>{setCity(e.target.value);setItems([]);setStatus(null);}}/>
   <button className="btn-mode" disabled={busy||city.trim().length<2}>{t[2]}</button>
  </form>
  {status!==null&&<p role="status">{t[status]}</p>}
  {items.map((item,i)=><button className="release-card" key={i} onClick={()=>choose({...regionAt(item,item.name),country:item.country})}>{item.name}</button>)}
  <div className="region-links">{[broward,dc,mexico].map(r=><button className="btn-mode" key={r.id} disabled={busy} onClick={()=>choose(r)}>{r.name}</button>)}</div>
  <p className="muted">{t[5]} · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a></p>
  {directories(t)}
 </div>;
}
export function RegionBar({language,region,change}) {
 return <div className="region-bar"><strong>{region.name}</strong><button className="btn-reset" onClick={change}>{words[language][3]}</button></div>;
}
function LocalResults({region,language,need,family,openMap}) {
 const t=words[language], L=routingCopy(language), official=region.id==='dc';
 const spanish=region.id==='cdmx'||region.country==='MX'||language==='es';
 const term=need;
 const [state,setState]=useState(null);
 useEffect(()=>{
  if(official)return;
  const controller=new AbortController();
  lookup({lat:region.lat,lng:region.lng,term,sources:1},AbortSignal.any([controller.signal,AbortSignal.timeout(9500)]))
   .then(data=>setState(Array.isArray(data)?{items:data}:data)).catch(()=>{if(!controller.signal.aborted)setState({items:[],failed:true});});
  return ()=>controller.abort();
 },[region,term,official]);
 const items=official?dcServices(need,family):state?.items;
 const country=state?.country||region.country||(official?'US':region.id==='cdmx'?'MX':'');
 const referral=localReferral(region,need);
 const credits=new Set(items?.map(s=>s.provider));
 const place=region.id==='local'&&!region.country?'':region.name;
 const query=(spanish||country==='MX'?(need==='food'?'comedor comunitario':'albergue para personas sin hogar'):(need==='food'?'food pantry':'homeless shelter'))+' '+place;
 return <>
  {official&&need==='shelter'&&<a href="tel:+12023997093">{t[16]} · 202-399-7093</a>}
  {region.id==='cdmx'&&<a href="tel:+525556581111">{t[23]} · Locatel 55 5658 1111</a>}
  {region.id==='cdmx'&&<article className="release-card">
   <strong>{need==='food'?'Comedores Populares para el Bienestar':'Centro de Valoración y Canalización'}</strong>
   <p>{t[13]}</p>
   <a target="_blank" rel="noreferrer" href={need==='food'?'https://www.dif.cdmx.gob.mx/programas/programa/programa-comedores-populares':'https://infocdmx.org.mx/personasituacioncalle/'}>{t[17]} · CDMX</a>
  </article>}
  {referral&&<article className="release-card">
   <strong>{referral.name}</strong>
   <p>{referral.detail[language]}</p>
   {referral.phone&&<a href={'tel:'+referral.phone.replaceAll(' ','')}>{L.call} · {referral.phone}</a>}
   <a href={referral.url} target="_blank" rel="noreferrer">{t[17]}</a>
  </article>}
  <p role="status">{!items?t[20]:state?.failed||(!items.length&&state?.partial)?t[7]:!items.length?t[6]:official?t[13]:t[14]}</p>
  {state?.partial&&items.length>0&&<p className="muted">{language==='es'?'Algunas fuentes no están disponibles.':language==='ht'?'Gen kèk sous ki pa disponib.':'Some directories are unavailable.'}</p>}
  <div className="region-links">{globalDirectories(country,need).map(([name,url])=><a key={url} target="_blank" rel="noreferrer" href={url}>{name}</a>)}</div>
  {credits.has('INEGI')&&<small>Fuente: INEGI, DENUE, mayo 2026. Selección y adaptación de ShelterIQ.</small>}
  {credits.has('HomelessHelp.net')&&<small>HomelessHelp.net · 2026-10-17 · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a> · Filtered by ShelterIQ</small>}
  {credits.has('Give Food')&&<small>© <a target="_blank" rel="noreferrer" href="https://www.givefood.org.uk/">Give Food</a></small>}
  {!!items?.length&&<button className="btn-mode" onClick={()=>openMap(items,null)}>{L.title} · {items.length}</button>}
  {items?.map(s=><article className="release-card" key={s.id}>
   <strong>{s.name}</strong>
   {s.group&&<p>{t[s.group==='men'?11:12]}</p>}
   {s.id==='family'&&<p>{t[15]}</p>}
   <p>{s.address}</p>
   {s.id==='MX-7743239'&&<p>{t[11]} · 18+</p>}
   <div className="region-links">{s.phone&&<a href={'tel:'+s.phone}>{s.phone=== '+12023997093'?t[16]:L.call} {s.phone}</a>}
    <a target="_blank" rel="noreferrer" href={s.source}>{s.provider||t[17]}</a>
    {s.website&&<a href={s.website} target="_blank" rel="noreferrer">{t[17]}</a>}
    <button className="btn-mode" onClick={()=>openMap(items,s)}>{L.navigate}</button></div>
  </article>)}
  <a href={'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(query)} target="_blank" rel="noreferrer">{t[21]}</a>
  <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a>
 </>;
}
export function RegionalSearch({region,language,change,...props}) {
 const t=words[language], [need,setNeed]=useState('shelter'),[family,setFamily]=useState(false),[map,setMap]=useState(null);
 const far=props.userCoords&&map?.target&&getDistanceMiles(props.userCoords,map.target.coords)>50;
 return <main className="app-main">
  <RegionBar region={region} language={language} change={change}/>
  {map?<><button className="btn-reset" onClick={()=>setMap(null)}>← {t[need==='food'?9:8]}</button>
   <div className="map-workspace-content">{far?<p className="release-card" role="status">{t[24]}</p>:
    <ServiceMap {...props} language={language} scoped center={region} services={map.items} navTarget={map.target} onNavigate={target=>setMap({...map,target})} onClearNavTarget={()=>setMap({...map,target:null})}/>}</div></>:
   <div className="scroll-panel"><div className="intake-form region-panel">
    <div className="region-links">{['shelter','food'].map((key,i)=><button className="btn-mode" key={key} aria-pressed={need===key} onClick={()=>setNeed(key)}>{t[8+i]}</button>)}</div>
    {region.id==='dc'&&need==='shelter'&&<label><input type="checkbox" checked={family} onChange={e=>setFamily(e.target.checked)}/> {t[10]}</label>}
    <LocalResults key={need} {...{region,language,need,family}} openMap={(items,target)=>setMap({items,target})}/>
   </div></div>}
 </main>;
}
