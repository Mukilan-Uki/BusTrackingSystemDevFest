import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../contexts/Auth.jsx';
import { ErrorBox, Loading } from '../components/common/States.jsx';

export default function RequireRole({ roles }) {
  const { user, pending, error, verify } = useAuth();
  if (pending) return <Loading />;
  if (!user && error) return <ErrorBox error={error} retry={() => verify().catch(() => {})} />;
  if (!user) return <Navigate to="/login" replace state={{ requiresSignIn: true }} />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/forbidden" replace />;
  return <Outlet />;
}
