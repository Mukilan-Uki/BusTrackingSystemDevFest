import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { transport } from '../../api/transport.js';
import { useData } from '../../hooks/useData.js';
import { useLanguage, localized } from '../../contexts/Language.jsx';
import { Empty, Pagination, QueryState } from '../../components/common/States.jsx';
import { Arrivals, Evidence, Fare, StopLink } from '../../components/common/TransportEvidence.jsx';
import { colomboDay, compact, entityId, human, inColombo } from '../../utils/format.js';
import { BusCards } from './Directories.jsx';

export function Schedules({ routeId, busId, actions }) {
  const [date, setDate] = useState(colomboDay);
  const [page, setPage] = useState(1);
  const params = compact({ date, busId, page });
  const query = useData(['schedules', routeId, params], (signal) => transport.schedules(routeId, params, signal));
  return <section className="card p-3 mb-3">
    <h2 className="h5">Departures</h2>
    <label className="mb-2">Service date (Asia/Colombo)<input className="form-control" type="date" value={date}
      onChange={(event) => { setDate(event.target.value || colomboDay()); setPage(1); }} /></label>
    <QueryState query={query}>{(data) => <>{data.items.length ? <ul className="list-group list-group-flush">{data.items.map((schedule) => <li
      className="list-group-item d-flex flex-wrap gap-2 justify-content-between" key={entityId(schedule)}>
      <span><strong>{schedule.trip ? inColombo(schedule.trip.scheduledDepartureAt) : schedule.departureTime}</strong>
        <span className="d-block small">{schedule.operatingDays.join(', ')} · {schedule.trip ? human(schedule.trip.departureStatus) : 'Timetable template'}
          {schedule.verified && ' · Verified departure evidence'}</span><Evidence data={schedule.trip ?? schedule} /></span>
      {actions?.(schedule)}
    </li>)}</ul> : <Empty>No timetable entries returned.</Empty>}<Pagination data={data} onPage={setPage} /></>}</QueryState>
  </section>;
}

function FareCalculator({ routeId, stops }) {
  const { language } = useLanguage();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [params, setParams] = useState(null);
  const query = useData(['fare', routeId, params], (signal) => transport.fare(routeId, params, signal), { enabled: Boolean(params) });
  const options = stops.filter((entry) => entry.stop);
  return <section className="card p-3 mb-3"><h2 className="h5">Fare estimate</h2>
    <form className="d-flex flex-wrap gap-2 align-items-end mb-2" onSubmit={(event) => {
      event.preventDefault();
      setParams({ fromStopId: from, toStopId: to });
    }}>
      <label>Board at<select className="form-select" required value={from} onChange={(event) => {
        setFrom(event.target.value); setTo(''); setParams(null);
      }}><option value="">Select stop</option>{options.slice(0, -1).map((entry) =>
        <option value={entry.stopId} key={entry.stopId}>{localized(entry.stop.name, language)}</option>)}</select></label>
      <label>Alight at<select className="form-select" required value={to} disabled={!from}
        onChange={(event) => { setTo(event.target.value); setParams(null); }}>
        <option value="">Select stop</option>{from && options.slice(options.findIndex((entry) => entry.stopId === from) + 1).map((entry) =>
          <option value={entry.stopId} key={entry.stopId}>{localized(entry.stop.name, language)}</option>)}</select></label>
      <button className="btn btn-primary">Calculate</button>
    </form>
    {params && <QueryState query={query}>{(fare) => <Fare fare={fare} />}</QueryState>}
  </section>;
}

export function RouteDetails({ map, hazards }) {
  const { routeId } = useParams();
  const [page, setPage] = useState(1);
  const route = useData(['route', routeId], (signal) => transport.route(routeId, undefined, signal));
  const stops = useData(['route-stops', routeId], (signal) => transport.routeStops(routeId, undefined, signal));
  const buses = useData(['route-buses', routeId, page], (signal) => transport.routeBuses(routeId, { page }, signal));
  return <QueryState query={route}>{(data) => <>
    <h1>Route {data.routeNumber}</h1><p className="lead">{data.name} · {data.operator} <Evidence data={data} /></p>
    {map?.(data)}
    <section className="card p-3 mb-3"><h2 className="h5">Stops in travel order</h2>
      <QueryState query={stops}>{(items) => <ol className="mb-0">{items.map((entry) =>
        <li key={entry.stopId}><StopLink id={entry.stopId} /></li>)}</ol>}</QueryState>
    </section>
    <FareCalculator routeId={routeId} stops={data.stops} />
    <Schedules routeId={routeId} />
    {hazards?.(data)}
    <h2>Route buses</h2><QueryState query={buses}>{(result) => <>
      <BusCards items={result.items} tracking /><Pagination data={result} onPage={setPage} /></>}</QueryState>
  </>}</QueryState>;
}

export function StopDetails({ extra }) {
  const { stopId } = useParams();
  const { language } = useLanguage();
  const [page, setPage] = useState(1);
  const stop = useData(['stop', stopId], (signal) => transport.stop(stopId, undefined, signal));
  const arrivals = useData(['arrivals', stopId, page], (signal) =>
    transport.arrivals(stopId, { page }, signal), { refetchInterval: 20000 });
  return <QueryState query={stop}>{(data) => <>
    <h1>{localized(data.name, language)}</h1><p>{data.district}, {data.province} <Evidence data={data} /></p>
    <section className="card p-3 mb-3"><h2 className="h5">Upcoming arrivals</h2>
      <QueryState query={arrivals}>{(result) => <>{result.arrivals.length ? <Arrivals items={result.arrivals} /> : <Empty>No upcoming arrivals were returned.</Empty>}
        <Pagination data={result} onPage={setPage} /></>}</QueryState>
    </section>{extra?.(data)}
  </>}</QueryState>;
}

export function BusDetails({ tracking = false, extra }) {
  const { busId } = useParams();
  const bus = useData(['bus', busId], (signal) => transport.bus(busId, undefined, signal), { refetchInterval: tracking ? 20000 : false });
  const crowd = useData(['crowding', busId], (signal) => transport.crowding(busId, undefined, signal), { refetchInterval: tracking ? 20000 : false });
  const eta = useData(['eta', busId], (signal) => transport.eta(busId, undefined, signal), { refetchInterval: tracking ? 20000 : false });
  return <QueryState query={bus}>{(data) => <>
    <h1>{data.busNumber}</h1><p className="lead">{data.registrationNumber} · {data.operator}</p>
    <div className="d-flex flex-wrap gap-2 align-items-center mb-3">
      <span className="badge text-bg-dark text-capitalize">{human(data.currentStatus)}</span><Evidence data={data} />
      <Link to={'/routes/' + data.routeId}>Route {data.route?.routeNumber ?? 'details'}</Link>
      {!tracking && <Link className="btn btn-outline-primary" to={'/track/' + busId}>Track this bus</Link>}
    </div>
    {extra?.(data)}
    <div className="row g-3"><div className="col-lg-4"><section className="card p-3 h-100">
      <h2 className="h5">Crowding</h2><QueryState query={crowd}>{(result) =>
        <><p className="text-capitalize">{human(result.crowdLevel)}</p><p>Available seats {result.availableSeats ?? 'unavailable'}</p>
          <small>Reported {inColombo(result.reportedAt)}{result.source ? ' · ' + human(result.source) : ''}</small></>}</QueryState>
    </section></div><div className="col-lg-8"><section className="card p-3 h-100">
      <h2 className="h5">Estimated arrivals</h2><QueryState query={eta}>{(result) =>
        result.arrivals.length ? <Arrivals items={result.arrivals} showStop /> : <Empty>No arrivals can currently be estimated.</Empty>}</QueryState>
    </section></div></div>
  </>}</QueryState>;
}
