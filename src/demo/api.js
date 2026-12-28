export async function demoRequest(action, body, signal) {
  const response = await fetch('/api/demo?action=' + action, { cache: 'no-store', credentials: 'same-origin', signal, ...(body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) });
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error || 'The demo could not finish this request.'), { status: response.status });
  return data;
}
