# API coverage

The matrix covers the 80 explicit REST operations matched by the repository’s Express, OpenAPI, API reference, and Postman contract checks. Backend Swagger static assets are supporting files. The matrix records frontend verification separately from the backend’s 22-test integration and contract suite. Browser verification used the real backend with an isolated MongoDB replica set. Browser tests used controlled AI and weather providers. The public assistant also passed a separate live Gemini text test.

## REST

| Method | Path | Frontend API module | Screen or component | Required access | Integration status | Verification | Known limitation |
| --- | --- | --- | --- | --- | --- | --- | --- |
| GET | `/health` | `—` | Backend health probe | Public | Backend-only | Server contract suite | Health response outside the API envelope. |
| GET | `/api-docs` | `—` | Backend Swagger UI | Public when enabled | Backend-only | Server contract suite | Disabled by default in production. |
| GET | `/api-docs/openapi.yaml` | `—` | Backend OpenAPI download | Public when enabled | Backend-only | Server contract suite | Backend documentation surface. |
| POST | `/api/v1/auth/register` | `auth.register` | Registration | Public | Integrated and verified | Browser plus isolated backend | Passenger role is assigned by the server. |
| POST | `/api/v1/auth/login` | `auth.login` | Sign in | Public | Integrated and verified | Browser plus isolated backend | Role is returned with the token. |
| GET | `/api/v1/auth/me` | `auth.me` | Session restoration | Signed in | Integrated and verified | Browser plus isolated backend | Rechecks account and role. |
| PATCH | `/api/v1/auth/profile` | `auth.profile` | Profile | Signed in | Integrated and verified | Browser plus isolated backend | Name and preferred language. |
| GET | `/api/v1/buses` | `transport.buses` | Bus directory, assignments, selectors | Public or assigned staff | Integrated and verified | Browser plus isolated backend | Assignments require driver or conductor. |
| GET | `/api/v1/buses/nearby` | `transport.nearby` | Nearby buses | Public | Integrated and verified | Browser plus isolated backend | Location or selected stop coordinates. |
| GET | `/api/v1/buses/{id}` | `transport.bus` | Bus details and tracking | Public | Integrated and verified | Browser plus isolated backend | Public snapshot. |
| GET | `/api/v1/routes` | `transport.routes` | Route search and selectors | Public | Integrated and verified | Browser plus isolated backend | Active records. |
| GET | `/api/v1/routes/{id}` | `transport.route` | Route details, tracking and route editor | Public | Integrated and verified | Browser plus isolated backend | Active records. |
| GET | `/api/v1/routes/{id}/buses` | `transport.routeBuses` | Route details | Public | Integrated and verified | Browser plus isolated backend | Route-bound results. |
| GET | `/api/v1/routes/{id}/stops` | `transport.routeStops` | Route details | Public | Integrated and verified | Browser plus isolated backend | Backend travel order. |
| GET | `/api/v1/stops` | `transport.stops` | Stop search and selectors | Public | Integrated and verified | Browser plus isolated backend | Active multilingual records. |
| GET | `/api/v1/stops/{id}` | `transport.stop` | Halt details and journey legs | Public | Integrated and verified | Browser plus isolated backend | Active records. |
| GET | `/api/v1/routes/{id}/schedules` | `transport.schedules` | Route, staff, operations and admin | Public | Integrated and verified | Browser plus isolated backend | Dated trip may be absent. |
| GET | `/api/v1/routes/{id}/fare` | `transport.fare` | Fare calculator | Public | Integrated and verified | Browser plus isolated backend | Requires an effective table and valid stop order. |
| GET | `/api/v1/journeys/search` | `transport.journeys` | Journey results | Public | Integrated and verified | Browser plus isolated backend | Direct and transfer results include fare evidence. |
| GET | `/api/v1/buses/{id}/location` | `transport.location` | Tracking | Public | Integrated and verified | Browser plus isolated backend | Snapshot may have no position. |
| POST | `/api/v1/buses/{id}/location` | `transport.ping` | Staff foreground GPS | Assigned staff, admin for example telemetry | Integrated and verified | Browser plus isolated backend | Conductor GPS requires assignment permission. Admin fixture telemetry uses the simulator controls. |
| GET | `/api/v1/buses/{id}/history` | `transport.history` | Tracking history | Public | Integrated but not live-verified | Contract inspected, no dedicated browser assertion | Backend limits the time window. |
| GET | `/api/v1/buses/{id}/eta` | `transport.eta` | Bus details and tracking | Public | Integrated and verified | Browser plus isolated backend | Arrivals may be empty. |
| GET | `/api/v1/stops/{id}/arrivals` | `transport.arrivals` | Halt arrivals | Public | Integrated and verified | Browser plus isolated backend | Uses the arrivals array and pagination metadata. |
| GET | `/api/v1/buses/{id}/crowding` | `transport.crowding` | Bus crowding | Public | Integrated and verified | Browser plus isolated backend | Reports expire. |
| PATCH | `/api/v1/buses/{id}/occupancy` | `transport.occupancy` | Staff and fleet controls | Assigned staff, authority or admin | Integrated and verified | Browser plus isolated backend | Seats limited to bus capacity. |
| POST | `/api/v1/crowd-reports` | `reports.reportCrowding` | Crowding report | Passenger, driver or conductor | Integrated but not live-verified | Contract inspected, no dedicated browser assertion | Expiring passenger or staff observation. |
| PATCH | `/api/v1/buses/{id}/status` | `transport.status` | Staff and fleet controls | Assigned staff, authority or admin | Integrated but not live-verified | Contract inspected, no dedicated browser assertion | Breakdown and short turn can create incidents. |
| POST | `/api/v1/trips/{id}/departure` | `transport.departure` | Dated departure controls | Assigned staff, authority or admin | Integrated but not live-verified | Contract inspected, no dedicated browser assertion | Uses dated trip ID. Simulation flag is a backend demo path. |
| POST | `/api/v1/telemetry/copilot` | `transport.copilot` | Tracking co-pilot | Passenger | Integrated but not live-verified | Contract inspected, no dedicated browser assertion | Fresh fix and explicit consent. Staff GPS can take precedence. |
| POST | `/api/v1/stops/{id}/check-ins` | `passenger.checkIn` | Halt check-in | Anonymous or passenger | Integrated and verified | Browser plus isolated backend | Expiring check-in, aggregate response. |
| POST | `/api/v1/rescue/opt-ins` | `passenger.optIn` | Halt check-in | Passenger | Integrated and verified | Browser plus isolated backend | Explicit consent required. |
| GET | `/api/v1/rescue/options` | `passenger.rescue` | Rescue options search | Public | Integrated and verified | Browser plus isolated backend | Active risk and recently verified eligible service required. |
| GET | `/api/v1/alerts` | `passenger.alerts` | Passenger alerts | Passenger | Integrated and verified | Browser plus isolated backend | Current persisted items differ from transient notices. |
| POST | `/api/v1/alert-subscriptions` | `passenger.subscribe` | Passenger alerts | Passenger | Integrated and verified | Browser plus isolated backend | No subscription listing endpoint. |
| DELETE | `/api/v1/alert-subscriptions/{id}` | `passenger.unsubscribe` | Passenger alerts | Passenger | Integrated and verified | Browser plus isolated backend | Uses server-returned receipts for this browser. |
| POST | `/api/v1/incidents` | `reports.reportIncident` | Incident report | Passenger, driver or conductor | Integrated and verified | Browser plus isolated backend | Report is initially unverified. |
| GET | `/api/v1/incidents` | `reports.incidents` | Authority incidents and staff alerts | Public summaries, full data for authority or admin | Integrated and verified | Browser plus isolated backend | Role determines projection. |
| GET | `/api/v1/incidents/{id}` | `reports.incident` | Incident review | Public summary, full data for authority or admin | Integrated but not live-verified | Contract inspected, no dedicated browser assertion | Full detail fetched on disclosure. |
| PATCH | `/api/v1/incidents/{id}/status` | `reports.reviewIncident` | Incident review | Authority or admin | Integrated but not live-verified | Contract inspected, no dedicated browser assertion | Terminal status requires notes. |
| POST | `/api/v1/feedback` | `reports.feedback` | Feedback form | Signed in | Integrated but not live-verified | Contract inspected, no dedicated browser assertion | Not an incident until escalated. |
| GET | `/api/v1/routes/{id}/hazards` | `reports.hazards` | Route weather and map | Public | Integrated and verified | Browser plus isolated backend | Ongoing hazards and model-derived weather. |
| GET | `/api/v1/hazards/nearby` | `reports.nearbyHazards` | Weather and hazards | Public | Integrated but not live-verified | Contract inspected, no dedicated browser assertion | Accepts coordinates or stop ID. |
| POST | `/api/v1/hazard-reports` | `reports.reportHazard` | Hazard form | Signed in | Integrated but not live-verified | Contract inspected, no dedicated browser assertion | New reports are unverified. |
| GET | `/api/v1/rescue/risks` | `passenger.risks` | Last-bus warnings | Public | Integrated and verified | Browser plus isolated backend | Bounded to current active risks. |
| POST | `/api/v1/ai/assistant` | `ai.assistant` | Transport assistant | Public | Integrated and verified | Browser plus isolated backend | Verified with both the controlled provider and the configured live Gemini text provider. |
| POST | `/api/v1/ai/explain-alert/{id}` | `ai.explain` | Incident detail | Authority or admin | Integrated but not live-verified | Contract inspected, no dedicated browser assertion | Uses stored incident ID. |
| POST | `/api/v1/ai/route-insights` | `ai.insights` | Operations analytics | Authority or admin | Integrated but not live-verified | Contract inspected, no dedicated browser assertion | Analysis is based on calculated route metrics. |
| POST | `/api/v1/ai/classify-incident` | `ai.classify` | Incident form | Signed in | Integrated and verified | Browser plus isolated backend | Controlled provider, user accepts or edits suggestion. |
| POST | `/api/v1/ai/translate-incident` | `ai.translate` | Incident form | Signed in | Integrated and verified | Browser plus isolated backend | Controlled provider, original remains editable. |
| POST | `/api/v1/ai/identify-bus-image` | `ai.identify` | Bus photo finder | Public | Integrated and verified | Browser plus isolated backend | Real multipart and decoding with controlled provider. Requires server vision opt-in. |
| GET | `/api/v1/dashboard/overview` | `operations.overview` | Operations overview | Authority or admin | Integrated and verified | Browser plus isolated backend | Backend counts. |
| GET | `/api/v1/dashboard/fleet` | `operations.fleet` | Fleet and admin registry | Authority or admin | Integrated and verified | Browser plus isolated backend | Includes assignments and current crowding. |
| GET | `/api/v1/dashboard/alerts` | `operations.alerts` | Operational alerts | Authority or admin | Integrated but not live-verified | Contract inspected, no dedicated browser assertion | Open incident signals. |
| GET | `/api/v1/dashboard/rescue-risks` | `operations.risks` | Last-bus monitoring | Authority or admin | Integrated but not live-verified | Contract inspected, no dedicated browser assertion | Returns active risk records and available plans. |
| GET | `/api/v1/dashboard/hazards` | `operations.hazards` | Hazard review | Authority or admin | Integrated but not live-verified | Contract inspected, no dedicated browser assertion | Returns ongoing records. |
| PATCH | `/api/v1/dashboard/hazards/{id}` | `operations.reviewHazard` | Hazard review | Authority or admin | Integrated but not live-verified | Contract inspected, no dedicated browser assertion | Activate or clear. |
| GET | `/api/v1/dashboard/feedback` | `operations.feedback` | Feedback review | Authority or admin | Integrated but not live-verified | Contract inspected, no dedicated browser assertion | Route and status filters. |
| PATCH | `/api/v1/dashboard/feedback/{id}` | `operations.reviewFeedback` | Feedback review | Authority or admin | Integrated but not live-verified | Contract inspected, no dedicated browser assertion | May escalate and return linked incident ID. |
| GET | `/api/v1/dashboard/analytics` | `operations.analytics` | Operations analytics | Authority or admin | Integrated but not live-verified | Contract inspected, no dedicated browser assertion | Counts, including distinct simulation and example groups. |
| GET | `/api/v1/dashboard/delays` | `operations.delays` | Current and historical delays | Authority or admin | Integrated but not live-verified | Contract inspected, no dedicated browser assertion | Verified historical departures exclude examples and simulation. |
| GET | `/api/v1/dashboard/route-performance` | `operations.performance` | Operations analytics | Authority or admin | Integrated but not live-verified | Contract inspected, no dedicated browser assertion | Verified departure summaries. |
| POST | `/api/v1/admin/buses` | `admin.save` | Bus registry | Admin | Integrated but not live-verified | Contract inspected, no dedicated browser assertion | Requires an active route. |
| PATCH | `/api/v1/admin/buses/{id}` | `admin.save` | Bus registry and crew assignment | Admin | Integrated but not live-verified | Contract inspected, no dedicated browser assertion | Active schedules can prevent route reassignment. |
| POST | `/api/v1/admin/routes` | `admin.save` | Route registry | Admin | Integrated but not live-verified | Contract inspected, no dedicated browser assertion | Requires ordered references to active stops. |
| PATCH | `/api/v1/admin/routes/{id}` | `admin.save` | Route registry | Admin | Integrated but not live-verified | Contract inspected, no dedicated browser assertion | Inactive records disappear from public reads. |
| POST | `/api/v1/admin/stops` | `admin.save` | Stop registry | Admin | Integrated and verified | Browser plus isolated backend | Requires English, Sinhala and Tamil names. |
| PATCH | `/api/v1/admin/stops/{id}` | `admin.save` | Stop registry | Admin | Integrated but not live-verified | Contract inspected, no dedicated browser assertion | Inactive records disappear from public reads. |
| POST | `/api/v1/admin/schedules` | `admin.save` | Schedule editor | Admin | Integrated but not live-verified | Contract inspected, no dedicated browser assertion | Write returns template ID. |
| PATCH | `/api/v1/admin/schedules/{id}` | `admin.save` | Schedule editor | Admin | Integrated but not live-verified | Contract inspected, no dedicated browser assertion | Uses template ID, not dated trip ID. |
| POST | `/api/v1/admin/fares` | `admin.save` | Fare table editor | Admin | Integrated but not live-verified | Contract inspected, no dedicated browser assertion | Writes return a tracked receipt. |
| PATCH | `/api/v1/admin/fares/{id}` | `admin.save` | Fare table editor | Admin | Integrated but not live-verified | Contract inspected, no dedicated browser assertion | No table list or read API. |
| GET | `/api/v1/admin/users` | `admin.users` | User registry and staff selectors | Admin | Integrated and verified | Browser plus isolated backend | Filter by role and active state. |
| PATCH | `/api/v1/admin/users/{id}` | `admin.save` | User registry | Admin | Integrated but not live-verified | Contract inspected, no dedicated browser assertion | Self-demotion and self-deactivation are restricted. |
| GET | `/api/v1/simulator/status` | `simulator.status` | Development simulator | Authority or admin | Integrated and verified | Browser plus isolated backend | Reports enabled state and current vehicles. |
| POST | `/api/v1/simulator/start` | `simulator.action` | Development simulator | Admin | Integrated and verified | Browser plus isolated backend | Example buses and valid route geometry required. |
| POST | `/api/v1/simulator/pause` | `simulator.action` | Development simulator | Admin | Integrated and verified | Browser plus isolated backend | Running state required. |
| POST | `/api/v1/simulator/resume` | `simulator.action` | Development simulator | Admin | Integrated and verified | Browser plus isolated backend | Paused state required. |
| POST | `/api/v1/simulator/reset` | `simulator.action` | Development simulator | Admin | Integrated and verified | Browser plus isolated backend | Clears current example positions and resolves open simulator faults. |
| POST | `/api/v1/simulator/events` | `simulator.action` | Development simulator | Admin | Integrated and verified | Browser plus isolated backend | Faults are restricted to configured simulator vehicles. |
## Socket.IO

The shared module is `services/realtime.js`. Each event uses the documented versioned envelope. Authenticated bus and route room scope follows the backend. Account-room delivery depends on its passenger subscription and operations role rules.

| Event | Direction | Frontend consumer | Access | Integration status | Verification | Known limitation |
| --- | --- | --- | --- | --- | --- | --- |
| `room:join` | Client to server | Tracking, route map, assigned bus and selected fleet bus | Signed in with room access | Integrated and verified | Browser receives tracking events after joining | Backend acknowledges and enforces assignments and limits. |
| `room:leave` | Client to server | Shared room cleanup | Signed in | Integrated and verified | Browser observed the leave request on navigation | Disconnect also clears server membership. |
| `bus:location` | Server to client | Tracking location and GPS evidence caches | Authorized room or matched account | Integrated and verified | Browser observed frames and simulated position | Snapshot polling remains available. |
| `bus:verification` | Server to client | GPS evidence caches | Authorized room or matched account | Integrated but not live-verified | Client cache behavior tested | Timestamp ordering uses source time. |
| `bus:status` | Server to client | Bus badge and fleet, ETA and arrival invalidation | Authorized room or matched account | Integrated and verified | Browser observed simulated breakdown status | Server may publish before a reset’s final snapshot is committed. |
| `bus:occupancy` | Server to client | Crowding cache and alerts | Authorized room or matched account | Integrated but not live-verified | REST occupancy verified in browser | Current snapshot only. |
| `bus:eta` | Server to client | Cached ETA and stop arrivals | Authorized room or matched account | Integrated and verified | Browser observed frames | Estimates can be empty. |
| `incident:new` | Server to client | Alert feeds and incident list invalidation | Authorized room, operations or matched account | Integrated and verified | Browser observed GPS-loss and route-deviation incident frames | Payload is a public summary. |
| `incident:updated` | Server to client | Alert feeds and incident review invalidation | Authorized room, operations or matched account | Integrated but not live-verified | Server event contract checked | Full review details require REST. |
| `crowding:updated` | Server to client | Crowding cache, arrival refresh and alerts | Authorized room or matched account | Integrated but not live-verified | Server event contract checked | Paired occupancy events can share underlying report data. |
| `hazard:new` | Server to client | Hazard lists, map and notifications | Authorized room, operations or matched account | Integrated but not live-verified | Weather read verified in browser | Hazard evidence may be unverified. |
| `hazard:cleared` | Server to client | Hazard lists, map and notifications | Authorized room, operations or matched account | Integrated but not live-verified | Server event contract checked | Cleared markers disappear on REST synchronization. |
| `rescue:risk` | Server to client | Last-bus warnings and notifications | Authorized room, operations or matched account | Integrated but not live-verified | Warning read verified in browser | Risks depend on scheduled processing. |
| `rescue:options` | Server to client | Notifications and related risk cache | Authorized room, operations or matched account | Integrated but not live-verified | Server event contract checked | Options depend on verified reachable departures. |

## Operations absent from the backend

| Capability | Status | Reason |
| --- | --- | --- |
| Rewards, web push, refresh or server logout | Not applicable | The current backend has no corresponding operations. |
| Full subscription inventory | Blocked | Creation and deletion exist. Cross-device listing is unavailable. |
| Complete admin fare and inactive registry browsing | Blocked | Fare-table reads and a general inactive-resource registry are unavailable. |
| Admin user creation and registry deletion | Not applicable | Public registration creates passengers. Registry and account APIs implement selected writes. |
| Historical occupancy, standalone weather, simulator-only occupancy and rescue triggers | Blocked | The backend exposes current crowding, route weather hazards, and regular occupancy and rescue workflows. |
