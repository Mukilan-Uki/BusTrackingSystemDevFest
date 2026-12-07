import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { incidentTypes, hazardTypes, reports, severities } from '../../api/reports.js';
import { transport } from '../../api/transport.js';
import { useAuth } from '../../contexts/Auth.jsx';
import { useTransportMutation } from '../../hooks/useData.js';
import { Field, TextArea, Select, Tabs, formData } from '../../components/common/Forms.jsx';
import ResourcePicker from '../../components/common/ResourcePicker.jsx';
import { ErrorBox } from '../../components/common/States.jsx';
import { compact } from '../../utils/format.js';
import { crowdLevels } from '../public/Directories.jsx';
import { InterpretIncident } from '../public/AiTools.jsx';

const kinds = [['incident', 'Incident'], ['crowd', 'Crowding'], ['feedback', 'Feedback'], ['hazard', 'Road hazard']];
export default function Reporter() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const staff = ['driver', 'conductor'].includes(user.role);
  const operational = ['authority', 'admin'].includes(user.role);
  const tabs = operational ? kinds.filter(([kind]) => ['feedback', 'hazard'].includes(kind)) : kinds;
  const [kind, setKind] = useState(tabs[0][0]);
  return <><h1>Report transport information</h1>
    <Tabs options={tabs} value={kind} onChange={setKind} label="Report type" />
    <ReportForm key={kind} kind={kind} staff={staff} bus={params.get('bus')} />
  </>;
}

function ReportForm({ kind, staff, bus }) {
  const [busId, setBus] = useState(staff ? bus ?? '' : '');
  const [routeId, setRoute] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState('');
  const [severity, setSeverity] = useState('low');
  const [error, setError] = useState(null);
  const writer = { incident: reports.reportIncident, crowd: reports.reportCrowding, feedback: reports.feedback, hazard: reports.reportHazard }[kind];
  const report = useTransportMutation(writer, ['incidents', 'operational-alerts', 'crowding', 'bus', 'fleet',
    'feedback-review', 'hazards', 'nearby-hazards', 'hazard-review', 'overview'], 'Report submitted.', () => setDescription(''));
  function submit(event) {
    event.preventDefault();
    const values = formData(event);
    setError(null);
    let data = compact({ busId, routeId });
    if (kind === 'incident') data = { ...data, type, severity, description: description.trim() };
    if (kind === 'crowd') data = { ...data, level: values.level };
    if (kind === 'feedback') data = { ...data, rating: Number(values.rating), ...compact({ comment: description.trim() }) };
    if (kind === 'hazard') {
      data = { ...compact({ routeId }), type, severity, description: description.trim(),
        location: { type: 'Point', coordinates: [Number(values.longitude), Number(values.latitude)] } };
    }
    if ((kind === 'incident' || kind === 'hazard') && !data.description) {
      setError(new Error('Enter a description.'));
      return;
    }
    report.mutate(data);
  }
  return <form className="card p-3 form-panel vstack gap-2" onSubmit={submit}>
    <ErrorBox error={error || report.error} />
    {kind !== 'hazard' && <ResourcePicker label="Bus" resource="buses" value={busId} onChange={setBus}
      read={transport.buses} filters={staff ? { assigned: true } : undefined} required={kind === 'crowd'} nullable={kind !== 'crowd'} />}
    <ResourcePicker label="Route (optional)" resource="routes" value={routeId} onChange={setRoute} nullable />
    {(kind === 'hazard' || kind === 'incident') && <>
      <Select label="Type" value={type} options={kind === 'hazard' ? hazardTypes : incidentTypes} empty="Select a type" required
        onChange={(event) => setType(event.target.value)} />
      <Select label="Severity" options={severities} value={severity} onChange={(event) => setSeverity(event.target.value)} />
    </>}
    {kind === 'crowd' && <Select label="Observed crowding" name="level" options={crowdLevels} />}
    {kind === 'feedback' && <Select label="Service rating" name="rating" options={['1', '2', '3', '4', '5']} />}
    {kind !== 'crowd' && <TextArea label={kind === 'feedback' ? 'Comment (optional)' : 'Description'} value={description}
      onChange={(event) => setDescription(event.target.value)} required={kind !== 'feedback'} />}
    {kind === 'hazard' && <div className="row g-2">
      <div className="col"><Field label="Longitude" name="longitude" type="number" step="any" min="-180" max="180" required /></div>
      <div className="col"><Field label="Latitude" name="latitude" type="number" step="any" min="-90" max="90" required /></div>
    </div>}
    {kind === 'incident' && <InterpretIncident description={description} onSuggestion={(data) => {
      setType(data.type); setSeverity(data.severity);
    }} />}
    <button className="btn btn-primary align-self-start" disabled={report.isPending}>Submit {kind === 'crowd' ? 'crowding report' : kind}</button>
  </form>;
}
