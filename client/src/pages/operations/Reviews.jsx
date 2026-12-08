import { useState } from 'react';
import { Link } from 'react-router-dom';
import { operations } from '../../api/operations.js';
import { incidentStatuses, incidentTypes, reports, severities } from '../../api/reports.js';
import { useData, useTransportMutation } from '../../hooks/useData.js';
import { Select, TextArea, formData } from '../../components/common/Forms.jsx';
import ResourcePicker from '../../components/common/ResourcePicker.jsx';
import { Empty, ErrorBox, Pagination, QueryState } from '../../components/common/States.jsx';
import { Evidence } from '../../components/common/TransportEvidence.jsx';
import { compact, entityId, human, inColombo } from '../../utils/format.js';

const general = {
  incidents: ['Incidents', reports.incidents, 'incidents'],
  alerts: ['Operational alerts', operations.alerts, 'operational-alerts'],
  risks: ['Last-bus risks', operations.risks, 'rescue-review'],
  hazards: ['Hazard review', operations.hazards, 'hazard-review'],
  feedback: ['Feedback review', operations.feedback, 'feedback-review']
};

export function Reviews({ kind, explain }) {
  const [title, read, key] = general[kind];
  const [routeId, setRoute] = useState('');
  const [page, setPage] = useState(1);
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const params = compact({ routeId, page, type, status });
  const query = useData([key, params], (signal) => read(params, signal), { refetchInterval: 30000 });
  return <section className="card p-3">
    <h2 className="h4">{title}</h2>
    <div className="row g-2 mb-3"><div className="col-md-6"><ResourcePicker resource="routes" label="Filter by route"
      value={routeId} onChange={(id) => { setRoute(id); setPage(1); }} nullable /></div>
      {['incidents', 'alerts'].includes(kind) && <div className="col-md-3"><Select label="Incident type" options={incidentTypes}
        empty="All types" value={type} onChange={(event) => { setType(event.target.value); setPage(1); }} /></div>}
      {['incidents', 'feedback'].includes(kind) && <div className="col-md-3"><Select label="Status"
        options={kind === 'incidents' ? incidentStatuses : ['open', 'reviewed', 'closed']} empty="All statuses" value={status}
        onChange={(event) => { setStatus(event.target.value); setPage(1); }} /></div>}
    </div>
    <QueryState query={query}>{(data) => <>
      {data.items.length ? <ul className="list-group list-group-flush">{data.items.map((item) => <li key={entityId(item)} className="list-group-item px-0 py-3">
        <div className="d-flex flex-wrap gap-2 justify-content-between">
          <div><h3 className="h6 text-capitalize mb-1">{item.rating != null ? item.rating + ' / 5' : human(item.type)}</h3>
            <p className="mb-1">{item.description || item.comment}</p>
            <small className="text-secondary">{human(item.status)} · {inColombo(item.observedAt ?? item.createdAt)}{item.severity && ' · ' + human(item.severity)}</small>
            <Evidence data={item} />
          </div>
          <div>{item.busId && <Link className="me-2" to={'/track/' + item.busId}>Bus</Link>}
            {item.routeId && <Link to={'/routes/' + item.routeId}>Route</Link>}</div>
        </div>
        {['incidents', 'alerts', 'risks'].includes(kind) && <IncidentDisclosure id={entityId(item)} explain={explain} />}
        {item.plans?.length > 0 && <ul>{item.plans.map((plan) => <li key={entityId(plan)}>
          {human(plan.type ?? plan.status)} · Expires {inColombo(plan.expiresAt)}
        </li>)}</ul>}
        {kind === 'hazards' && <details className="mt-2"><summary>Review hazard</summary><SimpleReview kind={kind} item={item} /></details>}
        {kind === 'feedback' && <details className="mt-2"><summary>Review feedback</summary><SimpleReview kind={kind} item={item} /></details>}
      </li>)}</ul> : <Empty />}
      <Pagination data={data} onPage={setPage} />
    </>}</QueryState>
  </section>;
}

function IncidentDisclosure({ id, explain }) {
  const [open, setOpen] = useState(false);
  return <details className="mt-2" onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary>Review incident</summary>
    {open && <IncidentDetails id={id} explain={explain} />}
  </details>;
}

function IncidentDetails({ id, explain }) {
  const query = useData(['incident', id], (signal) => reports.incident(id, signal));
  return <QueryState query={query}>{(item) => <IncidentReview key={item.updatedAt} item={item} explain={explain} />}</QueryState>;
}

function IncidentReview({ item, explain }) {
  const [status, setStatus] = useState(item.status === 'open' ? 'acknowledged' : item.status);
  const mutation = useTransportMutation((data) => reports.reviewIncident(item._id, data),
    ['incidents', 'incident', 'operational-alerts', 'overview', 'rescue-review'], 'Incident updated.');
  return <div className="bg-body p-3 mt-2 rounded">
    <p>{item.description}</p>
    {item.resolutionNotes && <p>Review notes {item.resolutionNotes}</p>}
    <p className="small">Signal {human(item.signalStatus)} · Source {human(item.source)}</p>
    <ErrorBox error={mutation.error} />
    <form className="vstack gap-2" onSubmit={(event) => {
      event.preventDefault();
      mutation.mutate(compact(formData(event)));
    }}>
      <div className="row g-2">
        <div className="col-md"><Select label="Review status" name="status" options={incidentStatuses.slice(1)} value={status}
          onChange={(event) => setStatus(event.target.value)} /></div>
        <div className="col-md"><Select label="Severity" name="severity" options={severities} defaultValue={item.severity} /></div>
        <div className="col-md"><Select label="Incident type" name="type" options={incidentTypes} defaultValue={item.type} /></div>
      </div>
      <TextArea label="Resolution notes" name="resolutionNotes" defaultValue={item.resolutionNotes ?? ''} required={['resolved', 'rejected'].includes(status)} />
      <button className="btn btn-primary align-self-start" disabled={mutation.isPending}>Save incident review</button>
    </form>
    {explain?.(item)}
  </div>;
}

function SimpleReview({ item, kind }) {
  const hazard = kind === 'hazards';
  const [escalate, setEscalate] = useState(false);
  const mutation = useTransportMutation((data) => (hazard ? operations.reviewHazard : operations.reviewFeedback)(item._id, data),
    hazard ? ['hazard-review', 'hazards', 'nearby-hazards', 'overview'] : ['feedback-review', 'incidents', 'operational-alerts', 'overview']);
  return <form className="vstack gap-2 bg-body p-3 mt-2 rounded" onSubmit={(event) => {
    event.preventDefault();
    const { status, severity, type, description } = formData(event);
    mutation.mutate(hazard ? compact({ status, severity, description }) :
      { status, ...(escalate && { escalate: { type, severity, description } }) });
  }}>
    <ErrorBox error={mutation.error} />
    <Select name="status" label="Review status" options={hazard ? ['active', 'cleared'] : ['reviewed', 'closed']} />
    {!hazard && <label><input className="form-check-input me-2" type="checkbox" checked={escalate}
      onChange={(event) => setEscalate(event.target.checked)} />Escalate to an incident</label>}
    {(hazard || escalate) && <>
      {escalate && <Select label="Incident type" name="type" options={incidentTypes} />}
      <Select label="Severity" name="severity" options={severities} defaultValue={item.severity ?? 'low'} />
      <TextArea label="Description" name="description" required={escalate} defaultValue={item.description ?? item.comment ?? ''} />
    </>}
    <button className="btn btn-primary align-self-start" disabled={mutation.isPending}>Save {hazard ? 'hazard' : 'feedback'} review</button>
    {mutation.data?.incidentId && <p role="status">An incident is linked to this feedback.</p>}
  </form>;
}
