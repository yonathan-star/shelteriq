import { validService } from './storage.js';
import { searchAreas } from './searchConstraints.js';

export const OUTREACH_STATE_KEY = 'sq_outreach_state';
export const outreachNeeds = ['shelter', 'food', 'mental_health', 'other'];

export function readOutreachState(raw) {
  const initial = {activeTab:'search', requestedNeed:'other', broadArea:'unsure', query:'', results:[], hasSearched:false, notice:''};
  try {
    const saved = JSON.parse(raw || 'null');
    if (!saved || typeof saved !== 'object' || typeof saved.query !== 'string' || saved.query.length > 3000) return initial;
    const filtersKnown = outreachNeeds.includes(saved.requestedNeed) && searchAreas.includes(saved.broadArea);
    const searched = filtersKnown && saved.hasSearched === true && Array.isArray(saved.results) && saved.results.length <= 100 && saved.results.every(validService);
    return {
      activeTab:saved.activeTab === 'intelligence' ? 'intelligence' : 'search',
      requestedNeed:filtersKnown ? saved.requestedNeed : 'other',
      broadArea:filtersKnown ? saved.broadArea : 'unsure',
      query:saved.query, results:searched ? saved.results : [], hasSearched:searched,
      notice:searched && typeof saved.notice === 'string' ? saved.notice.slice(0,3000) : '',
    };
  } catch { return initial; }
}
