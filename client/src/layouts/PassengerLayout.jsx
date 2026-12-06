import { NavLink, Outlet } from 'react-router-dom';
import { Activity, BusFront, MapPin, Navigation, Search, ShieldCheck } from 'lucide-react';
import BrandMark from '../components/BrandMark.jsx';

const links = [
  { to: '/', label: 'Plan a journey', icon: Navigation, end: true },
  { to: '/journeys', label: 'Route board', icon: MapPin },
  { to: '/track/nd-2398', label: 'Live trace', icon: Activity },
  { to: '/halt/pettah', label: 'Bus halts', icon: BusFront },
  { to: '/bus-image-search', label: 'Find from a photo', icon: Search },
  { to: '/rescue', label: 'Last-bus rescue', icon: ShieldCheck },
];

function LinkList({ mobile = false }) {
  const visibleLinks = mobile ? [links[0], links[2], links[4], links[5]] : links;

  return visibleLinks.map(({ to, label, icon: Icon, end }) => (
    <NavLink
      key={to}
      to={to}
      end={end}
      className={({ isActive }) => `side-link ${isActive ? 'side-link--active' : ''} ${mobile ? 'side-link--mobile' : ''}`}
    >
      <Icon size={18} strokeWidth={1.8} />
      <span>{label}</span>
    </NavLink>
  ));
}

export default function PassengerLayout() {
  return (
    <div className="site-frame">
      <aside className="passenger-sidebar">
        <NavLink to="/" className="sidebar-brand" aria-label="BusMind SL home">
          <BrandMark />
        </NavLink>
        <div className="sidebar-label">PASSENGER PWA</div>
        <nav className="sidebar-navigation" aria-label="Passenger pages">
          <LinkList />
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-live-mark"><span /> Prototype service</div>
          <p>Sample routes and vehicle signals are labelled throughout.</p>
          <span className="sidebar-edition">COLOMBO · FIELD PREVIEW 01</span>
        </div>
      </aside>

      <div className="site-main">
        <header className="topbar">
          <div className="topbar-context"><span className="topbar-ring" /> SRI LANKA <span className="topbar-slash">/</span> PASSENGER NETWORK</div>
          <div className="topbar-actions">
            <span className="prototype-pill"><i /> EXAMPLE DATA</span>
            <span className="language-pill" aria-label="English interface preview">EN</span>
          </div>
        </header>

        <main className="page-content"><Outlet /></main>

        <footer className="site-footer">
          <span><BrandMark compact /> BusMind SL <i>·</i> Transport, with a little more certainty.</span>
          <span>Prototype interface <b>—</b> not an official live service</span>
        </footer>
      </div>

      <nav className="mobile-navigation" aria-label="Main navigation">
        <LinkList mobile />
      </nav>
    </div>
  );
}
