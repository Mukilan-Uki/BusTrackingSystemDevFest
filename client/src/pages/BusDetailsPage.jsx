import { useEffect, useState } from 'react';
import { ArrowRight, ArrowUpRight, BusFront, CircleAlert, Gauge, MapPin, ShieldCheck, Users } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import PageHeading from '../components/PageHeading.jsx';
import { findDemoBus } from '../data/demoTransit.js';
import { getBus } from '../services/api.js';

export default function BusDetailsPage() {
  const { busId } = useParams();
  const [bus, setBus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    const sampleBus = findDemoBus(busId);
    if (sampleBus) {
      setBus(sampleBus);
      setLoading(false);
      setLoadError('');
      return undefined;
    }

    let active = true;
    setBus(null);
    setLoading(true);
    setLoadError('');
    getBus(busId)
      .then((data) => {
        if (!active) return;
        const record = data?.bus ?? data;
        const route = record?.route && typeof record.route === 'object'
          ? record.route
          : record?.routeId && typeof record.routeId === 'object' ? record.routeId : {};
        const routeNumber = record?.routeNumber ?? route.routeNumber ?? '';
        setBus({
          id: record?._id ?? record?.id ?? busId,
          busNumber: record?.busNumber ?? 'Bus number not listed',
          routeNumber,
          routeLabel: route.name ?? record?.routeName ?? (routeNumber ? `Route ${routeNumber}` : 'Route not listed'),
          operator: record?.operator ?? route.operator ?? 'Not provided',
          registrationNumber: record?.registrationNumber ?? 'Not provided',
          currentStatus: record?.currentStatus ?? 'unknown',
          crowdLevel: record?.crowdLevel ?? 'unknown',
          capacity: record?.capacity ?? 'Not listed',
          sample: false,
        });
        setLoading(false);
      })
      .catch((error) => {
        if (!active) return;
        setLoadError(error.message || 'Bus details could not be loaded.');
        setLoading(false);
      });

    return () => { active = false; };
  }, [busId]);

  if (loading) {
    return <div className="unavailable-page"><PageHeading eyebrow="BUS PASSPORT" title={<>Loading the<br /><span>vehicle record.</span></>} description="Checking the bus registry." /></div>;
  }

  if (!bus) {
    return (
      <div className="unavailable-page">
        <PageHeading eyebrow="BUS PASSPORT" title={<>No vehicle record<br /><span>could be loaded.</span></>} description={loadError.includes('(404)') ? 'This candidate is not in the connected bus registry.' : 'The bus registry could not return details. A photo match alone will not fill in missing vehicle data.'} />
        <Link to="/bus-image-search" className="button-primary">Search from a photo <ArrowRight size={15} /></Link>
      </div>
    );
  }

  return (
    <div className="bus-details-page">
      <PageHeading
        eyebrow="BUS PASSPORT / PUBLIC RECORD"
        title={<>A vehicle record,<br /><span>with its gaps visible.</span></>}
        description="Vehicle identity and live position are separate kinds of evidence."
        side={<span className="upload-only-stamp">{bus.sample ? 'EXAMPLE RECORD' : 'BUS REGISTRY'}</span>}
      />

      <section className="bus-passport-hero">
        <div className="passport-pattern" aria-hidden="true"><span /><span /><span /></div>
        <div className="passport-route-tag">ROUTE {bus.routeNumber}<span>·</span> EXAMPLE RECORD</div>
        <div className="passport-main-row">
          <div className="passport-bus-icon"><BusFront size={30} strokeWidth={1.5} /></div>
          <div><h2>{bus.busNumber}</h2><p>{bus.routeLabel}</p></div>
        <div className="passport-serial">{bus.sample ? 'BM / SAMPLE' : 'REGISTRY RECORD'}<br /><b>{bus.routeNumber || '—'}</b></div>
        </div>
        <div className="passport-specs">
          <div><small>OPERATOR</small><strong>{bus.operator}</strong></div>
          <div><small>REGISTRATION</small><strong>{bus.registrationNumber}</strong></div>
          <div><small>CAPACITY</small><strong>{bus.sample ? 'Not verified' : bus.capacity}</strong></div>
          <div><small>STATUS</small><strong className="spec-status"><i /> {bus.sample ? 'Sample active' : bus.currentStatus}</strong></div>
        </div>
      </section>

      <div className="bus-detail-grid">
        <section className="detail-section occupancy-section">
          <div className="detail-section-heading"><span className="detail-icon detail-icon--crowd"><Users size={17} /></span><div><div className="section-kicker">PASSENGER SIGNAL</div><h3>How full might it be?</h3></div><span className="detail-flag">EXAMPLE</span></div>
          <div className="occupancy-meter"><span className="occupancy-label">{bus.sample ? 'Moderate' : bus.crowdLevel}</span><span className="meter-segments"><i /><i /><i /><i /><i /></span><span className="occupancy-unknown">{bus.sample ? 'Sample only' : 'See report time'}</span></div>
          <p className="detail-copy">{bus.sample ? 'This is an example crowd level, not a current passenger count. Reports will show their source and expiry when the service is connected.' : 'Crowd status comes from the bus registry snapshot. Open crowd details to check its source and report time.'}</p>
        </section>

        <section className="detail-section safety-section">
          <div className="detail-section-heading"><span className="detail-icon detail-icon--safety"><Gauge size={17} /></span><div><div className="section-kicker">DRIVING STEADINESS</div><h3>Score not available</h3></div></div>
          <div className="score-empty"><span><CircleAlert size={18} /></span><p>No verified driving-safety measurements are connected to this sample vehicle.</p></div>
          <span className="safety-footnote">No score has been estimated from an image.</span>
        </section>

        <section className="detail-section verification-section">
          <div className="detail-section-heading"><span className="detail-icon detail-icon--verify"><ShieldCheck size={17} /></span><div><div className="section-kicker">POSITION VERIFICATION</div><h3>Separate from photo identity</h3></div></div>
          <div className="verification-steps">
            <div><span className="verify-step-number">01</span><strong>Photo match</strong><small>Can suggest which bus this is.</small></div>
            <span className="verify-connector" />
            <div><span className="verify-step-number">02</span><strong>GPS source</strong><small>Must confirm where it is now.</small></div>
          </div>
          <Link className="text-arrow" to="/bus-image-search">Try the bus photo finder <ArrowRight size={14} /></Link>
        </section>

        <section className="detail-section route-summary-section">
          <div className="detail-section-heading"><span className="detail-icon detail-icon--route"><MapPin size={17} /></span><div><div className="section-kicker">ASSIGNED ROUTE</div><h3>{bus.routeLabel}</h3></div></div>
          <p className="detail-copy">{bus.sample ? 'Sample route order only. Official stops and scheduled trips have not been connected.' : 'The assigned route comes from the bus registry. Check the route page for its stop list and current service evidence.'}</p>
          <div className="route-summary-bottom"><span>{bus.sample ? '4 example stops · High Level Road' : `Route ${bus.routeNumber || 'not listed'} · ${bus.currentStatus}`}</span><span className="route-summary-actions"><Link to="/journeys">Route board <ArrowUpRight size={14} /></Link><Link to={`/track/${bus.id}`}>Location <ArrowRight size={14} /></Link></span></div>
        </section>
      </div>

      <div className="bus-detail-disclaimer"><span><CircleAlert size={14} /></span> {bus.sample ? 'This page contains sample vehicle data. It does not represent a specific vehicle’s current operation.' : 'Position and occupancy claims require a source timestamp; this registry record alone does not establish where the bus is now.'}</div>
    </div>
  );
}
