const members = {
  "AR": "argentina",
  "AU": "australia",
  "BJ": "benin",
  "BO": "bolivia",
  "BR": "brazil",
  "BG": "bulgaria",
  "CA": "canada",
  "CL": "chile",
  "CN": "china",
  "CO": "colombia",
  "CR": "costa-rica",
  "CI": "cote-divoire",
  "CD": "democratic-republic-of-congo",
  "DO": "dominican-republic",
  "EC": "ecuador",
  "SV": "el-salvador",
  "ET": "ethiopia",
  "GH": "ghana",
  "GT": "guatemala",
  "HN": "honduras",
  "HK": "hong-kong",
  "IN": "india",
  "ID": "indonesia",
  "IL": "israel",
  "JP": "japan",
  "JO": "jordan",
  "KE": "kenya",
  "MG": "madagascar",
  "MY": "malaysia",
  "MU": "mauritius",
  "MX": "mexico",
  "MZ": "mocambique",
  "NI": "nicaragua",
  "NG": "nigeria",
  "PA": "panama",
  "PY": "paraguay",
  "PE": "peru",
  "PH": "philippines",
  "RU": "russia",
  "SG": "singapore",
  "ZA": "south-africa",
  "KR": "south-korea",
  "TW": "taiwan",
  "TH": "thailand",
  "TR": "turkey",
  "GB": "united-kingdom",
  "UY": "uruguay",
  "VN": "vietnam"
};
const services = {
 US:['211','https://211.org/about-us/your-local-211'],
 CA:['211 Canada','https://211.ca/'],
 MX:['DIF México','https://www.gob.mx/difnacional/documentos/directorio-nacional-de-instituciones-de-asistencia-social?idiom=es'],
 AU:['Ask Izzy','https://askizzy.org.au/'],
 BR:['Centro POP','https://www.gov.br/mds/pt-br/acoes-e-programas/SUAS/unidades-de-atendimento/centro-de-referencia-especializado-para-pessoas-em-situacao-de-rua-centro-pop'],
 FR:['Soliguide','https://soliguide.fr/'],
 GB:['GOV.UK','https://www.gov.uk/homelessness-help-from-council']
};
export function globalDirectories(country,need) {
 const links=[];
 if(services[country])links.push(services[country]);
 if(need==='food'){
  if(country==='DE')links.push(['Tafel Deutschland','https://www.tafel.de/wie-finden-sie-eine-tafel-in-ihrer-naehe']);
  if(country==='GB')links.push(['Give Food','https://www.givefood.org.uk/']);
  const path=members[country];
  links.push(['The Global FoodBanking Network','https://www.foodbanking.org/global-reach/'+(path?path+'/':'')]);
 } else links.push(['UNHCR · Refugees / Refugiados / Refijye','https://help.unhcr.org/']);
 return links;
}

export function localReferral(point,need) {
 if(need==='food' && Math.abs(point.lat-35.68)<0.18 && Math.abs(point.lng-139.76)<0.22)
  return {name:'Second Harvest Japan · Tokyo',url:'https://2hj.org/english/recipient/',detail:{
   en:'Check the food pantry application steps before visiting. Bring photo ID and a bag.',
   es:'Consulta los pasos de inscripción antes de ir. Lleva una identificación con foto y una bolsa.',
   ht:'Tcheke etap pou enskri anvan ou ale. Pote yon pyès idantite ak foto ak yon sak.'
  }};
 if(need==='shelter' && Math.abs(point.lat+33.87)<0.4 && Math.abs(point.lng-151.21)<0.6)
  return {name:'Link2home · NSW',url:'https://www.nsw.gov.au/housing-and-construction/social-affordable/emergency-housing/homelessness',phone:'1800 152 152',detail:{
   en:'Call any time for information. Accommodation referrals are available from 9 am to 10 pm local time.',
   es:'Información telefónica las 24 horas. Derivaciones a alojamiento de 9:00 a 22:00, hora local.',
   ht:'Rele nenpòt lè pou enfòmasyon. Yo bay referans pou lojman ant 9 am ak 10 pm lè lokal.'
  }};
 return null;
}
