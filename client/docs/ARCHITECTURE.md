# Frontend architecture

## Application boundaries

`App.jsx` declares public and protected routes. Site navigation adjusts to the current account. Shared forms and state components are under `components/common`. Pages use feature-oriented API modules and TanStack Query hooks. Admin routes use protected fleet and account reads plus registry reads. Write forms submit only supported fields and use relationship selectors populated from the API.

`api/http.js` is the shared Axios transport. It unwraps the server’s success envelope and reports structured error status, code, message, details, and retry windows. Queries receive abort signals and carry resource IDs, filter values, and page numbers in their keys. Transport errors are visible. Writes invalidate affected reads. Rescue option lookup runs only on explicit submit because the backend can persist a rescue plan and publish an event while serving that GET.

## Authentication and receipts

The JWT lives in page memory and `sessionStorage` for same-tab reloads. Startup verifies it through `GET /auth/me`. Expiration or a verified authentication failure clears the session. Login and public registration use credential-specific errors. Protected routing and role checks aid navigation. The server validates permissions, assignments, and active accounts. Logout clears private query state and closes the socket and foreground location sharing.

A same-origin script could read the token from browser storage if the site suffered an XSS compromise. The static frontend uses the backend’s existing Bearer contract and token expiry. Production should serve HTTPS and apply an appropriate Content Security Policy for its chosen backend and tile origins. There is no refresh or revocation endpoint.

Account-scoped local browser receipts retain resource IDs and display labels for fare tables, hidden registry records, and created subscription records. These receipts help users issue supported PATCH and DELETE operations by server-issued ID. They do not synchronize across devices and are not a complete registry.

## Live data and evidence

The realtime provider opens one Socket.IO client per signed-in session using `auth.token`. The shared service reference-counts visible bus and route rooms, checks acknowledgements, and stays under the server’s room and action budgets. The backend joins private account rooms automatically. Duplicates are dropped by event ID and older GPS timestamps cannot overwrite newer socket data. On reconnect the client rejoins current rooms and refetches active REST data. Incident, hazard, and rescue events can invalidate REST views because the socket payloads are limited. Anonymous tracking and degraded connections use REST snapshots.

Leaflet receives GeoJSON coordinates in latitude-longitude order. Map movement follows returned geometry or a labelled stop-to-stop approximation. Rendered bus timestamps, verification status, and simulation flags come from the backend. Markers persist as stale observations when appropriate. Public map views offer user location only when the user asks to show it. GPS posting is foreground-only and stops when the page is hidden, the component is left, permission fails, or the account changes. Retryable pings retain their original timestamp and identifier within a bounded in-memory window.

## Backend differences and limits

- The system design’s optional rewards and web push have no runtime endpoints. Logout and session expiration are handled locally.
- Anonymous halt check-ins use the backend’s request-derived identity. Signed-in halt check-ins and rescue opt-ins require passenger access. QR links resolve a registry stop by ID, and browser QR scanning is available where the native detector and camera are supported.
- The implementation adds staff assignment lookup and dashboard hazard and feedback review. Admin supports writes for buses, routes, stops, schedules, and fares and role and active-state changes for users. The API has no corresponding registry deletion routes, fare-table reads, or subscription listing. Public route, stop, and schedule reads expose active records. The UI has an explicit local receipt workflow for records outside those reads.
- Historical occupancy aggregation is absent. Fleet occupancy is shown for the current result page. Route analytics use the backend’s available aggregates and distinguish verified service from example and simulation results.
- Weather is surfaced through route and nearby hazards from the backend’s heavy-rain model. The backend provides no standalone weather or job endpoint. Last-bus risks come from scheduled processing, and alternatives require recent verified eligible service.
- Gemini requests go through the existing backend. Photo decoding and dimension and retention constraints are enforced there. Public identification can return approximate candidates. Provider availability and server rate limits control the experience.
- English, Sinhala, and Tamil language preference, multilingual registry names, local timetable dates and times, and LKR formatting are supported. Sinhala and Tamil cover core navigation and selected journey states. Operational forms, most explanatory text, and backend error messages currently fall back to English.
