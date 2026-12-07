import { useState } from 'react';
import { admin } from '../../api/operations.js';
import { useTransportMutation } from '../../hooks/useData.js';
import { Field, Select, TextArea, formData } from '../../components/common/Forms.jsx';
import ResourcePicker from '../../components/common/ResourcePicker.jsx';
import { ErrorBox } from '../../components/common/States.jsx';
import { entityId } from '../../utils/format.js';
import { serviceTypes } from '../public/Directories.jsx';

const weekdays = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const boolOptions = [['true', 'Yes'], ['false', 'No']];
const names = ['en', 'si', 'ta'];

function BooleanField({ name, label, initial }) {
  return <Select name={name} label={label} defaultValue={initial === undefined ? '' : String(initial)} empty="Use current or default">
    {boolOptions.map(([value, title]) => <option value={value} key={value}>{title}</option>)}
  </Select>;
}

function Rows({ label, rows, setRows, blank, children, max }) {
  return <fieldset className="border rounded p-3"><legend className="float-none w-auto px-1 fs-6">{label}</legend>
    {rows.map((row, index) => <div key={row.key} className="border rounded p-2 mb-2">
      <div className="d-flex justify-content-between align-items-center mb-2">
        <strong>{label} {index + 1}</strong>
        <div className="d-flex gap-1">
          {index > 0 && <button className="btn btn-sm btn-outline-secondary" type="button" onClick={() => {
            const next = [...rows]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; setRows(next);
          }}>Move up</button>}
          <button className="btn btn-sm btn-outline-danger" type="button" onClick={() => setRows(rows.filter((_, i) => i !== index))}>Remove</button>
        </div>
      </div>
      {children(row, (change) => setRows(rows.map((item, i) => i === index ? { ...item, ...change } : item)))}
    </div>)}
    <button type="button" className="btn btn-outline-primary btn-sm" disabled={rows.length >= max}
      onClick={() => setRows([...rows, { ...blank, key: crypto.randomUUID() }])}>Add {label.toLowerCase()}</button>
  </fieldset>;
}

const editable = {
  buses: ['busNumber', 'registrationNumber', 'operator'],
  routes: ['routeNumber', 'name', 'operator', 'province', 'district'],
  stops: ['province', 'district'],
  schedules: [],
  fares: ['sourceLabel', 'operator']
};
const fieldNames = {
  busNumber: 'Bus number', registrationNumber: 'Registration number', operator: 'Operator',
  routeNumber: 'Route number', name: 'Route name', province: 'Province', district: 'District', sourceLabel: 'Source label'
};

export default function RegistryForm({ resource, record = {}, onSaved, scheduleRoute }) {
  const id = entityId(record);
  const creating = !id;
  const [routeId, setRoute] = useState(record.routeId ?? (!id ? scheduleRoute : '') ?? '');
  const [driverId, setDriver] = useState(record.driverId);
  const [conductorId, setConductor] = useState(record.conductorId);
  const [busId, setBus] = useState(record.busId);
  const [rows, setRows] = useState(() => (resource === 'routes' ? record.stops : record.stages)?.map((item, index) =>
    ({ ...item, key: String(index) })) ?? []);
  const [days, setDays] = useState(record.operatingDays ?? []);
  const [localError, setLocalError] = useState(null);
  const mutation = useTransportMutation((data) => admin.save(resource, id, data),
    ['buses', 'bus', 'fleet', 'routes', 'route', 'route-stops', 'stops', 'stop', 'schedules', 'fare', 'journeys'], 'Registry record saved.', onSaved);
  const route = resource === 'routes';
  const stop = resource === 'stops';
  const schedule = resource === 'schedules';
  const bus = resource === 'buses';
  const fare = resource === 'fares';
  function submit(event) {
    event.preventDefault();
    const values = formData(event);
    setLocalError(null);
    try {
      const data = {};
      function put(key, value) {
        if (value === undefined || value === '') return;
        if (creating || JSON.stringify(value) !== JSON.stringify(record[key])) data[key] = value;
      }
      for (const name of editable[resource]) put(name, values[name]?.trim());
      for (const name of ['capacity', 'tripOrder', 'estimatedDurationMinutes']) {
        if (values[name] !== undefined && values[name] !== '') put(name, Number(values[name]));
      }
      for (const name of ['isActive', 'isExample', 'isOfficial', 'conductorGpsEnabled']) {
        if (values[name]) put(name, values[name] === 'true');
      }
      for (const key of ['serviceType', 'departureTime']) put(key, values[key]);
      if (bus || schedule) put('routeId', routeId);
      if (bus) {
        put('driverId', driverId === '' ? null : driverId);
        put('conductorId', conductorId === '' ? null : conductorId);
      }
      if (schedule) {
        put('busId', busId === '' ? null : busId);
        if ((creating || record.operatingDays) && !days.length) throw new Error('Select at least one operating day.');
        if (days.length) put('operatingDays', days);
      }
      if (route && (creating || rows.length || record.stops?.length)) {
        if (rows.length < 2 || rows.some((item) => !item.stopId || item.distanceFromStartKm === '' || item.fareStageFromStart === '')) {
          throw new Error('Add two or more stops with distance and fare stage values.');
        }
        const stops = rows.map(({ stopId, distanceFromStartKm, fareStageFromStart }, sequence) =>
          ({ stopId, distanceFromStartKm: Number(distanceFromStartKm), fareStageFromStart: Number(fareStageFromStart), sequence }));
        const comparison = record.stops?.map(({ stopId, distanceFromStartKm, fareStageFromStart, sequence }) =>
          ({ stopId, distanceFromStartKm, fareStageFromStart, sequence }));
        if (creating || JSON.stringify(stops) !== JSON.stringify(comparison)) data.stops = stops;
      }
      if (route && values.geometry?.trim()) {
        const polyline = JSON.parse(values.geometry);
        if (!Array.isArray(polyline) || polyline.some((pair) => !Array.isArray(pair) || pair.length !== 2 ||
          !pair.every(Number.isFinite) || Math.abs(pair[0]) > 180 || Math.abs(pair[1]) > 90)) throw new Error('Geometry must contain valid longitude/latitude pairs.');
        put('polyline', polyline);
      }
      if (stop) {
        const name = Object.fromEntries(names.map((key) => [key, values[key]?.trim()]));
        if (Object.values(name).some(Boolean)) {
          if (!Object.values(name).every(Boolean)) throw new Error('Enter the stop name in all three languages.');
          if (names.some((key) => name[key] !== record.name?.[key])) data.name = name;
        }
        if (values.lng !== '' || values.lat !== '') {
          if (values.lng === '' || values.lat === '') throw new Error('Enter both stop coordinates.');
          put('location', { type: 'Point', coordinates: [Number(values.lng), Number(values.lat)] });
        }
        if (values.clearAliases || values.aliases?.trim()) {
          put('aliases', values.clearAliases ? [] : values.aliases.split(',').map((item) => item.trim()).filter(Boolean));
        }
      }
      if (fare) {
        if (values.clearOperator) put('operator', null);
        if (values.clearEnd) put('effectiveTo', null);
        for (const name of ['effectiveFrom', 'effectiveTo']) {
          if (values[name] && !(name === 'effectiveTo' && values.clearEnd)) {
            put(name, new Date(values[name] + ':00+05:30').toISOString());
          }
        }
        if (creating || rows.length || record.stages?.length) {
          if (!rows.length || rows.some(({ stage, fareLkr }) => stage === '' || fareLkr === '')) throw new Error('Add at least one complete fare stage.');
          put('stages', rows.map(({ stage, fareLkr }) => ({ stage: Number(stage), fareLkr: Number(fareLkr) })));
        }
      }
      if (!Object.keys(data).length) throw new Error('Enter at least one change.');
      mutation.mutate(data);
    } catch (error) {
      setLocalError(error instanceof SyntaxError ? new Error('Geometry must be a JSON array of coordinate pairs.') : error);
    }
  }

  return <form className="card p-3 mb-4 vstack gap-3" onSubmit={submit}>
    <h2 className="h5">{creating ? 'Create record' : 'Edit record'}</h2><ErrorBox error={localError || mutation.error} />
    <div className="row g-3">{editable[resource].map((key) => <div key={key} className="col-md-6">
      <Field name={key} label={fieldNames[key]} defaultValue={record[key] ?? ''} required={creating && (!fare || key !== 'operator')} maxLength={160} />
    </div>)}</div>
    {(bus || schedule) && <ResourcePicker resource="routes" label="Route" value={routeId} onChange={(value) => {
      setRoute(value);
      if (schedule) setBus('');
    }} initialLabel={record.route?.routeNumber} required={creating} />}
    {bus && <>
      <Field name="capacity" label="Capacity" type="number" min="1" max="500" defaultValue={record.capacity} required={creating} />
      <div className="row g-2">
        <div className="col-md"><ResourcePicker resource="users" label="Driver assignment" read={admin.users} value={driverId}
          filters={{ role: 'driver', isActive: true }} onChange={setDriver} nullable /></div>
        <div className="col-md"><ResourcePicker resource="users" label="Conductor assignment" read={admin.users} value={conductorId}
          filters={{ role: 'conductor', isActive: true }} onChange={setConductor} nullable /></div>
      </div>
      <BooleanField name="conductorGpsEnabled" label="Allow conductor GPS sharing" initial={record.conductorGpsEnabled} />
    </>}
    {(route || fare) && <Select name="serviceType" label="Service type" options={serviceTypes} empty="Select service"
      defaultValue={record.serviceType ?? ''} required={creating} />}
    {(route || schedule) && <Field name="estimatedDurationMinutes" label="Estimated duration (minutes)" type="number" min="1" max="1440"
      defaultValue={record.estimatedDurationMinutes} required={creating} />}
    {route && <>
      <Rows label="Route stop" rows={rows} setRows={setRows} blank={{ stopId: '', distanceFromStartKm: '', fareStageFromStart: '' }} max={300}>
        {(row, change) => <div className="row g-2"><div className="col-md">
          <ResourcePicker resource="stops" label="Stop" value={row.stopId} onChange={(stopId) => change({ stopId })}
            initialLabel={row.stop?.name?.en} required /></div>
          <div className="col-md"><Field label="Distance from start (km)" type="number" step="any" min="0" max="10000" required
            value={row.distanceFromStartKm} onChange={(event) => change({ distanceFromStartKm: event.target.value })} /></div>
          <div className="col-md"><Field label="Fare stage from start" type="number" min="0" max="10000" required value={row.fareStageFromStart}
            onChange={(event) => change({ fareStageFromStart: event.target.value })} /></div>
        </div>}
      </Rows>
      <TextArea label="Route geometry (JSON longitude/latitude pairs)" name="geometry" maxLength={350000} defaultValue={record.polyline?.length ? JSON.stringify(record.polyline) : ''}
        placeholder="[[79.85, 6.93], [79.87, 6.91]]" />
    </>}
    {stop && <>
      <div className="row g-2">{names.map((key, index) => <div key={key} className="col-md">
        <Field name={key} label={['English name', 'Sinhala name', 'Tamil name'][index]} defaultValue={record.name?.[key]} required={creating} maxLength={160} />
      </div>)}</div>
      <div className="row g-2">
        {['lng', 'lat'].map((key, index) => <div key={key} className="col-md"><Field name={key} label={index ? 'Latitude' : 'Longitude'}
          type="number" step="any" min={index ? -90 : -180} max={index ? 90 : 180} defaultValue={record.location?.coordinates?.[index]} required={creating} /></div>)}
      </div>
      <TextArea label="Alternate names, separated by commas" name="aliases" defaultValue={record.aliases?.join(', ')} />
      {!creating && <label><input type="checkbox" name="clearAliases" className="form-check-input me-2" />Clear all alternate names</label>}
    </>}
    {schedule && <>
      <ResourcePicker key={routeId} resource="buses" label="Assigned bus" value={busId} onChange={setBus} filters={compact({ routeId })} nullable />
      <Field name="departureTime" label="Departure time (Colombo)" type="time" defaultValue={record.departureTime} required={creating} />
      <Field name="tripOrder" label="Trip order" type="number" min="0" max="10000" defaultValue={record.tripOrder} required={creating} />
      <fieldset><legend className="fs-6">Operating days</legend><div className="d-flex flex-wrap gap-2">
        {weekdays.map((day) => <label className="text-capitalize" key={day}><input type="checkbox" className="form-check-input me-1"
          checked={days.includes(day)} onChange={(event) => setDays(event.target.checked ? [...days, day] : days.filter((item) => item !== day))} />{day}</label>)}
      </div></fieldset>
    </>}
    {fare && <>
      <Field name="effectiveFrom" label="Effective from (Colombo)" type="datetime-local" required={creating} />
      <Field name="effectiveTo" label="Effective until (Colombo)" type="datetime-local" />
      {!creating && <div className="d-flex flex-wrap gap-2">
        <label><input name="clearEnd" type="checkbox" className="form-check-input me-2" />Clear expiry</label>
        <label><input name="clearOperator" type="checkbox" className="form-check-input me-2" />Apply to all operators</label>
      </div>}
      <Rows label="Fare stage" rows={rows} setRows={setRows} max={300} blank={{ stage: '', fareLkr: '' }}>
        {(row, change) => <div className="row g-2"><div className="col-md"><Field type="number" label="Stage" min="1" max="10000" required
          value={row.stage} onChange={(event) => change({ stage: event.target.value })} /></div>
          <div className="col-md"><Field type="number" label="Fare in LKR" min="0" max="100000" step="any" required
            value={row.fareLkr} onChange={(event) => change({ fareLkr: event.target.value })} /></div></div>}
      </Rows>
      <BooleanField name="isOfficial" label="Official fare table" initial={record.isOfficial} />
    </>}
    {(route || stop || schedule) && <BooleanField name="isActive" label="Active" initial={record.isActive} />}
    <BooleanField name="isExample" label="Example record" initial={record.isExample} />
    <button className="btn btn-primary align-self-start" disabled={mutation.isPending}>{creating ? 'Create record' : 'Save changes'}</button>
  </form>;
}
