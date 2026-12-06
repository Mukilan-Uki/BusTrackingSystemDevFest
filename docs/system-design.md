# BusMind SL System Design and Backend Handoff

> Proposed implementation contract for the backend team. The current server only implements `GET /health`; endpoints and schemas below are planned, not already available.

## Scope sources and decisions

- The R&D report is the product reference for the PWA, trilingual search, QR-linked bus-halt access, multi-source telemetry, last-bus rescue, weather hazards, and passenger, driver/conductor, and administrator workflows.
- The product owner has added **bus identification from a user-uploaded still image**. This is an upload form in the website; the app must not capture or stream live camera/video from inside a bus.
- GPS tracking is a separate data path. An uploaded image may help identify a registered bus or route, but it must never establish or update a bus location.
- Sample schedules, fares, bus positions, and AI matches must be labeled as examples or estimates until verified data sources are connected.

## Product scope

The backend is the shared source of transport data for these interfaces:

- **Passenger PWA:** trilingual route/fare search, live bus and halt arrivals, QR-at-halt entry, bus verification, crowd/safety information, alerts, reports, last-bus rescue, weather hazards, and the uploaded-image bus finder.
- **Driver/conductor dashboard:** assigned route and bus, opt-in GPS broadcast, occupancy/status updates, offline ping buffering, and route hazard warnings.
- **Administrator control center:** fleet, routes, stops, schedules, and fare registry; live operations and rescue monitoring; incident review and analytics.
- **GPS simulator:** protected development/demo tool for simulated telemetry and fault scenarios. It is not a passenger-facing page.

Frontend features should be separate routes/pages, while sharing authenticated backend resources. The backend uses Express and MongoDB/Mongoose. Socket.IO delivers updates. ETA, bus verification, last-bus risk, and anomaly checks run in backend services. Gemini and weather services are called only from the server.

## Roles and access

| Role | Typical permissions |
|---|---|
| `passenger` | Read public transport data; submit incidents and crowd reports; use the AI assistant; manage own profile. |
| `driver` | Read assigned bus information; share location while on an assigned trip; update status and occupancy; submit reports. |
| `conductor` | Read assigned trip information; update occupancy/status and submit reports. GPS sharing is optional and permission-controlled. |
| `authority` | Use dashboard and analytics; review incidents and alerts; update incident status; monitor fleet. |
| `admin` | Authority permissions plus manage users, buses, routes, stops, schedules, fare tables, and simulator controls. |

Enforce permissions in API middleware and service logic. Never accept a role sent by the client as proof of access.

## MongoDB collections

Use Mongoose timestamps (`createdAt`, `updatedAt`) on mutable records. Store references as MongoDB ObjectIds. Validate enum values and required fields in schemas and request validators.

### `User`

- `name: String`, `email: String` (required, unique, normalized), `passwordHash: String`.
- `role: passenger | driver | conductor | authority | admin`; `preferredLanguage: en | si | ta`; `isActive: Boolean`; optional `lastLoginAt: Date`.
- Never include `passwordHash` in API responses.

### `Route`

- `routeNumber: String`, `name: String`, `operator: String`, `province: String`, `district: String`.
- `serviceType: sltb | private | semi_luxury | luxury | expressway | other`.
- `stops: [{ stopId: ObjectId, sequence: Number, distanceFromStartKm: Number, fareStageFromStart: Number }]`, ordered by `sequence`.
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
- `capacity: Number`; `currentStatus: active | delayed | stopped | breakdown | offline | short_turned`.
- `crowdLevel: low | moderate | crowded | unknown`.
- `latestLocation: { type: Point, coordinates: [longitude, latitude] }`; `speedKmh: Number`; `heading: Number`; `locationRecordedAt: Date`.
- `locationSource: driver | conductor | passenger_copilot | simulator | admin`; `isSimulation: Boolean`.
- The public verification badge is derived from the latest accepted source and its freshness: `live_gps_verified | crowd_pinged | timetable_estimate | unknown`. Do not trust a client-supplied verification status.

### `GPSLog`

- `busId: ObjectId`, `routeId: ObjectId`, `location: Point`, `speedKmh: Number`, `heading: Number`.
- `recordedAt: Date` (time reported by source), `receivedAt: Date` (time accepted by backend), `source: driver | conductor | passenger_copilot | simulator | admin`.
- Keep the latest snapshot on `Bus` for fast reads and append each accepted ping to `GPSLog` for history and anomaly checks.

### `Incident`

- Optional `busId: ObjectId`, `routeId: ObjectId`, `reportedBy: ObjectId`; `assignedTo: ObjectId` for authority workflow.
- `type: breakdown | overcrowding | delay | route_deviation | unsafe_driving | gps_loss | halt_dwell | short_turn | last_bus_risk | flood | landslide | road_closure | traffic | strike | other`.
- `description: String`, `source: passenger | driver | conductor | authority | weather_api | system`, `severity: low | medium | high | critical`.
- Optional `location: Point`; `status: open | acknowledged | investigating | resolved | rejected`.
- Optional `aiSummary: String`, `resolutionNotes: String`, `resolvedAt: Date`.
- AI classification is advisory. An authority member confirms severity and resolution.

### `CrowdReport`

- `busId: ObjectId`, optional `routeId: ObjectId`, optional `reportedBy: ObjectId`.
- `level: low | moderate | crowded`, `source: passenger | driver | conductor | system`, `expiresAt: Date`.
- Only unexpired reports contribute to the current crowd level.

### `Schedule`

- `routeId: ObjectId`, optional `busId: ObjectId`, `departureTime: String` (local time), `operatingDays: [String]`, `tripOrder: Number`.
- `estimatedDurationMinutes: Number`, `isActive: Boolean`.
- All seeded schedules are prototype examples, not official timetables.

### `ScheduledTrip`

- One dated departure instance created from a `Schedule`: `scheduleId: ObjectId`, `routeId: ObjectId`, optional `busId: ObjectId`.
- `scheduledDepartureAt: Date`, optional `actualDepartureAt: Date`, `departureStatus: scheduled | departed | cancelled | unknown`.
- `departureSource: driver | conductor | gps_rule | authority | simulator`, optional `lastVerifiedAt: Date`.
- The last-bus monitor evaluates these dated records, not just a recurring timetable template.

### `FareTable`

- `serviceType: String`, optional `operator: String`, `currency: LKR`.
- `stages: [{ stage: Number, fareLkr: Number }]`, `effectiveFrom: Date`, optional `effectiveTo: Date`.
- `sourceLabel: String`, `isOfficial: Boolean`, `isExample: Boolean`.
- Calculate a fare from the route's origin/destination fare stages and the active fare table. Never label seeded or unverified fares as official NTC fares.

### `HaltCheckIn`

- `stopId: ObjectId`, optional `routeId: ObjectId`, `createdAt: Date`, `expiresAt: Date`.
- Optional `userId: ObjectId`; otherwise store a rate-limited anonymous session hash rather than a public identity.
- `rescueOptIn: Boolean` records explicit consent to be counted for a shared rescue option. Public responses expose counts only, never a passenger list.

### `RewardLedger` (prototype phase, optional)

- `userId: ObjectId`, `sourceEventId: ObjectId`, `points: Number`, `reason: String`, `createdAt: Date`.
- Award points only for accepted, abuse-checked co-pilot contributions. Enforce a unique source event so retries cannot award points twice. Points are prototype rewards, not money or fare credit.

### `AlertSubscription`

- `userId: ObjectId`, one or more `routeId`, `busId`, or `stopId` references, `eventTypes: [String]`, `isActive: Boolean`.
- Store a push token only if web push is implemented and the passenger grants permission. Otherwise use authenticated Socket.IO subscriptions and client-side proximity reminders.

### `ServiceFeedback`

- Optional `busId: ObjectId`, `routeId: ObjectId`, `reportedBy: ObjectId`; `rating: Number` (1–5); optional `comment: String`.
- `status: open | reviewed | closed`; keep feedback separate from operational incidents, but allow an admin to escalate it into an incident.

### `RouteHazard`

- `type: flood | landslide | road_closure | heavy_rain | other`, optional `routeId: ObjectId`, `location: Point`.
- `severity: low | medium | high | critical`, `source: weather_api | passenger | driver | authority | system`.
- `description: String`, `observedAt: Date`, `expiresAt: Date`, `status: active | cleared | unverified`.
- Weather API signals and user reports remain distinguishable; AI summaries do not verify a hazard.

### `RescuePlan`

- `incidentId: ObjectId`, `originStopId: ObjectId`, `destinationStopId: ObjectId`, `createdAt: Date`, `expiresAt: Date`.
- `options: [{ legs: [{ routeId: ObjectId, boardStopId: ObjectId, alightStopId: ObjectId }], estimateMinutes: Number, fareLkr: Number, sourceConfidence: String }]`.
- Include aggregated opt-in waiting counts where relevant. Do not include commuter identities or automatically arrange/pay for private rides.

### Uploaded bus images

Bus-identification uploads are **not** a persistent collection. Process an individual still image in memory, return candidate matches against registered `Bus` and `Route` records, then discard the image. Do not add image-derived coordinates to `Bus`, `GPSLog`, or rescue data.

### Recommended indexes

- Unique: `User.email`, `Bus.busNumber`, `Bus.registrationNumber`.
- Lookups: `Bus.routeId`; `Incident.status + createdAt`; `Incident.busId + createdAt`; `CrowdReport.busId + expiresAt`; `HaltCheckIn.stopId + expiresAt`; `RouteHazard.routeId + status + expiresAt`; `Schedule.routeId + isActive`; `ScheduledTrip.routeId + scheduledDepartureAt`; `FareTable.serviceType + effectiveFrom`.
- History: `GPSLog.busId + recordedAt` descending and `GPSLog.routeId + recordedAt`.
- Geospatial: `Stop.location` and `Bus.latestLocation` as `2dsphere` indexes.
- For searches, index route number/name and stop names in English, Sinhala, and Tamil.

## API contract

- Base path: `/api/v1`; health check remains `GET /health`.
- Protected requests use `Authorization: Bearer <accessToken>`.
- Use ISO 8601 timestamps in UTC. Use GeoJSON coordinate order `[longitude, latitude]` internally and in API payloads.
- List endpoints accept bounded pagination (`page`, `limit`) and stable sorting. Document filters and maximum page size.
- Location, map, and ETA responses include `isSimulation`, `locationSource`, a source timestamp, freshness, and a server-derived verification status. Identify timetable and simulated values explicitly.
- Accept uploaded bus images only through the image-identification endpoint below. Require a single JPEG, PNG, or WebP still image, with a proposed 5 MB limit; reject video and other content. Never expose a camera/video-stream endpoint for this feature.
- Image identification responses are candidate registry matches with a confidence band. They do not prove the bus is currently at a location or running the recognized route.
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
| `GET /profile/rewards` | Passenger | Return the passenger's reward balance and bounded ledger history, when rewards are enabled. |
| `GET /alerts` | Passenger | Return current alerts for the signed-in passenger's subscriptions. |
| `POST /alert-subscriptions` | Passenger | Subscribe to a bus, route, or stop alert and selected event types. |
| `DELETE /alert-subscriptions/:id` | Passenger | Remove one of the passenger's own alert subscriptions. |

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
| `POST /buses/:id/location` | Assigned driver/conductor/simulator auth | Accept a validated GPS ping. |
| `POST /telemetry/copilot` | Passenger, explicit opt-in | Accept a short-lived passenger co-pilot GPS ping for a selected bus; enforce consent and rate limits. |
| `PATCH /buses/:id/status` | Assigned driver/conductor/authority/admin | Change a bus's operational status. |
| `PATCH /buses/:id/occupancy` | Assigned driver/conductor/authority/admin | Update available-seat/crowding status. |
| `POST /trips/:id/departure` | Assigned driver/conductor/authority/simulator | Confirm departure, cancellation, or unknown status for an assigned dated trip. |
| `GET /routes` | Public | Search/filter active routes. |
| `GET /journeys/search?origin=&destination=&via=&language=` | Public | Find direct or multi-leg journeys by stop, town, or landmark, with route legs, transfer stops, estimates, and fare source labels. Support English, Sinhala, Tamil, and common Singlish/Tanglish aliases. |
| `GET /routes/:id` | Public | Return route details and ordered stops. |
| `GET /routes/:id/buses` | Public | Return buses currently assigned to the route. |
| `GET /routes/:id/schedules` | Public | Return timetable templates and whether each departure has a verified dated trip instance. |
| `GET /routes/:id/stops` | Public | Return the ordered stop list. |
| `GET /routes/:id/fare?fromStopId=&toStopId=` | Public | Calculate an LKR fare from the active fare-stage table and route stop stages; mark sample/unverified values. |
| `GET /routes/:id/hazards` | Public | Return active hazards on a route with source, severity, and expiry. |
| `GET /stops` | Public | Search multilingual stop names or find nearby stops. |
| `GET /stops/:id` | Public | Return stop details. |
| `GET /stops/:id/arrivals` | Public | Return predicted arrivals at this stop. |
| `POST /stops/:id/check-ins` | Passenger, rate-limited | Record an expiring halt check-in and optional explicit rescue opt-in. |
| `GET /hazards/nearby` | Public | Return active hazards near a stop or coordinate. |
| `POST /hazard-reports` | Signed-in passenger/driver/conductor | Report a flood, landslide, closure, or other road hazard for review. |
| `GET /rescue/risks` | Public | Return relevant last-bus risk alerts for a stop/route. |
| `GET /rescue/options` | Public, rate-limited | Calculate alternative transit legs for an origin/destination when a last-bus risk is active. |
| `POST /rescue/opt-ins` | Passenger, signed-in | Opt in to be counted for a shared-halt rescue option; return aggregate counts only. |

Register `/buses/nearby` before `/buses/:id` in Express so `nearby` is not treated as an ID.

The `verificationStatus` in arrivals/location responses is derived from validated telemetry freshness and source. Return one of `live_gps_verified`, `crowd_pinged`, `timetable_estimate`, or `unknown`, with the matching source/timestamp. A timetable estimate or simulated ping must never appear as verified live GPS.

### Reports and authority dashboard

| Method and path | Access | Purpose |
|---|---|---|
| `POST /incidents` | Signed-in passenger/driver/conductor | Submit an incident report. |
| `POST /feedback` | Signed-in user | Submit a service rating/comment separately from an operational incident. |
| `GET /incidents` | Public summary; authority full details | Filter reports by route, bus, type, status, and time. |
| `GET /incidents/:id` | Public summary; authority full details | Read a report. |
| `PATCH /incidents/:id/status` | Authority/admin | Acknowledge, investigate, resolve, or reject with notes. |
| `POST /crowd-reports` | Passenger/driver/conductor | Submit an expiring crowd report. |
| `GET /dashboard/overview` | Authority/admin | Fleet and incident counts. |
| `GET /dashboard/fleet` | Authority/admin | Filterable fleet snapshot. |
| `GET /dashboard/alerts` | Authority/admin | Open passenger and system alerts. |
| `GET /dashboard/analytics` | Authority/admin | Aggregate metrics over a selected period. |
| `GET /dashboard/delays` | Authority/admin | Current and historical delay metrics. |
| `GET /dashboard/route-performance` | Authority/admin | Route performance summaries. |
| `GET /dashboard/rescue-risks` | Authority/admin | Monitor predicted last-bus cancellations and active rescue plans. |
| `GET /dashboard/hazards` | Authority/admin | Review active weather and road hazards. |
| `GET /dashboard/feedback` | Authority/admin | Review ratings and escalate a complaint into an incident when needed. |

### AI, simulator, and administration

| Method and path | Access | Purpose |
|---|---|---|
| `POST /ai/assistant` | Public, rate-limited | Answer transport questions in English, Sinhala, or Tamil using verified backend data. |
| `POST /ai/classify-incident` | Signed in, rate-limited | Suggest incident category/severity for human review. |
| `POST /ai/explain-alert/:id` | Authority/admin, rate-limited | Explain a stored alert using verified fields. |
| `POST /ai/route-insights` | Authority/admin, rate-limited | Summarize calculated route metrics. |
| `POST /ai/identify-bus-image` | Public, rate-limited, multipart image | Identify likely bus/route text from one user-uploaded still image and match candidates against the registry. Never accept video or live camera data. |
| `POST /ai/translate-incident` | Signed-in user, rate-limited | Translate a passenger report between English, Sinhala, and Tamil while retaining the original text. |
| `GET /simulator/status` | Authority/admin | Read simulator state and configuration. |
| `POST /simulator/start` | Admin | Start a simulation. |
| `POST /simulator/pause` | Admin | Pause a simulation. |
| `POST /simulator/resume` | Admin | Resume a paused simulation. |
| `POST /simulator/reset` | Admin | Reset to the configured initial state. |
| `POST /simulator/events` | Admin | Trigger a breakdown, stoppage, deviation, or GPS-loss scenario. |
| `POST /admin/buses`, `PATCH /admin/buses/:id` | Admin | Create or update bus records and assignments. |
| `POST /admin/routes`, `PATCH /admin/routes/:id` | Admin | Create or update routes and their ordered stops. |
| `POST /admin/stops`, `PATCH /admin/stops/:id` | Admin | Create or update stop records. |
| `POST /admin/schedules`, `PATCH /admin/schedules/:id` | Admin | Create or update scheduled departures and operating calendars. |
| `POST /admin/fares`, `PATCH /admin/fares/:id` | Admin | Maintain fare-stage tables with effective dates, source, and official/example status. |
| `GET /admin/users`, `PATCH /admin/users/:id` | Admin | Search users and update allowed role/account state. |

### Uploaded bus image identification

`POST /api/v1/ai/identify-bus-image` accepts `multipart/form-data` with one `image` file and an optional `language` (`en`, `si`, `ta`). The browser selects and uploads a still image; do not add a `getUserMedia`, camera-stream, or video-upload path for this feature.

Request validation:

- Accept JPEG, PNG, and WebP only; enforce the 5 MB limit from the API contract and verify the decoded file type rather than trusting the filename or multipart MIME header.
- Reject empty, corrupt, oversized, or non-image uploads with `400`. Rate-limit public requests and enforce a reasonable image dimension limit.
- Strip EXIF metadata before sending the image to the vision provider. Do not log image bytes or persist the uploaded image.

Processing and response:

1. Send the image to the server-side vision service (Gemini, with its key held only on the server) to read visible bus identifiers such as a bus number or route board. Restrict analysis to vehicle/route clues; do not identify passengers or drivers or return personal attributes.
2. Match the extracted clues only against existing `Bus` and `Route` records. Never create a registry record from model output.
3. Return a match status and a short, bounded candidate list. Example response:

```json
{
  "success": true,
  "data": {
    "matchStatus": "matched",
    "candidates": [
      {
        "matchKind": "bus",
        "busId": "<id>",
        "busNumber": "NB-1234",
        "routeId": "<id>",
        "routeNumber": "138",
        "operator": "Example operator",
        "confidence": "medium",
        "matchedFields": ["bus_number", "route_board"]
      }
    ],
    "applicationImageRetained": false
  }
}
```

Each candidate has `matchKind: bus | route`; bus identifiers are present only for an exact registry bus match, while a visible route board may return a route-only candidate. `matchStatus` is `matched` for a strong registry match, `candidate` for one or more uncertain candidates, and `not_found` when no useful registry match is available. Confidence is `high`, `medium`, or `low`, assigned by server-side policy rather than copied from unrestricted model text. The UI must allow manual route/bus search and passenger confirmation. A registry match is not proof of the bus's current route or location; the client must fetch live status separately, and that status must use validated telemetry with its own source and timestamp. Image results never modify bus assignments, GPS, ETAs, or incident state.

Uploaded images are processed transiently and discarded after the response. Persist neither image data nor a public URL. Before enabling the vision provider, the backend owner must review its data-retention configuration for this feature. Keep model/provider errors out of client responses and logs; return a normal service error if vision is unavailable.

## Live updates

- Rooms: `bus:<busId>` and `route:<routeId>`. Authenticate Socket.IO connections and validate each room subscription on the server.
- Server events: `bus:location`, `bus:verification`, `bus:status`, `bus:occupancy`, `bus:eta`, `incident:new`, `incident:updated`, `crowding:updated`, `hazard:new`, `hazard:cleared`, `rescue:risk`, `rescue:options`.
- Event payloads include `eventId`, entity IDs, `occurredAt`, and a schema version. Clients treat events as updates and refetch REST data after reconnecting.
- Clients may request `room:join` and `room:leave`; they cannot publish authoritative location or incident events directly.

## Main backend workflows

### GPS ping

1. Authenticate the driver, conductor, or simulator; validate bus assignment, coordinates, reported timestamp, source, and rate limit. Passenger co-pilot pings require explicit opt-in and a selected bus.
2. Reject out-of-order, impossible-speed, or duplicate pings. Update `Bus.latestLocation` and append `GPSLog` only after validation.
3. Recalculate ETAs from route stops, recent accepted positions, halt dwell, and GPS freshness.
4. Run rule-based stoppage, route-deviation, short-turn, breakdown, and GPS-loss checks. Store alerts as incidents and mark unverified signals distinctly.
5. Derive bus verification status from source and freshness; emit location, verification, ETA, status, and incident events to authorized rooms.

Drivers may buffer pings on-device during signal loss and resend them with original `recordedAt` values. The server validates ordering and deduplicates by a client-generated ping ID. Buffered/stale pings must not be presented as current live GPS.

### Passenger report

1. Validate and store the passenger report with `source=passenger` and an open status.
2. Optionally request AI classification and keep its result as a suggestion.
3. Notify authority clients. An authority user confirms the category/severity and closes the report with resolution notes.

### AI assistant

1. Validate the question and requested language, then call Gemini from the server.
2. Expose narrow read-only tools for buses, routes, stops, arrivals, crowd reports, and active incidents.
3. Return the answer with source timestamps and simulated-data context. If Gemini is unavailable, return a clear service error while normal search and tracking remain available.

### Last-bus rescue

1. A scheduled-trip monitor checks the final departures on each route during the evening window. The R&D proposal suggests monitoring after 6:30 PM and checking for a missed departure 15 minutes after schedule; keep both values configurable rather than embedding them in code.
2. If a departure is not verified, create a `last_bus_risk` incident and notify affected stops/routes. Distinguish confirmed cancellation, predicted risk, timetable-only, and unknown states.
3. Calculate alternative transit legs from route/stops and active verified service data. AI may explain options, but deterministic route/fare services validate every leg and amount.
4. Include aggregated halt check-ins only. Shared-ride/micro-pool options require passenger opt-in and must not expose identities or imply a ride has been booked.

### Weather and route hazards

1. Ingest weather observations from the configured weather provider and accept passenger/driver/authority road reports.
2. Match observations to route geometry, create or update `RouteHazard`, and set a clear source, confidence/review status, and expiry.
3. Send warnings to relevant passenger and driver route rooms. Never present an AI summary as independent hazard verification.

### Uploaded bus image

1. Receive one user-selected still image through `POST /ai/identify-bus-image`; validate and strip metadata.
2. Run server-side visual text/identifier extraction and match candidates to the bus/route registry.
3. Return candidates and confidence, or `not_found`; discard the image. Do not create or update a bus, GPS ping, route assignment, or incident from this result.
4. If the passenger selects a matched bus, fetch live status from the normal bus endpoint and display its independent telemetry source/freshness. The photo is not treated as real-time tracking.

## Security and implementation notes

- Hash passwords with bcrypt; sign JWTs with a server-only secret. Add authentication and AI rate limits, Helmet, strict CORS, and request validation.
- GPS ingestion, driver assignment, opt-in passenger co-pilot pings, and simulator controls must be protected and rate-limited. Restrict simulator controls to development/demo use in production deployments.
- Validate uploaded image content, size, and dimensions on the server; strip EXIF; rate-limit image analysis; do not persist uploads or expose provider URLs. Keep AI provider keys server-side.
- Do not accept GPS coordinates, verification status, confidence, bus assignment, or fare values as authoritative merely because a client or AI model supplied them. Validate against assigned devices, registry, route graph, freshness, and effective fare tables.
- Preserve explicit consent for passenger co-pilot tracking and shared rescue opt-in. Public APIs return aggregates, not passenger identities.
- Keep Gemini keys server-side. Do not return raw provider errors, secrets, password hashes, or private user data.
- Use backend calculations and stored records as the source for dashboard values. AI text does not make operational changes.
- Clearly label `live_gps_verified`, `crowd_pinged`, `timetable_estimate`, `unknown`, simulated locations, and example/unverified schedules and fares in all client interfaces.

## Backend implementation order

This order follows the R&D report's phases and keeps the frontend/API work unblocked:

1. **Core data contract:** User roles, routes/stops/buses, schedules/fare tables, seed data, auth, multilingual journey search, and shared response/error shapes.
2. **Tracking:** assigned driver/conductor GPS, passenger co-pilot opt-in, stop check-ins, occupancy, GPS validation/freshness, ETA, and Socket.IO events.
3. **AI and Safe-Transit Guardian:** last-bus risk, rescue options, hazard ingestion, incident classification, multilingual assistant, and `POST /ai/identify-bus-image`. Image identification depends on a seeded bus/route registry and server-side vision credentials.
4. **Operations and pilot:** admin review workflows, fleet/route/fare management, analytics, simulator scenarios, and validation of last-bus, short-turn, GPS-loss, and hazard cases.

Keep each API slice independently usable with sample data. Mark seeded timetables/fares/coordinates as prototype data until an official source is verified.

## Team integration checklist

- **Backend:** publish the base URL, endpoint request/response shapes, multipart image limits, role requirements, Socket.IO payloads, fare-table provenance, and seeded demo accounts without hardcoded passwords.
- **Passenger app:** use journey, fare, bus, halt, hazard, and rescue endpoints; show GPS verification/freshness; upload one selected still image only for bus identification; handle ambiguous/no-match results with manual search. Do not request camera or video permissions.
- **Driver/conductor app:** use assigned-trip endpoints for location, occupancy, status, and hazard warnings; buffer GPS locally only with consent and replay original timestamps after reconnect.
- **Admin console:** use protected dashboard, fleet, route/stop, schedule/fare, incident, hazard, and analytics endpoints; subscribe only to authorized rooms.
- **Simulator:** send telemetry only through the protected ingestion endpoint; use simulator controls for scenarios; identify every generated ping as simulated.
- **All clients:** handle loading, empty, stale GPS, API errors, and Gemini-unavailable states; use the common response and timestamp conventions above.
