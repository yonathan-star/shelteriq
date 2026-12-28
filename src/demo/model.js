export const DEMO_FRESH_MS = 10 * 60 * 1000;
export const groups = ['adults', 'families', 'veterans', 'youth'];
export const serviceTypes = ['shelter', 'food', 'mental_health'];
export function availability(shelter, now, connected = true) {
  if (!connected || !shelter.confirmedAt || !Number.isFinite(Date.parse(shelter.confirmedAt)) || now - Date.parse(shelter.confirmedAt) >= DEMO_FRESH_MS || Date.parse(shelter.confirmedAt) > now + 5000 || shelter.availableBeds === null) return 'unconfirmed';
  return !shelter.admissionsOpen || shelter.availableBeds === 0 ? 'full' : 'available';
}
export function eligible(shelter, { group = 'adults', service = 'shelter', walkin = true } = {}) {
  return shelter.groups.includes(group) && shelter.services.includes(service) && (!walkin || shelter.walkin);
}
export function rankShelters(shelters, filters, now, connected = true) {
  const order = { available: 0, unconfirmed: 1, full: 2 };
  return shelters.filter(s => eligible(s, filters)).sort((a, b) => order[availability(a, now, connected)] - order[availability(b, now, connected)] || Number(b.walkin) - Number(a.walkin) || a.distance - b.distance || a.name.localeCompare(b.name));
}
export function validateAvailability(input, capacity) {
  if (!Number.isInteger(input.availableBeds) || input.availableBeds < 0 || input.availableBeds > capacity || typeof input.admissionsOpen !== 'boolean') throw Object.assign(new Error(`Enter a whole number from 0 to ${capacity} and an admissions status.`), { status: 400 });
  return { availableBeds: input.availableBeds, admissionsOpen: input.admissionsOpen };
}
export function validatePolicy(input) {
  if (!input || typeof input.hours !== 'string' || !input.hours.trim() || input.hours.length > 200 || typeof input.walkin !== 'boolean' || !Array.isArray(input.groups) || !input.groups.length || !input.groups.every(v => groups.includes(v)) || !Array.isArray(input.services) || !input.services.length || !input.services.every(v => serviceTypes.includes(v))) throw Object.assign(new Error('Choose valid eligibility groups and services, and enter hours (up to 200 characters).'), { status: 400 });
  return { hours: input.hours.trim(), walkin: input.walkin, groups: [...new Set(input.groups)], services: [...new Set(input.services)] };
}
