import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { transport } from '../../api/transport.js';
import { useLanguage } from '../../contexts/Language.jsx';
import { useData } from '../../hooks/useData.js';
import ResourcePicker from '../../components/common/ResourcePicker.jsx';
import { Empty, QueryState } from '../../components/common/States.jsx';
import { Evidence, Fare, StopLink } from '../../components/common/TransportEvidence.jsx';
import { compact, money } from '../../utils/format.js';

function JourneyField({ name, label, initial, optional }) {
  const [id, setId] = useState('');
  return <div className="col-md" key={name}>
    <ResourcePicker label={label} resource="stops" value={id} onChange={setId} />
    <label className="form-label w-100">{label} name or alias
      <input className="form-control" name={name} defaultValue={initial} maxLength={80} required={!optional && !id} disabled={Boolean(id)} />
    </label>
    {id && <input type="hidden" name={name} value={id} />}
  </div>;
}

export function JourneyForm({ initial = {}, onSearch }) {
  const { t } = useLanguage();
  return <form className="card p-3 p-lg-4" onSubmit={(event) => {
    event.preventDefault();
    onSearch(compact(Object.fromEntries([...new FormData(event.currentTarget)].map(([key, value]) => [key, value.trim()]))));
  }}>
    <div className="row g-3">
      <JourneyField name="origin" label={t('Origin')} initial={initial.origin} />
      <JourneyField name="destination" label={t('Destination')} initial={initial.destination} />
      <JourneyField name="via" label={t('Optional via')} initial={initial.via} optional />
    </div>
    <button className="btn btn-primary align-self-start mt-2">{t('Search')}</button>
  </form>;
}

export function Home() {
  const { t } = useLanguage();
  return <>
    <section className="transport-hero rounded-4 p-4 p-lg-5 mb-4">
      <p className="text-uppercase small fw-semibold">BusMind SL · Sri Lanka</p>
      <h1 className="display-5 fw-bold">{t('Plan a journey')}</h1>
      <p className="lead mb-0">Find routes, check stop arrivals, and follow buses when location data is available.</p>
    </section>
    <HomePlanner />
    <div className="d-flex flex-wrap gap-2 mt-4">
      <Link className="btn btn-outline-primary" to="/buses?nearby=1">Find nearby buses</Link>
      <Link className="btn btn-outline-primary" to="/bus-image-search">Find a bus from a photo</Link>
      <Link className="btn btn-outline-primary" to="/rescue">Last-bus options</Link>
    </div>
  </>;
}

function HomePlanner() {
  const [, setParams] = useSearchParams();
  const [started, setStarted] = useState(false);
  return started ? <JourneyResults embedded /> : <JourneyForm onSearch={(params) => { setParams(params); setStarted(true); }} />;
}

export function JourneyResults({ embedded }) {
  const { t, language } = useLanguage();
  const [params, setParams] = useSearchParams();
  const input = compact({ origin: params.get('origin'), destination: params.get('destination'), via: params.get('via'), language });
  const enabled = Boolean(input.origin && input.destination);
  const query = useData(['journeys', input], (signal) => transport.journeys(input, signal), { enabled });
  return <>
    {!embedded && <h1>{t('Plan a journey')}</h1>}
    <JourneyForm initial={input} onSearch={setParams} />
    {enabled && <section className="mt-4" aria-label="Journey results"><QueryState query={query}>{({ journeys }) =>
      journeys.length ? <div className="vstack gap-3">{journeys.map((journey) =>
        <article key={journey.legs.map((leg) => [leg.routeId, leg.boardStopId, leg.alightStopId].join('.')).join('-')} className="card p-3 p-md-4">
          <h2 className="h4">{journey.legs.length === 1 ? 'Direct journey' : journey.transferStopIds.length + ' transfer(s)'}</h2>
          <p>{journey.estimateMinutes} min estimated travel · {money(journey.fareLkr)}{journey.fareLkr != null && ' estimated'}</p>
          <ol className="mb-0">{journey.legs.map((leg, index) =>
            <li key={index} className="mb-2"><Link className="fw-semibold" to={'/routes/' + leg.routeId}>Route {leg.routeNumber}</Link>
              {' · '}<StopLink id={leg.boardStopId} /> → <StopLink id={leg.alightStopId} />
              {' · '}{leg.estimateMinutes} min <Evidence data={leg} /><br /><Fare fare={leg.fare} />
            </li>)}</ol>
        </article>)}</div> : <Empty>No journey found. Try selecting stops from the registry.</Empty>}
    </QueryState></section>}
  </>;
}
