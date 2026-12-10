import { useState } from 'react';
import { Link, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/Auth.jsx';
import { languages, useLanguage } from '../../contexts/Language.jsx';
import { ErrorBox, Loading, useToast } from '../../components/common/States.jsx';
import BrandMark from '../../components/BrandMark.jsx';
import { busPhotos } from '../../utils/busImages.js';

export const dashboard = (role) => '/' + role;

export function Account({ mode }) {
  const auth = useAuth();
  const { t, language } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const registration = mode === 'register';
  const title = t(registration ? 'Register' : 'Sign in');
  if (auth.pending) return <Loading />;
  if (auth.user && !busy) return <Navigate to={dashboard(auth.user.role)} replace />;

  async function submit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    if (new TextEncoder().encode(values.password).length > 72) {
      setError(new Error('Use a password of at most 72 UTF-8 bytes.'));
      return;
    }
    if (registration) values.preferredLanguage = language;
    setBusy(true);
    setError(null);
    try {
      const user = await auth.signIn(mode, values);
      navigate(dashboard(user.role), { replace: true });
    } catch (failure) {
      setError(failure.status === 401 ? new Error('Check your email address and password.') : failure);
    } finally { setBusy(false); }
  }

  return <section className="auth-layout">
    <aside className="auth-story" aria-label="BusMind travel information">
      <div className="auth-story-brand"><BrandMark /></div>
      <div className="auth-story-copy">
        <span className="auth-kicker"><span aria-hidden="true" /> SRI LANKA BUS TRAVEL</span>
        <h1>{registration ? 'Make every journey easier.' : 'Your next journey, made simpler.'}</h1>
        <p>Plan with confidence. Find useful route information and keep your trip moving with BusMind SL.</p>
      </div>
      <div className="auth-visual">
        <img src={busPhotos[1].src} alt={busPhotos[1].alt} />
        <a className="online-photo-credit" href={busPhotos[1].source} target="_blank" rel="noreferrer">
          Photo: {busPhotos[1].author} / {busPhotos[1].license}
        </a>
      </div>
      <div className="auth-story-note"><span className="auth-route-dot" /> Local routes. Better journeys.</div>
    </aside>
    <div className="auth-main">
      <div className="card auth-card">
        <div className="auth-card-heading">
          <span className="auth-form-eyebrow">BUSMIND ACCOUNT</span>
          <h2>{title}</h2>
          <p>{registration ? 'Create an account to get started with BusMind.' : 'Welcome back. Enter your details to continue.'}</p>
        </div>
    {(auth.expired || location.state?.requiresSignIn) && <div className="alert alert-info" role="status">
      {auth.expired ? 'Your session ended. Sign in again to continue.' : 'Sign in to open that page.'}
    </div>}
    <ErrorBox error={error || auth.error} />
    <form onSubmit={submit} className="vstack gap-3 auth-form">
      {registration && <label className="form-label">Name<input className="form-control" name="name" autoComplete="name" placeholder="Your name" required maxLength={160} /></label>}
      <label className="form-label">Email address<input className="form-control" name="email" type="email" autoComplete="email" placeholder="you@example.com" required maxLength={254} /></label>
      <label className="form-label">Password<input className="form-control" name="password" type="password"
        autoComplete={registration ? 'new-password' : 'current-password'} placeholder="Enter your password" required minLength={registration ? 8 : 1} /></label>
      <button className="btn btn-primary auth-submit" disabled={busy}>{busy ? 'Please wait...' : title}{!busy && <span className="auth-submit-arrow" aria-hidden="true" />}</button>
    </form>
    <p className="auth-switch">{registration ? 'Already have an account?' : 'New to BusMind?'}{' '}
      <Link to={registration ? '/login' : '/register'}>{t(registration ? 'Sign in' : 'Create an account')}</Link>
    </p>
    <div className="auth-security"><span aria-hidden="true" /> Sign in to continue to your BusMind account.</div>
      </div>
    </div>
  </section>;
}

export function Profile() {
  const { user, updateProfile } = useAuth();
  const toast = useToast();
  const { t } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  async function submit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError(null);
    try { await updateProfile(values); toast('Profile saved.'); }
    catch (failure) { setError(failure); }
    finally { setBusy(false); }
  }
  return <section className="card p-4 form-panel"><h1>{t('Profile')}</h1>
    <p className="text-secondary">{user.email} · <span className="text-capitalize">{user.role}</span></p>
    <ErrorBox error={error} />
    <form className="vstack gap-3" onSubmit={submit}>
      <label className="form-label">Name<input className="form-control" name="name" defaultValue={user.name} required maxLength={160} /></label>
      <label className="form-label">Preferred language<select className="form-select" name="preferredLanguage" defaultValue={user.preferredLanguage}>
        {Object.entries(languages).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
      </select></label>
      <button className="btn btn-primary auth-submit" disabled={busy}>{busy ? 'Please wait...' : title}{!busy && <span className="auth-submit-arrow" aria-hidden="true" />}</button>
    </form>
  </section>;
}
