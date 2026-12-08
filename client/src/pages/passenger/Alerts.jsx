import { useState } from 'react';
import { passenger } from '../../api/passenger.js';
import { useAuth } from '../../contexts/Auth.jsx';
import { useRealtime } from '../../contexts/Realtime.jsx';
import { useData, useTransportMutation } from '../../hooks/useData.js';
import { useReceipts } from '../../hooks/useReceipts.js';
import { events } from '../../services/realtime.js';
import ResourcePicker, { labels } from '../../components/common/ResourcePicker.jsx';
import { Confirm, Empty, ErrorBox, Pagination, QueryState } from '../../components/common/States.jsx';
import { Evidence } from '../../components/common/TransportEvidence.jsx';
import { entityId, human, inColombo } from '../../utils/format.js';

const eventLabels = {
  'bus:location': 'GPS position', 'bus:verification': 'GPS evidence', 'bus:status': 'Bus status',
  'bus:occupancy': 'Occupancy', 'bus:eta': 'ETA', 'incident:new': 'New incidents', 'incident:updated': 'Incident updates',
  'crowding:updated': 'Crowding changes', 'hazard:new': 'New hazards', 'hazard:cleared': 'Cleared hazards',
  'rescue:risk': 'Last-bus risks', 'rescue:options': 'Rescue options'
};

export function AlertList({ items }) {
  return items.length ? <ul className="list-group list-group-flush">{items.map((item) =>
    <li key={item.eventId ?? item._id} className="list-group-item">
      <strong className="text-capitalize">{eventLabels[item.event] ?? human(item.hazardType ?? item.type)}</strong> <Evidence data={item} />
      <p className="small mb-0">{item.description ?? human(item.currentStatus ?? item.crowdLevel ?? item.status ?? item.busNumber ?? item.verificationStatus)} · {inColombo(item.occurredAt ?? item.updatedAt ?? item.observedAt)}</p>
    </li>)}</ul> : <Empty>No alerts to display.</Empty>;
}

export default function Alerts() {
  const { user } = useAuth();
  const { status, recent } = useRealtime();
  const [target, setTarget] = useState('routes');
  const [selected, setSelected] = useState('');
  const [display, setDisplay] = useState('');
  const [page, setPage] = useState(1);
  const [localError, setLocalError] = useState(null);
  const receipts = useReceipts('subscriptions', user.id);
  const query = useData(['alerts', page], (signal) => passenger.alerts({ page }, signal), { refetchInterval: 30000 });
  const subscribe = useTransportMutation(passenger.subscribe, ['alerts'], 'Subscription created.',
    (record) => receipts.add({ id: entityId(record), label: display, eventTypes: record.eventTypes }));
  const remove = useTransportMutation(passenger.unsubscribe, ['alerts'], 'Subscription removed.',
    (record) => receipts.remove(entityId(record)));
  return <><h1>Passenger alerts</h1><p role="status">Realtime {status.toLowerCase()}</p>
    <section className="card p-3 mb-3"><h2 className="h5">Current alerts</h2>
      <QueryState query={query}>{(data) => <><AlertList items={data.items} /><Pagination data={data} onPage={setPage} /></>}</QueryState>
    </section>
    {recent.length > 0 && <section className="card p-3 mb-3"><h2 className="h5">Recent realtime updates</h2><AlertList items={recent} /></section>}
    <section className="card p-3 mb-3"><h2 className="h5">Subscribe to a service</h2>
      <ErrorBox error={localError || subscribe.error} />
      <form onSubmit={(event) => {
        event.preventDefault();
        const eventTypes = new FormData(event.currentTarget).getAll('eventType');
        if (!eventTypes.length) { setLocalError(new Error('Select at least one event type.')); return; }
        setLocalError(null);
        subscribe.mutate({ [{ routes: 'routeId', buses: 'busId', stops: 'stopId' }[target]]: selected, eventTypes });
      }}>
        <label className="mb-2">Target type<select className="form-select" value={target} onChange={(event) => {
          setTarget(event.target.value); setSelected(''); setDisplay('');
        }}><option value="routes">Route</option><option value="buses">Bus</option><option value="stops">Stop</option></select></label>
        <ResourcePicker key={target} resource={target} label="Alert target" value={selected} onChange={setSelected}
          onResult={(item) => setDisplay(item ? labels[target](item, user.preferredLanguage) : '')} required />
        <fieldset className="mb-2"><legend className="h6">Event types</legend><div className="d-flex flex-wrap gap-3">
          {events.map((event) => <label key={event}><input type="checkbox" className="form-check-input me-1" name="eventType" value={event} />{eventLabels[event]}</label>)}
        </div></fieldset>
        <button className="btn btn-primary" disabled={subscribe.isPending}>Subscribe</button>
      </form>
    </section>
    <section className="card p-3"><h2 className="h5">Subscriptions created in this browser</h2>
      <ErrorBox error={remove.error} />
      {receipts.items.length ? <ul className="list-group list-group-flush">{receipts.items.map((item) =>
        <li key={item.id} className="list-group-item d-flex flex-wrap justify-content-between gap-2">
          <span>{item.label}<small className="d-block">{item.eventTypes.map((event) => eventLabels[event]).join(', ')}</small></span>
          <Confirm label="Unsubscribe" onConfirm={() => remove.mutate(item.id)} disabled={remove.isPending}>Remove this alert subscription?</Confirm>
        </li>)}</ul> : <Empty>No subscriptions created in this browser.</Empty>}
    </section>
  </>;
}
