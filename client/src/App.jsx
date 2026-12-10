import { lazy, Suspense } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { RealtimeProvider } from './contexts/Realtime.jsx';
import Alerts from './pages/passenger/Alerts.jsx';
import { RouteMap, TrackingMap } from './pages/public/LiveTracking.jsx';
import { Assistant, ExplainAlert, PhotoFinder, RouteInsights } from './pages/public/AiTools.jsx';
import CrowdDemo from './pages/public/CrowdDemo.jsx';
import { CheckIn, ScanHalt } from './pages/public/HaltCheckIn.jsx';
import { NearbyHazards, RouteHazards } from './pages/public/Hazards.jsx';
import { AuthProvider, useAuth } from './contexts/Auth.jsx';
import { LanguageProvider } from './contexts/Language.jsx';
import { Loading, ToastProvider } from './components/common/States.jsx';
import SiteLayout from './layouts/SiteLayout.jsx';
import RequireRole from './routes/RequireRole.jsx';
import { Home, JourneyResults } from './pages/public/Journeys.jsx';
import { Directory } from './pages/public/Directories.jsx';
import { BusDetails, RouteDetails, StopDetails } from './pages/public/TransportDetails.jsx';
import PassengerDashboard from './pages/passenger/Dashboard.jsx';
import { Account, Profile } from './pages/public/Account.jsx';

const Rescue = lazy(() => import('./pages/public/Rescue.jsx'));
const Reporter = lazy(() => import('./pages/passenger/Reports.jsx'));
const LocationSharing = lazy(() => import('./pages/operations/VehicleActions.jsx').then(({ LocationSharing }) => ({ default: LocationSharing })));
const Simulator = import.meta.env.DEV ? lazy(() => import('./pages/operations/Simulator.jsx')) : null;
const Staff = lazy(() => import('./pages/operations/Staff.jsx'));
const Authority = lazy(() => import('./pages/operations/Authority.jsx'));
const Admin = lazy(() => import('./pages/admin/Admin.jsx'));

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 15000,
  retry: (attempt, error) => attempt === 0 && (!error.status || error.status >= 500) } } });

export function MessagePage({ title, children }) {
  return <section className="card p-4"><h1>{title}</h1>{children}<Link to="/">Go to the home page</Link></section>;
}

function TrackingExtras({ bus }) {
  const { user } = useAuth();
  return <RouteHazards bus={bus}>{(hazards) => <TrackingMap bus={bus} hazards={hazards}>
    {user?.role === 'passenger' && <LocationSharing busId={bus._id} allowed copilot />}
  </TrackingMap>}</RouteHazards>;
}

export function AppRoutes() {
  return <Suspense fallback={<Loading />}><Routes><Route element={<SiteLayout />}>
    <Route index element={<Home />} />
    <Route path="journeys" element={<JourneyResults />} />
    <Route path="buses" element={<Directory key="buses" resource="buses" />} />
    <Route path="routes" element={<Directory key="routes" resource="routes" />} />
    <Route path="stops" element={<Directory key="stops" resource="stops" />} />
    <Route path="track" element={<Directory key="tracking" resource="buses" tracking />} />
    <Route path="track/:busId" element={<BusDetails key="tracking-detail" tracking extra={(bus) => <TrackingExtras bus={bus} />} />} />
    <Route path="bus/:busId" element={<BusDetails key="bus-detail" />} />
    <Route path="routes/:routeId" element={<RouteDetails map={(route) => <RouteHazards route={route}>{(hazards) => <RouteMap route={route} hazards={hazards} />}</RouteHazards>} />} />
    <Route path="halt/:stopId" element={<StopDetails extra={(stop) => <CheckIn stop={stop} />} />} />
    <Route path="check-in" element={<ScanHalt />} />
    <Route path="rescue" element={<Rescue />} />
    <Route path="hazards" element={<NearbyHazards />} />
    <Route path="assistant" element={<Assistant />} />
    <Route path="bus-image-search" element={<PhotoFinder />} />
    <Route path="crowd-demo" element={<CrowdDemo />} />
    <Route path="login" element={<Account key="login" mode="login" />} />
    <Route path="register" element={<Account key="register" mode="register" />} />
    <Route path="forbidden" element={<MessagePage title="Access denied"><p>Your account role cannot access this page.</p></MessagePage>} />
    <Route path="about" element={<MessagePage title="About BusMind SL"><p>Plan bus journeys and inspect transport information supplied by the BusMind SL backend.</p></MessagePage>} />
    <Route element={<RequireRole />}>
      <Route path="profile" element={<Profile />} /><Route path="report" element={<Reporter />} />
    </Route>
    <Route element={<RequireRole roles={['passenger']} />}><Route path="passenger" element={<PassengerDashboard />} /><Route path="passenger/alerts" element={<Alerts />} /><Route path="passenger/report" element={<Reporter />} /></Route>
    {['driver', 'conductor'].map((role) => <Route key={role} element={<RequireRole roles={[role]} />}>
      <Route path={role} element={<Staff key={role} />} />
    </Route>)}
    <Route element={<RequireRole roles={['authority', 'admin']} />}>
      {['authority', 'operations'].map((path) => <Route key={path} path={path} element={
        <Authority extra={Simulator && <Simulator />} explain={(item) => <ExplainAlert item={item} />}
          insights={(filter) => <RouteInsights key={JSON.stringify(filter)} filter={filter} />} />
      } />)}
    </Route>
    <Route element={<RequireRole roles={['admin']} />}><Route path="admin" element={<Admin extra={Simulator && <Simulator />} />} /></Route>
    <Route path="*" element={<MessagePage title="Page not found" />} />
  </Route></Routes></Suspense>;
}

export default function App() {
  return <QueryClientProvider client={queryClient}><AuthProvider><LanguageProvider><ToastProvider>
    <RealtimeProvider><BrowserRouter><AppRoutes /></BrowserRouter></RealtimeProvider>
  </ToastProvider></LanguageProvider></AuthProvider></QueryClientProvider>;
}
