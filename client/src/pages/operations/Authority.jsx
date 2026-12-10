import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { operations } from '../../api/operations.js';
import { useRealtime, useRoom } from '../../contexts/Realtime.jsx';
import { useData } from '../../hooks/useData.js';
import { Field, Select, Tabs, formData } from '../../components/common/Forms.jsx';
import ResourcePicker from '../../components/common/ResourcePicker.jsx';
import { Empty, ErrorBox, Pagination, QueryState } from '../../components/common/States.jsx';
import TransportMap from '../../components/maps/TransportMap.jsx';
import { Evidence } from '../../components/common/TransportEvidence.jsx';
import { compact, human, inColombo } from '../../utils/format.js';
import { statuses } from '../public/Directories.jsx';
import { Schedules } from '../public/TransportDetails.jsx';
import { DepartureAction, VehicleActions } from './VehicleActions.jsx';
import { Reviews } from './Reviews.jsx';

const tabs = [['overview', 'Overview'], ['fleet', 'Fleet'], ['alerts', 'Alerts'], ['incidents', 'Incidents'],
  ['hazards', 'Hazards'], ['feedback', 'Feedback'], ['risks', 'Last-bus risks'], ['analytics', 'Analytics']];

export default function Authority({ extra, explain, insights }) {
  const [tab, setTab] = useState('overview');
  const { status } = useRealtime();
  return <><h1>Transport operations</h1>
    <p role="status">Realtime {status.toLowerCase()}</p><p><Link to="/report">Submit a hazard or feedback report</Link></p>
    <Tabs label="Operational views" options={tabs} value={tab} onChange={setTab} />
    {tab === 'overview' ? <Overview /> : tab === 'fleet' ? <Fleet /> : tab === 'analytics' ? <Analytics insights={insights} />
      : <Reviews key={tab} kind={tab} explain={explain} />}
    {extra}
  </>;
}

function CountChart({ label, rows }) {
  const data = rows.map(({ label, value }) => ({ label: human(label), value }));
  return <section className="card p-3 mb-3"><h2 className="h5">{label}</h2>
    {data.length ? <>
      <div aria-hidden="true" style={{ height: 230 }}><ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ left: 12, bottom: 12 }}><CartesianGrid vertical={false} strokeDasharray="3 3" />
          <XAxis dataKey="label" /><YAxis allowDecimals={false} width={28} /><Tooltip /><Bar dataKey="value" name="Count" fill="#4C32FF" />
        </BarChart></ResponsiveContainer></div>
      <ul className="list-inline mb-0" aria-label={label + ' data'}>{data.map(({ label, value }) =>
        <li className="list-inline-item badge text-bg-light border text-capitalize" key={label}>{label} {value}</li>)}</ul>
    </> : <Empty>No count data for this view.</Empty>}
  </section>;
}

const entries = (values) => Object.entries(values ?? {}).map(([label, value]) => ({ label, value }));
function Overview() {
  const query = useData(['overview'], (signal) => operations.overview(undefined, signal), { refetchInterval: 30000 });
  return <QueryState query={query}>{(data) => <>
    <div className="row g-3 mb-3">
      {[['Active hazards', data.activeHazards], ['Open last-bus risks', data.openRisks]].map(([label, value]) =>
        <div className="col-md-6" key={label}><div className="card p-3"><p className="mb-0">{label}</p><strong className="fs-3">{value}</strong></div></div>)}
    </div>
    <div className="row g-3"><div className="col-lg-6"><CountChart label="Fleet status" rows={entries(data.fleet)} /></div>
      <div className="col-lg-6"><CountChart label="Incident status" rows={entries(data.incidents)} /></div></div>
  </>}</QueryState>;
}

function Fleet() {
  const [params, setParams] = useState({ page: 1 });
  const [routeId, setRoute] = useState('');
  const [id, setId] = useState('');
  useRoom('bus', id);
  const query = useData(['fleet', params], (signal) => operations.fleet(params, signal), { refetchInterval: 15000 });
  return <><section className="card p-3 mb-3"><h2 className="h5">Fleet search</h2>
    <form className="row g-2 align-items-end" onSubmit={(event) => {
      event.preventDefault();
      setParams(compact({ ...formData(event), routeId, page: 1 }));
    }}>
      <div className="col-md"><Field label="Bus number or operator" name="q" maxLength={80} /></div>
      <div className="col-md"><Select label="Operational status" name="status" options={statuses} empty="All statuses" /></div>
      <div className="col-md"><ResourcePicker resource="routes" label="Route filter" value={routeId} onChange={setRoute} nullable /></div>
      <div className="col-auto"><button className="btn btn-primary">Search fleet</button></div>
    </form>
  </section><QueryState query={query}>{(data) => {
    const bus = data.items.find((item) => item._id === id);
    return <>
      <TransportMap buses={data.items} label="Fleet map" />
      <CountChart label="Occupancy on this result page" rows={entries(data.items.reduce((counts, item) => {
        const key = item.crowdLevel ?? 'unknown';
        counts[key] = (counts[key] ?? 0) + 1;
        return counts;
      }, {}))} />
      {data.items.length ? <div className="table-responsive"><table className="table table-hover align-middle">
        <caption>Fleet results</caption><thead><tr><th scope="col">Bus</th><th scope="col">Route</th><th scope="col">Status</th>
          <th scope="col">Crowding</th><th scope="col">GPS evidence</th><th scope="col">Actions</th></tr></thead>
        <tbody>{data.items.map((item) => <tr key={item._id}>
          <th scope="row"><Link to={'/track/' + item._id}>{item.busNumber}</Link></th>
          <td>{item.route?.routeNumber ?? '—'}</td><td className="text-capitalize">{human(item.currentStatus)}</td>
          <td className="text-capitalize">{human(item.crowdLevel)}</td><td><Evidence data={item} />{inColombo(item.sourceTimestamp)}</td>
          <td><button className="btn btn-sm btn-outline-primary" aria-label={'Manage ' + item.busNumber}
            onClick={() => setId(id === item._id ? '' : item._id)}>{id === item._id ? 'Close' : 'Manage'}</button></td>
        </tr>)}</tbody>
      </table></div> : <Empty>No matching buses.</Empty>}
      <Pagination data={data} onPage={(page) => setParams({ ...params, page })} />
      {bus && <section aria-label={'Manage ' + bus.busNumber}><h2>{bus.busNumber}</h2><VehicleActions key={bus._id} bus={bus} />
        <Schedules key={'trips-' + bus._id} routeId={bus.routeId} busId={bus._id}
          actions={({ trip }) => trip && <DepartureAction trip={trip} />} /></section>}
    </>;
  }}</QueryState></>;
}

function Analytics({ insights }) {
  const [routeId, setRoute] = useState('');
  const [filter, setFilter] = useState({});
  const [error, setError] = useState(null);
  const [metricsPage, setMetricsPage] = useState(1);
  const [delayPage, setDelayPage] = useState(1);
  const analytics = useData(['analytics', filter], (signal) => operations.analytics(filter, signal));
  const delayed = useData(['delays', filter, delayPage], (signal) => operations.delays({ ...filter, page: delayPage }, signal));
  const performance = useData(['route-performance', filter, metricsPage],
    (signal) => operations.performance({ ...filter, page: metricsPage }, signal));
  return <>
    <form className="card p-3 mb-3" onSubmit={(event) => {
      event.preventDefault();
      const { from, to } = formData(event);
      const interval = compact({ from: from && new Date(from + ':00+05:30').toISOString(), to: to && new Date(to + ':00+05:30').toISOString() });
      if (interval.from && interval.to && (Date.parse(interval.to) <= Date.parse(interval.from) ||
        Date.parse(interval.to) - Date.parse(interval.from) > 31 * 86400000)) {
        return setError(new Error('Choose a date range of up to 31 days.'));
      }
      setError(null);
      setFilter(compact({ routeId, ...interval })); setMetricsPage(1); setDelayPage(1);
    }}>
      <ErrorBox error={error} />
      <div className="row align-items-end g-2"><div className="col-md">
        <ResourcePicker resource="routes" label="Analytics route" value={routeId} onChange={setRoute} nullable /></div>
        <div className="col-md"><Field label="From (Colombo)" type="datetime-local" name="from" /></div>
        <div className="col-md"><Field label="To (Colombo)" type="datetime-local" name="to" /></div>
        <div className="col-auto"><button className="btn btn-primary">Apply filters</button></div>
      </div>
    </form>
    <QueryState query={analytics}>{(data) => <><CountChart label="Incidents by type" rows={data.incidents.map(({ type, count }) => ({ label: type, value: count }))} />
      <CountChart label="Departures by evidence" rows={data.departures.map(({ status, count, isSimulation, isExample }) =>
        ({ label: status + (isSimulation ? ' · Simulated' : '') + (isExample ? ' · Example' : ''), value: count }))} /></>}</QueryState>
    <section className="card p-3 mb-3"><h2 className="h5">Route performance</h2>
      <QueryState query={performance}>{(data) => <>{data.items.length ? <div className="table-responsive"><table className="table">
        <thead><tr><th>Route</th><th>Verified departures</th><th>Delayed</th><th>Mean delay</th></tr></thead><tbody>
          {data.items.map((row) => <tr key={row._id}><th scope="row">{row.routeNumber} · {row.name}</th><td>{row.verifiedDepartures}</td>
            <td>{row.delayedDepartures}</td><td>{row.averageDelayMinutes == null ? 'Unavailable' : row.averageDelayMinutes.toFixed(1) + ' min'}</td></tr>)}
        </tbody></table></div> : <Empty />}<Pagination data={data} onPage={setMetricsPage} /></>}</QueryState>
    </section>
    <section className="card p-3 mb-3"><h2 className="h5">Current and historical delays</h2>
      <QueryState query={delayed}>{(data) => <>
        {data.current.items.length ? <ul>{data.current.items.map((bus) => <li key={bus._id}><Link to={'/track/' + bus._id}>{bus.busNumber}</Link> <Evidence data={bus} /></li>)}</ul>
          : <Empty>No current delayed buses returned.</Empty>}
        {data.history.items.length ? <ul>{data.history.items.map((trip) => <li key={trip._id}>{inColombo(trip.scheduledDepartureAt)} · {trip.delayMinutes} min late</li>)}</ul>
          : <Empty>No verified delayed departures in this period.</Empty>}
        <Pagination data={{ page: delayPage, hasMore: data.current.hasMore || data.history.hasMore }} onPage={setDelayPage} />
      </>}</QueryState>
    </section>
    {insights?.(filter)}
  </>;
}
