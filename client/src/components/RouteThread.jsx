import { ArrowDown, MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function RouteThread({ stops, selectedStopId, showTimes = false }) {
  return (
    <ol className="route-thread">
      {stops.map((stop, index) => {
        const start = index === 0;
        const end = index === stops.length - 1;
        const selected = stop.id === selectedStopId;
        return (
          <li className={`thread-stop ${start ? 'thread-stop--start' : ''} ${end ? 'thread-stop--end' : ''} ${selected ? 'thread-stop--selected' : ''}`} key={stop.id}>
            <span className="thread-marker">{start || end ? <MapPin size={13} /> : <i />}</span>
            <Link className="thread-stop-main" to={`/halt/${stop.id}`}>
              <strong>{stop.name}</strong>
              <small>{start ? 'Boarding point' : end ? 'Destination' : `Stop ${index + 1} · ${stop.area}`}</small>
            </Link>
            {showTimes && <span className="thread-time">{start ? '6 min' : end ? '42 min' : `${index * 12} min`}</span>}
            {!end && !showTimes && <ArrowDown className="thread-down" size={12} />}
          </li>
        );
      })}
    </ol>
  );
}
