# BusMind SL frontend integration

Use this guide to connect the React/Vite client to REST and Socket.IO. The [API reference](API_REFERENCE.md) contains complete response bodies and cURL, Fetch, and Axios examples for each operation. The examples below compose those operations into frontend workflows. The sample IDs returned by one call are passed to the next.

## Configure the two base URLs

The backend listens on port 5000 by default. The Vite development proxy serves relative requests beginning with `/api`. A separate deployment can set these variables in the frontend environment:

```dotenv
VITE_API_BASE_URL=http://localhost:5000/api/v1
VITE_SOCKET_URL=http://localhost:5000
```

For a local proxy, use `VITE_API_BASE_URL=/api/v1`. Its Socket.IO client still connects to the backend origin unless a socket proxy is configured. Socket.IO uses the default `/socket.io/` transport path. `GET /health` and Swagger UI are available at the backend origin. Add the exact frontend origin, such as `http://localhost:5173`, to backend `CLIENT_URL`. Keep backend MongoDB credentials, JWT signing secret, provider keys, and seed passwords out of `VITE_*` variables.

## Reusable REST clients

The helpers below accept the origin-relative paths in the reference and return the complete response envelope. They support JSON, multipart, request cancellation, optional auth, and text responses. Use a timeout suited to the interaction. The AI examples allow up to 30 seconds in the client because the assistant can make multiple provider calls.

```js
import axios from 'axios';

const apiBase = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '');
export const socketUrl = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';
const backendOrigin = /^https?:\/\//i.test(apiBase) ? new URL(apiBase).origin : socketUrl;

export class ApiError extends Error {
  constructor(status, body, headers) {
    super(body?.error?.message || `Request failed (${status})`);
    this.status = status;
    this.code = body?.error?.code;
    this.details = body?.error?.details;
    this.retryAfter = headers?.get?.('retry-after') ?? headers?.['retry-after'];
  }
}

function apiUrl(path, query = {}) {
  const target = path === '/api/v1' || path.startsWith('/api/v1/')
    ? apiBase + path.slice('/api/v1'.length)
    : new URL(path, backendOrigin).href;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
  }
  return params.size ? `${target}?${params}` : target;
}

function requestHeaders(body, token, responseType) {
  return {
    Accept: responseType === 'text' ? '*/*' : 'application/json',
    ...(token && { Authorization: `Bearer ${token}` }),
    ...(body !== undefined && !(body instanceof FormData) && { 'Content-Type': 'application/json' })
  };
}

export async function apiFetch(path, {
  method = 'GET', query, body, token, timeout = 15000, signal, responseType = 'json'
} = {}) {
  const timeoutSignal = AbortSignal.timeout(timeout);
  const response = await fetch(apiUrl(path, query), {
    method,
    headers: requestHeaders(body, token, responseType),
    body: body === undefined || body instanceof FormData ? body : JSON.stringify(body),
    signal: signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal
  });
  if (response.ok && responseType === 'text') return response.text();
  const payload = await response.json().catch(() => null);
  if (!response.ok || payload?.success !== true) {
    throw new ApiError(response.status, payload, response.headers);
  }
  return payload;
}

const http = axios.create({ validateStatus: () => true });

export async function apiAxios(path, {
  method = 'GET', query, body, token, timeout = 15000, signal, responseType = 'json'
} = {}) {
  const response = await http.request({
    url: apiUrl(path, query), method, data: body, timeout, signal, responseType,
    headers: requestHeaders(body, token, responseType)
  });
  if (response.status >= 200 && response.status < 300 && responseType === 'text') return response.data;
  if (response.status < 200 || response.status >= 300 || response.data?.success !== true) {
    throw new ApiError(response.status, response.data, response.headers);
  }
  return response.data;
}
```

### Authentication and UI states

Keep the active token in application state and attach it to authorized requests. Use `GET /api/v1/auth/me` to obtain the current account role. Registration always creates a passenger. Your UI can hide role-specific actions, and the backend checks the current account role, assigned bus, and resource ownership on every relevant request.

- **Loading and disposal.** Show loading while the request is pending. Abort on navigation or rapid filter changes. Guard against older responses replacing newer state.
- **Success and empty.** A 200 with `items: []`, `arrivals: []`, `journeys: []`, or `options: []` is an empty state. A bus can exist with `location: null`. Treat these conditions independently.
- **401.** Clear the local session, disconnect the socket, and send the user to login. There is no refresh-token endpoint. Login and registration return `{ user, accessToken }`. A failed login itself should display a credential error.
- **403 and 404.** Show permission denied or the resource is unavailable. Refresh assignments if a staff operation is denied. A subscription deleted by another session can return 404.
- **400 and 409.** Display field feedback or conflict details. For conflicts, reload the latest server state before attempting another edit. Reuse the exact ping ID and body to retry a telemetry request after an uncertain outcome.
- **429 and 503.** Respect the `Retry-After` header where accessible. Offer a retry once the interval has elapsed. AI unavailability can be shown alongside still-functional REST tracking tools. On separate origins the browser may not be able to read rate-limit headers because the backend does not expose them by CORS.
- **Timeout and network failure.** Fetch throws `TimeoutError`, `AbortError`, or a network `TypeError`. Axios rejects timeout, cancellation, and network errors without a usable HTTP response. A canceled or timed-out write can still commit on the server. Reload before replaying side-effectful actions.

### Pagination and evidence

Use server-side filters with `page` and `limit` (defaults 1 and 20, maximum 100 rows). Reset `page` when filters change. Append while `hasMore=true` and deduplicate by ID. Independent dashboard delay lists use the same page arguments with distinct `current` and `history` sub-pages. Journeys and rescue options have service-level result caps and no page arguments.

Coordinates are GeoJSON `[longitude, latitude]`. Leaflet usually takes `[latitude, longitude]`:

```js
const leafletPosition = snapshot.location
  ? [snapshot.location.coordinates[1], snapshot.location.coordinates[0]]
  : null;
```

Render a simulated label when `isSimulation=true`. Show a stale or unavailable state from `freshness.state` even if an old point remains visible. `live_gps_verified` means recent assigned staff GPS, `crowd_pinged` means eligible co-pilot evidence, `timetable_estimate` means an estimate from the timetable, and `unknown` means the evidence does not qualify for one of those badges. A fresh simulated point still has `verificationStatus: "unknown"`. `isExample` describes data provenance and can be true independently of evidence status. Fare displays should show `currency`, `sourceLabel`, `isExample`, and `isOfficial`. A null fare means a stage price is unavailable. Keep recurring `departureTime` in Colombo local time and format dated UTC timestamps with `Intl.DateTimeFormat` using `timeZone: "Asia/Colombo"` when displaying local service times.

## Passenger workflows

The snippets use `apiFetch` from this guide. Use the [endpoint reference](API_REFERENCE.md) for complete captured response shapes.

### Register, sign in, and find a trip

1. Register with email, name, and password. Use login for returning accounts. Use `session.data.accessToken` for signed-in actions.

   ```js
   const session = await apiFetch('/api/v1/auth/register', {
     method: 'POST', body: { name: 'Nimali Perera', email, password, preferredLanguage: 'si' }
   });
   const passengerToken = session.data.accessToken;
   // Returning users: POST /api/v1/auth/login with { email, password }.
   const profile = (await apiFetch('/api/v1/auth/me', { token: passengerToken })).data;
   // profile.role === 'passenger'
   ```

2. Find the start and end halts, then pass their IDs to journey search. Use locale and via query values when the passenger requests them.

   ```js
   const findStop = async (q) => {
     const { data } = await apiFetch('/api/v1/stops', { query: { q } });
     return data.items[0]?._id;
   };
   const originStopId = await findStop('Pettah');
   const destinationStopId = await findStop('Maharagama');
   const kottawaStopId = await findStop('Kottawa');
   if (!originStopId || !destinationStopId || !kottawaStopId) {
     throw new Error('Select existing start, transfer, and destination stops');
   }
   const direct = (await apiFetch('/api/v1/journeys/search', {
     query: { origin: originStopId, destination: destinationStopId, language: 'en' }
   })).data.journeys;
   const transfer = (await apiFetch('/api/v1/journeys/search', {
     query: { origin: originStopId, via: destinationStopId, destination: kottawaStopId, language: 'en' }
   })).data.journeys;
   // Example: direct[0].legs[0].routeNumber === '138'.
   // A transfer result has multiple legs and IDs in transferStopIds.
   ```

3. Read a leg fare, proximity results, and the selected bus. The leg's origin and destination must be in travel order.

   ```js
   const leg = direct[0]?.legs[0];
   if (leg) {
     const fare = (await apiFetch(`/api/v1/routes/${leg.routeId}/fare`, {
       query: { fromStopId: leg.boardStopId, toStopId: leg.alightStopId }
     })).data;
     // fare.currency === 'LKR'; display the amount and provenance flags.
   }

   const nearby = (await apiFetch('/api/v1/buses/nearby', {
     query: { lat: 6.9374, lng: 79.8557, radiusKm: 5 }
   })).data.items;
   const selected = nearby[0] ?? (await apiFetch('/api/v1/buses', {
     query: { q: 'DEMO-138' }
   })).data.items[0];
   if (!selected) throw new Error('Select a bus from the registry');
   const busId = selected._id;
   const [location, crowd, eta] = await Promise.all(
     ['location', 'crowding', 'eta'].map(async (view) =>
       (await apiFetch(`/api/v1/buses/${busId}/${view}`)).data)
   );
   ```

4. Seed realtime state from REST and subscribe to `bus:<busId>`. Use `bus:location`, `bus:eta`, and `crowding:updated` for subsequent updates and refetch authoritative REST snapshots after reconnecting. The empty-data case for `GET /buses/:id/eta` is `data.arrivals: []`. [Socket.IO reference and React example](SOCKET_REFERENCE.md)

### QR halt check-in, alerts, reports, and rescue

1. A halt QR link is an application deep link such as `/halt/<stopId>`. Extract its route parameter, then read halt detail and arrivals. The ID is the halt's `_id`, not a bus or route ID.

   ```js
   const stopId = originStopId; // In a QR flow, obtain this from the URL parameter.
   const halt = (await apiFetch(`/api/v1/stops/${stopId}`)).data;
   const arrivals = (await apiFetch(`/api/v1/stops/${halt._id}/arrivals`)).data.arrivals;
   const attendance = (await apiFetch(`/api/v1/stops/${halt._id}/check-ins`, {
     method: 'POST', body: { rescueOptIn: false }
   })).data;
   // attendance.waitingCount is aggregate; attendance.expiresAt is UTC.
   ```

2. Register alert preferences after login, then read current matches. Save the returned subscription `_id` if the UI offers unsubscribe.

   ```js
   const subscription = (await apiFetch('/api/v1/alert-subscriptions', {
     method: 'POST', token: passengerToken,
     body: { stopId, eventTypes: ['incident:new', 'hazard:new', 'rescue:risk'] }
   })).data;
   const alerts = (await apiFetch('/api/v1/alerts', { token: passengerToken })).data.items;
   // DELETE /api/v1/alert-subscriptions/{subscription._id} removes the user's subscription.
   ```

3. Submit an incident with a concise description and an optional vehicle or route context. Service feedback is a separate request. The ordinary GET incident view returns a summary.

   ```js
   const incident = (await apiFetch('/api/v1/incidents', {
     method: 'POST', token: passengerToken,
     body: { busId, type: 'breakdown', description: 'The bus stopped near the Pettah stand.' }
   })).data;
   const summary = (await apiFetch(`/api/v1/incidents/${incident._id}`)).data;
   // summary.status === 'open'; public summary omits reporter identity and free-text notes.
   const feedback = (await apiFetch('/api/v1/feedback', {
     method: 'POST', token: passengerToken, body: { busId, rating: 4, comment: 'Clear stop announcements.' }
   })).data;
   ```

4. Find a last-bus risk for the halt, then request rescue options using the selected risk's incident ID. Ask for consent separately if the passenger chooses to opt in. An active risk may have `options: []`. A missing risk produces 409.

   ```js
   const risks = (await apiFetch('/api/v1/rescue/risks', { query: { stopId } })).data.items;
   if (risks[0]) {
     const plan = (await apiFetch('/api/v1/rescue/options', {
       query: { originStopId: stopId, destinationStopId, incidentId: risks[0]._id }
     })).data;
     // plan.options contains estimated legs; waitingCount is aggregate and no ride is booked.
   }

   async function optInToRescue(confirmed) {
     if (!confirmed) return;
     return (await apiFetch('/api/v1/rescue/opt-ins', {
       method: 'POST', token: passengerToken, body: { stopId, rescueOptIn: true }
     })).data;
   }
   ```

### Text assistant and bus photo

```js
const answer = (await apiFetch('/api/v1/ai/assistant', {
  method: 'POST', timeout: 30000,
  body: { question: 'Use the routes tool to find route 138 near Pettah.', language: 'en' }
})).data;
// Inspect answer.dataAvailable and answer.sources before presenting the answer as sourced.

async function identifyChosenBusPhoto(file) {
  if (!(file instanceof File) || file.size === 0 || file.size > 5 * 1024 * 1024) {
    throw new Error('Select a non-empty JPEG, PNG, or WebP file up to 5 MiB.');
  }
  const form = new FormData();
  form.append('image', file);
  form.append('language', 'en');
  const { data } = await apiFetch('/api/v1/ai/identify-bus-image', {
    method: 'POST', body: form, timeout: 30000
  });
  return data; // matchStatus, candidates, applicationImageRetained
}

async function loadConfirmedCandidate(candidate) {
  return candidate.matchKind === 'bus'
    ? (await apiFetch(`/api/v1/buses/${candidate.busId}`)).data
    : (await apiFetch(`/api/v1/routes/${candidate.routeId}`)).data;
}
```

Let the browser set the multipart boundary and send a single still image from a file input. The server validates decoded format and dimensions. After candidate selection, use the ordinary location endpoint with the returned bus ID. Display manual registry search for `not_found` and ambiguous candidates. A 503 can mean the provider or retention gate is unavailable.

## Driver and conductor workflows

1. Log in and use the assigned-bus view. Cohort permissions are returned per row. Load dated departures for the selected bus and day.

   ```js
   const staff = (await apiFetch('/api/v1/auth/login', {
     method: 'POST', body: { email: staffEmail, password: staffPassword }
   })).data;
   const token = staff.accessToken;
   const { data: assignments } = await apiFetch('/api/v1/buses', {
     token, query: { assigned: true }
   });
   const assignedBus = assignments.items[0];
   if (!assignedBus) throw new Error('No bus assignment');
   const { _id: busId, routeId, gpsSharingAllowed } = assignedBus;
   const schedules = (await apiFetch(`/api/v1/routes/${routeId}/schedules`, {
     query: { busId }
   })).data.items;
   const tripId = schedules.find(({ trip }) => trip?.departureStatus === 'scheduled')?.trip._id;
   ```

2. Use the actual device position after the driver or conductor opts in and the browser grants permission. Conductors require `gpsSharingAllowed`. Generate a durable ID and keep the original `recordedAt` for offline retries. Send the queue oldest first.

   ```js
   async function sendStaffPosition(position, shareConsent) {
     if (!shareConsent || !gpsSharingAllowed) return;
     const ping = {
       pingId: crypto.randomUUID(),
       location: { type: 'Point', coordinates: [position.coords.longitude, position.coords.latitude] },
       recordedAt: new Date(position.timestamp).toISOString()
     };
     // On uncertain delivery, retry the stored ping without changing any field.
     return (await apiFetch(`/api/v1/buses/${busId}/location`, {
       method: 'POST', token, body: ping
     })).data;
   }
   ```

   Success is 201 for a new sample or 200 with `duplicate: true`. If a passenger separately opts into co-pilot sharing, send the same shape plus `busId` and `consent: true` to `POST /api/v1/telemetry/copilot` with a passenger token. The server can reject a co-pilot point because fresh assigned GPS already covers that bus.

3. Confirm a departure only for the selected, current dated trip. Use status and occupancy actions as actual conditions change. If the vehicle breaks down, set status and submit the detailed incident through its own endpoint.

   ```js
   if (tripId) {
     const trip = (await apiFetch(`/api/v1/trips/${tripId}/departure`, {
       method: 'POST', token, body: { departureStatus: 'departed' }
     })).data; // trip.departureStatus === 'departed'
   }
   await apiFetch(`/api/v1/buses/${busId}/occupancy`, {
     method: 'PATCH', token, body: { crowdLevel: 'moderate', availableSeats: 8 }
   });
   await apiFetch(`/api/v1/buses/${busId}/status`, {
     method: 'PATCH', token, body: { currentStatus: 'breakdown' }
   });
   const breakdown = (await apiFetch('/api/v1/incidents', {
     method: 'POST', token, body: { busId, type: 'breakdown', description: 'Mechanical failure at the halt.' }
   })).data;
   ```

## Authority workflows

Sign in as authority and use the returned Bearer token for each operation. Fetch overview and fleet first to populate dashboards and scope the activity view by a route.

```js
const authorityToken = (await apiFetch('/api/v1/auth/login', {
  method: 'POST', body: { email: authorityEmail, password: authorityPassword }
})).data.accessToken;
const opsGet = async (view, query) =>
  (await apiFetch(`/api/v1/dashboard/${view}`, { token: authorityToken, query })).data;
const overview = await opsGet('overview');
const fleet = await opsGet('fleet', { status: 'delayed' });
const routeId = fleet.items[0]?.routeId;
const { items: openIncidents } = await opsGet('alerts', { routeId });
const incidentId = openIncidents[0]?._id;
if (incidentId) {
  const full = (await apiFetch(`/api/v1/incidents/${incidentId}`, { token: authorityToken })).data;
  await apiFetch(`/api/v1/incidents/${full._id}/status`, {
    method: 'PATCH', token: authorityToken,
    body: { status: 'resolved', resolutionNotes: 'Replacement service confirmed.' }
  });
}
```

Use the rescue list for pending risks and current plans. Hazard review, feedback escalation, and metrics all return updated or computed records that can be used to refresh the visible dashboard.

```js
const rescue = await opsGet('rescue-risks', { routeId });
const hazards = await opsGet('hazards', { routeId });
if (hazards.items[0]) {
  await apiFetch(`/api/v1/dashboard/hazards/${hazards.items[0]._id}`, {
    method: 'PATCH', token: authorityToken, body: { status: 'cleared' }
  });
}
const feedback = await opsGet('feedback', { status: 'open' });
if (feedback.items[0]) {
  const review = (await apiFetch(`/api/v1/dashboard/feedback/${feedback.items[0]._id}`, {
    method: 'PATCH', token: authorityToken,
    body: { status: 'reviewed', escalate: { type: 'delay', description: 'Check dispatch at Pettah.' } }
  })).data;
  // review.incidentId links to the resulting incident.
}
const [performance, analytics, delays] = await Promise.all(
  ['route-performance', 'analytics', 'delays'].map((view) => opsGet(view, { routeId }))
);
if (routeId) {
  const insight = (await apiFetch('/api/v1/ai/route-insights', {
    method: 'POST', token: authorityToken, timeout: 30000, body: { routeId, language: 'en' }
  })).data;
  // Use insight.metrics as the measured data and insight.answer as advisory text.
}
```

Dashboard counts are snapshots. Use route performance for verified departure counts and mean delay. The delay dashboard returns `current` and `history` paginated separately. Treat Socket.IO alerts as prompts to refresh these REST views.

## Admin workflows

Use the [admin endpoint examples](API_REFERENCE.md#administration) with an isolated dataset. Create stops first and pass the returned IDs to the route. Create a bus on the route and reuse the bus ID when creating schedules.

```js
const adminToken = (await apiFetch('/api/v1/auth/login', {
  method: 'POST', body: { email: adminEmail, password: adminPassword }
})).data.accessToken;
const create = async (resource, body) => (await apiFetch(`/api/v1/admin/${resource}`, {
  method: 'POST', token: adminToken, body
})).data;
const west = { district: 'Colombo', province: 'Western', isExample: true };
const origin = await create('stops', {
  ...west, name: { en: 'Pettah Demo', si: 'පිටකොටුව', ta: 'புறக்கோட்டை' },
  location: { type: 'Point', coordinates: [79.8557, 6.9374] }
});
const destination = await create('stops', {
  ...west, name: { en: 'Maharagama Demo', si: 'මහරගම', ta: 'மகரகம' },
  location: { type: 'Point', coordinates: [79.926, 6.8489] }
});
const route = await create('routes', {
  ...west, routeNumber: '138X', name: 'Pettah Demo to Maharagama Demo',
  operator: 'BusMind Example', serviceType: 'private', estimatedDurationMinutes: 45,
  polyline: [origin.location.coordinates, destination.location.coordinates],
  stops: [
    { stopId: origin._id, sequence: 0, distanceFromStartKm: 0, fareStageFromStart: 0 },
    { stopId: destination._id, sequence: 1, distanceFromStartKm: 14, fareStageFromStart: 6 }
  ]
});
const bus = await create('buses', {
  busNumber: 'DEMO-HANDOFF-138', registrationNumber: 'DEMO-WP-HANDOFF-138',
  operator: route.operator, routeId: route._id, capacity: 40, isExample: true
});
```

Look up active users by role and pass their public `id` fields to the bus update. If a newly registered user needs a staff role, assign the role first and have the user reload `/auth/me` before rendering staff UI. Avoid demoting the signed-in administrator.

```js
const firstActive = async (role) => (await apiFetch('/api/v1/admin/users', {
  token: adminToken, query: { role, isActive: 'true' }
})).data.items[0];
const driver = await firstActive('driver');
const conductor = await firstActive('conductor');
if (driver && conductor) {
  await apiFetch(`/api/v1/admin/buses/${bus._id}`, {
    method: 'PATCH', token: adminToken,
    body: { driverId: driver.id, conductorId: conductor.id, conductorGpsEnabled: true }
  });
}
const schedule = await create('schedules', {
  routeId: route._id, busId: bus._id, departureTime: '19:10',
  operatingDays: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'],
  tripOrder: 1, estimatedDurationMinutes: 45, isExample: true
});
const fareTable = await create('fares', {
  serviceType: route.serviceType, operator: route.operator, sourceLabel: 'Hackathon example',
  effectiveFrom: new Date().toISOString(), stages: [{ stage: 6, fareLkr: 110 }],
  isOfficial: false, isExample: true
});
// Example role change for a consenting test user found via GET /admin/users.
// PATCH /api/v1/admin/users/{user.id} with { role: 'conductor', isActive: true }.
```

The create-schedule response contains a template `_id`. Read the dated trip from the public schedule view to obtain its distinct `trip._id`. For admin follow-up edits, use the resource IDs returned by the create call.

## Hackathon simulator workflow

Run this against an enabled demo backend with an admin token and an example bus on an active route with a valid polyline. A fleet monitor can authenticate as authority. Connect it to the bus and route rooms before starting the simulation.

```js
const simulate = async (action, body = {}) => (await apiFetch(`/api/v1/simulator/${action}`, {
  method: 'POST', token: adminToken, body
})).data;
const status = (await apiFetch('/api/v1/simulator/status', { token: adminToken })).data;
if (!status.enabled || status.state !== 'idle') throw new Error('Select an idle demo simulator');

const started = await simulate('start', { busIds: [bus._id] });
const busId = started.vehicles[0].busId;
// Watch bus:location and bus:eta. Snapshot.isSimulation is true after simulated GPS.

const fault = async (type) => simulate('events', { busId, type });
await fault('breakdown');  // Observe bus:status and incident events.
await fault('clear');      // Clear the current fault before demonstrating another.
await fault('gps_loss');   // Observe the GPS-loss incident and the last fix age.
await fault('clear');
await fault('deviation');  // Observe the route-deviation alert.
await fault('clear');

await simulate('pause');
await simulate('resume');
const reset = await simulate('reset');
// reset.state === 'idle'. Refetch bus/location. Its simulated latest snapshot is cleared.
```

Pause between commands in the demo UI so each event is visible. Use `GET /api/v1/dashboard/alerts` with an authority token for the persisted incidents. Reset only affects selected example simulator buses and retains their GPS history.

## Import and verify with Postman

Import the [collection](BusMind-SL.postman_collection.json) and [environment](BusMind-SL.postman_environment.json), then select **BusMind SL Local**. Set `baseUrl` to the origin without a path, and enter development-only credentials in your local environment. Run Login for each needed role to populate the corresponding token. Use bus, route, stop, schedule, and admin-user reads to populate prerequisite IDs before writes. Multipart requests open a file picker for the `image` field. The collection includes expected success statuses and saved examples. Run state-changing requests only against disposable data appropriate to the role and workflow.

## Example values passed between workflow steps

The JSON below groups selected fields from isolated HTTP responses by workflow. Labels such as `journeyLeg` identify the step. The actual API returns each result in its own `data` envelope. See the [REST reference](API_REFERENCE.md) for complete wire payloads. The image candidate uses an isolated test provider.

### Passenger

```json
{
  "register": {
    "user": {
      "id": "6b15d4422e3fc62a1e493220",
      "role": "passenger",
      "preferredLanguage": "si"
    },
    "accessToken": "<accessToken>"
  },
  "stopSearch": {
    "_id": "6b15d441c5d9884257678551",
    "name": {
      "en": "Pettah",
      "si": "පිටකොටුව",
      "ta": "புறக்கோட்டை"
    }
  },
  "journeyLeg": {
    "routeId": "6b15d441c5d9884257678556",
    "boardStopId": "6b15d441c5d9884257678551",
    "alightStopId": "6b15d441c5d9884257678554"
  },
  "fare": {
    "fareLkr": 110,
    "currency": "LKR",
    "sourceLabel": "BusMind hackathon example fare table",
    "isExample": true,
    "isOfficial": false
  },
  "checkIn": {
    "stopId": "6b15d441c5d9884257678551",
    "expiresAt": "2026-12-06T22:01:47.165Z",
    "waitingCount": 0
  },
  "imageCandidate": {
    "matchKind": "bus",
    "busId": "6b15d441c5d9884257678557",
    "routeId": "6b15d441c5d9884257678556",
    "confidence": "high"
  }
}
```

### Driver and conductor

```json
{
  "assignedBus": {
    "_id": "6b15d441c5d9884257678557",
    "routeId": "6b15d441c5d9884257678556",
    "gpsSharingAllowed": true
  },
  "schedule": {
    "_id": "6b15d441c5d9884257678558",
    "trip": {
      "_id": "6b15d442c5d9884257678567",
      "scheduledDepartureAt": "2026-12-07T02:30:00.000Z",
      "departureStatus": "scheduled"
    }
  },
  "acceptedPing": {
    "busId": "6b15d441c5d9884257678557",
    "verificationStatus": "live_gps_verified",
    "locationSource": "driver",
    "duplicate": false
  },
  "occupancy": {
    "busId": "6b15d441c5d9884257678557",
    "crowdLevel": "moderate",
    "availableSeats": 8
  },
  "confirmedDeparture": {
    "_id": "6b15d442c5d9884257678567",
    "departureStatus": "departed",
    "departureSource": "driver",
    "actualDepartureAt": "2026-12-06T21:31:47.325Z"
  }
}
```

### Authority

```json
{
  "reviewedIncident": {
    "_id": "6b15d4432e3fc62a1e4932f8",
    "status": "resolved",
    "resolvedAt": "2026-12-06T21:31:47.384Z"
  },
  "reviewedHazard": {
    "_id": "6b15d4432e3fc62a1e493312",
    "routeId": "6b15d441c5d9884257678556",
    "status": "cleared",
    "source": "passenger"
  },
  "escalatedFeedback": {
    "feedback": {
      "_id": "6b15d4432e3fc62a1e493301",
      "status": "reviewed"
    },
    "incidentId": "6b15d4432e3fc62a1e4933bb"
  },
  "routePerformance": {
    "_id": "6b15d441c5d9884257678556",
    "verifiedDepartures": 0,
    "delayedDepartures": 0,
    "averageDelayMinutes": null
  }
}
```

### Admin

```json
{
  "createdStop": {
    "_id": "6b15d4432e3fc62a1e4933c9",
    "name": {
      "en": "Pettah Market Demo",
      "si": "පිටකොටුව වෙළඳපොළ",
      "ta": "புறக்கோட்டை சந்தை"
    }
  },
  "createdRoute": {
    "_id": "6b15d4432e3fc62a1e4933d5",
    "routeNumber": "138X",
    "serviceType": "private"
  },
  "registeredBus": {
    "_id": "6b15d4432e3fc62a1e4933e3",
    "routeId": "6b15d441c5d9884257678556",
    "driverId": "6b15d441c5d988425767854d",
    "conductorId": "6b15d441c5d988425767854e",
    "conductorGpsEnabled": true
  },
  "scheduleTemplate": {
    "_id": "6b15d4432e3fc62a1e4933f5",
    "routeId": "6b15d441c5d9884257678556",
    "busId": "6b15d441c5d9884257678557",
    "departureTime": "19:10"
  },
  "fareTable": {
    "_id": "6b15d4432e3fc62a1e493411",
    "currency": "LKR",
    "sourceLabel": "Demo stage table",
    "isExample": true
  }
}
```

### Simulator

```json
{
  "started": {
    "enabled": true,
    "state": "running",
    "intervalMs": 4000,
    "vehicles": [
      {
        "busId": "6b15d441c5d9884257678557",
        "routeId": "6b15d441c5d9884257678556",
        "fault": null
      }
    ]
  },
  "breakdown": {
    "enabled": true,
    "state": "running",
    "intervalMs": 4000,
    "vehicles": [
      {
        "busId": "6b15d441c5d9884257678557",
        "routeId": "6b15d441c5d9884257678556",
        "fault": "breakdown"
      }
    ]
  },
  "reset": {
    "enabled": true,
    "state": "idle",
    "intervalMs": 4000,
    "vehicles": []
  }
}
```

## Differences from the proposal and earlier README

The [original design](../../docs/system-design.md) lists rewards as optional. The implementation leaves rewards and web push out. It adds feedback and hazard review writes and exposes staff assignment lookup through `GET /buses?assigned=true`. Anonymous halt check-ins are available and a supplied token must represent a passenger. Rescue opt-in requires a signed-in passenger with explicit consent. The simulator accepts example-only admin telemetry and dated departure simulation uses `?simulation=true`. Site integrations should implement the [current API reference](API_REFERENCE.md).

The design describes a session hash for anonymous halts. The backend derives that hash from the request IP and user agent, so retries from the same anonymous client can refresh the same check-in. The hazard report route accepts any active account, including authority/admin, while the proposed endpoint table names only passenger and transport staff.

The earlier README grouped operations and omitted several concrete behaviors. The detailed reference documents min/max bounds, shared IP buckets, status and assignment rules, the separate dated trip ID, optional or null response fields, and the difference between a fare route and a candidate bus. Empty arrival pages use `data.arrivals`. Nearby filters return stable registry ordering. Some alerts have incident classifications in `data.items[].type`, while hazard rows expose both the event label and `hazardType`. Current weather coverage is model-derived heavy rain, with other hazard types supplied through reports. There is no standalone weather or last-bus job endpoint.

The application sends only public summary fields through incident socket events. Review with a protected REST request to see the full incident. The existing passenger UI calls bus, halt, and image operations today. Journey and rescue pages still contain sample data, and the frontend has yet to wire signed-in staff, admin, and live socket views.
