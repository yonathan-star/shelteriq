import { getDistanceMiles } from './geo.js';

export function trackTurn(previous, route, point, accuracy, index) {
  if (!route || !point || (Number.isFinite(accuracy) && accuracy > 80)) {
    return { fix: null, advance: false };
  }
  const fix = { route, point };
  const next = route.steps[index + 1]?.maneuver?.location;
  if (previous?.route !== route || !next) return { fix, advance: false };
  const moved = getDistanceMiles(previous.point, point) * 1609.344;
  const minimum = Number.isFinite(accuracy) ? Math.max(2, Math.min(accuracy, 8)) : 4;
  const target = { lng: next[0], lat: next[1] };
  const remaining = getDistanceMiles(previous.point, target);
  const threshold = Math.min(minimum, Math.max(2, remaining * 1609.344));
  if (moved < threshold) return { fix: previous, advance: false };
  const distance = getDistanceMiles(point, target);
  const approaching = distance < remaining;
  return { fix, advance: distance < 0.016 && approaching };
}
