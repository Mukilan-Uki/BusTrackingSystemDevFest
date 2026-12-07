import { lazy, Suspense } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { RealtimeProvider } from './contexts/Realtime.jsx';
import Alerts from './pages/passenger/Alerts.jsx';
import { RouteMap, TrackingMap } from './pages/public/LiveTracking.jsx';
import { AuthProvider } from './contexts/Auth.jsx';
import { LanguageProvider } from './contexts/Language.jsx';
import { Loading, ToastProvider } from './components/common/States.jsx';
import SiteLayout from './layouts/SiteLayout.jsx';
import RequireRole from './routes/RequireRole.jsx';
import { Home, JourneyResults } from './pages/public/Journeys.jsx';
import { Directory } from './pages/public/Directories.jsx';
import { BusDetails, RouteDetails, StopDetails } from './pages/public/TransportDetails.jsx';
import PassengerDashboard from './pages/passenger/Dashboard.jsx';
import { Account, Profile } from './pages/public/Account.jsx';

const Staff = lazy(() => import('./pages/operations/Staff.jsx'));
const Authority = lazy(() => import('./pages/operations/Authority.jsx'));
const Admin = lazy(() => import('./pages/admin/Admin.jsx'));

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 15000,
  retry: (attempt, error) => attempt === 0 && (!error.status || error.status >= 500) } } });

export function MessagePage({ title, children }) {
  return <section className="card p-4"><h1>{title}</h1>{children}<Link to="/">Go to the home page</Link></section>;
}

export function AppRoutes() {
  return <Suspense fallback={<Loading />}><Routes><Route element={<SiteLayout />}>
    <Route index element={<Home />} />
    <Route path="journeys" element={<JourneyResults />} />
    <Route path="buses" element={<Directory key="buses" resource="buses" />} />
    <Route path="routes" element={<Directory key="routes" resource="routes" />} />
    <Route path="stops" element={<Directory key="stops" resource="stops" />} />
    <Route path="track" element={<Directory key="tracking" resource="buses" tracking />} />
    <Route path="track/:busId" element={<BusDetails key="tracking-detail" tracking extra={(bus) => <TrackingMap bus={bus} />} />} />
    <Route path="bus/:busId" element={<BusDetails key="bus-detail" />} />
    <Route path="routes/:routeId" element={<RouteDetails map={(route) => <RouteMap route={route} />} />} />
    <Route path="halt/:stopId" element={<StopDetails />} />
    <Route path="login" element={<Account key="login" mode="login" />} />
    <Route path="register" element={<Account key="register" mode="register" />} />
    <Route path="forbidden" element={<MessagePage title="Access denied"><p>Your account role cannot access this page.</p></MessagePage>} />
    <Route path="about" element={<MessagePage title="About BusMind SL"><p>Plan bus journeys and inspect transport information supplied by the BusMind SL backend.</p></MessagePage>} />
    <Route element={<RequireRole />}><Route path="profile" element={<Profile />} /></Route>
    <Route element={<RequireRole roles={['passenger']} />}><Route path="passenger" element={<PassengerDashboard />} /><Route path="passenger/alerts" element={<Alerts />} /></Route>
    {['driver', 'conductor'].map((role) => <Route key={role} element={<RequireRole roles={[role]} />}>
      <Route path={role} element={<Staff key={role} />} />
    </Route>)}
    <Route element={<RequireRole roles={['authority', 'admin']} />}>
      <Route path="authority" element={<Authority />} /><Route path="operations" element={<Authority />} />
    </Route>
    <Route element={<RequireRole roles={['admin']} />}><Route path="admin" element={<Admin />} /></Route>
    <Route path="*" element={<MessagePage title="Page not found" />} />
  </Route></Routes></Suspense>;
}

export default function App() {
  return <QueryClientProvider client={queryClient}><AuthProvider><LanguageProvider><ToastProvider>
    <RealtimeProvider><BrowserRouter><AppRoutes /></BrowserRouter></RealtimeProvider>
  </ToastProvider></LanguageProvider></AuthProvider></QueryClientProvider>;
}
