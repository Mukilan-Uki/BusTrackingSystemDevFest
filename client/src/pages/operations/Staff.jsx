import { useState } from 'react';
import { Link } from 'react-router-dom';
import { transport } from '../../api/transport.js';
import { reports } from '../../api/reports.js';
import { useAuth } from '../../contexts/Auth.jsx';
import { useRoom } from '../../contexts/Realtime.jsx';
import { useData } from '../../hooks/useData.js';
import { Empty, Pagination, QueryState } from '../../components/common/States.jsx';
import { Evidence } from '../../components/common/TransportEvidence.jsx';
import { Schedules } from '../public/TransportDetails.jsx';
import { AlertList } from '../passenger/Alerts.jsx';
import { DepartureAction, LocationSharing, VehicleActions } from './VehicleActions.jsx';

function Assignment({ bus }) {
  const { status } = useRoom('bus', bus._id);
  useRoom('route', bus.routeId);
  const [alertPage, setAlertPage] = useState(1);
  const alerts = useData(['incidents', 'staff', bus.routeId, alertPage],
    (signal) => reports.incidents({ routeId: bus.routeId, page: alertPage }, signal), { refetchInterval: 20000 });
  const reportUrl = '/staff/report?' + new URLSearchParams({ bus: bus._id });
  return <>
    <div className="card p-3 mb-3">
      <h2 className="h4">{bus.busNumber}</h2>
      <p>{bus.registrationNumber} · {bus.operator} <Evidence data={bus} /></p>
      <p role="status">Realtime {status.toLowerCase()}</p>
      <div className="d-flex gap-2 flex-wrap">
        <Link className="btn btn-outline-primary" to={'/routes/' + bus.routeId}>Assigned route</Link>
        <Link className="btn btn-outline-primary" to={'/track/' + bus._id}>Track assigned bus</Link>
        <Link className="btn btn-outline-primary" to={reportUrl}>Report an incident</Link>
      </div>
    </div>
    <VehicleActions bus={bus} />
    <LocationSharing busId={bus._id} allowed={bus.gpsSharingAllowed} />
    <Schedules routeId={bus.routeId} busId={bus._id} actions={({ trip }) => trip && <DepartureAction trip={trip} />} />
    <section className="card p-3"><h2 className="h5">Route incident notifications</h2>
      <QueryState query={alerts}>{(data) => <><AlertList items={data.items} /><Pagination data={data} onPage={setAlertPage} /></>}</QueryState>
    </section>
  </>;
}

export default function Staff() {
  const { user } = useAuth();
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState('');
  const query = useData(['buses', 'assigned', user.id, page],
    (signal) => transport.buses({ assigned: true, page }, signal), { refetchInterval: 15000 });
  return <><h1 className="text-capitalize">{user.role} dashboard</h1>
    <QueryState query={query}>{(data) => {
      const bus = data.items.find((item) => item._id === selected) ?? data.items[0];
      return bus ? <>
        <label className="mb-3">Assigned bus<select className="form-select" value={bus._id} onChange={(event) => setSelected(event.target.value)}>
          {data.items.map((item) => <option key={item._id} value={item._id}>{item.busNumber}</option>)}
        </select></label>
        <Pagination data={data} onPage={setPage} />
        <Assignment key={bus._id} bus={bus} />
      </> : <Empty>No bus is assigned to this account.</Empty>;
    }}</QueryState>
  </>;
}
