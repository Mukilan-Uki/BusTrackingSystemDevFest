# BusMind SL Backend Handoff

> Implementation notes for the passenger app, authority dashboard, GPS simulator, and backend contributors. This document describes the proposed backend contract. The current server only implements `GET /health`.

## Product scope

The backend is the shared source of transport data for three interfaces:

- **Passenger app:** searches buses, routes, and stops; views simulated locations and ETAs; submits incident and crowd reports; asks the multilingual assistant.
- **Authority dashboard:** monitors fleet and alerts; reviews incidents; views route analytics; manages routes and buses.
- **GPS simulator:** sends protected location updates and supports start, pause, resume, reset, and fault scenarios.

The backend uses Express and MongoDB/Mongoose. Socket.IO delivers live updates. ETA and anomaly detection run in backend services. Gemini is optional and is called only from the server.

## Roles and access

| Role | Typical permissions |
|---|---|
| `passenger` | Read public transport data; submit incidents and crowd reports; use the AI assistant; manage own profile. |
| `driver` | Read assigned bus information; update assigned bus status and location; submit reports. |
| `authority` | Use dashboard and analytics; review incidents and alerts; update incident status; monitor fleet. |
| `admin` | Authority permissions plus manage users, buses, routes, stops, and simulator controls. |

Enforce permissions in API middleware and service logic. Never accept a role sent by the client as proof of access.

## MongoDB collections

Use Mongoose timestamps (`createdAt`, `updatedAt`) on mutable records. Store references as MongoDB ObjectIds. Validate enum values and required fields in schemas and request validators.

### `User`

- `name: String`, `email: String` (required, unique, normalized), `passwordHash: String`.
- `role: passenger | driver | authority | admin`; `preferredLanguage: en | si | ta`; `isActive: Boolean`; optional `lastLoginAt: Date`.
- Never include `passwordHash` in API responses.

### `Route`

- `routeNumber: String`, `name: String`, `operator: String`, `province: String`, `district: String`.
- `stops: [{ stopId: ObjectId, sequence: Number, distanceFromStartKm: Number }]`, ordered by `sequence`.
- `polyline: [[Number]]` for route geometry, with coordinate order documented and consistent across the app.
- `estimatedDurationMinutes: Number`, `isActive: Boolean`.
- A route references stops through the ordered embedded `stops` array; do not create a separate collection for this prototype.

### `Stop`

- `name: { en: String, si: String, ta: String }`.
- `location: { type: Point, coordinates: [longitude, latitude] }`.
- `district: String`, `province: String`, `isActive: Boolean`.

### `Bus`

- `busNumber: String` (unique), `registrationNumber: String` (unique), `operator: String`.
- `routeId: ObjectId` (current assigned route); optional `driverId: ObjectId`.
- `capacity: Number`; `currentStatus: active | delayed | stopped | breakdown | offline`.
- `crowdLevel: low | moderate | crowded | unknown`.
- `latestLocation: { type: Point, coordinates: [longitude, latitude] }`; `speedKmh: Number`; `heading: Number`; `locationRecordedAt: Date`.
- `locationSource: simulator | device | admin`; `isSimulation: Boolean`.

### `GPSLog`

- `busId: ObjectId`, `routeId: ObjectId`, `location: Point`, `speedKmh: Number`, `heading: Number`.
- `recordedAt: Date` (time reported by source), `receivedAt: Date` (time accepted by backend), `source: simulator | device | admin`.
- Keep the latest snapshot on `Bus` for fast reads and append each accepted ping to `GPSLog` for history and anomaly checks.

### `Incident`

- Optional `busId: ObjectId`, `routeId: ObjectId`, `reportedBy: ObjectId`; `assignedTo: ObjectId` for authority workflow.
- `type: breakdown | overcrowding | delay | route_deviation | unsafe_driving | gps_loss | other`.
- `description: String`, `source: passenger | driver | system`, `severity: low | medium | high | critical`.
- Optional `location: Point`; `status: open | acknowledged | investigating | resolved | rejected`.
- Optional `aiSummary: String`, `resolutionNotes: String`, `resolvedAt: Date`.
- AI classification is advisory. An authority member confirms severity and resolution.

### `CrowdReport`

- `busId: ObjectId`, optional `routeId: ObjectId`, `reportedBy: ObjectId`.
- `level: low | moderate | crowded`, `expiresAt: Date`.
- Only unexpired reports contribute to the current crowd level.

### `Schedule`

- `routeId: ObjectId`, optional `busId: ObjectId`, `departureTime: String` (local time), `operatingDays: [String]`.
- `estimatedDurationMinutes: Number`, `isActive: Boolean`.
- All seeded schedules are prototype examples, not official timetables.

### Recommended indexes

- Unique: `User.email`, `Bus.busNumber`, `Bus.registrationNumber`.
- Lookups: `Bus.routeId`; `Incident.status + createdAt`; `Incident.busId + createdAt`; `CrowdReport.busId + expiresAt`; `Schedule.routeId + isActive`.
- History: `GPSLog.busId + recordedAt` descending and `GPSLog.routeId + recordedAt`.
- Geospatial: `Stop.location` and `Bus.latestLocation` as `2dsphere` indexes.
- For searches, index route number/name and stop names in English, Sinhala, and Tamil.

## API contract

- Base path: `/api/v1`; health check remains `GET /health`.
- Protected requests use `Authorization: Bearer <accessToken>`.
- Use ISO 8601 timestamps in UTC. Use GeoJSON coordinate order `[longitude, latitude]` internally and in API payloads.
- List endpoints accept bounded pagination (`page`, `limit`) and stable sorting. Document filters and maximum page size.
- Location, map, and ETA responses include `isSimulation`, a source timestamp, and a freshness or confidence value.
- Use consistent JSON responses. Success: `{ "success": true, "data": ... }`. Error: `{ "success": false, "error": { "code": "...", "message": "...", "details": ... } }`.
- Return `400` for invalid input, `401` for missing/invalid authentication, `403` for insufficient role, `404` for missing resources, `409` for duplicate/conflicting writes, and `429` for rate limits.

## Endpoint proposal

All paths below are prefixed with `/api/v1` except `/health`.

### Authentication and profile

| Method and path | Access | Purpose |
|---|---|---|
| `POST /auth/register` | Public | Create a passenger account. |
| `POST /auth/login` | Public, rate-limited | Verify credentials and issue a token. |
| `GET /auth/me` | Signed in | Return the current user's public profile and role. |
| `PATCH /auth/profile` | Signed in | Update the user's name or preferred language. |

### Buses, routes, and stops

| Method and path | Access | Purpose |
|---|---|---|
| `GET /buses` | Public | Search/filter buses by route, operator, status, or location. |
| `GET /buses/nearby` | Public | Find buses within a coordinate/radius search. |
| `GET /buses/:id` | Public | Return bus details and latest location snapshot. |
| `GET /buses/:id/location` | Public | Return latest location, timestamp, and simulation flag. |
| `GET /buses/:id/history` | Public | Return bounded GPS history for a time window. |
| `GET /buses/:id/eta` | Public | Return arrival estimates for upcoming stops. |
| `GET /buses/:id/crowding` | Public | Return the latest valid crowd level and report time. |
| `POST /buses/:id/location` | Driver/device/simulator auth | Accept a validated GPS ping. |
| `PATCH /buses/:id/status` | Assigned driver/authority/admin | Change a bus's operational status. |
| `GET /routes` | Public | Search/filter active routes. |
| `GET /routes/:id` | Public | Return route details and ordered stops. |
| `GET /routes/:id/buses` | Public | Return buses currently assigned to the route. |
| `GET /routes/:id/stops` | Public | Return the ordered stop list. |
| `GET /stops` | Public | Search multilingual stop names or find nearby stops. |
| `GET /stops/:id` | Public | Return stop details. |
| `GET /stops/:id/arrivals` | Public | Return predicted arrivals at this stop. |

Register `/buses/nearby` before `/buses/:id` in Express so `nearby` is not treated as an ID.

### Reports and authority dashboard

| Method and path | Access | Purpose |
|---|---|---|
| `POST /incidents` | Signed-in user | Submit an incident report. |
| `GET /incidents` | Public summary; authority full details | Filter reports by route, bus, type, status, and time. |
| `GET /incidents/:id` | Public summary; authority full details | Read a report. |
| `PATCH /incidents/:id/status` | Authority/admin | Acknowledge, investigate, resolve, or reject with notes. |
| `POST /crowd-reports` | Passenger/driver | Submit an expiring crowd report. |
| `GET /dashboard/overview` | Authority/admin | Fleet and incident counts. |
| `GET /dashboard/fleet` | Authority/admin | Filterable fleet snapshot. |
| `GET /dashboard/alerts` | Authority/admin | Open passenger and system alerts. |
| `GET /dashboard/analytics` | Authority/admin | Aggregate metrics over a selected period. |
| `GET /dashboard/delays` | Authority/admin | Current and historical delay metrics. |
| `GET /dashboard/route-performance` | Authority/admin | Route performance summaries. |

### AI, simulator, and administration

| Method and path | Access | Purpose |
|---|---|---|
| `POST /ai/assistant` | Public, rate-limited | Answer transport questions in English, Sinhala, or Tamil using verified backend data. |
| `POST /ai/classify-incident` | Signed in, rate-limited | Suggest incident category/severity for human review. |
| `POST /ai/explain-alert/:id` | Authority/admin, rate-limited | Explain a stored alert using verified fields. |
| `POST /ai/route-insights` | Authority/admin, rate-limited | Summarize calculated route metrics. |
| `GET /simulator/status` | Authority/admin | Read simulator state and configuration. |
| `POST /simulator/start` | Admin | Start a simulation. |
| `POST /simulator/pause` | Admin | Pause a simulation. |
| `POST /simulator/resume` | Admin | Resume a paused simulation. |
| `POST /simulator/reset` | Admin | Reset to the configured initial state. |
| `POST /simulator/events` | Admin | Trigger a breakdown, stoppage, deviation, or GPS-loss scenario. |
| `POST /admin/buses`, `PATCH /admin/buses/:id` | Admin | Create or update bus records and assignments. |
| `POST /admin/routes`, `PATCH /admin/routes/:id` | Admin | Create or update routes and their ordered stops. |
| `POST /admin/stops`, `PATCH /admin/stops/:id` | Admin | Create or update stop records. |
| `GET /admin/users`, `PATCH /admin/users/:id` | Admin | Search users and update allowed role/account state. |

## Live updates

- Rooms: `bus:<busId>` and `route:<routeId>`. Authenticate Socket.IO connections and validate each room subscription on the server.
- Server events: `bus:location`, `bus:status`, `bus:eta`, `incident:new`, `incident:updated`, `crowding:updated`.
- Event payloads include `eventId`, entity IDs, `occurredAt`, and a schema version. Clients treat events as updates and refetch REST data after reconnecting.
- Clients may request `room:join` and `room:leave`; they cannot publish authoritative location or incident events directly.

## Main backend workflows

### GPS ping

1. Authenticate the driver, device, or simulator and validate bus assignment, coordinates, timestamp, and rate limit.
2. Update `Bus.latestLocation` and append a `GPSLog` record.
3. Recalculate ETAs from the bus's route, ordered stops, recent positions, speed, and GPS freshness.
4. Run rule-based checks for stoppage, route deviation, breakdown, and GPS loss. Store any newly detected alert as a system `Incident`.
5. Emit location, ETA, status, and incident events to the relevant rooms.

### Passenger report

1. Validate and store the passenger report with `source=passenger` and an open status.
2. Optionally request AI classification and keep its result as a suggestion.
3. Notify authority clients. An authority user confirms the category/severity and closes the report with resolution notes.

### AI assistant

1. Validate the question and requested language, then call Gemini from the server.
2. Expose narrow read-only tools for buses, routes, stops, arrivals, crowd reports, and active incidents.
3. Return the answer with source timestamps and simulated-data context. If Gemini is unavailable, return a clear service error while normal search and tracking remain available.

## Security and implementation notes

- Hash passwords with bcrypt; sign JWTs with a server-only secret. Add authentication and AI rate limits, Helmet, strict CORS, and request validation.
- GPS ingestion and simulator controls must be protected. Restrict simulator controls to development/demo use in production deployments.
- Keep Gemini keys server-side. Do not return raw provider errors, secrets, password hashes, or private user data.
- Use backend calculations and stored records as the source for dashboard values. AI text does not make operational changes.
- Clearly label simulated bus positions and example schedules in all client interfaces.

## Team integration checklist

- **Backend:** publish the base URL, endpoint request/response shapes, role requirements, Socket.IO event payloads, and seeded demo accounts without hardcoded passwords.
- **Passenger app:** use public endpoints for searches and map data; show simulation and GPS freshness indicators; use authenticated requests for reports and profile updates.
- **Authority dashboard:** use protected dashboard and incident endpoints; subscribe to authorized route/bus rooms; use status update APIs for reviews.
- **Simulator:** send telemetry only through the protected ingestion endpoint; use simulator control endpoints for scenarios; identify all generated pings as simulated.
- **All clients:** handle loading, empty, stale GPS, API errors, and Gemini-unavailable states; use the common response and timestamp conventions above.
