import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { transport } from '../../api/transport.js';
import { useLanguage, localized } from '../../contexts/Language.jsx';
import { useData } from '../../hooks/useData.js';
import ResourcePicker, { labels } from '../../components/common/ResourcePicker.jsx';
import { Empty, ErrorBox, Pagination, QueryState } from '../../components/common/States.jsx';
import { Evidence } from '../../components/common/TransportEvidence.jsx';
import { compact, entityId, human, inColombo } from '../../utils/format.js';

export const statuses = ['active', 'delayed', 'stopped', 'breakdown', 'offline', 'short_turned'];
export const serviceTypes = ['sltb', 'private', 'semi_luxury', 'luxury', 'expressway', 'other'];
export const crowdLevels = ['low', 'moderate', 'crowded'];

const busPhotos = [
  {
    src: 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/46/SLTB_inter-city_bus_%287568869668%29.jpg/960px-SLTB_inter-city_bus_%287568869668%29.jpg',
    alt: 'A red Sri Lanka Transport Board inter-city bus on a Sri Lankan road',
    author: 'shankar s.', license: 'CC BY 2.0',
    source: 'https://commons.wikimedia.org/wiki/File:SLTB_inter-city_bus_(7568869668).jpg'
  },
  {
    src: 'https://upload.wikimedia.org/wikipedia/commons/c/c8/Sri_Lanka_Bus.jpg',
    alt: 'A Sri Lanka Transport Board bus near Kurunegala',
    author: 'Lanil Marasinghe', license: 'CC BY-SA 3.0',
    source: 'https://commons.wikimedia.org/wiki/File:Sri_Lanka_Bus.jpg'
  }
];

export function BusCards({ items, tracking }) {
  return items.length ? <div className="row g-3">{items.map((bus, index) => {
    const photo = /sltb|ctb|transport board/i.test(bus.operator ?? '') ? busPhotos[0] : busPhotos[index % busPhotos.length];
    return <div className="col-md-6 col-lg-4" key={entityId(bus)}>
      <article className="card bus-card h-100">
        <figure className="bus-card-photo">
          <img src={photo.src} alt={photo.alt} loading="lazy" onError={(event) => {
            event.currentTarget.onerror = null;
            event.currentTarget.src = '/images/bus-city.svg';
            event.currentTarget.alt = 'Bus illustration';
          }} />
          <span className="bus-photo-badge">Representative photo</span>
          <figcaption><a href={photo.source} target="_blank" rel="noreferrer">Photo: {photo.author} | {photo.license}</a></figcaption>
        </figure>
        <div className="bus-card-body">
          <div className="bus-card-topline"><span className="bus-card-label">BUS SERVICE</span><Evidence data={bus} /></div>
          <h2 className="h5"><Link to={(tracking ? '/track/' : '/bus/') + entityId(bus)}>{bus.busNumber}</Link></h2>
          <p className="mb-2">{bus.route?.routeNumber && 'Route ' + bus.route.routeNumber + ' | '}{bus.operator}</p>
          <p className="small text-secondary mb-2 text-capitalize">{human(bus.currentStatus)} | {human(bus.crowdLevel)}</p>
          {tracking && <small className="mt-2">GPS update {inColombo(bus.sourceTimestamp)}</small>}
        </div>
      </article>
    </div>;
  })}</div> : <Empty>No buses match these filters.</Empty>;
}
export function Nearby() {
  const [point, setPoint] = useState(null);
  const [stop, setStop] = useState('');
  const [radius, setRadius] = useState(5);
  const [page, setPage] = useState(1);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState(null);
  function locate() {
    setError(null);
    if (!navigator.geolocation) return setError(new Error('Location is unavailable. Choose a stop.'));
    setLocating(true);
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      setPoint([coords.longitude, coords.latitude]);
      setPage(1);
      setStop('');
      setLocating(false);
    }, () => {
      setError(new Error('Location could not be retrieved. Choose a stop.'));
      setLocating(false);
    }, { timeout: 10000 });
  }
  const input = point ? { lng: point[0], lat: point[1], radiusKm: radius, page } : null;
  const query = useData(['nearby', input], (signal) => transport.nearby(input, signal), { enabled: Boolean(input) });
  return <section className="card p-3 p-md-4 mb-4">
    <h2 className="h4">Nearby buses</h2>
    <div className="d-flex flex-wrap align-items-end gap-3 mb-3">
      <button className="btn btn-outline-primary" onClick={locate} disabled={locating}>{locating ? 'Locating…' : 'Use my location'}</button>
      <label>Search radius<select className="form-select" value={radius} onChange={(event) => { setRadius(Number(event.target.value)); setPage(1); }}>
        {[1, 3, 5, 10, 20, 50].map((km) => <option key={km} value={km}>{km} km</option>)}
      </select></label>
    </div>
    <ResourcePicker resource="stops" label="Nearby stop" value={stop} onChange={setStop}
      onResult={(result) => { setPoint(result?.location?.coordinates ?? null); setPage(1); }} />
    <ErrorBox error={error} />
    {point && <QueryState query={query}>{(data) => <><BusCards items={data.items} tracking /><Pagination data={data} onPage={setPage} /></>}</QueryState>}
  </section>;
}

export function Directory({ resource, tracking = false }) {
  const { language, t } = useLanguage();
  const [params, setParams] = useSearchParams();
  const [nearby, setNearby] = useState(params.has('nearby'));
  const title = tracking ? 'Live tracking' : { buses: 'Buses', routes: 'Routes', stops: 'Stops' }[resource];
  const prefix = resource === 'routes' ? '/routes/' : '/halt/';
  const filters = compact({ q: params.get('q'), status: params.get('status'), serviceType: params.get('serviceType'),
    page: Math.max(1, Number(params.get('page')) || 1) });
  const query = useData([resource, filters], (signal) => transport[resource](filters, signal),
    { refetchInterval: tracking ? 20000 : undefined });
  function onSubmit(event) {
    event.preventDefault();
    setParams(compact(Object.fromEntries([...new FormData(event.currentTarget)].map(([key, value]) => [key, value.trim()]))));
  }
  return <><h1>{t(title)}</h1>
    {resource === 'buses' && <section className="bus-crowd-promo">
      <div><span className="bus-crowd-promo-kicker">IMAGE-BASED DEMO</span><h2>Estimate bus crowding from a CCTV still</h2>
        <p>Try Gemini crowd analysis with a demonstration bus record.</p></div>
      <Link className="btn btn-primary" to="/crowd-demo">Open crowd demo</Link>
    </section>}
    {resource === 'buses' && <button type="button" className="btn btn-outline-primary mb-3" aria-expanded={nearby}
      onClick={() => setNearby(!nearby)}>{nearby ? 'Hide nearby search' : 'Find nearby buses'}</button>}
    {nearby && <Nearby />}
    <form className="card p-3 mb-3" onSubmit={onSubmit}>
      <div className="d-flex flex-wrap gap-2 align-items-end">
        <label className="flex-grow-1">{t('Search')}<input className="form-control" name="q" maxLength={80} defaultValue={filters.q} /></label>
        {resource === 'buses' && <label>Status<select className="form-select" name="status" defaultValue={filters.status}>
          <option value="">All statuses</option>{statuses.map((status) => <option key={status} value={status}>{human(status)}</option>)}
        </select></label>}
        {resource === 'routes' && <label>Service<select className="form-select" name="serviceType" defaultValue={filters.serviceType}>
          <option value="">All services</option>{serviceTypes.map((type) => <option key={type} value={type}>{human(type)}</option>)}
        </select></label>}
        <button className="btn btn-primary">{t('Search')}</button>
      </div>
    </form>
    <QueryState query={query}>{(data) => <>
      {resource === 'buses' ? <BusCards items={data.items} tracking={tracking} /> : data.items.length
        ? <div className="list-group">{data.items.map((item) => <Link className="list-group-item list-group-item-action" key={entityId(item)} to={prefix + entityId(item)}>
          <strong>{labels[resource](item, language)}</strong> <Evidence data={item} />
          <span className="d-block text-secondary small">{resource === 'stops' ? localized(item.name, language) === item.name.en ? item.district : item.name.en : item.operator}</span>
        </Link>)}</div> : <Empty />}
      <Pagination data={data} onPage={(page) => setParams({ ...filters, page })} />
    </>}</QueryState>
  </>;
}
