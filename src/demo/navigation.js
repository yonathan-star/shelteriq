const views = new Set(['intake', 'results', 'map', 'staff']);

// Only the reserved in-app demo route enters the fictional network.
export function networkLocation(location) {
  if (location.pathname !== '/demo' && !location.pathname.startsWith('/demo/')) return null;
  const view = new URLSearchParams(location.search).get('view');
  return { view: views.has(view) ? view : 'intake' };
}

export function networkUrl(view = 'intake') {
  return view !== 'intake' && views.has(view) ? `/demo?view=${view}` : '/demo';
}
