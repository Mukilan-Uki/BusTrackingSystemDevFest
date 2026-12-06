import { useEffect, useState } from 'react';
import { ArrowRight, BusFront, MapPin, Radio, ShieldAlert, Signal, Timer } from 'lucide-react';
import L from 'leaflet';
import { MapContainer, Marker, Popup, TileLayer } from 'react-leaflet';
import { Link, useParams } from 'react-router-dom';
import 'leaflet/dist/leaflet.css';
import PageHeading from '../components/PageHeading.jsx';
import SourceBadge from '../components/SourceBadge.jsx';
import { findDemoBus } from '../data/demoTransit.js';
import { getBusLocation } from '../services/api.js';

const busMapIcon = L.divIcon({
  className: 'live-bus-map-marker',
  html: '<span>BUS</span>',
  iconSize: [34, 34],
  iconAnchor: [17, 17],
});

export default function LiveTrackingPage() {
  const { busId } = useParams();
  const bus = findDemoBus(busId);
  const [locationRecord, setLocationRecord] = useState(null);
  const [loadingLocation, setLoadingLocation] = useState(true);
  const [locationError, setLocationError] = useState('');

  useEffect(() => {
    if (findDemoBus(busId)) {
      setLocationRecord(null);
      setLocationError('');
      setLoadingLocation(false);
      return undefined;
    }

    let active = true;
    setLocationRecord(null);
    setLocationError('');
    setLoadingLocation(true);
    getBusLocation(busId)
      .then((data) => {
        if (!active) return;
        const record = data?.locationData ?? data?.busLocation ?? data;
        const point = record?.location?.coordinates ?? record?.coordinates;
        const latitude = Array.isArray(point) ? Number(point[1]) : Number(record?.latitude ?? record?.lat);
        const longitude = Array.isArray(point) ? Number(point[0]) : Number(record?.longitude ?? record?.lng ?? record?.lon);
        if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
          setLocationError('The location service did not return coordinates for this bus.');
        } else {
          setLocationRecord({
            ...record,
            latitude,
            longitude,
            busNumber: record?.busNumber ?? data?.busNumber ?? busId,
            locationSource: record?.locationSource ?? record?.source ?? 'unknown',
            recordedAt: record?.locationRecordedAt ?? record?.recordedAt ?? record?.timestamp,
            verificationStatus: record?.verificationStatus ?? 'unknown',
            isSimulation: Boolean(record?.isSimulation),
          });
        }
        setLoadingLocation(false);
      })
      .catch((error) => {
        if (!active) return;
        setLocationError(error.message || 'A location record could not be loaded.');
        setLoadingLocation(false);
      });

    return () => { active = false; };
  }, [busId]);

  if (!bus && (loadingLocation || (!locationRecord && !locationError))) {
    return <div className="unavailable-page"><PageHeading eyebrow="LIVE TRACE" title={<>Checking the<br /><span>location source.</span></>} description="Requesting the bus's latest location record." /></div>;
  }

  if (!bus && !locationRecord) {
    return (
      <div className="unavailable-page">
        <PageHeading eyebrow="LIVE TRACE" title={<>No verified trace<br /><span>is available.</span></>} description={locationError.includes('(404)') ? 'The live location endpoint is not available for this bus yet.' : locationError || 'The live tracking API has not returned a location record.'} />
        <Link to="/journeys" className="button-primary">Back to route board <ArrowRight size={15} /></Link>
      </div>
    );
  }

  if (!bus && locationRecord) {
    return <VerifiedLocationView busId={busId} record={locationRecord} />;
  }

  return (
    <div className="tracking-page">
      <PageHeading
        eyebrow="LIVE TRACE / VEHICLE POSITION"
        title={<>Follow the signal.<br /><span>Know what it means.</span></>}
        description="A route trace with its source attached. This screen is a schematic preview, not a live map."
        side={<SourceBadge kind="simulated" />}
      />

      <div className="tracking-id-row"><span className="tracking-id">TRACE ID <b>{busId.toUpperCase()}</b></span><span className="schematic-label"><i /> SCHEMATIC ROUTE · NOT TO SCALE</span></div>

      <div className="tracking-layout">
        <section className="trace-map-panel" aria-label="Schematic route trace">
          <div className="trace-map-head"><div><span className="section-kicker">138 / FORT → MAHARAGAMA</span><h2>Colombo corridor</h2></div><span className="map-compass"><CompassGlyph /> N</span></div>
          <div className="schematic-map">
            <div className="map-grid-lines" />
            <svg className="map-contours" viewBox="0 0 820 410" preserveAspectRatio="none" aria-hidden="true">
              <path d="M-50 299 C102 242 30 124 204 110 S360 232 492 188 S671 58 856 83" />
              <path d="M-45 324 C110 264 57 146 213 133 S369 255 505 210 S682 82 863 108" />
              <path d="M-42 350 C121 290 81 169 222 157 S377 278 520 234 S693 105 869 133" />
              <path d="M-36 376 C137 316 104 195 232 181 S389 302 534 258 S705 131 876 158" />
              <path d="M-45 269 C86 219 27 94 188 80 S345 201 479 157 S659 30 842 54" />
            </svg>
            <svg className="schematic-route" viewBox="0 0 820 410" preserveAspectRatio="none" aria-hidden="true">
              <path className="schematic-route-under" d="M70 309 C169 271 173 188 272 172 S420 256 524 220 S665 104 757 105" />
              <path className="schematic-route-line" d="M70 309 C169 271 173 188 272 172 S420 256 524 220 S665 104 757 105" />
              <circle cx="70" cy="309" r="10" /><circle cx="272" cy="172" r="8" /><circle cx="524" cy="220" r="8" /><circle cx="757" cy="105" r="10" />
            </svg>
            <div className="map-label map-label--fort"><span>01</span><b>FORT</b><small>ORIGIN</small></div>
            <div className="map-label map-label--pettah"><span>02</span><b>PETTAH</b></div>
            <div className="map-label map-label--nugegoda"><span>03</span><b>NUGEGODA</b><small>NEXT ON TRACE</small></div>
            <div className="map-label map-label--maharagama"><span>04</span><b>MAHARAGAMA</b><small>END OF SAMPLE ROUTE</small></div>
            <div className="map-bus-token"><BusFront size={17} /><span>{bus.busNumber}</span></div>
            <div className="map-scale">ROUTE LINE <i /> EXAMPLE GEOMETRY</div>
            <div className="map-top-stamp"><Radio size={12} /> POSITION SOURCE <b>SIMULATOR</b></div>
          </div>
          <div className="trace-map-foot"><span><i /> Sample position · not a live GPS reading</span><span>Route geometry is illustrative</span></div>
        </section>

        <aside className="trace-inspector">
          <div className="inspector-topline"><span className="section-kicker">VEHICLE PASSPORT</span><span className="passport-seal">138</span></div>
          <div className="vehicle-number">{bus.busNumber}</div>
          <p className="vehicle-destination">Route 138 <i>·</i> toward Maharagama</p>
          <SourceBadge kind="simulated" >Prototype GPS position</SourceBadge>

          <div className="inspector-rule" />
          <div className="signal-readout"><span className="readout-icon"><Signal size={16} /></span><div><small>POSITION SOURCE</small><strong>Development simulator</strong></div><span className="signal-strength">PREVIEW</span></div>
          <div className="signal-readout"><span className="readout-icon readout-icon--warm"><Timer size={16} /></span><div><small>FRESHNESS</small><strong>No live timestamp</strong></div></div>

          <div className="next-stop-block"><span>NEXT SAMPLE STOP</span><strong>Nugegoda Junction</strong><small>~ 18 min estimate <i>·</i> example value</small></div>
          <div className="inspector-actions"><Link to={`/bus/${bus.id}`} className="button-primary">Open bus details <ArrowRight size={15} /></Link><Link to="/halt/nugegoda" className="button-secondary">View this halt <MapPin size={14} /></Link></div>
        </aside>
      </div>

      <section className="trace-integrity-note"><span><ShieldAlert size={16} /></span><p><b>Tracking status is not inferred from the illustration.</b> When telemetry is connected, this page will show the actual source, recorded time, freshness, and verification badge returned by the server.</p></section>
      <div className="tracking-bottomline"><span>TRACE VIEW <b>01</b></span><span>NO DEVICE LOCATION REQUESTED <i>·</i> NO IMAGE INPUT</span></div>
    </div>
  );
}

function VerifiedLocationView({ busId, record }) {
  const badgeKind = record.isSimulation ? 'simulated' : record.verificationStatus === 'live_gps_verified' ? 'verified' : record.verificationStatus === 'crowd_pinged' ? 'example' : 'estimate';
  const badgeText = record.isSimulation ? 'Simulated GPS' : ({
    live_gps_verified: 'Live GPS verified',
    crowd_pinged: 'Crowd-pinged position',
    timetable_estimate: 'Timetable estimate',
    unknown: 'Source unknown',
  }[record.verificationStatus] ?? String(record.verificationStatus).replaceAll('_', ' '));
  const timestamp = record.recordedAt ? new Date(record.recordedAt).toLocaleString() : 'No source timestamp returned';
  const sourceLabel = String(record.locationSource).replaceAll('_', ' ');

  return (
    <div className="tracking-page actual-tracking-page">
      <PageHeading
        eyebrow="LIVE TRACE / BACKEND LOCATION"
        title={<>Follow the signal.<br /><span>Know what it means.</span></>}
        description="This position comes from the location API. Its source and timestamp are shown beside the map."
        side={<SourceBadge kind={badgeKind}>{badgeText}</SourceBadge>}
      />
      <section className="actual-map-panel">
        <div className="actual-map-heading"><div><div className="section-kicker">BUS {record.busNumber}</div><h2>Latest reported position</h2></div><span className="actual-trace-id">TRACE / {busId.toUpperCase()}</span></div>
        <MapContainer center={[record.latitude, record.longitude]} zoom={15} scrollWheelZoom={false} className="actual-leaflet-map">
          <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
          <Marker position={[record.latitude, record.longitude]} icon={busMapIcon}><Popup>{record.busNumber} · {badgeText}</Popup></Marker>
        </MapContainer>
        <div className="actual-map-meta"><div><small>LOCATION SOURCE</small><strong>{sourceLabel}</strong></div><div><small>RECORDED AT</small><strong>{timestamp}</strong></div><div><small>FRESHNESS</small><strong>{record.freshnessLabel || 'See server source timestamp'}</strong></div></div>
      </section>
      <div className="trace-integrity-note"><span><ShieldAlert size={16} /></span><p><b>A photo never supplies this marker.</b> The map uses coordinates returned by the bus location endpoint; image identification is handled on its separate upload page.</p></div>
      <div className="tracking-bottomline"><span>LIVE LOCATION RESPONSE</span><span>SOURCE <i>·</i> {sourceLabel.toUpperCase()}</span></div>
    </div>
  );
}

function CompassGlyph() {
  return <span className="compass-glyph" aria-hidden="true"><i /></span>;
}
