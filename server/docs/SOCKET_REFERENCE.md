# BusMind SL Socket.IO reference

Connect a Socket.IO client to the backend origin from `VITE_SOCKET_URL`, for example `http://localhost:5000`. The Engine.IO transport path is `/socket.io/` and the namespace is the default `/`. Send the same access token issued by REST as `auth.token`, without the `Bearer ` prefix.

```js
import { io } from 'socket.io-client';

const socket = io(import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000', {
  auth: { token: accessToken },
  autoConnect: false
});

socket.on('connect_error', (error) => {
  if (error.message === 'Authentication required') {
    // Clear the expired or invalid session and prompt for login.
  } else {
    // Display a transport error. Check backend reachability and the permitted origin.
  }
});
socket.connect();
```

An expired, missing, malformed, or revoked token can cause the connection error `Authentication required`. The server checks authenticated sockets about every 15 seconds, leaving rooms when assignments change and disconnecting invalid accounts or tokens. A server-initiated disconnect can appear as `io server disconnect`; it requires an explicit connection attempt with valid auth. Verify the current session with REST before reconnecting manually. Transport errors and retry behavior are distinct from connection-auth rejection. The frontend origin must be on `CLIENT_URL`.

## Rooms and acknowledgements

Use `bus:<24-character ObjectId>` or `route:<24-character ObjectId>`. IDs are normalized to lowercase. The bus must exist and the route must be active when joined. Passengers, authority, and admin can join valid rooms. Drivers and conductors can join only their assigned bus or a route with an assigned bus. Conductor GPS permission is checked on telemetry writes and is separate from room authorization.

```js
const joined = await socket.timeout(5000).emitWithAck('room:join', `bus:${busId}`);
if (!joined.success) throw new Error(joined.code);
const left = await socket.timeout(5000).emitWithAck('room:leave', `bus:${busId}`);
```

The success acknowledgement for either operation is:

```json
{"success":true}
```

A rejection is:

```json
{"success":false,"code":"FORBIDDEN"}
```

| Code | Applies to |
| --- | --- |
| `INVALID_ROOM` | Invalid room syntax or an attempt to join a private account room. |
| `NOT_FOUND` | A join for a missing bus or a missing/inactive route. |
| `FORBIDDEN` | Staff joining outside their bus or route assignment. |
| `RATE_LIMITED` | More than 60 join/leave requests per connection per minute. |
| `ROOM_LIMIT` | A join would exceed the room budget. The connection tracks up to 42 rooms including its two internal rooms, leaving up to 40 transport room memberships. |
| `UNAVAILABLE` | An auth recheck or room lookup failed. Refetch current auth/assignment or retry after restoring the connection. |

A valid leave is idempotent. The server joins the connection to a private `user:<id>` room automatically. Active passenger subscriptions may receive matching event types through that room by bus, route, or stop. When an event includes a route with no explicit stop list, the publisher can match subscribers at stops on that route. Authority/admin sessions also receive incident, hazard, and rescue events through their private room. The publisher routes these events to relevant buses/routes and matching subscriptions. The server accepts only join and leave as application socket commands. Submit any write through the authorized REST endpoint.

## Event envelope

Each event carries its event payload at the top level with three additional fields:

| Field | Type | Meaning |
| --- | --- | --- |
| `eventId` | UUID string | Unique notification ID for deduplicating the same delivery. Use individual entity IDs for record replacement. |
| `occurredAt` | UTC timestamp string | Time of socket publication, which may follow the underlying GPS or observation timestamp. |
| `schemaVersion` | Integer | Current value is `1`. |

Bus telemetry uses `busId` and `routeId`. Incident and hazard records use `_id` for their own entity ID and may omit route/bus IDs if no context was provided. Rescue option events use `incidentId` plus stop and route context. These are transient updates with no replay endpoint or global ordering guarantee. Rejoin desired rooms and refresh REST data whenever a connection is established again. Keep the last snapshot visible with its stale/offline indication while reconnecting.

## Server-emitted events

The twelve examples below use payload data captured from isolated handlers. The envelope UUID and publication timestamp are illustrative. Vehicle IDs and timestamps belong to the isolated fixtures.

### `bus:location`

Published after an accepted new GPS ping. The snapshot carries the original recordedAt evidence as locationRecordedAt/sourceTimestamp; location is a GeoJSON Point.

```json
{
  "busId": "6b15d441c5d9884257678557",
  "busNumber": "DEMO-138",
  "routeId": "6b15d441c5d9884257678556",
  "location": {
    "type": "Point",
    "coordinates": [
      79.8557,
      6.9374
    ]
  },
  "speedKmh": 32,
  "heading": null,
  "locationRecordedAt": "2026-12-06T21:31:47.695Z",
  "isSimulation": true,
  "isExample": true,
  "locationSource": "simulator",
  "sourceTimestamp": "2026-12-06T21:31:47.695Z",
  "freshness": {
    "state": "fresh",
    "ageSeconds": 0
  },
  "verificationStatus": "unknown",
  "eventId": "783cd9c9-b4cb-5878-89cc-958b1b6bc5d8",
  "occurredAt": "2026-12-06T21:31:49.000Z",
  "schemaVersion": 1
}
```

### `bus:verification`

Server-computed evidence badge for an accepted ping or GPS-loss change. It uses the same wire shape as bus:location and can carry an old point with stale freshness.

```json
{
  "busId": "6b15d441c5d9884257678557",
  "busNumber": "DEMO-138",
  "routeId": "6b15d441c5d9884257678556",
  "location": {
    "type": "Point",
    "coordinates": [
      79.8557,
      6.9374
    ]
  },
  "speedKmh": 32,
  "heading": null,
  "locationRecordedAt": "2026-12-06T21:31:47.695Z",
  "isSimulation": true,
  "isExample": true,
  "locationSource": "simulator",
  "sourceTimestamp": "2026-12-06T21:31:47.695Z",
  "freshness": {
    "state": "fresh",
    "ageSeconds": 0
  },
  "verificationStatus": "unknown",
  "eventId": "109337cb-00ba-5d6e-a959-1501114ff720",
  "occurredAt": "2026-12-06T21:31:49.000Z",
  "schemaVersion": 1
}
```

### `bus:status`

Operational status change or reactivation. Use isSimulation to qualify simulator state.

```json
{
  "busId": "6b15d441c5d9884257678557",
  "routeId": "6b15d441c5d9884257678556",
  "currentStatus": "offline",
  "isSimulation": true,
  "eventId": "b225a8ab-b143-5389-89f5-08af926e6b0c",
  "occurredAt": "2026-12-06T21:31:49.000Z",
  "schemaVersion": 1
}
```

### `bus:occupancy`

An authorized occupancy update. availableSeats, reportedAt and source can be null when there is no current evidence.

```json
{
  "busId": "6b15d441c5d9884257678557",
  "routeId": "6b15d441c5d9884257678556",
  "crowdLevel": "moderate",
  "reportedAt": "2026-12-06T21:31:47.135Z",
  "source": "driver",
  "availableSeats": 8,
  "eventId": "e75bc0cb-c8bd-531d-aee3-d39f3e666aa2",
  "occurredAt": "2026-12-06T21:31:49.000Z",
  "schemaVersion": 1
}
```

### `bus:eta`

Estimated arrivals following an accepted update. The array can be empty and each row carries its own source and freshness.

```json
{
  "busId": "6b15d441c5d9884257678557",
  "busNumber": "DEMO-138",
  "routeId": "6b15d441c5d9884257678556",
  "isSimulation": true,
  "isExample": true,
  "locationSource": "simulator",
  "sourceTimestamp": "2026-12-06T21:31:47.695Z",
  "freshness": {
    "state": "fresh",
    "ageSeconds": 0
  },
  "verificationStatus": "unknown",
  "arrivals": [
    {
      "busId": "6b15d441c5d9884257678557",
      "busNumber": "DEMO-138",
      "routeId": "6b15d441c5d9884257678556",
      "isSimulation": true,
      "isExample": true,
      "locationSource": "simulator",
      "sourceTimestamp": "2026-12-06T21:31:47.695Z",
      "freshness": {
        "state": "fresh",
        "ageSeconds": 0
      },
      "verificationStatus": "unknown",
      "stopId": "6b15d441c5d9884257678551",
      "etaMinutes": 0,
      "estimatedArrivalAt": "2026-12-06T21:31:47.695Z"
    },
    {
      "busId": "6b15d441c5d9884257678557",
      "busNumber": "DEMO-138",
      "routeId": "6b15d441c5d9884257678556",
      "isSimulation": true,
      "isExample": true,
      "locationSource": "simulator",
      "sourceTimestamp": "2026-12-06T21:31:47.695Z",
      "freshness": {
        "state": "fresh",
        "ageSeconds": 0
      },
      "verificationStatus": "unknown",
      "stopId": "6b15d441c5d9884257678553",
      "etaMinutes": 8,
      "estimatedArrivalAt": "2026-12-06T21:39:47.695Z"
    },
    {
      "busId": "6b15d441c5d9884257678557",
      "busNumber": "DEMO-138",
      "routeId": "6b15d441c5d9884257678556",
      "isSimulation": true,
      "isExample": true,
      "locationSource": "simulator",
      "sourceTimestamp": "2026-12-06T21:31:47.695Z",
      "freshness": {
        "state": "fresh",
        "ageSeconds": 0
      },
      "verificationStatus": "unknown",
      "stopId": "6b15d441c5d9884257678555",
      "etaMinutes": 23,
      "estimatedArrivalAt": "2026-12-06T21:54:47.695Z"
    },
    {
      "busId": "6b15d441c5d9884257678557",
      "busNumber": "DEMO-138",
      "routeId": "6b15d441c5d9884257678556",
      "isSimulation": true,
      "isExample": true,
      "locationSource": "simulator",
      "sourceTimestamp": "2026-12-06T21:31:47.695Z",
      "freshness": {
        "state": "fresh",
        "ageSeconds": 0
      },
      "verificationStatus": "unknown",
      "stopId": "6b15d441c5d9884257678554",
      "etaMinutes": 36,
      "estimatedArrivalAt": "2026-12-06T22:07:47.695Z"
    }
  ],
  "eventId": "4ecfdfce-6727-507f-8853-8dd2282e81a7",
  "occurredAt": "2026-12-06T21:31:49.000Z",
  "schemaVersion": 1
}
```

### `incident:new`

A public incident summary from a report, system alert, or feedback escalation. Use GET /incidents/:id with an authority token for full notes.

```json
{
  "_id": "6b15d443c5d9884257678578",
  "busId": "6b15d441c5d9884257678557",
  "routeId": "6b15d441c5d9884257678556",
  "type": "breakdown",
  "source": "system",
  "severity": "medium",
  "status": "open",
  "createdAt": "2026-12-06T21:31:47.720Z",
  "updatedAt": "2026-12-06T21:31:47.720Z",
  "signalStatus": "unverified",
  "isSimulation": true,
  "isExample": true,
  "eventId": "64b05a9c-03f5-5dae-a078-f38c88d80b6b",
  "occurredAt": "2026-12-06T21:31:49.000Z",
  "schemaVersion": 1
}
```

### `incident:updated`

An incident status or review update. The payload remains a redacted summary even in the authority account room.

```json
{
  "_id": "6b15d443c5d9884257678578",
  "busId": "6b15d441c5d9884257678557",
  "routeId": "6b15d441c5d9884257678556",
  "type": "breakdown",
  "source": "system",
  "severity": "medium",
  "status": "resolved",
  "createdAt": "2026-12-06T21:31:47.720Z",
  "updatedAt": "2026-12-06T21:31:47.720Z",
  "signalStatus": "unverified",
  "isSimulation": true,
  "isExample": true,
  "eventId": "75c8e515-0686-55dd-b2ab-1e3d416ffbcd",
  "occurredAt": "2026-12-06T21:31:49.000Z",
  "schemaVersion": 1
}
```

### `crowding:updated`

Current unexpired crowd view after a passenger/staff report or occupancy update. This has the occupancy snapshot shape.

```json
{
  "busId": "6b15d441c5d9884257678557",
  "routeId": "6b15d441c5d9884257678556",
  "crowdLevel": "crowded",
  "reportedAt": "2026-12-06T21:31:47.236Z",
  "source": "driver",
  "availableSeats": 8,
  "eventId": "5e452d71-4b63-5478-a60b-a3b91436c34d",
  "occurredAt": "2026-12-06T21:31:49.000Z",
  "schemaVersion": 1
}
```

### `hazard:new`

New weather or user hazard, or a review marking it active. Unverified reports retain status=unverified until reviewed.

```json
{
  "_id": "6b15d4432e3fc62a1e493312",
  "type": "flood",
  "location": {
    "type": "Point",
    "coordinates": [
      79.8557,
      6.9374
    ]
  },
  "routeId": "6b15d441c5d9884257678556",
  "severity": "low",
  "source": "passenger",
  "description": "Standing water beside Pettah halt.",
  "observedAt": "2026-12-06T21:31:47.244Z",
  "expiresAt": "2026-12-06T23:31:47.244Z",
  "status": "unverified",
  "eventId": "dc65de55-e204-5ab8-9ec7-49e286f775db",
  "occurredAt": "2026-12-06T21:31:49.000Z",
  "schemaVersion": 1
}
```

### `hazard:cleared`

A hazard cleared by authority review or newer weather evidence. Past expiry can also cause a hazard to disappear from the REST current list.

```json
{
  "_id": "6b15d4432e3fc62a1e493312",
  "type": "flood",
  "location": {
    "type": "Point",
    "coordinates": [
      79.8557,
      6.9374
    ]
  },
  "routeId": "6b15d441c5d9884257678556",
  "severity": "low",
  "source": "passenger",
  "description": "Standing water beside Pettah halt.",
  "observedAt": "2026-12-06T21:31:47.244Z",
  "expiresAt": "2026-12-06T23:31:47.244Z",
  "status": "cleared",
  "eventId": "629a95be-6e08-59c7-afe4-f98772fbaf40",
  "occurredAt": "2026-12-06T21:31:49.000Z",
  "schemaVersion": 1
}
```

### `rescue:risk`

A published last-bus risk with incident summary fields and affected route stop IDs. signalStatus distinguishes confirmed, predicted, timetable-only, or unknown evidence.

```json
{
  "_id": "6b15d442c5d9884257678574",
  "busId": "6b15d441c5d9884257678557",
  "routeId": "6b15d441c5d9884257678556",
  "type": "last_bus_risk",
  "source": "system",
  "severity": "medium",
  "status": "open",
  "createdAt": "2026-12-06T21:31:46.121Z",
  "updatedAt": "2026-12-06T21:31:46.121Z",
  "signalStatus": "timetable_only",
  "isSimulation": false,
  "isExample": true,
  "stopIds": [
    "6b15d441c5d9884257678551",
    "6b15d441c5d9884257678553",
    "6b15d441c5d9884257678555",
    "6b15d441c5d9884257678554"
  ],
  "eventId": "81773c8c-ac85-5de6-bbd4-ab2cda5ea675",
  "occurredAt": "2026-12-06T21:31:49.000Z",
  "schemaVersion": 1
}
```

### `rescue:options`

Published when a rescue options request persists a nonempty plan. Offers have estimated leg and fare data, expiry, and an aggregate waiting count.

```json
{
  "incidentId": "6b15d442c5d9884257678574",
  "originStopId": "6b15d441c5d9884257678551",
  "destinationStopId": "6b15d441c5d9884257678554",
  "expiresAt": "2026-12-06T21:36:47.312Z",
  "options": [
    {
      "legs": [
        {
          "routeId": "6b15d4422e3fc62a1e493213",
          "routeNumber": "500",
          "boardStopId": "6b15d441c5d9884257678551",
          "alightStopId": "6b15d441c5d9884257678554",
          "estimateMinutes": 18,
          "fare": null,
          "isExample": false
        }
      ],
      "transferStopIds": [],
      "estimateMinutes": 36,
      "fareLkr": null,
      "currency": "LKR",
      "isEstimate": true,
      "sourceConfidence": "verified_departure"
    }
  ],
  "waitingCount": 1,
  "routeId": "6b15d441c5d9884257678556",
  "stopId": "6b15d441c5d9884257678551",
  "eventId": "4ad000b4-8127-58c9-996f-5e0a64dc0814",
  "occurredAt": "2026-12-06T21:31:49.000Z",
  "schemaVersion": 1
}
```

## React subscription and REST synchronization

Use stable identifiers and handlers. Attach listeners before connecting to prevent gaps during the first subscription. Clear them on view change and disconnect on logout. The example shows how to use live locations, ETA, crowding, incidents, hazards, and rescue together.

```jsx
import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { apiFetch, socketUrl } from './busmind-api.js';

export function useBusRealtime({ token, busId, routeId }) {
  const [connection, setConnection] = useState('offline');
  const [state, setState] = useState({});

  useEffect(() => {
    setState({});
    setConnection('offline');
    if (!token || !busId) return;
    let disposed = false;
    const seen = new Set();
    const eventSequence = new WeakMap();
    let sequence = 0;
    let fetchController;
    const socket = io(socketUrl, { autoConnect: false, auth: { token } });
    const rooms = [`bus:${busId}`, ...(routeId ? [`route:${routeId}`] : [])];

    const resourceEvents = {
      'incident:new': 'incidents',
      'incident:updated': 'incidents',
      'hazard:new': 'hazards',
      'hazard:cleared': 'hazards',
      'rescue:risk': 'risks',
      'rescue:options': 'plans'
    };

    function receive(type, event) {
      if (disposed || event.schemaVersion !== 1 || !event.eventId || seen.has(event.eventId)) return;
      seen.add(event.eventId);
      if (seen.size > 500) seen.delete(seen.values().next().value);
      eventSequence.set(event, ++sequence);
      if (type.startsWith('bus:') || type === 'crowding:updated') {
        if (event.busId !== busId) return;
        const key = {
          'bus:location': 'location', 'bus:verification': 'location', 'bus:status': 'status',
          'bus:eta': 'eta', 'bus:occupancy': 'crowd', 'crowding:updated': 'crowd'
        }[type];
        setState((old) => ({ ...old, [key]: event }));
      } else {
        if (routeId && event.routeId !== routeId && event.busId !== busId) return;
        const key = resourceEvents[type];
        const entity = type === 'rescue:options'
          ? [event.incidentId, event.originStopId, event.destinationStopId].join(':')
          : event._id || event.incidentId;
        if (key && entity) {
          setState((old) => ({
            ...old, [key]: { ...old[key], [entity]: event }
          }));
        }
      }
    }

    const eventNames = [
      'bus:location', 'bus:verification', 'bus:status', 'bus:eta', 'bus:occupancy', 'crowding:updated',
      ...Object.keys(resourceEvents)
    ];
    const listeners = new Map(eventNames.map((name) => [name, (event) => receive(name, event)]));
    for (const [name, handler] of listeners) socket.on(name, handler);

    async function sync() {
      fetchController?.abort();
      const controller = new AbortController();
      fetchController = controller;
      const sequenceAtStart = sequence;
      const options = { signal: controller.signal };
      const byId = (rows) => Object.fromEntries(rows.map((row) => [row._id, row]));
      const path = `/api/v1/buses/${busId}`;
      try {
        const [location, eta, crowd, incidents, hazards, risks] = await Promise.all([
          apiFetch(`${path}/location`, options),
          apiFetch(`${path}/eta`, options),
          apiFetch(`${path}/crowding`, options),
          apiFetch('/api/v1/incidents', { ...options, query: { busId } }),
          routeId ? apiFetch(`/api/v1/routes/${routeId}/hazards`, options) : null,
          routeId ? apiFetch('/api/v1/rescue/risks', { ...options, query: { routeId } }) : null
        ]);
        if (!disposed && !controller.signal.aborted) setState((old) => {
          const keepNewer = (previous, row) =>
            (eventSequence.get(previous) ?? 0) > sequenceAtStart ? previous : row;
          const merge = (oldRows, rows) => ({
            ...byId(rows),
            ...Object.fromEntries(Object.entries(oldRows ?? {}).filter(([, event]) =>
              (eventSequence.get(event) ?? 0) > sequenceAtStart))
          });
          return {
            ...old,
            location: keepNewer(old.location, location.data),
            eta: keepNewer(old.eta, eta.data),
            crowd: keepNewer(old.crowd, crowd.data),
            incidents: merge(old.incidents, incidents.data.items),
            hazards: merge(old.hazards, hazards?.data.items ?? []),
            risks: merge(old.risks, risks?.data.items ?? [])
          };
        });
      } catch (error) {
        if (!disposed && !controller.signal.aborted) setConnection('refresh failed');
      }
    }

    socket.on('connect', async () => {
      try {
        for (const room of rooms) {
          const ack = await socket.timeout(5000).emitWithAck('room:join', room);
          if (!ack.success) throw new Error(ack.code);
        }
        if (disposed || !socket.connected) return;
        setConnection('connected');
        await sync();
      } catch {
        if (!disposed && socket.connected) setConnection('room unavailable');
      }
    });
    socket.on('connect_error', (error) => {
      if (!disposed) setConnection(error.message === 'Authentication required' ? 'sign in' : 'connection failed');
    });
    socket.on('disconnect', () => {
      fetchController?.abort();
      if (!disposed) setConnection('offline');
    });
    socket.connect();
    return () => {
      disposed = true;
      fetchController?.abort();
      for (const [name, handler] of listeners) socket.off(name, handler);
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, [token, busId, routeId]);

  return { connection, ...state };
}
```

In a component, pass the JWT and selected registry identifiers, then render the map marker from `location.location`, ETA rows from `eta.arrivals`, crowding from `crowd.crowdLevel`, and incident/hazard/risk cards from the keyed state. Use the REST review APIs for full authority views and a fresh rescue options request when the user selects an origin and destination. If maintaining a shared socket across views, send `room:leave` for rooms no longer needed instead of disconnecting the shared connection.
