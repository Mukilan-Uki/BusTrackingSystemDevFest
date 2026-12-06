import { ArrowRight, ArrowUpRight, BusFront, Clock3, Coins, MapPin, ShieldAlert } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import PageHeading from '../components/PageHeading.jsx';
import RouteThread from '../components/RouteThread.jsx';
import SourceBadge from '../components/SourceBadge.jsx';
import { demoArrivals, demoStops } from '../data/demoTransit.js';

export default function JourneyResultsPage() {
  const [searchParams] = useSearchParams();
  const requestedFrom = searchParams.get('from');
  const requestedTo = searchParams.get('to');
  const requestedFromIndex = demoStops.findIndex((stop) => stop.id === requestedFrom);
  const fromIndex = requestedFromIndex >= 0 && requestedFromIndex < demoStops.length - 1 ? requestedFromIndex : 0;
  const requestedToIndex = demoStops.findIndex((stop) => stop.id === requestedTo);
  const toIndex = requestedToIndex > fromIndex ? requestedToIndex : demoStops.length - 1;
  const journeyStops = demoStops.slice(fromIndex, toIndex + 1);
  const fromStop = journeyStops[0];
  const toStop = journeyStops.at(-1);
  const duration = (toIndex - fromIndex) * 14;

  return (
    <div className="results-page">
      <PageHeading
        eyebrow="ROUTE BOARD / SEARCH RESULT"
        title={<>A route is a promise.<br /><span>Check its evidence.</span></>}
        description={`Example journey from ${fromStop.name} to ${toStop.name}. Live schedules and official fares are not connected.`}
        side={<SourceBadge kind="example" />}
      />

      <div className="results-toolbar">
        <Link to="/" className="back-link"><ArrowRight size={14} /> Edit search</Link>
        <span>ONE EXAMPLE CORRIDOR <i>·</i> ROUTE 138</span>
      </div>

      <div className="results-layout">
        <article className="result-route-sheet">
          <div className="route-sheet-top">
            <div className="route-no-large">138</div>
            <div className="route-sheet-title"><span>EXAMPLE ROUTE <i>·</i> HIGH LEVEL ROAD</span><h2>{fromStop.shortName}<b> → </b>{toStop.shortName}</h2><p>{journeyStops.length} sample stops <i>·</i> approximate ride {duration} min</p></div>
            <div className="route-sheet-stamp">PREVIEW<br /><b>01</b></div>
          </div>

          <div className="evidence-ribbon">
            <span className="evidence-marker"><i /></span>
            <div><strong>Departure verification unavailable</strong><small>This prototype has no timetable or vehicle feed to confirm this bus.</small></div>
            <span className="evidence-ribbon-tag">NOT VERIFIED</span>
          </div>

          <div className="route-stops-heading"><span>THE ROUTE, STOP BY STOP</span><span>SELECT A HALT <ArrowDownUpIcon /></span></div>
          <RouteThread stops={journeyStops} />

          <div className="route-sheet-actions">
            <Link className="button-primary" to="/track/nd-2398"><BusFront size={16} /> Open route trace <ArrowRight size={15} /></Link>
            <Link className="button-secondary" to="/bus/nd-2398">View example bus <ArrowUpRight size={15} /></Link>
          </div>
        </article>

        <aside className="result-aside">
          <section className="fare-note-panel">
            <div className="section-kicker">FARE CHECK</div>
            <div className="fare-value"><Coins size={21} /><span>Not set<small>fare table not connected</small></span></div>
            <p>Only fares from a verified, effective fare table can be shown as official.</p>
            <span className="fare-source-label">NTC SOURCE REQUIRED</span>
          </section>

          <section className="sample-arrivals-panel">
            <div className="sample-panel-heading"><div><div className="section-kicker">SAMPLE VEHICLES</div><h3>What a live feed<br />will show here</h3></div><Clock3 size={17} /></div>
            {demoArrivals.map((bus) => (
              <div className="sample-arrival-row" key={bus.id}>
                <span className="sample-bus-symbol"><BusFront size={16} /></span>
                <div><strong>{bus.busNumber}</strong><small>Example ETA <i>·</i> {bus.eta}</small></div>
                <span className="sample-bus-route">{bus.routeNumber}</span>
              </div>
            ))}
            <div className="sample-data-disclaimer"><ShieldAlert size={14} /> Illustrative only. These are not tracked vehicles.</div>
          </section>

          <Link className="halt-shortcut" to={`/halt/${fromStop.id}`}><MapPin size={15} /><span>Open arrival board for {fromStop.shortName}</span><ArrowRight size={14} /></Link>
        </aside>
      </div>

      <div className="results-note"><span>DATA NOTE</span><p><b>Source labels travel with the result.</b> When the backend is connected, each arrival will say whether it comes from validated GPS, a passenger ping, or a timetable estimate.</p></div>
    </div>
  );
}

function ArrowDownUpIcon() {
  return <span className="tiny-flow-arrow">↓</span>;
}
