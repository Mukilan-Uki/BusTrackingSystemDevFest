import { Link } from 'react-router-dom';
import { transport } from '../../api/transport.js';
import { useLanguage, localized } from '../../contexts/Language.jsx';
import { useData } from '../../hooks/useData.js';
import { human, inColombo, isObjectId, money } from '../../utils/format.js';

const verification = { live_gps_verified: 'Verified GPS', crowd_pinged: 'Passenger GPS', timetable_estimate: 'Timetable estimate' };
export function Evidence({ data }) {
  const badges = [
    data?.isSimulation && 'Simulated',
    data?.isExample && 'Example record',
    !data?.isSimulation && data?.freshness?.state !== 'stale' && verification[data?.verificationStatus],
    data?.freshness?.state === 'stale' && 'Stale GPS',
    data?.freshness?.state === 'unavailable' && 'GPS unavailable'
  ].filter(Boolean);
  return <span className="d-inline-flex flex-wrap gap-1">{badges.map((badge) =>
    <span className="badge text-bg-light border" key={badge}>{badge}</span>)}</span>;
}

export function StopLink({ id }) {
  const { language } = useLanguage();
  const query = useData(['stop', id], (signal) => transport.stop(id, undefined, signal), { enabled: isObjectId(id) });
  return id ? <Link to={'/halt/' + id}>{query.data ? localized(query.data.name, language) : 'Stop details'}</Link> : 'Stop unavailable';
}

export function Fare({ fare }) {
  return <span>{money(fare?.fareLkr)}{fare && <small className="d-block text-secondary">
    {fare.isOfficial ? 'Official fare table' : fare.isExample ? 'Example fare table' : 'Unofficial fare table'}
    {fare.sourceLabel && ' · ' + fare.sourceLabel}
  </small>}</span>;
}

export function Arrivals({ items, showStop = false }) {
  return <ul className="list-group list-group-flush">{items.map((item) =>
    <li key={[item.busId ?? item.tripId, item.routeId, item.stopId].join('-')} className="list-group-item d-flex flex-wrap justify-content-between gap-2">
      <span>{showStop ? <StopLink id={item.stopId} /> : item.busId
        ? <Link to={'/track/' + item.busId}>{item.busNumber || 'Track bus'}</Link> : 'Scheduled service'}
        {item.route?.routeNumber && <span className="ms-2">Route {item.route.routeNumber}</span>}
        <small className="d-block text-secondary">{inColombo(item.estimatedArrivalAt)}
          {item.crowdLevel && ' · ' + human(item.crowdLevel)}</small></span>
      <span>{item.etaMinutes == null ? 'ETA unavailable' : item.etaMinutes + ' min'} <Evidence data={item} /></span>
    </li>)}</ul>;
}
