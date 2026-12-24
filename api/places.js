import { nodeHandler } from '../server/http-adapter.js';
import { localResources } from '../server/local-resources.js';
import { checkRate } from '../server/cloud-store.js';
import { createHash } from 'node:crypto';

export const POST = async () => new Response(null,{status:405});
export default nodeHandler(GET,POST);

export async function GET(request) {
  const params=new URL(request.url).searchParams;
  const city=params.get('city')?.trim();
  const query=new URLSearchParams();
  let center;
  if (city && city.length>=2 && city.length<=80) {
    query.set('q',city);
    query.set('limit','10');
    for (const layer of ['city','district','locality']) query.append('layer',layer);
  } else {
    const lat=Number(params.get('lat')), lng=Number(params.get('lng'));
    const terms={shelter:'shelter',food:'food bank',albergue:'albergue',comedor:'comedor'};
    const term=params.get('term');
    if (!Object.hasOwn(terms,term)||!params.get('lat')||!params.get('lng')||!(Math.abs(lat)<89.8 && Math.abs(lng)<179.7)) return Response.json([],{status:400});
    center={lat:+lat.toFixed(2),lng:+lng.toFixed(2)};
  }
  if (process.env.DATABASE_URL) {
    const peer=createHash('sha256').update(request.headers.get('x-forwarded-for')||'unknown').digest('hex');
    if (!await checkRate('places-'+peer,30)) return Response.json([],{status:429});
  }
  try {
    if(center) {
      const result=await localResources(center,['food','comedor'].includes(params.get('term'))?'food':'shelter');
      const data=params.has('sources')?result:result.items;
      return Response.json(data,{headers:{'Cache-Control':result.partial?'no-store':'public, s-maxage=1800'}});
    }
    const res=await fetch('https://photon.komoot.io/api/?'+query,{signal:AbortSignal.timeout(6500),headers:{'User-Agent':'ShelterIQ/1.0 (https://shelteriq-five.vercel.app/)'}});
    if (!res.ok) throw Error();
    const {features}=await res.json();
    const data=features.map(({properties:p,geometry:g})=>({name:[...new Set([p.name,p.state,p.country])].filter(Boolean).join(', '),lat:g.coordinates[1],lng:g.coordinates[0],country:p.countrycode}))
        .filter(p=>p.name && Number.isFinite(p.lat) && Number.isFinite(p.lng)).slice(0,6);
    return Response.json(data,{headers:{'Cache-Control':'private, no-store'}});
  } catch {return Response.json([],{status:503});}
}
