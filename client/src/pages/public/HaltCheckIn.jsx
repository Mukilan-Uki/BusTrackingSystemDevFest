import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { passenger } from '../../api/passenger.js';
import { useAuth } from '../../contexts/Auth.jsx';
import { useTransportMutation } from '../../hooks/useData.js';
import ResourcePicker from '../../components/common/ResourcePicker.jsx';
import { ErrorBox } from '../../components/common/States.jsx';
import { inColombo, isObjectId } from '../../utils/format.js';

export function haltCode(value, origin) {
  if (isObjectId(value)) return value.toLowerCase();
  try {
    const url = new URL(value, origin);
    const match = /^\/halt\/([a-f\d]{24})\/?$/i.exec(url.pathname);
    return url.origin === origin && match ? match[1].toLowerCase() : null;
  } catch { return null; }
}

export function ScanHalt() {
  const navigate = useNavigate();
  const [stop, setStop] = useState('');
  const [active, setActive] = useState(false);
  const [error, setError] = useState(null);
  const video = useRef(null);
  const canScan = Boolean(globalThis.BarcodeDetector && navigator.mediaDevices?.getUserMedia);
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let stream;
    let timer;
    async function start() {
      try {
        const detector = new globalThis.BarcodeDetector({ formats: ['qr_code'] });
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
        if (cancelled) { stream.getTracks().forEach((track) => track.stop()); return; }
        video.current.srcObject = stream;
        await video.current.play();
        async function inspect() {
          if (cancelled) return;
          try {
            const matches = await detector.detect(video.current);
            if (cancelled) return;
            const id = matches.map((item) => haltCode(item.rawValue, window.location.origin)).find(Boolean);
            if (id) { setActive(false); navigate('/halt/' + id); return; }
            if (matches.length) setError(new Error('This QR code does not contain a BusMind halt link.'));
            timer = setTimeout(inspect, 400);
          } catch {
            if (!cancelled) { setError(new Error('QR scanning is unavailable. Choose a stop manually.')); setActive(false); }
          }
        }
        void inspect();
      } catch {
        if (!cancelled) { setError(new Error('The camera could not be opened. Choose a stop manually.')); setActive(false); }
      }
    }
    void start();
    return () => {
      cancelled = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [active, navigate]);
  return <><h1>Find a halt for check-in</h1>
    <section className="card p-3 form-panel vstack gap-3">
      <p>Open a halt’s arrival board from the posted QR code or by selecting the stop here.</p>
      <ErrorBox error={error} />
      {canScan ? <div><button className="btn btn-outline-primary" onClick={() => { setError(null); setActive(!active); }}>
        {active ? 'Stop scanning' : 'Scan halt QR'}
      </button></div> : <p className="small text-secondary">This browser does not offer QR scanning. You can use the device camera app or select a stop below.</p>}
      {active && <video ref={video} className="w-100" muted playsInline aria-label="Halt QR viewfinder" />}
      <form onSubmit={(event) => { event.preventDefault(); if (stop) navigate('/halt/' + stop); }}>
        <ResourcePicker label="Halt" resource="stops" value={stop} onChange={setStop} required />
        <button className="btn btn-primary" disabled={!stop}>Open halt</button>
      </form>
    </section>
  </>;
}

export function CheckIn({ stop }) {
  const { user } = useAuth();
  const [routeId, setRoute] = useState('');
  const [consent, setConsent] = useState(false);
  const checkIn = useTransportMutation((data) => passenger.checkIn(stop._id, data, !user),
    ['rescue-risks'], 'Halt check-in recorded.');
  const rescue = useTransportMutation(passenger.optIn, ['rescue-risks', 'rescue-review'], 'Rescue opt-in recorded.');
  const result = rescue.data || checkIn.data;
  return <section className="card p-3 mb-3">
    <h2 className="h5">Halt check-in</h2>
    {user && user.role !== 'passenger' ? <p>Signed-in check-in is available to passengers.</p> : <>
      <p>{user ? 'Record your presence at this stop.' : 'Check in as a visitor, or sign in to opt in to rescue.'}</p>
      <ResourcePicker resource="routes" label="Route (optional)" value={routeId} onChange={setRoute} nullable />
      <div className="d-flex flex-wrap gap-2 align-items-center">
        <button className="btn btn-primary" disabled={checkIn.isPending || rescue.isPending}
          onClick={() => { rescue.reset(); checkIn.mutate(routeId ? { routeId } : {}); }}>Check in at this halt</button>
        {user ? <label><input type="checkbox" className="form-check-input me-2" checked={consent}
          onChange={(event) => setConsent(event.target.checked)} />Count me for shared rescue options</label> : <Link to="/login">Sign in</Link>}
        {user && <button className="btn btn-outline-primary" disabled={!consent || rescue.isPending || checkIn.isPending}
          onClick={() => rescue.mutate({ stopId: stop._id, rescueOptIn: true, ...(routeId && { routeId }) })}>Opt in to rescue</button>}
      </div>
      <ErrorBox error={checkIn.error || rescue.error} />
      {result && <p className="mt-2 mb-0" role="status">Check-in expires {inColombo(result.expiresAt)} · Waiting count {result.waitingCount}
        {result.rescueOptIn && ' · Rescue opt-in active'}</p>}
    </>}
    <p className="mt-3 mb-0"><Link to={'/rescue?stop=' + stop._id}>Check last-bus warnings for this halt</Link></p>
  </section>;
}
