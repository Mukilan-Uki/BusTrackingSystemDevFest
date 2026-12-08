import { useState } from 'react';
import { reports } from '../../api/reports.js';
import { useData } from '../../hooks/useData.js';
import { ErrorBox, Empty, Pagination, QueryState } from '../../components/common/States.jsx';
import ResourcePicker from '../../components/common/ResourcePicker.jsx';
import TransportMap from '../../components/maps/TransportMap.jsx';
import { human, inColombo } from '../../utils/format.js';

function HazardList({ items }) {
  return items.length ? <ul className="list-group list-group-flush">{items.map((item) =>
    <li key={item._id} className="list-group-item"><strong className="text-capitalize">{human(item.type)}</strong>
      {item.description && <p className="mb-1">{item.description}</p>}
      <small>{human(item.severity)} · {item.source === 'weather_api' ? 'Weather model' : human(item.source)}
        {' · '}{human(item.status)} · Observed {inColombo(item.observedAt)} · Expires {inColombo(item.expiresAt)}</small>
    </li>)}</ul> : <Empty>No current hazards were returned for this area.</Empty>;
}

export function RouteHazards({ route, bus, children }) {
  const [page, setPage] = useState(1);
  const routeId = route?._id ?? bus?.routeId;
  const query = useData(['hazards', routeId, page], (signal) => reports.hazards(routeId, { page }, signal),
    { enabled: Boolean(routeId), refetchInterval: 60000 });
  return <>
    {children?.(query.data?.items ?? [])}
    <section className="card p-3 mb-3"><h2 className="h5">Route weather and hazards</h2>
      <p className="small">Weather entries represent heavy rain indicated by the backend’s weather model.</p>
      <QueryState query={query}>{(data) => <><HazardList items={data.items} /><Pagination data={data} onPage={setPage} /></>}</QueryState>
    </section>
  </>;
}

export function NearbyHazards() {
  const [stop, setStop] = useState('');
  const [coords, setCoords] = useState(null);
  const [error, setError] = useState(null);
  const [page, setPage] = useState(1);
  const [locating, setLocating] = useState(false);
  const params = stop ? { stopId: stop, page } : coords ? { ...coords, page } : null;
  const query = useData(['nearby-hazards', params], (signal) => reports.nearbyHazards(params, signal), { enabled: Boolean(params) });
  function locate() {
    setError(null);
    if (!navigator.geolocation) { setError(new Error('Choose a stop to search for nearby hazards.')); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      setCoords({ lat: coords.latitude, lng: coords.longitude });
      setStop(''); setPage(1); setLocating(false);
    }, () => {
      setError(new Error('Your position could not be used. Choose a stop.'));
      setLocating(false);
    }, { timeout: 10000 });
  }
  return <><h1>Weather and road hazards</h1>
    <section className="card p-3 mb-3"><p>Find reported hazards and model-indicated heavy rain near a stop or your location.</p>
      <ResourcePicker label="Search near a stop" resource="stops" value={stop} onChange={(id) => { setStop(id); setCoords(null); setPage(1); }} />
      <ErrorBox error={error} />
      <div><button className="btn btn-outline-primary" onClick={locate} disabled={locating}>Use my location</button></div>
    </section>
    {params && <QueryState query={query}>{(data) => <>
      {data.items.length > 0 && <TransportMap hazards={data.items} label="Hazard map" allowLocation={false} />}
      <HazardList items={data.items} /><Pagination data={data} onPage={setPage} />
    </>}</QueryState>}
  </>;
}
