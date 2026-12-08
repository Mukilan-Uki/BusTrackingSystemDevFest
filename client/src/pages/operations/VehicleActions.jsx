import { useState } from 'react';
import { transport } from '../../api/transport.js';
import { useTelemetry } from '../../hooks/useTelemetry.js';
import { useTransportMutation } from '../../hooks/useData.js';
import { Field, formData, Select } from '../../components/common/Forms.jsx';
import { Confirm, ErrorBox } from '../../components/common/States.jsx';
import { entityId, inColombo } from '../../utils/format.js';
import { crowdLevels, statuses } from '../public/Directories.jsx';

export function LocationSharing({ busId, allowed, copilot = false }) {
  const gps = useTelemetry(busId, allowed, copilot);
  return <section className="card p-3 mb-3"><h2 className="h5">{copilot ? 'Passenger co-pilot GPS' : 'Location sharing'}</h2>
    <p>{copilot ? 'Share foreground GPS only while riding this bus and with your consent.' :
      'Start or stop while parked. Sharing works while this page is visible and stops when you leave it.'}</p>
    {!allowed && <p className="text-secondary">GPS sharing is unavailable for this assignment.</p>}
    <ErrorBox error={gps.error} />
    {gps.message && <p className="small" role="status">{gps.message}{gps.lastSent && ' ' + inColombo(gps.lastSent)}</p>}
    <div>{gps.active ? <button className="btn btn-outline-danger" onClick={gps.stop}>Stop sharing</button>
      : <button className="btn btn-primary" onClick={gps.start} disabled={!allowed}>Start sharing</button>}</div>
  </section>;
}

export function VehicleActions({ bus }) {
  const busId = entityId(bus);
  const status = useTransportMutation((data) => transport.status(busId, data),
    ['buses', 'bus', 'fleet', 'overview', 'incidents'], 'Bus status updated.');
  const occupancy = useTransportMutation((data) => transport.occupancy(busId, data),
    ['buses', 'bus', 'crowding', 'fleet'], 'Occupancy updated.');
  const [choice, setChoice] = useState(bus.currentStatus);
  return <div className="row g-3 mb-3">
    <section className="col-md-6"><div className="card p-3 h-100"><h2 className="h5">Bus status</h2>
      <ErrorBox error={status.error} />
      <div className="vstack gap-2"><Select label="Operational status" options={statuses} value={choice} onChange={(event) => setChoice(event.target.value)} />
        <Confirm label={choice === 'breakdown' ? 'Report breakdown' : 'Update status'} disabled={status.isPending}
          onConfirm={() => status.mutate({ currentStatus: choice })}>Update operational status for {bus.busNumber}?</Confirm>
      </div>
    </div></section>
    <section className="col-md-6"><div className="card p-3 h-100"><h2 className="h5">Occupancy</h2>
      <ErrorBox error={occupancy.error} />
      <form className="vstack gap-2" onSubmit={(event) => {
        event.preventDefault();
        const { crowdLevel, availableSeats } = formData(event);
        occupancy.mutate({ crowdLevel, ...(availableSeats !== '' && { availableSeats: Number(availableSeats) }) });
      }}>
        <Select label="Crowd level" name="crowdLevel" options={crowdLevels} defaultValue={crowdLevels.includes(bus.crowdLevel) ? bus.crowdLevel : ''} empty="Select a level" required />
        <Field label="Available seats (optional)" name="availableSeats" type="number" min="0" max={bus.capacity} defaultValue={bus.availableSeats ?? ''} />
        <button className="btn btn-primary" disabled={occupancy.isPending}>Update occupancy</button>
      </form>
    </div></section>
  </div>;
}

export function DepartureAction({ trip }) {
  const [value, setValue] = useState('departed');
  const update = useTransportMutation((departureStatus) => transport.departure(entityId(trip), { departureStatus }),
    ['schedules', 'arrivals', 'eta', 'rescue-risks', 'rescue-review'], 'Departure status updated.');
  return <div><ErrorBox error={update.error} />
    <div className="d-flex flex-wrap align-items-end gap-2">
      <Select label="Departure status" options={['departed', 'cancelled', 'unknown']} value={value}
        onChange={(event) => setValue(event.target.value)} />
      <Confirm label="Confirm departure status" disabled={update.isPending} onConfirm={() => update.mutate(value)}>
        Record this dated departure as {value}?
      </Confirm>
    </div>
  </div>;
}
