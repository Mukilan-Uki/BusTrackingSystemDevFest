import { useState } from 'react';
import { ArrowRight, ArrowUpRight, Clock3, MapPin, Search, ShieldAlert, ShieldCheck } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { demoStops } from '../data/demoTransit.js';
import SourceBadge from '../components/SourceBadge.jsx';

export default function HomePage() {
  const [from, setFrom] = useState(demoStops[0].id);
  const [to, setTo] = useState(demoStops.at(-1).id);
  const navigate = useNavigate();
  const fromIndex = demoStops.findIndex((stop) => stop.id === from);
  const destinationOptions = demoStops.slice(fromIndex + 1);

  function updateOrigin(event) {
    const nextFrom = event.target.value;
    const nextFromIndex = demoStops.findIndex((stop) => stop.id === nextFrom);
    setFrom(nextFrom);
    if (demoStops.findIndex((stop) => stop.id === to) <= nextFromIndex) {
      setTo(demoStops[nextFromIndex + 1].id);
    }
  }

  function searchJourney(event) {
    event.preventDefault();
    navigate(`/journeys?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`);
  }

  return (
    <div className="home-page">
      <section className="home-hero">
        <div className="hero-copy">
          <div className="section-kicker section-kicker--light"><span /> FIELD NOTE 01 <i>·</i> COLOMBO CORRIDOR</div>
          <h1>Know before<br />you <em>wait.</em></h1>
          <p>A timetable tells you what should happen. BusMind shows what the network can actually verify.</p>
          <div className="hero-proof"><ShieldCheck size={15} /><span>Live signal, crowd ping, or timetable estimate.<br /><b>Every source gets its own label.</b></span></div>
        </div>
        <div className="hero-route-art" aria-label="Decorative sample route diagram">
          <div className="art-topline"><span>ROUTE TRACE</span><span>01 / 04</span></div>
          <svg viewBox="0 0 450 285" role="img" aria-label="Illustration of a route line connecting four stops">
            <path className="art-contour" d="M-10 218 C92 165 78 59 176 79 S295 181 463 85" />
            <path className="art-contour art-contour--two" d="M-19 239 C82 188 105 90 182 100 S303 204 470 108" />
            <path className="art-path-shadow" d="M12 199 C104 161 95 93 178 107 S286 191 419 101" />
            <path className="art-path" d="M12 199 C104 161 95 93 178 107 S286 191 419 101" />
            <circle cx="12" cy="199" r="7" className="art-stop art-stop--start" />
            <circle cx="114" cy="121" r="5" className="art-stop" />
            <circle cx="248" cy="145" r="5" className="art-stop" />
            <circle cx="419" cy="101" r="7" className="art-stop art-stop--end" />
            <g className="art-bus" transform="translate(203 114) rotate(13)">
              <rect width="40" height="25" rx="8" />
              <path d="M8 6h11v7H8zm14 0h10v7H22z" />
              <circle cx="10" cy="25" r="3" /><circle cx="31" cy="25" r="3" />
            </g>
            <text x="10" y="230">FORT</text><text x="381" y="132">MAHARAGAMA</text>
          </svg>
          <div className="art-route-number">138</div>
          <div className="art-foot"><span className="art-pulse" /> SAMPLE GEOMETRY <span>NOT A LIVE MAP</span></div>
        </div>
        <div className="hero-index">BM<span>—</span>SL<br />26</div>
      </section>

      <section className="search-panel" aria-labelledby="plan-title">
        <div className="search-panel-label"><span className="panel-index">A</span><span><small>START WITH A PLACE</small><strong id="plan-title">Where are you heading?</strong></span></div>
        <form className="trip-form" onSubmit={searchJourney}>
          <label className="trip-select"><MapPin size={17} /><span><small>FROM</small><select aria-label="Starting stop" value={from} onChange={updateOrigin}>{demoStops.slice(0, -1).map((stop) => <option value={stop.id} key={stop.id}>{stop.name}</option>)}</select></span></label>
          <span className="trip-arrow"><ArrowRight size={17} /></span>
          <label className="trip-select trip-select--to"><MapPin size={17} /><span><small>TO</small><select aria-label="Destination stop" value={to} onChange={(event) => setTo(event.target.value)}>{destinationOptions.map((stop) => <option value={stop.id} key={stop.id}>{stop.name}</option>)}</select></span></label>
          <button className="button-primary" type="submit"><Search size={16} /> Find a route <ArrowRight size={15} /></button>
        </form>
        <p className="search-note"><i /> Stops and routes shown here are prototype examples. Confirm local service before travelling.</p>
      </section>

      <section className="home-lower-grid">
        <div className="source-legend-panel">
          <div className="section-kicker">HOW TO READ THE SIGNAL</div>
          <h2>Three sources.<br /><span>Three different promises.</span></h2>
          <div className="source-legend-list">
            <div><SourceBadge kind="verified" /><p>Recent, validated vehicle GPS.</p></div>
            <div><SourceBadge kind="example" >Crowd pinged</SourceBadge><p>Passenger-supplied signal; may be delayed.</p></div>
            <div><SourceBadge kind="estimate" /><p>Schedule only. The bus has not been verified.</p></div>
          </div>
        </div>
        <Link className="night-rescue-panel" to="/rescue">
          <div className="night-panel-orbit" aria-hidden="true"><span /><span /><span /></div>
          <div className="section-kicker section-kicker--light">AFTER DARK, ASK AGAIN</div>
          <div className="night-panel-main"><div><h2>Will the last bus<br />actually leave?</h2><p>Last-bus checks and safer alternatives, in one place.</p></div><span className="night-panel-arrow"><ArrowUpRight size={20} /></span></div>
          <div className="night-panel-foot"><span><ShieldAlert size={13} /> SAFE-TRANSIT GUARDIAN</span><span>Explore the scenario <ArrowRight size={13} /></span></div>
        </Link>
      </section>

      <section className="home-photo-strip">
        <div className="photo-strip-symbol"><Search size={21} /></div>
        <div><div className="section-kicker">DON’T KNOW THE ROUTE NUMBER?</div><strong>Let a bus photo help you look it up.</strong><p>Choose a still image from your device; the system checks visible bus and route details.</p></div>
        <Link className="text-arrow" to="/bus-image-search">Try photo search <ArrowRight size={15} /></Link>
      </section>

      <div className="home-footnote"><Clock3 size={13} /> Prototype experience <span>·</span> no official timetable or live vehicle feed is connected yet.</div>
    </div>
  );
}
