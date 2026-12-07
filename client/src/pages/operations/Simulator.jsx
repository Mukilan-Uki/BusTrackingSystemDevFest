import { useState } from 'react';
import { Link } from 'react-router-dom';
import { operations, simulator } from '../../api/operations.js';
import { useAuth } from '../../contexts/Auth.jsx';
import { useData, useTransportMutation } from '../../hooks/useData.js';
import { Select } from '../../components/common/Forms.jsx';
import { Confirm, Empty, ErrorBox, Pagination, QueryState } from '../../components/common/States.jsx';
import { human } from '../../utils/format.js';

const faults = ['breakdown', 'stoppage', 'deviation', 'gps_loss', 'short_turn', 'clear'];

export default function Simulator() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const query = useData(['simulator'], simulator.status, { enabled: open, refetchInterval: 5000 });
  return <details className="card p-3 mt-3" onToggle={(event) => setOpen(event.currentTarget.open)}><summary>Development simulator</summary>
    {open && <QueryState query={query}>{(data) => <div className="mt-2">
      <p>Simulator {data.enabled ? data.state : 'disabled'}{data.enabled && ' · ' + data.intervalMs + ' ms update interval'}</p>
      {data.vehicles.length > 0 && <ul>{data.vehicles.map((bus) => <li key={bus.busId}>
        <Link to={'/track/' + bus.busId}>Track simulated bus</Link> · {human(bus.fault ?? 'No fault')}
      </li>)}</ul>}
      {data.enabled && user.role === 'admin' && <Controls data={data} />}
    </div>}</QueryState>}
  </details>;
}

function Controls({ data }) {
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState([]);
  const [vehicle, setVehicle] = useState('');
  const [fault, setFault] = useState('breakdown');
  const buses = useData(['fleet', 'simulator', page], (signal) => operations.fleet({ page, limit: 20 }, signal),
    { enabled: data.state === 'idle' });
  const mutation = useTransportMutation(({ name, input }) => simulator.action(name, input),
    ['simulator', 'buses', 'bus', 'location', 'fleet', 'eta', 'incidents', 'operational-alerts', 'overview'], 'Simulator updated.');
  const action = (name, input) => mutation.mutate({ name, input });
  const activeVehicle = data.vehicles.some((bus) => bus.busId === vehicle) ? vehicle : data.vehicles[0]?.busId;
  return <>
    <ErrorBox error={mutation.error} />
    {data.state === 'idle' ? <QueryState query={buses}>{(result) => {
      const options = result.items.filter((bus) => bus.isExample);
      return <><fieldset><legend className="fs-6">Example buses ({selected.length} selected)</legend>
        {options.length ? options.map((bus) => <label key={bus._id} className="d-block">
          <input type="checkbox" className="form-check-input me-2" checked={selected.includes(bus._id)}
            disabled={selected.length >= 10 && !selected.includes(bus._id)} onChange={(event) => setSelected(event.target.checked
              ? [...selected, bus._id] : selected.filter((id) => id !== bus._id))} />{bus.busNumber}
        </label>) : <Empty>No example buses on this page.</Empty>}
      </fieldset><Pagination data={result} onPage={setPage} />
      <button className="btn btn-primary mt-2" disabled={!selected.length || mutation.isPending}
        onClick={() => action('start', { busIds: selected })}>Start simulation</button></>;
    }}</QueryState> : <>
      <div className="d-flex gap-2 flex-wrap mb-3">
        {data.state === 'running' && <button className="btn btn-outline-primary" disabled={mutation.isPending} onClick={() => action('pause')}>Pause</button>}
        {data.state === 'paused' && <button className="btn btn-outline-primary" disabled={mutation.isPending} onClick={() => action('resume')}>Resume</button>}
        <Confirm label="Reset simulator" disabled={mutation.isPending} onConfirm={() => action('reset')}>Clear current simulator locations and faults?</Confirm>
      </div>
      <form className="d-flex flex-wrap gap-2 align-items-end" onSubmit={(event) => {
        event.preventDefault(); action('events', { type: fault, busId: activeVehicle });
      }}>
        <Select label="Simulated bus" value={activeVehicle ?? ''} onChange={(event) => setVehicle(event.target.value)}>
          {data.vehicles.map((bus, index) => <option key={bus.busId} value={bus.busId}>Vehicle {index + 1}</option>)}
        </Select>
        <Select label="Scenario" options={faults} value={fault} onChange={(event) => setFault(event.target.value)} />
        <button className="btn btn-primary" disabled={!activeVehicle || mutation.isPending}>Apply scenario</button>
      </form>
    </>}
  </>;
}
