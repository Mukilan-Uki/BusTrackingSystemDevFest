import { ArrowRight, Clock3, Compass, MapPin, Route, ShieldAlert, ShieldCheck, Signal, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import PageHeading from '../components/PageHeading.jsx';
import SourceBadge from '../components/SourceBadge.jsx';

const rescueSteps = [
  { number: '01', title: 'Check departure evidence', detail: 'Look for a driver departure signal or a fresh GPS ping.' },
  { number: '02', title: 'Mark uncertainty clearly', detail: 'A timetable alone is not proof the final bus has left.' },
  { number: '03', title: 'Find another safe connection', detail: 'Search operating trunk routes and transfer stops.' },
];

export default function RescuePage() {
  return (
    <div className="rescue-page">
      <PageHeading
        eyebrow="SAFE-TRANSIT GUARDIAN / LAST-BUS MODE"
        title={<>The last bus<br /><span>shouldn’t be a guess.</span></>}
        description="A rescue flow for the moment a schedule is not enough: verify, explain uncertainty, then look for another connection."
        side={<span className="scenario-badge"><ShieldAlert size={14} /> SCENARIO PREVIEW</span>}
      />

      <section className="rescue-alert-banner">
        <div className="rescue-banner-icon"><Clock3 size={21} /></div>
        <div className="rescue-banner-copy"><span className="section-kicker section-kicker--light">ILLUSTRATIVE EVENING SCENARIO / NOT A LIVE WARNING</span><h2>Departure evidence is missing.</h2><p>This sample state demonstrates what the app should show when a scheduled final bus has no verified departure signal.</p></div>
        <span className="risk-notice">CHECK<br />NEEDED</span>
      </section>

      <div className="rescue-workflow-grid">
        <section className="rescue-workflow-panel">
          <div className="section-kicker">HOW THE RESCUE FLOW WORKS</div>
          <h3>Clarity first.<br /><span>Options second.</span></h3>
          <div className="rescue-step-list">
            {rescueSteps.map((step) => <div className="rescue-step" key={step.number}><span>{step.number}</span><div><b>{step.title}</b><p>{step.detail}</p></div></div>)}
          </div>
          <Link to="/journeys" className="button-dark">Search another route <ArrowRight size={15} /></Link>
        </section>

        <section className="rescue-source-panel">
          <div className="section-kicker">SIGNALS THAT MATTER</div>
          <div className="rescue-signal-row"><span className="rescue-signal-icon rescue-signal-icon--gps"><Signal size={16} /></span><div><b>Driver or GPS departure</b><small>Can verify a vehicle has started its trip.</small></div><span className="signal-source-tag">BEST EVIDENCE</span></div>
          <div className="rescue-signal-row"><span className="rescue-signal-icon rescue-signal-icon--people"><Users size={16} /></span><div><b>Halt check-ins</b><small>Show how many people may be waiting.</small></div><span className="signal-source-tag">OPT-IN</span></div>
          <div className="rescue-signal-row"><span className="rescue-signal-icon rescue-signal-icon--time"><Clock3 size={16} /></span><div><b>Published timetable</b><small>Useful plan; not proof of departure.</small></div><span className="signal-source-tag">ESTIMATE</span></div>
          <div className="rescue-signal-foot"><ShieldCheck size={14} /> AI can explain a risk; backend checks decide what is verified.</div>
        </section>
      </div>

      <section className="rescue-options-panel">
        <div className="rescue-options-heading"><div><div className="section-kicker">EXAMPLE RESCUE OPTIONS</div><h3>Possible next steps when a bus is unverified.</h3></div><SourceBadge kind="example" /></div>
        <div className="rescue-option-grid">
          <article><span className="rescue-option-no">A</span><div><b>Check another departure</b><p>Review the next route service and its verification source.</p></div><Link to="/journeys" aria-label="Search next departure"><ArrowRight size={15} /></Link></article>
          <article><span className="rescue-option-no">B</span><div><b>Find a trunk-route connection</b><p>Compare transfer stops and journey legs before you move.</p></div><Link to="/journeys" aria-label="Search connections"><ArrowRight size={15} /></Link></article>
          <article><span className="rescue-option-no">C</span><div><b>Check the waiting halt</b><p>See the stop page and choose whether to check in.</p></div><Link to="/halt/fort" aria-label="Open Fort halt"><MapPin size={15} /></Link></article>
        </div>
      </section>

      <div className="rescue-safety-note"><span><Compass size={15} /></span><p><b>No alternative is presented as available until a service source confirms it.</b> This prototype has no schedule feed, weather provider, or rescue-routing backend connected.</p><Route className="rescue-note-route" size={23} /></div>
    </div>
  );
}
