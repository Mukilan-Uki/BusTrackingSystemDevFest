import { useState } from 'react';
import { Link, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/Auth.jsx';
import { languages, useLanguage } from '../../contexts/Language.jsx';
import { ErrorBox, Loading, useToast } from '../../components/common/States.jsx';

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

  return <section className="card p-4 form-panel">
    <h1>{title}</h1>
    {(auth.expired || location.state?.requiresSignIn) && <div className="alert alert-info" role="status">
      {auth.expired ? 'Your session ended. Sign in again to continue.' : 'Sign in to open that page.'}
    </div>}
    <ErrorBox error={error || auth.error} />
    <form onSubmit={submit} className="vstack gap-3">
      {registration && <label className="form-label">Name<input className="form-control" name="name" autoComplete="name" required maxLength={160} /></label>}
      <label className="form-label">Email<input className="form-control" name="email" type="email" autoComplete="email" required maxLength={254} /></label>
      <label className="form-label">Password<input className="form-control" name="password" type="password"
        autoComplete={registration ? 'new-password' : 'current-password'} required minLength={registration ? 8 : 1} /></label>
      <button className="btn btn-primary" disabled={busy}>{busy ? t('Loading…') : title}</button>
    </form>
    <Link className="mt-3" to={registration ? '/login' : '/register'}>{t(registration ? 'Sign in' : 'Register')}</Link>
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
      <button className="btn btn-primary" disabled={busy}>Save profile</button>
    </form>
  </section>;
}
