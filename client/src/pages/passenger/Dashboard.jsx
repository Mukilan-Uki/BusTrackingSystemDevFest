import { Link } from 'react-router-dom';
import { useAuth } from '../../contexts/Auth.jsx';
import { useLanguage } from '../../contexts/Language.jsx';

const tools = [
  ['/journeys', 'Plan a journey', 'Search for direct and connecting services.'],
  ['/buses?nearby=1', 'Nearby buses', 'Search from your location or a known stop.'],
  ['/track', 'Live tracking', 'View GPS evidence and arrival estimates.'],
  ['/check-in', 'Halt check-in', 'Scan a halt QR code or look up the stop.'],
  ['/hazards', 'Weather and hazards', 'Review route and nearby hazards.'],
  ['/stops', 'Stops', 'Open a stop and see upcoming arrivals.'],
  ['/passenger/alerts', 'Alerts', 'Manage updates for selected services.'],
  ['/passenger/report', 'Report a problem', 'Send transport observations or feedback.'],
  ['/rescue', 'Last-bus options', 'Check active last-bus risks and connections.'],
  ['/assistant', 'Transport assistant', 'Ask a transport question.'],
  ['/bus-image-search', 'Identify a bus', 'Search the registry from a photo.'],
  ['/profile', 'Profile', 'Update your name and language.']
];
export default function PassengerDashboard() {
  const { user } = useAuth();
  const { t } = useLanguage();
  return <><h1>{t('Dashboard')}</h1><p className="lead">{user.name}</p><div className="row g-3">
    {tools.map(([to, label, description]) => <div key={to} className="col-md-6 col-lg-4"><div className="card p-3 h-100">
      <h2 className="h5"><Link className="stretched-link" to={to}>{t(label)}</Link></h2><p className="mb-0">{description}</p>
    </div></div>)}
  </div></>;
}
