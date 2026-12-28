import { lazy, Suspense } from 'react';
import App from '../App.jsx';
const DemoApp = lazy(() => import('./DemoApp.jsx'));
export default function DemoGateway() {
  const isDemo = window.location.pathname === '/demo' || window.location.pathname.startsWith('/demo/') || import.meta.env.VITE_HOC_DEMO_ONLY === 'true';
  return isDemo ? <Suspense fallback={<p role="status">Loading ShelterIQ demo…</p>}><DemoApp/></Suspense> : <App/>;
}
