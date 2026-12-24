import { iso1A2Code } from '@rapideditor/country-coder';
import snapshot from './directory-snapshot.js';
import { getDistanceMiles } from '../src/lib/geo.js';
import { communityPlaces } from '../src/lib/regions.js';

const vocab = {
 es:['albergue','comedor'], fr:['hébergement','banque alimentaire'], de:['Obdachlosenunterkunft','Tafel'],
 it:['dormitorio','mensa'], pt:['abrigo','banco de alimentos'], nl:['daklozenopvang','voedselbank'],
 pl:['schronisko','jadłodajnia'], ja:['シェルター','フードバンク'], he:['בית מחסה','בנק מזון'],
 en:['shelter','food bank']
};
const languages={es:'MX ES CO CL PE VE AR CR CU DO EC UY BO PY PA HN NI SV GT',fr:'FR BE LU SN CI BJ',de:'DE AT',it:'IT',pt:'PT BR',nl:'NL',pl:'PL',ja:'JP',he:'IL'};
const options={headers:{'User-Agent':'ShelterIQ/1.0 (https://shelteriq-five.vercel.app/)'}};
async function read(url) {
 const response=await fetch(url,{...options,signal:AbortSignal.timeout(4800)});
 if(!response.ok) throw new Error('Directory unavailable');
 return response.json();
}
function registered(center,country,need){
 const items=[];
 for(const [code,id,flags,name,address,lat,lng,phone,website] of snapshot){
  if(code!==country || !flags.includes(need==='food'?'f':'s'))continue;
  const coords={lat,lng}, distance=getDistanceMiles(center,coords);
  if(distance>12)continue;
  const mx=code==='MX';
  items.push({id:code+'-'+id,name,address,coords,phone,website,distance,provider:mx?'INEGI':'HomelessHelp.net',
    source:mx?'https://www.inegi.org.mx/app/mapa/denue/default.aspx':'https://www.homelesshelp.net/data'});
 }
 return items;
}
async function ukLocations(center) {
 const data=await read('https://www.givefood.org.uk/api/2/locations/search/?lat_lng='+center.lat+','+center.lng);
 return data.filter(x=>x.type==='location' && x.urls?.html?.startsWith('https://www.givefood.org.uk/')).map(x=>{
  const [lat,lng]=x.lat_lng.split(',').map(Number);
  return {id:'gf-'+x.id,provider:'Give Food',source:x.urls.html,name:[x.foodbank?.full_name,x.name].filter(Boolean).join(' · '),address:x.address.replace(/\r?\n/g,', '),coords:{lat,lng}};
 });
}
async function osm(center,country,need) {
 const lang=Object.keys(languages).find(k=>languages[k].split(' ').includes(country))||'en';
 const q=vocab[lang][need==='food'?1:0];
 const {lat,lng}=center;
 const bbox=[lng-.25,lat-.18,lng+.25,lat+.18].map(n=>n.toFixed(2)).join(',');
 const query=new URLSearchParams({q,bbox,osm_tag:'amenity:social_facility',limit:'30'});
 const {features}=await read('https://photon.komoot.io/api/?'+query);
 return communityPlaces(features.filter(f=>!country||f.properties?.countrycode===country),center,need).map(s=>({...s,provider:'OpenStreetMap'}));
}
export async function localResources(center,need) {
 const country=iso1A2Code([center.lng,center.lat])||'';
 const items=registered(center,country,need);
 const tasks=[osm(center,country,need)];
 if(country==='GB' && need==='food') tasks.push(ukLocations(center));
 const responses=await Promise.allSettled(tasks);
 for(const r of responses)if(r.status==='fulfilled') items.push(...r.value);
 const unique=[];
 for(const s of items){
  const distance=getDistanceMiles(center,s.coords);
  if(!Number.isFinite(distance)||distance>12||!s.name)continue;
  if(unique.some(x=>x.id===s.id || (getDistanceMiles(x.coords,s.coords)<0.08 && (x.name.toLowerCase()===s.name.toLowerCase() || x.provider!==s.provider))))continue;
  unique.push({...s,distance});
 }
 return {country, partial:responses.some(r=>r.status==='rejected'),items:unique.sort((a,b)=>a.distance-b.distance).slice(0,30)};
}
