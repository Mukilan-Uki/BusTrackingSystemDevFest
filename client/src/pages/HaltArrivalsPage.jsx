import { useEffect, useState } from 'react';
import { ArrowRight, BusFront, Check, CircleAlert, MapPin, QrCode, ShieldAlert, Users } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import PageHeading from '../components/PageHeading.jsx';
import SourceBadge from '../components/SourceBadge.jsx';
import { demoArrivals, findDemoStop } from '../data/demoTransit.js';
import { getStop, getStopArrivals, submitHaltCheckIn } from '../services/api.js';

function normalizeArrival(item, index) {
  const bus = item.bus ?? item;
  const route = item.route ?? bus.route ?? {};
  const etaMinutes = item.etaMinutes ?? item.estimatedMinutes;
  return {
    id: bus.id ?? bus._id ?? `arrival-${index}`,
    busId: bus.id ?? bus._id ?? null,
    busNumber: bus.busNumber ?? 'Bus number unavailable',
    routeNumber: bus.routeNumber ?? route.routeNumber ?? '—',
    destination: route.name ?? item.destination ?? 'Destination not listed',
    eta: item.eta ?? (Number.isFinite(Number(etaMinutes)) ? `${etaMinutes} min` : 'ETA unavailable'),
    crowd: item.crowdLevel ?? bus.crowdLevel ?? 'Crowd level unknown',
    verificationStatus: item.verificationStatus ?? 'unknown',
  };
}

export default function HaltArrivalsPage() {
  const { stopId } = useParams();
  const [stop, setStop] = useState(() => findDemoStop(stopId));
  const [arrivals, setArrivals] = useState(() => findDemoStop(stopId) ? demoArrivals : []);
  const [sample, setSample] = useState(Boolean(findDemoStop(stopId)));
  const [dataState, setDataState] = useState(() => findDemoStop(stopId) ? 'ready' : 'loading');
  const [pageError, setPageError] = useState('');
  const [rescueOptIn, setRescueOptIn] = useState(false);
  const [checkInState, setCheckInState] = useState('idle');
  const [checkInMessage, setCheckInMessage] = useState('');

  useEffect(() => {
    const sampleStop = findDemoStop(stopId);
    if (sampleStop) {
      setStop(sampleStop);
      setArrivals(demoArrivals);
      setSample(true);
      setDataState('ready');
      setPageError('');
      return undefined;
    }

    let active = true;
    setStop(null);
    setArrivals([]);
    setSample(false);
    setDataState('loading');
    setPageError('');
    Promise.all([getStop(stopId), getStopArrivals(stopId)])
      .then(([stopData, arrivalData]) => {
        if (!active) return;
        const record = stopData?.stop ?? stopData;
        const displayName = typeof record?.name === 'string' ? record.name : record?.name?.en ?? record?.name?.si ?? record?.name?.ta;
        if (!displayName) throw new Error('The stop record did not include a display name.');
        const arrivalItems = Array.isArray(arrivalData) ? arrivalData : arrivalData?.arrivals ?? [];
        setStop({
          id: record._id ?? record.id ?? stopId,
          name: displayName,
          shortName: record.shortName ?? displayName,
          area: record.district ?? record.province ?? 'Area not listed',
        });
        setArrivals(arrivalItems.map(normalizeArrival));
        setDataState('ready');
      })
      .catch((error) => {
        if (!active) return;
        setPageError(error.message || 'Stop information could not be loaded.');
        setDataState('error');
      });

    return () => { active = false; };
  }, [stopId]);

  async function checkIn() {
    if (!stop || checkInState === 'sending') return;
    setCheckInState('sending');
    setCheckInMessage('');
    try {
      const result = await submitHaltCheckIn(stop.id, rescueOptIn);
      setCheckInState('success');
      setCheckInMessage(result?.message || 'Your check-in was recorded.');
    } catch {
      setCheckInState('error');
      setCheckInMessage('The halt check-in service is not connected yet. Your check-in was not recorded.');
    }
  }

  if (dataState === 'loading' || !stop) {
    return <div className="unavailable-page"><PageHeading eyebrow="BUS HALT / ARRIVAL BOARD" title={<>Opening the<br /><span>stop record.</span></>} description="Loading halt details and arrival information." /></div>;
  }

  if (dataState === 'error') {
    return <div className="unavailable-page"><PageHeading eyebrow="BUS HALT / ARRIVAL BOARD" title={<>This stop isn’t<br /><span>available yet.</span></>} description={pageError} /><Link to="/" className="button-primary">Back to journey search <ArrowRight size={15} /></Link></div>;
  }

  return (
    <div className="halt-page">
      <PageHeading
        eyebrow="BUS HALT / ARRIVAL BOARD"
        title={<>A stop is a signal<br /><span>from people, too.</span></>}
        description="This page can open from a QR code at a halt. Arrival rows show their source so schedules are not mistaken for confirmed departures."
        side={<span className="upload-only-stamp">{sample ? 'EXAMPLE STOP' : 'STOP RECORD'}</span>}
      />

      <section className="halt-identity-card">
        <div className="halt-pin-art"><MapPin size={27} /><span>HALT<br />NODE</span></div>
        <div className="halt-identity-copy"><span className="section-kicker">STOP ID / {stop.id.toString().slice(-8).toUpperCase()}</span><h2>{stop.name}</h2><p>{stop.area} <i>·</i> QR-linked arrival board</p></div>
        <div className="halt-qr-preview"><QrCode size={27} /><span>QR ENTRY<br /><b>LINKED PAGE</b></span></div>
      </section>

      <div className="halt-page-grid">
        <section className="halt-arrival-sheet">
          <div className="arrival-sheet-head"><div><div className="section-kicker">{sample ? 'EXAMPLE ARRIVALS' : 'ARRIVALS FROM SERVICE'}</div><h3>Routes expected through this halt</h3></div><span className="arrival-sheet-route">{arrivals[0]?.routeNumber ?? '—'}</span></div>
          {arrivals.length > 0 ? (
            <div className="halt-arrival-list">
              {arrivals.map((arrival, index) => (
                <div className="halt-arrival-row" key={arrival.id}>
                  <span className="arrival-sequence">0{index + 1}</span>
                  <span className="halt-bus-icon"><BusFront size={18} /></span>
                  <span className="halt-arrival-description"><b>Route {arrival.routeNumber} <i>·</i> {arrival.destination}</b><small>{arrival.busNumber} <i>·</i> {sample ? arrival.crowd : arrival.verificationStatus.replaceAll('_', ' ')}</small></span>
                  <span className="halt-arrival-eta">{arrival.eta}<small>{sample ? 'example' : 'server ETA'}</small></span>
                  {arrival.busId ? <Link to={`/track/${arrival.busId}`} aria-label={`Open trace for ${arrival.busNumber}`}><ArrowRight size={16} /></Link> : <span aria-hidden="true" />}
                </div>
              ))}
            </div>
          ) : (
            <div className="halt-empty-state"><span><BusFront size={17} /></span><p>No arrival records are available for this stop.</p></div>
          )}
          <div className="halt-arrival-source"><CircleAlert size={14} /> {sample ? 'Fixture values only. These are not departures confirmed for this stop.' : 'Check each arrival’s verification label and source timestamp before relying on it.'}</div>
        </section>

        <section className="halt-checkin-card">
          <div className="checkin-mark"><Users size={19} /></div>
          <div className="section-kicker">COMMUNITY CHECK-IN</div>
          <h3>Let the network know<br />you’re waiting.</h3>
          <p>A check-in can help estimate demand and support a last-bus rescue. It shares a stop-level count, not your identity.</p>
          <label className="rescue-opt-in"><input type="checkbox" checked={rescueOptIn} onChange={(event) => setRescueOptIn(event.target.checked)} /><span><b>Include me in rescue counts</b><small>Optional · you can change this before checking in</small></span></label>
          <button className="button-dark" type="button" onClick={checkIn} disabled={checkInState === 'sending' || checkInState === 'success'}>
            {checkInState === 'sending' ? 'Sending…' : checkInState === 'success' ? 'Check-in recorded' : 'Check in at this halt'}
            {checkInState === 'success' ? <Check size={15} /> : <ArrowRight size={15} />}
          </button>
          {checkInMessage && <div className={`checkin-feedback checkin-feedback--${checkInState}`} role="status">{checkInState === 'error' ? <CircleAlert size={14} /> : <Check size={14} />}{checkInMessage}</div>}
          <div className="checkin-privacy"><ShieldAlert size={13} /> No location permission is requested for a stop check-in.</div>
        </section>
      </div>

      <Link className="halt-rescue-link" to="/rescue"><span><ShieldAlert size={16} /> Waiting for the final bus?</span><b>Open Last-Bus Rescue <ArrowRight size={14} /></b></Link>
    </div>
  );
}
