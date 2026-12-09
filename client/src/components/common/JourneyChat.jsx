import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ai } from '../../api/ai.js';
import { useLanguage, localized } from '../../contexts/Language.jsx';
import { ErrorBox } from './States.jsx';
import { Evidence } from './TransportEvidence.jsx';
import { entityId, human, inColombo, money } from '../../utils/format.js';

const intro = 'Hi! Tell me where you want to go. You can type naturally, such as “I need to go to Homagama main bus stop.” I can use your current location after you choose to share it, or you can tell me your starting stop.';

function requestLocation() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('This browser does not provide location access.'));
    navigator.geolocation.getCurrentPosition(({ coords }) => resolve(coords), (error) => {
      reject(new Error(error.code === 1 ? 'Location permission was not granted.' : 'Your location could not be retrieved.'));
    }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 });
  });
}

function ChatBubble({ message }) {
  return <div className={'journey-chat-bubble journey-chat-bubble-' + message.role}>{message.text}</div>;
}

function StopChoices({ groups, language, onChoose }) {
  return <div className="vstack gap-2 mt-2">
    {groups.map((group, index) => <section className="journey-chat-stop-group" key={index}>
      <p className="small fw-semibold mb-1">Choose {group.purpose === 'destination' ? 'your destination' : 'your starting stop'}</p>
      <div className="journey-chat-choices" role="group" aria-label="Matching bus stops">
        {group.stops.map((stop) => <button className="btn btn-outline-primary text-start" type="button"
          key={stop.stopId} onClick={() => onChoose(stop, group.purpose)}>
          <strong>{localized(stop.name, language)}</strong>
          <span className="d-block small text-secondary">{stop.district}, {stop.province}
            {Number.isFinite(stop.distanceKm) && ' · ' + stop.distanceKm.toFixed(1) + ' km away'}
            {stop.isExample && ' · example stop'}</span>
        </button>)}
      </div>
    </section>)}
  </div>;
}

function JourneyCards({ journeys, language }) {
  return <div className="vstack gap-3 mt-2">
    {journeys.map((journey, index) => <article className="card p-3" key={index}>
      <h3 className="h5 mb-1">{journey.legs.length === 1 ? 'Direct bus journey' : `${journey.legs.length - 1} transfer(s)`}</h3>
      <p className="small text-secondary">About {journey.estimateMinutes} minutes · {money(journey.fareLkr)}{journey.fareLkr != null && ' estimated'}</p>
      {journey.isExample && <span className="badge text-bg-light border align-self-start mb-2">Example itinerary</span>}
      <ol className="mb-0 ps-3">
        {journey.legs.map((leg, legIndex) => <li className="mb-3" key={String(leg.routeId) + legIndex}>
          <div className="fw-semibold"><Link to={'/routes/' + leg.routeId}>Route {leg.routeNumber}</Link></div>
          <div>Board at {leg.boardStop ? localized(leg.boardStop.name, language) : 'the listed starting stop'}</div>
          <div>Get off at {leg.alightStop ? localized(leg.alightStop.name, language) : 'the listed destination stop'}</div>
          <div className="small text-secondary">About {leg.estimateMinutes} minutes on this leg · {leg.operator}</div>
          {leg.fare && <div className="small">Fare: {money(leg.fare.fareLkr)}{leg.fare.isExample && ' (example fare)'}</div>}
          <Evidence data={leg} />
          {leg.nextBuses?.length > 0 ? <div className="mt-2">
            <div className="small fw-semibold">Next listed buses at this stop</div>
            <ul className="small mb-0 ps-3">{leg.nextBuses.map((arrival) => <li key={arrival.busId ?? arrival.tripId ?? arrival.estimatedArrivalAt}>
              {arrival.busId ? <Link to={'/bus/' + arrival.busId}>{arrival.busNumber || 'Bus number not listed'}</Link>
                : arrival.busNumber || 'Bus number not listed'}
              {' · '}{inColombo(arrival.estimatedArrivalAt)}
              {arrival.etaMinutes != null && ` · ${arrival.etaMinutes} min`}
              {arrival.verificationStatus === 'timetable_estimate' ? ' · schedule estimate' : ' · arrival estimate'}
              {arrival.currentStatus && ' · registry status: ' + human(arrival.currentStatus)}
              {' '}<Evidence data={arrival} />
            </li>)}</ul>
          </div> : <div className="small mt-2">
            {leg.registeredBuses?.length
              ? <>Registered buses on this route: {leg.registeredBuses.slice(0, 5).map((bus, busIndex) => <span key={bus.busId}>
                {busIndex > 0 && ', '}<Link to={'/bus/' + bus.busId}>{bus.busNumber}</Link> ({human(bus.currentStatus)})
              </span>)}. No upcoming arrival is listed at this stop.</>
              : 'No bus number or upcoming departure is listed for this route.'}
          </div>}
        </li>)}
      </ol>
      <p className="small text-secondary mb-0">Times and fares are estimates from the registry. Example records and timetable estimates do not confirm live service.</p>
    </article>)}
  </div>;
}

export default function JourneyChat() {
  const { language } = useLanguage();
  const [messages, setMessages] = useState([{ role: 'assistant', text: intro }]);
  const [stopChoices, setStopChoices] = useState([]);
  const [journeys, setJourneys] = useState([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState(null);
  const log = useRef(null);

  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages, stopChoices, journeys, busy, locating]);

  async function sendMessage(text, location) {
    if (busy || !text.trim()) return;
    const nextMessages = [...messages, { role: 'user', text: text.trim() }].slice(-16);
    setMessages(nextMessages);
    setInput('');
    setStopChoices([]);
    setError(null);
    setBusy(true);
    try {
      const response = await ai.journeyChat({ messages: nextMessages, language, ...(location && { location }) });
      setMessages((current) => [...current, { role: 'assistant', text: response.answer }].slice(-16));
      setStopChoices(response.stopChoices ?? []);
      if (response.journeyPlan) setJourneys(response.journeyPlan.journeys ?? []);
    } catch (nextError) {
      setError(nextError);
    } finally {
      setBusy(false);
    }
  }

  function submit(event) {
    event.preventDefault();
    void sendMessage(input);
  }

  async function shareLocation() {
    setLocating(true);
    setError(null);
    try {
      const coords = await requestLocation();
      await sendMessage('Please use my current location to find nearby bus stops.', {
        latitude: coords.latitude, longitude: coords.longitude
      });
    } catch (nextError) {
      setError(nextError);
      setMessages((current) => [...current, { role: 'assistant', text: `${nextError.message} You can type your starting stop instead.` }].slice(-16));
    } finally {
      setLocating(false);
    }
  }

  function chooseStop(stop, purpose) {
    void sendMessage(`I choose ${localized(stop.name, language)} as my ${purpose} stop. The registry stop ID is ${stop.stopId}.`);
  }

  return <section className="card p-3 p-md-4 journey-chat" aria-label="Bus journey chat">
    <p className="small text-secondary">Gemini plans with the bus registry. Your device location is sent only after you click Share my current location.</p>
    <div className="journey-chat-log" ref={log} aria-live="polite" aria-relevant="additions">
      {messages.map((message, index) => <ChatBubble key={index} message={message} />)}
      {(busy || locating) && <div className="journey-chat-bubble journey-chat-bubble-assistant" role="status">
        {locating ? 'Waiting for location permission…' : 'Checking the registry…'}
      </div>}
      {journeys.length > 0 && <JourneyCards journeys={journeys} language={language} />}
    </div>
    <ErrorBox error={error} />
    {stopChoices.length > 0 && <StopChoices groups={stopChoices} language={language} onChoose={chooseStop} />}
    <form className="d-flex flex-wrap gap-2 mt-3" onSubmit={submit}>
      <input className="form-control flex-grow-1" value={input} onChange={(event) => setInput(event.target.value)}
        placeholder="Ask about your trip or enter a stop" aria-label="Message the trip assistant" maxLength={500} disabled={busy || locating} />
      <button className="btn btn-primary" disabled={busy || locating || !input.trim()}>Send</button>
      <button type="button" className="btn btn-outline-primary" onClick={shareLocation} disabled={busy || locating}>
        {locating ? 'Finding nearby stops…' : 'Share my current location'}
      </button>
    </form>
  </section>;
}
