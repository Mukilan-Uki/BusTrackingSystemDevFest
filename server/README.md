# BusMind SL backend

The Express API provides the transport registry, journey search and fares, GPS and crowding, halt arrivals, reports, hazard and last-bus monitoring, staff dashboards, and passenger AI features. MongoDB stores operational data. Socket.IO publishes updates to signed-in clients.

## Frontend handoff

- [REST API reference](docs/API_REFERENCE.md) documents each operation with cURL, Fetch, and Axios examples.
- [Frontend integration guide](docs/FRONTEND_INTEGRATION.md) includes reusable clients and role-specific workflows.
- [Socket.IO reference](docs/SOCKET_REFERENCE.md) covers room authorization, event payloads, and reconnection.
- [OpenAPI 3.1 contract](docs/openapi.yaml) describes request and response schemas.

With the backend running, open [Swagger UI on port 5000](http://localhost:5000/api-docs). The raw specification is served at `/api-docs/openapi.yaml`. Sign in through the login operation, copy the returned access token into **Authorize**, and use **Try it out** on protected endpoints with the appropriate role. Swagger UI is enabled by default outside production. Set `SWAGGER_UI_ENABLED=false` to hide it, or set `SWAGGER_UI_ENABLED=true` to expose it in production. API requests from Swagger use the same authentication and validation as other clients.

Import both the [Postman collection](docs/BusMind-SL.postman_collection.json) and [local environment](docs/BusMind-SL.postman_environment.json). Select **BusMind SL Local**, set `baseUrl` to the backend origin without `/api/v1`, and enter your development credentials locally. The login script stores the appropriate role token. Registry reads and writes store returned IDs for follow-up requests.

## Run locally

Use Node.js 24 or later, npm, and a MongoDB replica set. MongoDB Atlas also supports the transactions used by the server. Use a development database for seeding.

```bash
cd server
npm ci
cp .env.example .env
node -e 'console.log(require("node:crypto").randomBytes(32).toString("hex"))'
```

Paste the generated value into `JWT_SECRET` in `.env`. Set all five `SEED_*_PASSWORD` values to local demo passwords of 8 to 72 UTF-8 bytes to use the demo registry. The seed command creates passenger, driver, conductor, authority, and admin accounts at `<role>@busmind.test`. Existing demo passwords are retained on seed retries.

To run a single-member development replica set with Docker, start the container, wait for MongoDB to start, and initialize it once. The sample URI in `.env.example` uses this replica set.

```bash
docker run --name busmind-mongo -d -p 127.0.0.1:27017:27017 mongo:8.0 --replSet rs0 --bind_ip_all
docker exec busmind-mongo mongosh --quiet --eval 'rs.initiate({_id:"rs0",members:[{_id:0,host:"127.0.0.1:27017"}]})'
docker exec busmind-mongo mongosh --quiet --eval 'db.hello().isWritablePrimary'
```

Wait until the last command prints `true`, then run:

```bash
npm run seed
npm run dev
curl --fail http://localhost:5000/health
```

Use `npm start` for a regular startup. In production set `NODE_ENV=production`, the production MongoDB URI, a distinct JWT secret, and the deployed frontend's exact origin. Provision the initial production administrator through the database operator with a bcrypt hash and an active admin role. The production seed command is disabled. Startup creates declared indexes and checks database topology before opening the HTTP listener. The initial release needs no migration script. Run a single backend process for the MVP's in-process sockets and scheduled jobs.

### Environment

| Variable | Purpose |
| --- | --- |
| `PORT`, `NODE_ENV` | HTTP port (5000 by default) and deployment mode. |
| `CLIENT_URL` | Comma-separated list of exact frontend origins. Defaults to `http://localhost:5173`. |
| `TRUST_PROXY_HOPS` | Trusted reverse proxies between the client and Express, for per-client rate limits. Defaults to 0. |
| `SWAGGER_UI_ENABLED` | Optional override for Swagger UI and the served OpenAPI file. Defaults to enabled outside production and disabled in production. |
| `MONGODB_URI` | MongoDB replica-set or sharded-cluster URI. |
| `MONGODB_DNS_SERVERS` | Optional comma-separated DNS resolver IPs for MongoDB SRV lookups. Unset it to use the operating system resolver. |
| `JWT_SECRET`, `JWT_EXPIRES_IN` | Server-side signing secret of at least 32 characters and token lifetime. Default lifetime is `7d`. |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Server-only provider key and model. The default is `gemini-3.5-flash-lite`. |
| `GEMINI_IMAGE_RETENTION_REVIEWED` | Set to `true` only after reviewing the Gemini project's data-use and retention settings for uploaded passenger or CCTV still images. |
| `WEATHER_ENABLED`, `WEATHER_INTERVAL_MS` | Enable the Open-Meteo job and set its polling interval. Defaults to off and 15 minutes. |
| `LAST_BUS_START`, `LAST_BUS_GRACE_MINUTES` | Service-local evening monitor start and minutes after departure before raising an unverified risk. Defaults to 18:30 and 15. |
| `ANOMALY_STOPPAGE_MINUTES`, `ANOMALY_GPS_LOSS_SECONDS` | Stoppage and GPS freshness thresholds. Defaults to 10 minutes and 60 seconds. |
| `SIMULATOR_ENABLED`, `SIMULATOR_INTERVAL_MS` | Enable demo controls in a non-production process and configure the tick interval (4000 ms by default). |
| `SEED_{PASSENGER,DRIVER,CONDUCTOR,AUTHORITY,ADMIN}_PASSWORD` | Demo accounts' initial passwords. |
| `SIMULATOR_API_URL`, `SIMULATOR_ACCESS_TOKEN` | Optional simulator CLI overrides. The local CLI can log in using the seed admin username and password. |

## API conventions

The base URL is `http://localhost:5000/api/v1`. Health is `GET /health` with `{"success":true,"service":"busmind-sl-server","status":"ok"}`. Protected routes use `Authorization: Bearer <accessToken>`. Roles and assignment are checked against stored records. JSON inputs use `Content-Type: application/json`.

Success uses `{"success":true,"data":{...}}`. Error example:

```json
{"success":false,"error":{"code":"INVALID_INPUT","message":"Invalid routeId"}}
```

Errors use `400` invalid input, `401` invalid or missing authentication, `403` insufficient privileges, `404` missing record, `409` conflict, `429` rate limit, `500` unexpected failure, and `503` service temporarily unavailable. IDs are MongoDB ObjectId strings. Timestamps are UTC ISO 8601. Recurring timetable times are `HH:mm` in `Asia/Colombo`. GeoJSON Points and route polylines use longitude, then latitude.

Resource lists return `{items,page,limit,hasMore}` with stable ordering. The default limit is 20, maximum 100. Halt arrivals use the same pagination fields with `arrivals` in place of `items`. Ordered stop and ETA arrays follow the route sequence. Incident and dashboard time filters are `from` and `to` in UTC, with a maximum 31-day window. GPS history accepts a maximum one-day window. Nearby filters accept `lat`, `lng`, and optional `radiusKm` (default 5, maximum 50), with stable registry ordering.

### Authentication and passenger APIs

| Method and path | Access | Input and result |
| --- | --- | --- |
| POST `/auth/register` | Public | `name,email,password,preferredLanguage?` → passenger `user` and `accessToken`. |
| POST `/auth/login` | Public, limited | `email,password` → `user,accessToken`. |
| GET `/auth/me` | Signed in | Current sanitized user. |
| PATCH `/auth/profile` | Signed in | `name?`, `preferredLanguage?` → updated profile. |
| GET `/alerts` | Passenger | Active incidents and hazards matching saved subscriptions. |
| POST `/alert-subscriptions` | Passenger | At least one of `routeId,busId,stopId` and unique `eventTypes` → subscription. |
| DELETE `/alert-subscriptions/:id` | Subscription owner | `id,deleted`. |
| POST `/stops/:id/check-ins` | Passenger or limited anonymous | `routeId?,rescueOptIn?` → expiry and aggregate waiting count. Anonymous requests use a short-lived keyed client hash. |
| POST `/rescue/opt-ins` | Passenger | `stopId,routeId?,rescueOptIn:true` → aggregate waiting count. |

Languages are `en`, `si`, and `ta`. Check-ins last 30 minutes. Repeating a check-in refreshes it and replaces the previous rescue consent for the same stop and identity.

### Transport and live tracking

| Method and path | Access | Input and result |
| --- | --- | --- |
| GET `/buses`, `/buses/nearby` | Public | Bus snapshots. Filters include `q,routeId,operator,status` and nearby coordinates. Signed-in assigned staff can use `/buses?assigned=true` to list their buses and GPS sharing permission. |
| GET `/buses/:id`, `/buses/:id/location` | Public | Bus details or latest location, possibly `null`. |
| GET `/buses/:id/history` | Public | Accepted point history with `from,to` filtering and provenance. |
| GET `/buses/:id/eta`, `/buses/:id/crowding` | Public | Arrival estimates with evidence, or the latest unexpired crowd level. |
| POST `/buses/:id/location` | Assigned driver/conductor or enabled simulator admin | GPS ping. Returns 201 on first acceptance and 200 for an identical retry. Conductors need GPS permission. |
| POST `/telemetry/copilot` | Passenger | GPS ping plus `busId,consent:true`. Route proximity and current assigned-staff evidence are checked. |
| PATCH `/buses/:id/status` | Assigned staff or authority/admin | `currentStatus` → operational status. |
| PATCH `/buses/:id/occupancy` | Assigned staff or authority/admin | `crowdLevel,availableSeats?` → active occupancy. |
| POST `/trips/:id/departure` | Assigned staff or authority/admin | `departureStatus,actualDepartureAt?` → dated trip. Use `?simulation=true` with enabled simulator admin credentials for an example trip. |
| GET `/routes` | Public | Active routes filtered by `q,province,district,operator,serviceType`. |
| GET `/routes/:id`, `/routes/:id/stops`, `/routes/:id/buses` | Public | Route with ordered stop records, ordered stops alone, or assigned buses. |
| GET `/routes/:id/schedules` | Public | Templates with dated `trip` and `verified` fields for local `date=YYYY-MM-DD`, optionally filtered by `busId`. |
| GET `/routes/:id/fare` | Public | `fromStopId,toStopId` → fare stage, LKR value and source flags. |
| GET `/journeys/search` | Public | `origin,destination,via?,language?` → journeys with legs, transfer stops, estimated duration and labeled fares. IDs, multilingual names and registered aliases are supported. |
| GET `/stops`, `/stops/:id`, `/stops/:id/arrivals` | Public | Multilingual `q` or nearby stop search, stop detail, or arrivals. |

Staff send each opted-in GPS ping with its original timestamp and a locally generated ID. Retry with identical fields. Ordered buffered pings up to 24 hours old can be accepted when newer data has not already superseded them. The 60-second default freshness window applies to live badge derivation. `passenger_copilot` has a maximum freshness of 45 seconds.

```json
{
  "pingId": "59d64078-f42a-4dc8-8926-a564a8329a0b",
  "location": {"type": "Point", "coordinates": [79.8557, 6.9374]},
  "recordedAt": "2026-12-07T12:30:00.000Z",
  "speedKmh": 24,
  "heading": 90
}
```

Example response excerpt:

```json
{
  "success": true,
  "data": {
    "location": {"type": "Point", "coordinates": [79.8557, 6.9374]},
    "locationSource": "driver",
    "sourceTimestamp": "2026-12-07T12:30:00.000Z",
    "freshness": {"state": "fresh", "ageSeconds": 3},
    "verificationStatus": "live_gps_verified",
    "isSimulation": false,
    "isExample": false,
    "duplicate": false
  }
}
```

Other verification statuses are `crowd_pinged`, `timetable_estimate`, and `unknown`. Fresh simulated points carry `isSimulation:true` and `unknown`. Example registry records and derived timetable and fare estimates carry provenance flags. Crowd responses return `unknown` after reports expire. A fresh staff fix on an example bus can be verified while the registry record remains labeled as example data.

### Reports, hazards, and rescue

| Method and path | Access | Input and result |
| --- | --- | --- |
| POST `/incidents` | Passenger, driver, conductor | `type,description,severity?,busId?,routeId?,location?` → open incident. |
| GET `/incidents`, `/incidents/:id` | Public summary, full authority/admin | Filter list by `routeId,busId,type,status,from,to`. |
| PATCH `/incidents/:id/status` | Authority/admin | `status,type?,severity?,resolutionNotes?`. Notes are required to resolve or reject. |
| POST `/feedback` | Signed in | `rating` (1–5), plus optional `comment,busId,routeId`. |
| POST `/crowd-reports` | Passenger, driver, conductor | `busId,level,routeId?`. Levels are `low,moderate,crowded`. Reports expire after 20 minutes. |
| GET `/routes/:id/hazards`, `/hazards/nearby` | Public | Active or unverified unexpired hazards with provenance. Nearby accepts `stopId` or coordinates. |
| POST `/hazard-reports` | Signed in | `type,location,description,severity?,routeId?` → unverified signal and expiry. |
| GET `/rescue/risks` | Public | Active risks scoped by optional `routeId,stopId`. |
| GET `/rescue/options` | Public, limited | `originStopId,destinationStopId,incidentId?` → verified-service options and count, or 409 when there is no active risk. |

Rescue options use dated, verified departures and conservative boarding estimates. A valid request can return an empty `options` array when service evidence is insufficient. Opt-ins expose a count and do not arrange transport. The Open-Meteo adapter uses current weather codes and precipitation for heavy-rain signals. Flood, landslide, and road-closure reports carry user or authority provenance and a review state.

### AI

| Method and path | Access | Input and result |
| --- | --- | --- |
| POST `/ai/assistant` | Public | `question,language?` → answer and timestamped read-only sources. |
| POST `/ai/classify-incident` | Signed in | `description,language?` → advisory category, severity and summary. |
| POST `/ai/translate-incident` | Signed in | `description,fromLanguage,toLanguage` → original and translation. |
| POST `/ai/explain-alert/:id` | Authority/admin | `language?` → explanation and alert context. |
| POST `/ai/route-insights` | Authority/admin | `routeId,from?,to?,language?` → metrics and AI summary. |
| POST `/ai/identify-bus-image` | Public | Multipart `image` plus optional `language` → `matchStatus,candidates,applicationImageRetained`. |
| POST `/ai/estimate-crowd-image` | Public demo, example buses only | Multipart `image,busId` → AI estimate; clear, confident results update the demo crowd record for 20 minutes. Limited to 3 requests per minute. |

Upload one JPEG, PNG, or WebP still image up to 5 MiB, maximum 6000 pixels per edge and 16 megapixels. The backend decodes it, rejects animation, and re-encodes it without metadata before passing it to Gemini. The application discards each image after the request. Review the provider's settings before enabling photo uploads. [Gemini API data use terms](https://ai.google.dev/gemini-api/terms)

The crowd demo applies this same validation and image handling. It updates only buses marked `isExample`; unclear or low-confidence estimates do not change the registry. The saved report is labeled `ai_camera` and expires after 20 minutes. The model estimates visible crowd level only; it does not claim exact passenger counts or available seats. The uploaded image is not saved by the application.

```bash
curl -F image=@bus.jpg -F language=en http://localhost:5000/api/v1/ai/identify-bus-image
```

Example response:

```json
{
  "success": true,
  "data": {
    "matchStatus": "matched",
    "candidates": [{
      "matchKind": "bus",
      "busId": "6761f0d51fa7f62e9c502812",
      "busNumber": "DEMO-138",
      "routeId": "6761f0d51fa7f62e9c502813",
      "routeNumber": "138",
      "operator": "BusMind Demo",
      "confidence": "high",
      "isExample": true,
      "matchedFields": ["bus_number", "route_board"]
    }],
    "applicationImageRetained": false
  }
}
```

`candidate` can contain a route-only match. `not_found` has an empty candidate list. A photo candidate links to a registry record. Fetch location separately from `/buses/:id/location` for independently sourced tracking. AI endpoints return a generic `503` on provider failure while transport APIs remain available.

### Operations and simulator

| Method and path | Access | Input and result |
| --- | --- | --- |
| GET `/dashboard/overview`, `/dashboard/fleet`, `/dashboard/alerts` | Authority/admin | Fleet and incident counts, filterable fleet snapshots, active incident details. Fleet and incident filters match public APIs. |
| GET `/dashboard/analytics`, `/dashboard/delays`, `/dashboard/route-performance` | Authority/admin | Metrics from stored data. Accept optional `routeId,from,to`. Historical delay performance uses verified non-example departures. |
| GET `/dashboard/rescue-risks`, `/dashboard/hazards`, `/dashboard/feedback` | Authority/admin | Risk incidents with current rescue plans, active hazards, and ratings. `routeId` filters each list. |
| PATCH `/dashboard/hazards/:id` | Authority/admin | `status:active\|cleared` and optional `severity,description`. |
| PATCH `/dashboard/feedback/:id` | Authority/admin | `status:reviewed\|closed` and optional `escalate:{type,description,severity?}` → feedback and linked incident ID. |
| POST `/admin/{buses,routes,stops,schedules,fares}`, PATCH `/admin/{resource}/:id` | Admin | Create or update the registry fields listed below. |
| GET `/admin/users`, PATCH `/admin/users/:id` | Admin | Search by `q,role,isActive` or update `role,isActive`. |
| GET `/simulator/status` | Authority/admin | Enabled flag, current state, interval, and simulated vehicles. |
| POST `/simulator/start`, `/simulator/pause`, `/simulator/resume`, `/simulator/reset` | Enabled demo admin | Start accepts optional `busIds`. Other commands accept an empty body. |
| POST `/simulator/events` | Enabled demo admin | `busId,type` with `breakdown,stoppage,deviation,gps_loss,short_turn,clear`. |

Registry writes use the design fields:

- **Buses** require `busNumber,registrationNumber,operator,routeId,capacity`. They also accept `driverId,conductorId,conductorGpsEnabled,isExample`.
- **Routes** require `routeNumber,name,operator,province,district,serviceType,stops,estimatedDurationMinutes`. They also accept `polyline,isActive,isExample`. Each stop has `stopId,sequence,distanceFromStartKm,fareStageFromStart`.
- **Stops** require the trilingual `name:{en,si,ta}`, `location,province,district`. They also accept `aliases,isActive,isExample`.
- **Schedules** require `routeId,departureTime,operatingDays,tripOrder,estimatedDurationMinutes`. Days are `mon,tue,wed,thu,fri,sat,sun`. They also accept `busId,isActive,isExample`.
- **Fares** require `serviceType,sourceLabel,effectiveFrom,stages:[{stage,fareLkr}]`. They also accept `operator,effectiveTo,currency,isOfficial,isExample`. The supported currency is LKR.

Simulator CLI examples:

```bash
npm run simulator -- start
npm run simulator -- status
npm run simulator -- events <busId> gps_loss
npm run simulator -- reset
```

## Frontend integration

The Vite development proxy already forwards relative `/api/v1` calls to port 5000. For separate hosting, set `VITE_API_BASE_URL` to the backend origin plus `/api/v1`, set `VITE_SOCKET_URL` to the backend origin, and add the frontend origin to `CLIENT_URL`. Use ObjectId-based QR links such as `/halt/<stopId>`. Pass Bearer tokens on signed-in requests and use the backend-provided provenance badges. Keep image results separate from live status, and offer manual search when candidates are ambiguous or absent.

Driver and conductor clients can discover assignments with `/buses?assigned=true`, then read the assigned bus's dated departures through the route schedules endpoint. Connect Socket.IO to the backend origin with `{auth:{token:accessToken}}`. Join or leave with `socket.emit('room:join', 'bus:<id>', ack)` or `room:leave`. Route rooms are `route:<id>`. Staff room access follows current assignments, and matched passenger subscriptions can receive events directly. Every event includes `eventId,occurredAt,schemaVersion` and applicable entity IDs. Subscribe to:

- `bus:location`, `bus:verification`, `bus:status`, `bus:occupancy`, `bus:eta`
- `incident:new`, `incident:updated`, `crowding:updated`
- `hazard:new`, `hazard:cleared`, `rescue:risk`, `rescue:options`

Treat events as updates and refetch REST state after reconnecting. The existing passenger client already calls bus detail, location, halt detail, arrivals, check-in, and uploaded-image APIs. Its journey and rescue screens still use demo data, sample links use local IDs, and the client does not yet wire staff/auth screens or sockets.

## Architecture, verification, and limits

```text
server/
  .env.example
  package.json and package-lock.json
  README.md
  src/
    app.js, server.js
    config/       environment, MongoDB transaction helper
    middleware/   API errors, input validation, JWT and roles
    models/       Mongoose schemas and indexes
    routes/       HTTP handlers by feature
    services/     registry, tracking, rescue, weather, Gemini, jobs and metrics
    sockets/      authenticated rooms and event publishing
    simulator/    demo state machine and CLI
    utils/        coordinates, local service time, seed and syntax check
  test/           deterministic checks and HTTP/Socket.IO integration tests
```

```bash
npm run check
npm test
npm audit
```

The integration suite starts a dedicated MongoDB replica set on loopback and may download a MongoDB binary on first run. Set `MONGOMS_SYSTEM_BINARY` to use an installed compatible binary. Tests use isolated data and controlled Gemini and weather responses. Use a configured non-production environment to confirm live provider connectivity.

The [implementation progress log](IMPLEMENTATION_PROGRESS.md) records the development Atlas and Gemini verification results.

Demo schedules, fares, aliases, and route geometry are examples. Expand local aliases and add verified registry and operating data before deployment. Gemini requires a project key, and vision also requires the documented retention review. Rescue availability depends on verified dated departures, and weather coverage uses a bounded rotating sample of route geometry. Optional co-pilot rewards and web push are outside this MVP.
