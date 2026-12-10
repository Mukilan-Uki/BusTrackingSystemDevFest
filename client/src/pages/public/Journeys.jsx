import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { transport } from '../../api/transport.js';
import { useLanguage } from '../../contexts/Language.jsx';
import { useData } from '../../hooks/useData.js';
import { busPhotos } from '../../utils/busImages.js';
import ResourcePicker from '../../components/common/ResourcePicker.jsx';
import { Empty, QueryState } from '../../components/common/States.jsx';
import { Evidence, Fare, StopLink } from '../../components/common/TransportEvidence.jsx';
import { compact, money } from '../../utils/format.js';

function JourneyField({ name, label, initial, optional }) {
  const [id, setId] = useState('');
  return <div className="col-md-6 col-xl-4" key={name}>
    <ResourcePicker label={label} resource="stops" value={id} onChange={setId} />
    <label className="form-label w-100">{label} name or alias
      <input className="form-control" name={name} defaultValue={initial} maxLength={80} required={!optional && !id} disabled={Boolean(id)} />
    </label>
    {id && <input type="hidden" name={name} value={id} />}
  </div>;
}

export function JourneyForm({ initial = {}, onSearch }) {
  const { t } = useLanguage();
  return <form className="card p-3 p-lg-4 journey-form" onSubmit={(event) => {
    event.preventDefault();
    onSearch(compact(Object.fromEntries([...new FormData(event.currentTarget)].map(([key, value]) => [key, value.trim()]))));
  }}>
    <div className="row g-3">
      <JourneyField name="origin" label={t('Origin')} initial={initial.origin} />
      <JourneyField name="destination" label={t('Destination')} initial={initial.destination} />
      <JourneyField name="via" label={t('Optional via')} initial={initial.via} optional />
    </div>
    <div className="d-flex justify-content-end mt-3"><button className="btn btn-primary journey-submit">{t('Search')} <span aria-hidden="true">→</span></button></div>
  </form>;
}

export function Home() {
  const { t } = useLanguage();
  const navigate = useNavigate();
  return <>
    <section className="home-hero">
      <div className="home-hero-copy">
        <p className="home-kicker"><span aria-hidden="true" /> BusMind SL · Sri Lanka</p>
        <h1>Go further.<br /><em>Find your way.</em></h1>
        <p className="lead">Plan a bus trip, find nearby services, and see the route details you need to travel with confidence.</p>
        <div className="home-hero-actions">
          <Link className="btn btn-primary" to="/assistant">Plan with the assistant <span aria-hidden="true">→</span></Link>
          <Link className="btn btn-outline-light" to="/routes">Explore routes</Link>
        </div>
      </div>
      <div className="home-route-art">
        <img className="home-hero-image" src={busPhotos[0].src} alt={busPhotos[0].alt} />
        <a className="online-photo-credit" href={busPhotos[0].source} target="_blank" rel="noreferrer">
          Photo: {busPhotos[0].author} / {busPhotos[0].license}
        </a>
      </div>
    </section>
    <section className="home-planner" aria-labelledby="home-planner-title">
      <div className="home-planner-intro">
        <p className="eyebrow">Start here · 01</p>
        <h2 id="home-planner-title">Where are you headed?</h2>
        <p>Choose your start and destination to find registered journeys.</p>
      </div>
      <JourneyForm onSearch={(params) => navigate('/journeys?' + new URLSearchParams(params))} />
    </section>
    <section aria-labelledby="home-explore-title">
      <div className="home-section-heading">
        <div><p className="eyebrow">Explore BusMind</p><h2 id="home-explore-title">More ways to move</h2></div>
        <p>Tools for the trip, all in one place.</p>
      </div>
      <div className="row g-3">
        {[
          ['/assistant', '01 · PLAN', 'Ask the transport assistant', 'Tell us where you are going and get route options from the registry.'],
          ['/buses?nearby=1', '02 · FIND', 'Buses near you', 'Find nearby buses and check the latest service information.'],
          ['/track', '03 · FOLLOW', 'Live bus tracking', 'See available location updates and follow a bus on its route.'],
          ['/bus-image-search', '04 · IDENTIFY', 'Search from a photo', 'Upload a bus photo to look for a match in the registry.']
        ].map(([to, number, title, description]) => <div className="col-sm-6 col-xl-3" key={to}>
          <Link className="home-feature" to={to}>
            <span className="home-feature-number">{number}</span>
            <div><h3>{title}</h3><p>{description}</p></div>
            <span className="home-feature-arrow" aria-hidden="true">↗</span>
          </Link>
        </div>)}
      </div>
    </section>
  </>;
}

export function JourneyResults() {
  const { t, language } = useLanguage();
  const [params, setParams] = useSearchParams();
  const input = compact({ origin: params.get('origin'), destination: params.get('destination'), via: params.get('via'), language });
  const enabled = Boolean(input.origin && input.destination);
  const query = useData(['journeys', input], (signal) => transport.journeys(input, signal), { enabled });
  return <>
    <h1>{t('Plan a journey')}</h1>
    <JourneyForm initial={input} onSearch={setParams} />
    {enabled && <section className="mt-4" aria-label="Journey results"><QueryState query={query}>{({ journeys }) =>
      journeys.length ? <div className="vstack gap-3">{journeys.map((journey) =>
        <article key={journey.legs.map((leg) => [leg.routeId, leg.boardStopId, leg.alightStopId].join('.')).join('-')} className="card p-3 p-md-4">
          <h2 className="h4">{journey.legs.length === 1 ? t('Direct journey') : journey.transferStopIds.length + ' transfer(s)'}</h2>
          <p>{journey.estimateMinutes} min estimated travel · {money(journey.fareLkr)}{journey.fareLkr != null && ' estimated'}</p>
          <ol className="mb-0">{journey.legs.map((leg, index) =>
            <li key={index} className="mb-2"><Link className="fw-semibold" to={'/routes/' + leg.routeId}>Route {leg.routeNumber}</Link>
              {' · '}<StopLink id={leg.boardStopId} /> → <StopLink id={leg.alightStopId} />
              {' · '}{leg.estimateMinutes} min <Evidence data={leg} /><br /><Fare fare={leg.fare} />
            </li>)}</ol>
        </article>)}</div> : <Empty>{t('No journey found. Try selecting stops from the registry.')}</Empty>}
    </QueryState></section>}
  </>;
}
