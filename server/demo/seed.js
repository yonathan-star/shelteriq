export const demoPassword = 'ShelterDemo!2027';
export function seedShelters(now = new Date().toISOString()) {
  const rows = [
    ['sunrise', 'Sunrise Community Shelter', 100, 23, ['adults'], true, .4, 26.13, -80.14],
    ['harbor', 'Harbor Welcome Center', 80, 4, ['adults'], true, 1.8, 26.15, -80.16],
    ['meadow', 'Meadow Family House', 60, 9, ['families'], true, 2.1, 26.12, -80.17],
    ['anchor', 'Anchor Veterans Lodge', 40, 6, ['veterans'], true, 2.5, 26.16, -80.14],
    ['pathway', 'Pathway Youth Haven', 30, 5, ['youth'], true, 2.8, 26.14, -80.18],
    ['bridgeway', 'Bridgeway Shelter', 50, 0, ['adults'], true, 1.1, 26.11, -80.15],
    ['riverbend', 'Riverbend Residence', 45, 3, ['adults'], false, 3.2, 26.17, -80.17],
    ['oak', 'Oak Haven Families', 70, 0, ['families'], true, 3.6, 26.10, -80.18],
    ['palm', 'Palm Grove Support Center', 65, 12, ['families', 'adults'], false, 4.1, 26.18, -80.12],
    ['horizon', 'New Horizon House', 25, null, ['adults'], true, 2.3, 26.13, -80.19],
  ];
  return rows.map(([id, name, capacity, availableBeds, groups, walkin, distance, lat, lng]) => ({ id, name, capacity, availableBeds, groups, walkin, distance, coords: { lat, lng }, admissionsOpen: true, services: ['shelter', 'food'], hours: 'Demo intake: 8 am–8 pm', address: 'Fictional location · do not travel', confirmedAt: availableBeds === null ? null : now, updatedBy: 'Demo starting data', version: 1 }));
}
