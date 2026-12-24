import { getDistanceMiles } from './geo.js';

export const broward = { id:'broward', name:'Broward County, FL', lat:26.15, lng:-80.2 };
export const dc = { id:'dc', name:'Washington, DC', lat:38.9, lng:-77.03 };
export const mexico = { id:'cdmx', name:'Ciudad de México', lat:19.43, lng:-99.13 };

export function regionAt(point, name) {
  const {lat,lng} = point;
  if (lat >= 25.96 && lat <= 26.33 && lng >= -80.47 && lng <= -80.07) return broward;
  if (getDistanceMiles(point,dc) <= 6) return dc;
  if (getDistanceMiles(point,mexico) <= 9) return mexico;
  return {id:'local', name, lat:+lat.toFixed(2), lng:+lng.toFixed(2)};
}

export function communityPlaces(features, center, need) {
  const pattern = need==='food' ? /food (bank|pantry)|soup kitchen|banco de alimentos|comedor|banque alimentaire|tafel|mensa|voedselbank|jadłodajnia|フードバンク|בנק מזון/i : /shelter|albergue|refugio|hébergement d[’']urgence|obdachlosenunterkunft|dormitorio|abrigo|daklozenopvang|schronisko dla bezdomnych|シェルター|בית מחסה/i;
  const found = [];
  for (const feature of features) {
    const p = feature?.properties;
    const [lng,lat] = feature?.geometry?.coordinates || [];
    if (p?.osm_value!=='social_facility' || !['N','W','R'].includes(p.osm_type) || !Number.isInteger(p.osm_id)) continue;
    if (!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180) continue;
    if (!p.name || !pattern.test(p.name) || /animal|pet shelter|dog|cat shelter|domestic|violence|abuse|confidential|violencia|maltrato|mujeres|tiere|dieren|femmes|frauenhaus|animais|animaux|zwierząt|migrante|hospital|scolaire|escolar|immigration|battered|nursing|aged care|elderly|ages? dépendant|personnes âgées|dépendantes|ehpad|retirement|schul|school|domestique|violência|gewalt|alojamiento turístico|perros|gatos|animales|hôtel pour|student|estudantil|universita|wohnheim für senioren/i.test(p.name)) continue;
    const coords={lat,lng}, distance=getDistanceMiles(center,coords);
    if (distance>12) continue;
    const id=({N:'node',W:'way',R:'relation'})[p.osm_type]+'/'+p.osm_id;
    const address=[p.housenumber,p.street,p.city,p.state,p.country].filter(Boolean).join(' ');
    found.push({id, name:p.name, coords, distance, address:p.street ? address : '', source:'https://www.openstreetmap.org/'+id});
  }
  return found.sort((a,b)=>a.distance-b.distance);
}

const hotline = '+12023997093';
const guide = 'https://dhs.dc.gov/page/accessing-low-barrier-shelter';
export function dcServices(need, family) {
  if (need==='food') return [{id:'meals',name:"Miriam’s Kitchen",address:'2401 Virginia Ave NW, Washington, DC',coords:{lat:38.898539,lng:-77.051963},phone:'+12024528926',source:'https://www.miriamskitchen.org/get-help-2/get-help/'}];
  if (family) return [{id:'family',name:'Virginia Williams Family Resource Center',address:'64 New York Ave NE, Washington, DC',coords:{lat:38.909182,lng:-77.006966},phone:'+12025260017',source:'https://dhs.dc.gov/VWFRC'}];
  // DC DHS adult guide, cross-checked with DC GIS Public_Service layers 25 and 6.
  return [
    ['Adams Place Shelter','2210 Adams Place NE',38.919630,-76.974879,'men'],
    ['Patricia Handy Shelter','810 5th St NW',38.900368,-77.019171,'women'],
    ['New York Avenue Shelter','1355 New York Avenue NE',38.915076,-76.985832,'men'],
    ['Saint Josephine Bakhita Shelter','6010 Georgia Avenue NW',38.963359,-77.028305,'women']
  ].map(([name,street,lat,lng,group])=>({id:name,name,group,coords:{lat,lng},address:street+', Washington, DC',phone:hotline,source:guide}));
}
