import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './contexts/Auth.jsx';
import { LanguageProvider } from './contexts/Language.jsx';
import { ToastProvider } from './components/common/States.jsx';
import SiteLayout from './layouts/SiteLayout.jsx';
import RequireRole from './routes/RequireRole.jsx';
import { Account, Profile } from './pages/public/Account.jsx';

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 15000,
  retry: (attempt, error) => attempt === 0 && (!error.status || error.status >= 500) } } });

export function MessagePage({ title, children }) {
  return <section className="card p-4"><h1>{title}</h1>{children}<Link to="/">Go to the home page</Link></section>;
}

export function AppRoutes() {
  return <Routes><Route element={<SiteLayout />}>
    <Route index element={<MessagePage title="BusMind SL"><p>Bus journey planning and transport information for Sri Lanka.</p></MessagePage>} />
    <Route path="login" element={<Account key="login" mode="login" />} />
    <Route path="register" element={<Account key="register" mode="register" />} />
    <Route path="forbidden" element={<MessagePage title="Access denied"><p>Your account role cannot access this page.</p></MessagePage>} />
    <Route path="about" element={<MessagePage title="About BusMind SL"><p>Plan bus journeys and inspect transport information supplied by the BusMind SL backend.</p></MessagePage>} />
    <Route element={<RequireRole />}><Route path="profile" element={<Profile />} /></Route>
    {['passenger', 'driver', 'conductor', 'authority', 'admin'].map((role) =>
      <Route key={role} element={<RequireRole roles={[role]} />}><Route path={role} element={<MessagePage title={role + ' dashboard'} />} /></Route>)}
    <Route path="*" element={<MessagePage title="Page not found" />} />
  </Route></Routes>;
}

export default function App() {
  return <QueryClientProvider client={queryClient}><AuthProvider><LanguageProvider><ToastProvider>
    <BrowserRouter><AppRoutes /></BrowserRouter>
  </ToastProvider></LanguageProvider></AuthProvider></QueryClientProvider>;
}
