import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import BrandMark from '../components/BrandMark.jsx';
import { useAuth } from '../contexts/Auth.jsx';
import { languages, useLanguage } from '../contexts/Language.jsx';
import { dashboard } from '../pages/public/Account.jsx';

const links = [['/assistant', 'Transport assistant'], ['/journeys', 'Plan a journey'], ['/buses', 'Buses'], ['/routes', 'Routes'], ['/stops', 'Stops'], ['/track', 'Live tracking']];
export default function SiteLayout() {
  const { user, logout, pending } = useAuth();
  const { language, setLanguage, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const close = () => setOpen(false);
  return <>
    <a className="skip-link visually-hidden-focusable" href="#main">Skip to content</a>
    <header className="site-header">
      <nav className="navbar navbar-expand-xl navbar-dark container-xl" aria-label="Main navigation">
        <Link to="/" className="navbar-brand" onClick={close} aria-label="BusMind SL home"><BrandMark /></Link>
        <button type="button" className="navbar-toggler" aria-controls="main-navigation" aria-expanded={open}
          aria-label="Toggle navigation" onClick={() => setOpen(!open)}><span className="navbar-toggler-icon" /></button>
        <div id="main-navigation" className={'navbar-collapse collapse' + (open ? ' show' : '')}>
          <div className="navbar-nav me-auto">
            {links.map(([url, label]) => <NavLink key={url} className="nav-link" to={url} onClick={close}>{t(label)}</NavLink>)}
          </div>
          <div className="navbar-nav align-items-xl-center gap-xl-2">
            {!user && <label className="text-light my-2"><span className="visually-hidden">Interface language</span>
              <select className="form-select form-select-sm" value={language} onChange={(event) => setLanguage(event.target.value)}>
                {Object.entries(languages).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select></label>}
            {user ? <>
              <NavLink className="nav-link" to={dashboard(user.role)} onClick={close}>{t('Dashboard')}</NavLink>
              <NavLink className="nav-link" to="/profile" onClick={close}>{t('Profile')}</NavLink>
              <button className="btn btn-sm btn-outline-light" onClick={() => { logout(); close(); navigate('/'); }}>{t('Sign out')}</button>
            </> : !pending && <NavLink className="nav-link" to="/login" onClick={close}>{t('Sign in')}</NavLink>}
          </div>
        </div>
      </nav>
    </header>
    <main id="main" tabIndex={-1} className="container-xl site-content py-4 py-lg-5"><Outlet /></main>
    <footer className="container-xl border-top py-3 d-flex gap-3 flex-wrap"><span>BusMind SL</span><Link to="/about">{t('About')}</Link><Link to="/check-in">{t('Halt check-in')}</Link><Link to="/hazards">{t('Weather and hazards')}</Link></footer>
  </>;
}
