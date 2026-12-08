import { useState } from 'react';
import { transport } from '../../api/transport.js';
import { useRoom } from '../../contexts/Realtime.jsx';
import { useData } from '../../hooks/useData.js';
import TransportMap from '../../components/maps/TransportMap.jsx';
import { Empty, Pagination, QueryState } from '../../components/common/States.jsx';
import { Evidence } from '../../components/common/TransportEvidence.jsx';
import { inColombo } from '../../utils/format.js';

export function TrackingMap({ bus, children, hazards }) {
  const busId = bus.busId ?? bus._id;
  const { status, error } = useRoom('bus', busId);
  const [page, setPage] = useState(1);
  const location = useData(['location', busId], (signal) => transport.location(busId, undefined, signal), { refetchInterval: 15000 });
  const route = useData(['route', bus.routeId], (signal) => transport.route(bus.routeId, undefined, signal), { enabled: Boolean(bus.routeId) });
  const [showHistory, setShowHistory] = useState(false);
  const history = useData(['history', busId, page], (signal) => transport.history(busId, { page }, signal), { enabled: showHistory });
  return <>
    <p role="status">Realtime {status.toLowerCase()}{error ? ' · Room unavailable (' + error + ')' : ''}</p>
    <QueryState query={location}>{(data) => <>
      <p>Last GPS update {inColombo(data.sourceTimestamp)} <Evidence data={data} /></p>
      <TransportMap label="Bus location" buses={data.location ? [{ ...bus, ...data }] : []} route={route.data} hazards={hazards} />
      {!data.location && <div className="mb-3"><Empty>No GPS position has been reported for this bus.</Empty></div>}
    </>}</QueryState>
    <details className="card p-3 mb-3" onToggle={(event) => {
      const open = event.currentTarget.open;
      setShowHistory(open);
    }}>
      <summary>Recent GPS history</summary>
      {showHistory && <QueryState query={history}>{(data) => <>
        {data.items.length ? <ul className="list-group list-group-flush">{data.items.map((fix) =>
          <li key={fix._id} className="list-group-item">{inColombo(fix.recordedAt)} <Evidence data={fix} /></li>)}</ul> : <Empty>No recent GPS observations.</Empty>}
        <Pagination data={data} onPage={setPage} />
      </>}</QueryState>}
    </details>
    {children}
  </>;
}

export function RouteMap({ route, hazards }) {
  useRoom('route', route._id);
  return <TransportMap route={route} hazards={hazards} label="Route map" />;
}
