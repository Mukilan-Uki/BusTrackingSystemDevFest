import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { passenger } from '../../api/passenger.js';
import { useData } from '../../hooks/useData.js';
import ResourcePicker from '../../components/common/ResourcePicker.jsx';
import { Empty, ErrorBox, Loading, Pagination, QueryState } from '../../components/common/States.jsx';
import { Evidence, Fare, StopLink } from '../../components/common/TransportEvidence.jsx';
import { compact, inColombo, isObjectId, money } from '../../utils/format.js';

export default function Rescue() {
  const [params] = useSearchParams();
  const initial = params.get('stop');
  const [originStopId, setOrigin] = useState(isObjectId(initial) ? initial : '');
  const [destinationStopId, setDestination] = useState('');
  const [incidentId, setIncident] = useState('');
  const [page, setPage] = useState(1);
  const query = useData(['rescue-risks', originStopId, page], (signal) =>
    passenger.risks(compact({ stopId: originStopId, page }), signal), { refetchInterval: 30000 });
  const rescue = useMutation({ mutationFn: (data) => passenger.rescue(data) });
  return <><h1>Last-bus warnings and rescue options</h1>
    <p>Rescue results show reachable public transport connections when there is an active risk and recent verified departures.</p>
    <form className="card p-3 mb-3" onSubmit={(event) => {
      event.preventDefault();
      rescue.mutate(compact({ originStopId, destinationStopId, incidentId }));
    }}>
      <div className="row g-2"><div className="col-md">
        <ResourcePicker label="Origin halt" resource="stops" value={originStopId} onChange={(id) => {
          setOrigin(id); setIncident(''); setPage(1); rescue.reset();
        }} required /></div>
        <div className="col-md"><ResourcePicker label="Destination halt" resource="stops" value={destinationStopId}
          onChange={(id) => { setDestination(id); rescue.reset(); }} required /></div>
      </div>
      {originStopId && originStopId === destinationStopId && <p role="status">Choose a different destination halt.</p>}
      <button className="btn btn-primary" disabled={rescue.isPending || !originStopId || !destinationStopId || originStopId === destinationStopId}>
        Find rescue options</button>
      {originStopId && <Link className="btn btn-link" to={'/halt/' + originStopId}>Check in at origin halt</Link>}
    </form>
    <section className="card p-3 mb-3"><h2 className="h5">Active last-bus risks</h2>
      <QueryState query={query}>{(data) => <>
        {data.items.length ? <fieldset><legend className="fs-6">Select a warning or use the latest matching risk</legend>
          <label className="d-block mb-2"><input className="form-check-input me-2" type="radio" name="risk"
            checked={!incidentId} onChange={() => { setIncident(''); rescue.reset(); }} />Latest matching risk</label>
          {data.items.map((item) => <div key={item._id} className="mb-2">
            <label><input className="form-check-input me-2" type="radio" name="risk" checked={incidentId === item._id}
              disabled={!originStopId} onChange={() => { setIncident(item._id); rescue.reset(); }} />
              Warning raised {inColombo(item.createdAt)}</label>
            {item.routeId && <Link className="ms-2" to={'/routes/' + item.routeId}>Route details</Link>} <Evidence data={item} />
          </div>)}</fieldset> : <Empty>No active last-bus warnings were returned.</Empty>}
        <Pagination data={data} onPage={setPage} />
      </>}</QueryState>
    </section>
    <ErrorBox error={rescue.error} />
    {rescue.isPending && <Loading />}
    {rescue.data && <section className="card p-3" aria-live="polite"><h2 className="h5">Rescue result</h2>
      <p>Expires {inColombo(rescue.data.expiresAt)} · Opted-in passengers waiting {rescue.data.waitingCount}</p>
      {rescue.data.options.length ? <ul>{rescue.data.options.map((option, index) => <li key={index} className="mb-3">
        {option.estimateMinutes} min estimated · {money(option.fareLkr)} · Based on verified departures
        <ol>{option.legs.map((leg, legIndex) => <li key={legIndex}><Link to={'/routes/' + leg.routeId}>Route {leg.routeNumber}</Link>
          {' · '}<StopLink id={leg.boardStopId} /> → <StopLink id={leg.alightStopId} /> · <Fare fare={leg.fare} /></li>)}</ol>
      </li>)}</ul> : <Empty>No reachable verified alternative was returned.</Empty>}
    </section>}
  </>;
}
