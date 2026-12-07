import { memo, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CircleMarker, MapContainer, Polyline, Popup, TileLayer, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { toLatLng } from '../../utils/geo.js';
import { localized, useLanguage } from '../../contexts/Language.jsx';
import { entityId, human, inColombo } from '../../utils/format.js';
import { Evidence } from '../common/TransportEvidence.jsx';
import { ErrorBox } from '../common/States.jsx';

const boundsCenter = [7.87, 80.65];
const orderedStops = (route) => (route?.stops ?? []).flatMap(({ stop }) =>
  toLatLng(stop?.location) ? [{ stop, center: toLatLng(stop.location) }] : []);

function Frame({ positions, revision }) {
  const map = useMap();
  useEffect(() => {
    if (positions.length === 1) map.setView(positions[0], 14);
    if (positions.length > 1) map.fitBounds(positions, { padding: [25, 25], maxZoom: 15 });
    // Use an explicit view revision so telemetry does not reset the viewport.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, revision]);
  return null;
}

const BusMarker = memo(function BusMarker({ bus }) {
  const center = toLatLng(bus.location);
  if (!center) return null;
  const stale = bus.freshness?.state === 'stale';
  return <CircleMarker center={center} radius={9} pathOptions={{ color: '#fff', weight: 2,
    fillColor: stale ? '#6c757d' : bus.isSimulation ? '#7548a9' : '#216b4d', fillOpacity: 1 }}>
    <Popup><strong>{bus.busNumber || 'Bus'}</strong><br />{human(bus.currentStatus)}
      <br /><Evidence data={bus} /><br />{inColombo(bus.sourceTimestamp)}
      <br /><Link to={'/track/' + (bus.busId ?? entityId(bus))}>Tracking details</Link></Popup>
  </CircleMarker>;
});

export default function TransportMap({ buses = [], route, hazards = [], label = 'Transport map', allowLocation = true }) {
  const { language } = useLanguage();
  const [user, setUser] = useState(null);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState(null);
  const stops = useMemo(() => orderedStops(route), [route]);
  const geometry = useMemo(() => (route?.polyline ?? []).map(toLatLng).filter(Boolean), [route]);
  const approximate = geometry.length < 2 && stops.length >= 2;
  const line = approximate ? stops.map(({ center }) => center) : geometry;
  const positions = [...line, ...hazards.map(({ location }) => toLatLng(location)).filter(Boolean), ...buses.map(({ location }) => toLatLng(location)).filter(Boolean), ...(user ? [user] : [])];
  const hasPositions = positions.length > 0;
  function locate() {
    setError(null);
    if (!navigator.geolocation) return setError(new Error('Browser location is unavailable.'));
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      setUser([coords.latitude, coords.longitude]);
      setRevision((value) => value + 1);
    }, () => setError(new Error('Your location was unavailable or permission was denied.')), { timeout: 10000 });
  }
  return <section className="card p-3 mb-3" aria-label={label}>
    <div className="d-flex align-items-center gap-2 flex-wrap justify-content-between mb-2">
      <h2 className="h5 mb-0">{label}</h2>
      <div className="d-flex flex-wrap gap-2">
        {hasPositions && <button className="btn btn-sm btn-outline-primary" onClick={() => setRevision((value) => value + 1)}>Fit map</button>}
        {allowLocation && <button className="btn btn-sm btn-outline-primary" onClick={user ? () => setUser(null) : locate}>
          {user ? 'Hide my location' : 'Show my location'}
        </button>}
      </div>
    </div>
    <ErrorBox error={error} />
    {approximate && <p className="small text-secondary">Approximate stop-to-stop line.</p>}
    <MapContainer className="transport-map" center={boundsCenter} zoom={7} scrollWheelZoom={false} aria-label={label}>
      <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>' />
      <Frame positions={positions} revision={String(route?._id ?? '') + ':' + revision + ':' + hasPositions} />
      {line.length >= 2 && <Polyline positions={line} pathOptions={{ color: '#254f6b', dashArray: approximate ? '6 7' : undefined }} />}
      {stops.map(({ stop, center }) => <CircleMarker key={entityId(stop)} center={center} radius={5} pathOptions={{ color: '#245075', fillOpacity: .95 }}>
        <Popup><Link to={'/halt/' + entityId(stop)}>{localized(stop.name, language)}</Link></Popup>
      </CircleMarker>)}
      {buses.map((bus) => <BusMarker key={bus.busId ?? entityId(bus)} bus={bus} />)}
      {hazards.map((item) => {
        const center = toLatLng(item.location);
        return center && <CircleMarker key={entityId(item)} center={center} radius={7} pathOptions={{ color: '#a94d14', fillOpacity: .95 }}>
          <Popup><strong>{human(item.type)}</strong><br />{item.description}<br />{human(item.severity)}</Popup>
        </CircleMarker>;
      })}
      {user && <CircleMarker center={user} pathOptions={{ color: '#1469bd', fillOpacity: 1 }}><Popup>Your location</Popup></CircleMarker>}
    </MapContainer>
  </section>;
}
