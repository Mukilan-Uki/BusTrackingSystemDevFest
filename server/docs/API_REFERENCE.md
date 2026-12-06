# BusMind SL API reference

The backend exposes 78 application operations and two optional documentation operations. The origin examples use `http://localhost:5000`. Application paths begin with `/api/v1`. `/health` and `/api-docs` are at the origin root. Asset requests made by Swagger UI are static files. Express implicit HEAD handling and CORS preflight are outside the operation count.

- Send `Authorization: Bearer <accessToken>` for protected calls. A malformed or expired supplied token also fails on optional-auth endpoints. A valid role still needs the assignment or ownership described below. The API issues access tokens at login and registration. Use login again when a token expires. The default token lifetime is seven days.
- JSON bodies use `Content-Type: application/json` and a 64 KiB parser limit. Uploads use multipart with a browser-generated boundary. Supply a JSON object whenever a body is specified. Trimmed text is required where a minimum length is shown. Numeric JSON fields must be numbers. Reject unknown body fields on validated writes.
- Resource IDs are 24 hexadecimal characters. Canonical examples below are captured from a seeded isolated database. Obtain your own IDs using the discovery steps. Never treat example IDs or the token placeholder as live credentials.
- Responses normally use `{ "success": true, "data": ... }`. Health returns its own object. The Swagger UI returns HTML and the specification returns YAML.
- Pagination starts at `page=1`, default `limit=20`, maximum `limit=100`, maximum page 10000. `hasMore` is calculated from the following result. Most collections return `data.items`; halt arrivals use `data.arrivals`. Empty current views return 200 with an empty array.
- UTC timestamps end in `Z` and include seconds, with optional 1–3 fractional digits on validated inputs. The Colombo service date is local `YYYY-MM-DD`. Recurring departures use local `HH:mm` in `Asia/Colombo` (UTC+05:30). A dated trip and schedule template have separate IDs.
- Every GeoJSON point is `{ "type": "Point", "coordinates": [longitude, latitude] }`. Polyline tuples use the same order. Search coordinates use named `lng` and `lat` query values. Geo searches filter by radius and use the endpoint's registry ordering.
- `freshness.state` is `fresh`, `stale`, `unavailable`, or `scheduled` and includes `ageSeconds` (number or null). `live_gps_verified` means recent assigned driver or conductor GPS. `crowd_pinged` is eligible passenger evidence. `timetable_estimate` is scheduled evidence. `unknown` covers missing, stale, or simulated evidence. Keep `isSimulation`, `isExample`, `isOfficial`, `sourceLabel`, and `locationSource` independent in the UI.
- Rate limits are per client IP and shared within the buckets listed per endpoint. Rate-limited responses include `RateLimit` and `RateLimit-Policy`. A 429 includes `Retry-After`; honor it before retrying. Mutations are not automatically safe to replay. Identical GPS replay is explicitly supported.
- All routes are subject to the CORS origin allowlist. Data-dependent endpoints can also return a database `503 SERVICE_UNAVAILABLE`, and unexpected errors can return `500 INTERNAL_ERROR`. See [common transport errors](#common-transport-errors). Endpoint sections list their applicable domain errors.

## Example setup

The following discovery requests retrieve IDs for the seed route. Set token shell variables from the corresponding role’s successful login result. In JavaScript snippets, camelCase variables are values extracted as shown in the [frontend guide](FRONTEND_INTEGRATION.md). Set `token` to an active account that matches the endpoint role. Set `now = new Date().toISOString()` and generate a new `pingId` before sending fresh telemetry. The helpers `apiFetch` and `apiAxios` are defined in the frontend guide and take an origin-relative path (including `/api/v1`).

```bash
BASE_URL=http://localhost:5000
ROUTE_ID=$(curl -fsS -G "$BASE_URL/api/v1/routes" --data-urlencode 'q=138' |
  jq -r '.data.items[] | select(.routeNumber=="138") | ._id' | head -n1)
BUS_ID=$(curl -fsS "$BASE_URL/api/v1/routes/$ROUTE_ID/buses" |
  jq -r '.data.items[] | select(.busNumber=="DEMO-138") | ._id' | head -n1)
ORIGIN_STOP_ID=$(curl -fsS "$BASE_URL/api/v1/routes/$ROUTE_ID/stops" | jq -r '.data[0].stopId')
DESTINATION_STOP_ID=$(curl -fsS "$BASE_URL/api/v1/routes/$ROUTE_ID/stops" | jq -r '.data[-1].stopId')
STOP_ID=$ORIGIN_STOP_ID
TRIP_ID=$(curl -fsS "$BASE_URL/api/v1/routes/$ROUTE_ID/schedules?busId=$BUS_ID" |
  jq -r '[.data.items[] | select(.trip != null) | .trip._id][0]')
NOW=$(node -p 'new Date().toISOString()')
PING_ID=$(node -p 'require("node:crypto").randomUUID()')
```

For references created by a write, read its response rather than reusing a sample ID. For example, `incidentId = incidentResponse.data._id`, `hazardId = hazardResponse.data._id`, `feedbackId = feedbackResponse.data._id`, and `subscriptionId = subscribeResponse.data._id`. Admin resources use the corresponding created document's `data._id`. Get `userId`, `driverId`, and `conductorId` from the admin users list. The rescue workflow optionally obtains a risk incident ID from the rescue risk list. The examples use `password` and `email` as local input and `file` as the user-selected browser File. Use freshly generated telemetry values per new sample and reuse the exact body only to retry that sample.

## Common transport errors

```json
{"success":false,"error":{"code":"SERVICE_UNAVAILABLE","message":"Database temporarily unavailable"}}
```

```json
{"success":false,"error":{"code":"INTERNAL_ERROR","message":"The request could not be completed"}}
```

Both are illustrative. An error body has a string `code` and `message`, with optional `details`. Match the status and code in UI logic. Messages can differ by failed field or resource. On a CORS or network failure in a browser, a readable error body may be unavailable.

## Endpoint index
- **Server status** · [GET /health](#health), [GET /api-docs](#swagger-ui), [GET /api-docs/openapi.yaml](#open-api-spec)
- **Authentication** · [POST /api/v1/auth/register](#register), [POST /api/v1/auth/login](#login)
- **User profiles** · [GET /api/v1/auth/me](#get-profile), [PATCH /api/v1/auth/profile](#update-profile)
- **Bus registry** · [GET /api/v1/buses](#list-buses), [GET /api/v1/buses/nearby](#nearby-buses), [GET /api/v1/buses/{id}](#get-bus)
- **Routes** · [GET /api/v1/routes](#list-routes), [GET /api/v1/routes/{id}](#get-route), [GET /api/v1/routes/{id}/buses](#route-buses)
- **Bus stops** · [GET /api/v1/routes/{id}/stops](#route-stops), [GET /api/v1/stops](#list-stops), [GET /api/v1/stops/{id}](#get-stop)
- **Schedules** · [GET /api/v1/routes/{id}/schedules](#route-schedules)
- **Fare calculation** · [GET /api/v1/routes/{id}/fare](#route-fare)
- **Journey planning** · [GET /api/v1/journeys/search](#search-journeys)
- **GPS tracking** · [GET /api/v1/buses/{id}/location](#bus-location), [GET /api/v1/buses/{id}/history](#bus-history)
- **Arrival estimates** · [GET /api/v1/buses/{id}/eta](#bus-eta), [GET /api/v1/stops/{id}/arrivals](#stop-arrivals)
- **Crowding and occupancy** · [GET /api/v1/buses/{id}/crowding](#bus-crowding), [PATCH /api/v1/buses/{id}/occupancy](#update-occupancy), [POST /api/v1/crowd-reports](#report-crowd)
- **Driver and conductor** · [POST /api/v1/buses/{id}/location](#submit-gps), [PATCH /api/v1/buses/{id}/status](#update-bus-status), [POST /api/v1/trips/{id}/departure](#confirm-departure)
- **Passenger co-pilot** · [POST /api/v1/telemetry/copilot](#submit-copilot)
- **Halt check-ins** · [POST /api/v1/stops/{id}/check-ins](#halt-check-in)
- **Rescue services** · [POST /api/v1/rescue/opt-ins](#rescue-opt-in), [GET /api/v1/rescue/options](#rescue-options)
- **Alert subscriptions** · [GET /api/v1/alerts](#list-alerts), [POST /api/v1/alert-subscriptions](#subscribe-alerts), [DELETE /api/v1/alert-subscriptions/{id}](#delete-subscription)
- **Incident reporting** · [POST /api/v1/incidents](#report-incident), [GET /api/v1/incidents](#list-incidents), [GET /api/v1/incidents/{id}](#get-incident), [PATCH /api/v1/incidents/{id}/status](#review-incident)
- **Feedback** · [POST /api/v1/feedback](#submit-feedback)
- **Weather and hazards** · [GET /api/v1/routes/{id}/hazards](#route-hazards), [GET /api/v1/hazards/nearby](#nearby-hazards), [POST /api/v1/hazard-reports](#report-hazard)
- **Last-bus monitoring** · [GET /api/v1/rescue/risks](#rescue-risks)
- **Gemini AI** · [POST /api/v1/ai/assistant](#ask-assistant), [POST /api/v1/ai/explain-alert/{id}](#explain-alert), [POST /api/v1/ai/route-insights](#ai-route-insights)
- **AI incident classification** · [POST /api/v1/ai/classify-incident](#classify-incident)
- **AI translation** · [POST /api/v1/ai/translate-incident](#translate-incident)
- **Bus image identification** · [POST /api/v1/ai/identify-bus-image](#identify-bus-image)
- **Authority dashboards** · [GET /api/v1/dashboard/overview](#dashboard-overview), [GET /api/v1/dashboard/fleet](#dashboard-fleet), [GET /api/v1/dashboard/alerts](#dashboard-alerts), [GET /api/v1/dashboard/rescue-risks](#dashboard-rescue-risks), [GET /api/v1/dashboard/hazards](#dashboard-hazards), [PATCH /api/v1/dashboard/hazards/{id}](#review-hazard), [GET /api/v1/dashboard/feedback](#dashboard-feedback), [PATCH /api/v1/dashboard/feedback/{id}](#review-feedback)
- **Analytics** · [GET /api/v1/dashboard/analytics](#dashboard-analytics), [GET /api/v1/dashboard/delays](#dashboard-delays), [GET /api/v1/dashboard/route-performance](#dashboard-route-performance)
- **Administration** · [POST /api/v1/admin/buses](#create-bus), [PATCH /api/v1/admin/buses/{id}](#update-bus), [POST /api/v1/admin/routes](#create-route), [PATCH /api/v1/admin/routes/{id}](#update-route), [POST /api/v1/admin/stops](#create-stop), [PATCH /api/v1/admin/stops/{id}](#update-stop), [POST /api/v1/admin/schedules](#create-schedule), [PATCH /api/v1/admin/schedules/{id}](#update-schedule), [POST /api/v1/admin/fares](#create-fare-table), [PATCH /api/v1/admin/fares/{id}](#update-fare-table), [GET /api/v1/admin/users](#admin-users), [PATCH /api/v1/admin/users/{id}](#update-user)
- **Simulator controls** · [GET /api/v1/simulator/status](#sim-status), [POST /api/v1/simulator/start](#sim-start), [POST /api/v1/simulator/pause](#sim-pause), [POST /api/v1/simulator/resume](#sim-resume), [POST /api/v1/simulator/reset](#sim-reset), [POST /api/v1/simulator/events](#sim-events)

## Response field conventions

Each endpoint lists the fields at the top of `data` or in its array items. Complete nested examples and reusable response schemas are also available in the [OpenAPI specification](openapi.yaml). Omitted optional fields and explicit JSON nulls are distinct. For example, a bus with no accepted position has `location: null`, while a public bus record omits staff assignment fields.

## Server status

<a id="health"></a>

### `GET /health`

**URL** · `http://localhost:5000/health`

Returns process health. The payload is static and does not probe MongoDB.

**Access** · Public. **Rate limit** · No endpoint-specific bucket.

No parameters, request body, or required headers.

**cURL**

```bash
curl -i "$BASE_URL/health"
```

**Fetch API**

```js
const result = await apiFetch(`/health`);
```

**Axios**

```js
const result = await apiAxios(`/health`);
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `success` | `true` | See the example and schema. |
| `service` | `"busmind-sl-server"` | See the example and schema. |
| `status` | `"ok"` | See the example and schema. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "service": "busmind-sl-server",
  "status": "ok"
}
```

<a id="swagger-ui"></a>

### `GET /api-docs`

**URL** · `http://localhost:5000/api-docs`

Serves the same-origin Swagger UI when exposed.

**Access** · Public. **Rate limit** · No endpoint-specific bucket.

No parameters, request body, or required headers.

**cURL**

```bash
curl -i "$BASE_URL/api-docs"
```

**Fetch API**

```js
const result = await apiFetch(`/api-docs`, { responseType: "text" });
```

**Axios**

```js
const result = await apiAxios(`/api-docs`, { responseType: "text" });
```

**200** · Swagger UI HTML with content type `text/html`.

**404 Not Found** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Endpoint not found"
  }
}
```

<a id="open-api-spec"></a>

### `GET /api-docs/openapi.yaml`

**URL** · `http://localhost:5000/api-docs/openapi.yaml`

Serves the OpenAPI document when exposed.

**Access** · Public. **Rate limit** · No endpoint-specific bucket.

No parameters, request body, or required headers.

**cURL**

```bash
curl -i "$BASE_URL/api-docs/openapi.yaml"
```

**Fetch API**

```js
const result = await apiFetch(`/api-docs/openapi.yaml`, { responseType: "text" });
```

**Axios**

```js
const result = await apiAxios(`/api-docs/openapi.yaml`, { responseType: "text" });
```

**200** · OpenAPI 3.1 document with content type `application/yaml`. [Full body](openapi.yaml).

**404 Not Found** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Endpoint not found"
  }
}
```

## Authentication

<a id="register"></a>

### `POST /api/v1/auth/register`

**URL** · `http://localhost:5000/api/v1/auth/register`

Creates a passenger account and returns its profile and access token. Names are trimmed and email is normalized.

**Access** · Public. **Rate limit** · 25 per 15 minutes shared by register and login.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Content-Type | Header | Yes | `application/json` | — | — |
| `email` | Body | Yes | string | — | max chars 254 · email |
| `password` | Body | Yes | string | — | 8 or more characters and no more than 72 UTF-8 bytes. · min chars 8 · max chars 72 |
| `name` | Body | Yes | string | — | min chars 1 · max chars 160 |
| `preferredLanguage` | Body | No | string or null | `"en"` | `en`, `si`, `ta` |

**cURL**

```bash
curl -i -X POST "$BASE_URL/api/v1/auth/register" \
  -H 'Content-Type: application/json' \
  --data "$(jq -nc --arg password "$PASSWORD" '{"email":"rider@example.test","password":$password,"name":"Nimali Perera","preferredLanguage":"si"}')"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/auth/register`, { method: "POST", body: {
  "email": "rider@example.test",
  "password": password,
  "name": "Nimali Perera",
  "preferredLanguage": "si"
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/auth/register`, { method: "POST", body: {
  "email": "rider@example.test",
  "password": password,
  "name": "Nimali Perera",
  "preferredLanguage": "si"
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `user` | UserProfile | See the example and schema. |
| `accessToken` | string | Bearer token for this session. |


**201 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "user": {
      "id": "6b15d4422e3fc62a1e493220",
      "name": "Nimali Perera",
      "email": "rider@example.test",
      "role": "passenger",
      "preferredLanguage": "si",
      "isActive": true
    },
    "accessToken": "<accessToken>"
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Missing or unsupported fields"
  }
}
```

**409 Conflict** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "CONFLICT",
    "message": "A record already exists with those values"
  }
}
```

**429 Too Many Requests** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many requests"
  }
}
```

<a id="login"></a>

### `POST /api/v1/auth/login`

**URL** · `http://localhost:5000/api/v1/auth/login`

Checks the active account, updates lastLoginAt, and returns a signed access token and profile.

**Access** · Public. **Rate limit** · 25 per 15 minutes shared by register and login.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Content-Type | Header | Yes | `application/json` | — | — |
| `email` | Body | Yes | string | — | max chars 254 · email |
| `password` | Body | Yes | string | — | At most 72 UTF-8 bytes. · min chars 1 · max chars 72 |

**cURL**

```bash
curl -i -X POST "$BASE_URL/api/v1/auth/login" \
  -H 'Content-Type: application/json' \
  --data "$(jq -nc --arg email "$EMAIL" --arg password "$PASSWORD" '{"email":$email,"password":$password}')"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/auth/login`, { method: "POST", body: {
  "email": email,
  "password": password
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/auth/login`, { method: "POST", body: {
  "email": email,
  "password": password
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `user` | UserProfile | See the example and schema. |
| `accessToken` | string | Bearer token for this session. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "user": {
      "id": "6b15d441c5d988425767854c",
      "name": "Demo passenger",
      "email": "passenger@busmind.test",
      "role": "passenger",
      "preferredLanguage": "en",
      "isActive": true,
      "lastLoginAt": "2026-12-06T21:31:46.682Z"
    },
    "accessToken": "<accessToken>"
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Missing or unsupported fields"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**429 Too Many Requests** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many requests"
  }
}
```

## User profiles

<a id="get-profile"></a>

### `GET /api/v1/auth/me`

**URL** · `http://localhost:5000/api/v1/auth/me`

Reads the current sanitized user profile. The database role and account status are loaded on each authenticated request.

**Access** · Any active signed-in user. **Rate limit** · No endpoint-specific bucket.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Any active signed-in user. |

**cURL**

```bash
curl -i "$BASE_URL/api/v1/auth/me" \
  -H "Authorization: Bearer $ACCESS_TOKEN"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/auth/me`, { token });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/auth/me`, { token });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `id` | ObjectId string | Public identifier used in follow-up calls. |
| `name` | string | See the example and schema. |
| `email` | string | See the example and schema. |
| `role` | string | `passenger`, `driver`, `conductor`, `authority`, `admin` |
| `preferredLanguage` | string | `en`, `si`, `ta` |
| `isActive` | boolean | Whether the record is eligible for active service or sign-in. |
| `lastLoginAt` | UTC timestamp string | UTC time of last successful login, omitted before first login. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "id": "6b15d441c5d988425767854c",
    "name": "Demo passenger",
    "email": "passenger@busmind.test",
    "role": "passenger",
    "preferredLanguage": "en",
    "isActive": true,
    "lastLoginAt": "2026-12-06T21:31:46.682Z"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

<a id="update-profile"></a>

### `PATCH /api/v1/auth/profile`

**URL** · `http://localhost:5000/api/v1/auth/profile`

Updates one or both profile fields.

**Access** · Any active signed-in user. **Rate limit** · No endpoint-specific bucket.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Any active signed-in user. |
| Content-Type | Header | Yes | `application/json` | — | — |
| `name` | Body | No | string | — | min chars 1 · max chars 160 |
| `preferredLanguage` | Body | No | string | — | `en`, `si`, `ta` |

**cURL**

```bash
curl -i -X PATCH "$BASE_URL/api/v1/auth/profile" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  --data '{"preferredLanguage":"ta"}'
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/auth/profile`, { method: "PATCH", token, body: {
  "preferredLanguage": "ta"
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/auth/profile`, { method: "PATCH", token, body: {
  "preferredLanguage": "ta"
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `id` | ObjectId string | Public identifier used in follow-up calls. |
| `name` | string | See the example and schema. |
| `email` | string | See the example and schema. |
| `role` | string | `passenger`, `driver`, `conductor`, `authority`, `admin` |
| `preferredLanguage` | string | `en`, `si`, `ta` |
| `isActive` | boolean | Whether the record is eligible for active service or sign-in. |
| `lastLoginAt` | UTC timestamp string | UTC time of last successful login, omitted before first login. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "id": "6b15d441c5d988425767854c",
    "name": "Demo passenger",
    "email": "passenger@busmind.test",
    "role": "passenger",
    "preferredLanguage": "ta",
    "isActive": true,
    "lastLoginAt": "2026-12-06T21:31:46.682Z"
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Missing or unsupported fields"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

## Bus registry

<a id="list-buses"></a>

### `GET /api/v1/buses`

**URL** · `http://localhost:5000/api/v1/buses`

Lists registry snapshots, including latest location evidence and unexpired crowding. Omit assigned for public access. With assigned=true a driver/conductor token is required and results are scoped to its assignments. Those rows include gpsSharingAllowed. Optional proximity requires both lat and lng. Sort is busNumber, then _id.

**Access** · Public with optional Bearer token. **Rate limit** · No endpoint-specific bucket.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Conditional | Bearer JWT | — | Public with optional Bearer token. |
| `page` | Query | No | integer | `1` | min 1 · max 10000 |
| `limit` | Query | No | integer | `20` | min 1 · max 100 |
| `q` | Query | No | string | — | min chars 1 · max chars 80 |
| `routeId` | Query | No | ObjectId string | — | — |
| `operator` | Query | No | string | — | min chars 1 · max chars 80 |
| `status` | Query | No | string | — | `active`, `delayed`, `stopped`, `breakdown`, `offline`, `short_turned` |
| `lat` | Query | No | number | — | min -90 · max 90 |
| `lng` | Query | No | number | — | min -180 · max 180 |
| `radiusKm` | Query | No | number | `5` | min 0.1 · max 50 |
| `assigned` | Query | No | string | — | `true` |

**cURL**

```bash
curl -i -G "$BASE_URL/api/v1/buses" \
  --data-urlencode "q=DEMO-138" \
  --data-urlencode "limit=20"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/buses`, { query: {
  "q": "DEMO-138",
  "limit": 20
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/buses`, { query: {
  "q": "DEMO-138",
  "limit": 20
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `items` | array of object | Items: `_id` ObjectId string (MongoDB record identifier used in path parameters.) required; `busNumber` string; `registrationNumber` string required; `operator` string required; `routeId` ObjectId string or null (Route registry ID.) required; `route` object or null (A registry route summary, or null when unavailable. · `_id` ObjectId string (MongoDB record identifier used in path parameters.) required; `routeNumber` string required; `name` string required); `capacity` integer (min 0) required; `currentStatus` string (`active`, `delayed`, `stopped`, `breakdown`, `offline`, `short_turned`) required; `busId` ObjectId string or null (Bus registry ID.) required; `location` GeoJSON Point object or null required; `speedKmh` number or null (min 0) required; `heading` number or null (min 0) required; `locationRecordedAt` UTC timestamp string or null (UTC timestamp supplied with the last accepted ping.) required; `isSimulation` boolean (True for simulator-generated evidence.) required; `isExample` boolean (True for example registry or timetable data.) required; `locationSource` string or null (Server-derived origin of the location or estimate. · `driver`, `conductor`, `passenger_copilot`, `simulator`, `admin`, `timetable`) required; `sourceTimestamp` UTC timestamp string or null (Time of the source evidence, in UTC.) required; `freshness` object (Age and freshness classification of the evidence. · `state` string (`fresh`, `stale`, `unavailable`, `scheduled`) required; `ageSeconds` integer or null (min 0) required) required; `verificationStatus` string (`live_gps_verified`, `crowd_pinged`, `timetable_estimate`, `unknown` · Server-derived evidence badge.) required; `crowdLevel` string (`low`, `moderate`, `crowded`, `unknown`); `reportedAt` UTC timestamp string or null (UTC time of the current crowd report or null.); `source` string or null (`passenger`, `driver`, `conductor`, `system`); `availableSeats` integer or null (Latest eligible staff-provided seat count or null. · min 0); `gpsSharingAllowed` boolean (Whether the assigned account may submit GPS on this bus.) |
| `page` | integer | One-based page index. |
| `limit` | integer | Maximum items requested for one page. |
| `hasMore` | boolean | Whether another page exists. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "items": [
      {
        "_id": "6b15d441c5d9884257678557",
        "busNumber": "DEMO-138",
        "registrationNumber": "DEMO-WP-138",
        "operator": "BusMind Demo",
        "routeId": "6b15d441c5d9884257678556",
        "route": {
          "_id": "6b15d441c5d9884257678556",
          "routeNumber": "138",
          "name": "Pettah to Maharagama"
        },
        "capacity": 40,
        "currentStatus": "offline",
        "busId": "6b15d441c5d9884257678557",
        "location": null,
        "speedKmh": null,
        "heading": null,
        "locationRecordedAt": null,
        "isSimulation": false,
        "isExample": true,
        "locationSource": null,
        "sourceTimestamp": null,
        "freshness": {
          "state": "unavailable",
          "ageSeconds": null
        },
        "verificationStatus": "unknown",
        "crowdLevel": "unknown",
        "reportedAt": null,
        "source": null,
        "availableSeats": null
      }
    ],
    "page": 1,
    "limit": 20,
    "hasMore": false
  }
}
```

**200 alternate access or filter** · Executed on isolated MongoDB using assigned=true and driver token

```json
{
  "success": true,
  "data": {
    "items": [
      {
        "_id": "6b15d441c5d9884257678557",
        "busNumber": "DEMO-138",
        "registrationNumber": "DEMO-WP-138",
        "operator": "BusMind Demo",
        "routeId": "6b15d441c5d9884257678556",
        "route": {
          "_id": "6b15d441c5d9884257678556",
          "routeNumber": "138",
          "name": "Pettah to Maharagama"
        },
        "capacity": 40,
        "currentStatus": "offline",
        "busId": "6b15d441c5d9884257678557",
        "location": null,
        "speedKmh": null,
        "heading": null,
        "locationRecordedAt": null,
        "isSimulation": false,
        "isExample": true,
        "locationSource": null,
        "sourceTimestamp": null,
        "freshness": {
          "state": "unavailable",
          "ageSeconds": null
        },
        "verificationStatus": "unknown",
        "crowdLevel": "unknown",
        "reportedAt": null,
        "source": null,
        "availableSeats": null,
        "gpsSharingAllowed": true
      }
    ],
    "page": 1,
    "limit": 20,
    "hasMore": false
  }
}
```

**200 empty** · Isolated empty result with page number normalized

```json
{
  "success": true,
  "data": {
    "items": [],
    "page": 1,
    "limit": 20,
    "hasMore": false
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Invalid page"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

<a id="nearby-buses"></a>

### `GET /api/v1/buses/nearby`

**URL** · `http://localhost:5000/api/v1/buses/nearby`

Searches bus snapshots in a radius using their stored coordinates. Inspect freshness before treating a returned point as current. Sorted by busNumber, then _id. Distance is a filter.

**Access** · Public. **Rate limit** · No endpoint-specific bucket.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| `page` | Query | No | integer | `1` | min 1 · max 10000 |
| `limit` | Query | No | integer | `20` | min 1 · max 100 |
| `q` | Query | No | string | — | min chars 1 · max chars 80 |
| `routeId` | Query | No | ObjectId string | — | — |
| `operator` | Query | No | string | — | min chars 1 · max chars 80 |
| `status` | Query | No | string | — | `active`, `delayed`, `stopped`, `breakdown`, `offline`, `short_turned` |
| `lat` | Query | Yes | number | — | min -90 · max 90 |
| `lng` | Query | Yes | number | — | min -180 · max 180 |
| `radiusKm` | Query | No | number | `5` | min 0.1 · max 50 |

**cURL**

```bash
curl -i -G "$BASE_URL/api/v1/buses/nearby" \
  --data-urlencode "lat=6.9374" \
  --data-urlencode "lng=79.8557" \
  --data-urlencode "radiusKm=5"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/buses/nearby`, { query: {
  "lat": 6.9374,
  "lng": 79.8557,
  "radiusKm": 5
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/buses/nearby`, { query: {
  "lat": 6.9374,
  "lng": 79.8557,
  "radiusKm": 5
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `items` | array of object | Items: `_id` ObjectId string (MongoDB record identifier used in path parameters.) required; `busNumber` string; `registrationNumber` string required; `operator` string required; `routeId` ObjectId string or null (Route registry ID.) required; `route` object or null (A registry route summary, or null when unavailable. · `_id` ObjectId string (MongoDB record identifier used in path parameters.) required; `routeNumber` string required; `name` string required); `capacity` integer (min 0) required; `currentStatus` string (`active`, `delayed`, `stopped`, `breakdown`, `offline`, `short_turned`) required; `busId` ObjectId string or null (Bus registry ID.) required; `location` GeoJSON Point object or null required; `speedKmh` number or null (min 0) required; `heading` number or null (min 0) required; `locationRecordedAt` UTC timestamp string or null (UTC timestamp supplied with the last accepted ping.) required; `isSimulation` boolean (True for simulator-generated evidence.) required; `isExample` boolean (True for example registry or timetable data.) required; `locationSource` string or null (Server-derived origin of the location or estimate. · `driver`, `conductor`, `passenger_copilot`, `simulator`, `admin`, `timetable`) required; `sourceTimestamp` UTC timestamp string or null (Time of the source evidence, in UTC.) required; `freshness` object (Age and freshness classification of the evidence. · `state` string (`fresh`, `stale`, `unavailable`, `scheduled`) required; `ageSeconds` integer or null (min 0) required) required; `verificationStatus` string (`live_gps_verified`, `crowd_pinged`, `timetable_estimate`, `unknown` · Server-derived evidence badge.) required; `crowdLevel` string (`low`, `moderate`, `crowded`, `unknown`); `reportedAt` UTC timestamp string or null (UTC time of the current crowd report or null.); `source` string or null (`passenger`, `driver`, `conductor`, `system`); `availableSeats` integer or null (Latest eligible staff-provided seat count or null. · min 0) |
| `page` | integer | One-based page index. |
| `limit` | integer | Maximum items requested for one page. |
| `hasMore` | boolean | Whether another page exists. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "items": [
      {
        "_id": "6b15d441c5d9884257678557",
        "busNumber": "DEMO-138",
        "registrationNumber": "DEMO-WP-138",
        "operator": "BusMind Demo",
        "routeId": "6b15d441c5d9884257678556",
        "route": {
          "_id": "6b15d441c5d9884257678556",
          "routeNumber": "138",
          "name": "Pettah to Maharagama"
        },
        "capacity": 40,
        "currentStatus": "active",
        "busId": "6b15d441c5d9884257678557",
        "location": {
          "type": "Point",
          "coordinates": [
            79.8557,
            6.9374
          ]
        },
        "speedKmh": 20,
        "heading": 90,
        "locationRecordedAt": "2026-12-06T21:31:46.983Z",
        "isSimulation": false,
        "isExample": true,
        "locationSource": "driver",
        "sourceTimestamp": "2026-12-06T21:31:46.983Z",
        "freshness": {
          "state": "fresh",
          "ageSeconds": 0
        },
        "verificationStatus": "live_gps_verified",
        "crowdLevel": "unknown",
        "reportedAt": null,
        "source": null,
        "availableSeats": null
      }
    ],
    "page": 1,
    "limit": 20,
    "hasMore": false
  }
}
```

**200 empty** · Isolated empty result with page number normalized

```json
{
  "success": true,
  "data": {
    "items": [],
    "page": 1,
    "limit": 20,
    "hasMore": false
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Invalid page"
  }
}
```

<a id="get-bus"></a>

### `GET /api/v1/buses/{id}`

**URL** · `http://localhost:5000/api/v1/buses/{id}`

Returns the public bus, route summary, telemetry metadata, and current crowd view. route may be null. Public results omit driver and conductor IDs.

**Access** · Public. **Rate limit** · No endpoint-specific bucket.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| `id` | Path | Yes | ObjectId string | — | — |

**cURL**

```bash
curl -i "$BASE_URL/api/v1/buses/${BUS_ID}"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/buses/${busId}`);
```

**Axios**

```js
const result = await apiAxios(`/api/v1/buses/${busId}`);
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `_id` | ObjectId string | MongoDB record identifier used in path parameters. |
| `busNumber` | string | See the example and schema. |
| `registrationNumber` | string | See the example and schema. |
| `operator` | string | See the example and schema. |
| `routeId` | ObjectId string or null | Route registry ID. |
| `route` | object or null | A registry route summary, or null when unavailable. |
| `capacity` | integer | min 0 |
| `currentStatus` | string | `active`, `delayed`, `stopped`, `breakdown`, `offline`, `short_turned` |
| `busId` | ObjectId string or null | Bus registry ID. |
| `location` | GeoJSON Point object or null | See the example and schema. |
| `speedKmh` | number or null | min 0 |
| `heading` | number or null | min 0 |
| `locationRecordedAt` | UTC timestamp string or null | UTC timestamp supplied with the last accepted ping. |
| `isSimulation` | boolean | True for simulator-generated evidence. |
| `isExample` | boolean | True for example registry or timetable data. |
| `locationSource` | string or null | Server-derived origin of the location or estimate. |
| `sourceTimestamp` | UTC timestamp string or null | Time of the source evidence, in UTC. |
| `freshness` | object | Age and freshness classification of the evidence. |
| `verificationStatus` | string | Server-derived evidence badge. `live_gps_verified`, `crowd_pinged`, `timetable_estimate`, `unknown` · Server-derived evidence badge. |
| `crowdLevel` | string | `low`, `moderate`, `crowded`, `unknown` |
| `reportedAt` | UTC timestamp string or null | UTC time of the current crowd report or null. |
| `source` | string or null | `passenger`, `driver`, `conductor`, `system` |
| `availableSeats` | integer or null | Latest eligible staff-provided seat count or null. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "_id": "6b15d441c5d9884257678557",
    "busNumber": "DEMO-138",
    "registrationNumber": "DEMO-WP-138",
    "operator": "BusMind Demo",
    "routeId": "6b15d441c5d9884257678556",
    "route": {
      "_id": "6b15d441c5d9884257678556",
      "routeNumber": "138",
      "name": "Pettah to Maharagama"
    },
    "capacity": 40,
    "currentStatus": "active",
    "busId": "6b15d441c5d9884257678557",
    "location": {
      "type": "Point",
      "coordinates": [
        79.8557,
        6.9374
      ]
    },
    "speedKmh": 20,
    "heading": 90,
    "locationRecordedAt": "2026-12-06T21:31:46.983Z",
    "isSimulation": false,
    "isExample": true,
    "locationSource": "driver",
    "sourceTimestamp": "2026-12-06T21:31:46.983Z",
    "freshness": {
      "state": "fresh",
      "ageSeconds": 0
    },
    "verificationStatus": "live_gps_verified",
    "crowdLevel": "unknown",
    "reportedAt": null,
    "source": null,
    "availableSeats": null
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Invalid ID"
  }
}
```

**404 Not Found** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Bus not found"
  }
}
```

## Routes

<a id="list-routes"></a>

### `GET /api/v1/routes`

**URL** · `http://localhost:5000/api/v1/routes`

Lists active routes without geometry or embedded stop rows. q matches route number, name or operator. Sort is routeNumber, then _id.

**Access** · Public. **Rate limit** · No endpoint-specific bucket.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| `page` | Query | No | integer | `1` | min 1 · max 10000 |
| `limit` | Query | No | integer | `20` | min 1 · max 100 |
| `q` | Query | No | string | — | min chars 1 · max chars 80 |
| `province` | Query | No | string | — | min chars 1 · max chars 80 |
| `district` | Query | No | string | — | min chars 1 · max chars 80 |
| `operator` | Query | No | string | — | min chars 1 · max chars 80 |
| `serviceType` | Query | No | string | — | `sltb`, `private`, `semi_luxury`, `luxury`, `expressway`, `other` |

**cURL**

```bash
curl -i -G "$BASE_URL/api/v1/routes" \
  --data-urlencode "q=138"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/routes`, { query: {
  "q": "138"
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/routes`, { query: {
  "q": "138"
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `items` | array of object | Items: `_id` ObjectId string (MongoDB record identifier used in path parameters.) required; `isExample` boolean (True for example registry or timetable data.) required; `routeNumber` string required; `createdAt` UTC timestamp string (UTC time when the record was created.) required; `district` string required; `estimatedDurationMinutes` integer required; `isActive` boolean (Whether the record is eligible for active service or sign-in.) required; `name` string required; `operator` string required; `province` string required; `serviceType` string (`sltb`, `private`, `semi_luxury`, `luxury`, `expressway`, `other`) required; `updatedAt` UTC timestamp string (UTC time when it was updated.) required |
| `page` | integer | One-based page index. |
| `limit` | integer | Maximum items requested for one page. |
| `hasMore` | boolean | Whether another page exists. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "items": [
      {
        "_id": "6b15d441c5d9884257678556",
        "isExample": true,
        "routeNumber": "138",
        "createdAt": "2026-12-06T21:31:45.109Z",
        "district": "Colombo",
        "estimatedDurationMinutes": 45,
        "isActive": true,
        "name": "Pettah to Maharagama",
        "operator": "BusMind Demo",
        "province": "Western",
        "serviceType": "private",
        "updatedAt": "2026-12-06T21:31:45.109Z"
      }
    ],
    "page": 1,
    "limit": 20,
    "hasMore": false
  }
}
```

**200 empty** · Isolated empty result with page number normalized

```json
{
  "success": true,
  "data": {
    "items": [],
    "page": 1,
    "limit": 20,
    "hasMore": false
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Invalid page"
  }
}
```

<a id="get-route"></a>

### `GET /api/v1/routes/{id}`

**URL** · `http://localhost:5000/api/v1/routes/{id}`

Returns an active route with geometry and ordered stop rows expanded with the stop record.

**Access** · Public. **Rate limit** · No endpoint-specific bucket.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| `id` | Path | Yes | ObjectId string | — | — |

**cURL**

```bash
curl -i "$BASE_URL/api/v1/routes/${ROUTE_ID}"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/routes/${routeId}`);
```

**Axios**

```js
const result = await apiAxios(`/api/v1/routes/${routeId}`);
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `_id` | ObjectId string | MongoDB record identifier used in path parameters. |
| `isExample` | boolean | True for example registry or timetable data. |
| `routeNumber` | string | See the example and schema. |
| `createdAt` | UTC timestamp string | UTC time when the record was created. |
| `district` | string | See the example and schema. |
| `estimatedDurationMinutes` | integer | See the example and schema. |
| `isActive` | boolean | Whether the record is eligible for active service or sign-in. |
| `name` | string | See the example and schema. |
| `operator` | string | See the example and schema. |
| `polyline` | array of coordinate tuple | Items: [longitude, latitude] · min items 2 · max items 2 · Each pair uses longitude −180…180, latitude −90…90. |
| `province` | string | See the example and schema. |
| `serviceType` | string | `sltb`, `private`, `semi_luxury`, `luxury`, `expressway`, `other` |
| `stops` | array of object | Items: `stopId` ObjectId string (Halt registry ID.) required; `sequence` integer (min 0) required; `distanceFromStartKm` number (min 0) required; `fareStageFromStart` integer (min 0) required; `stop` Stop or null required |
| `updatedAt` | UTC timestamp string | UTC time when it was updated. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "_id": "6b15d441c5d9884257678556",
    "isExample": true,
    "routeNumber": "138",
    "createdAt": "2026-12-06T21:31:45.109Z",
    "district": "Colombo",
    "estimatedDurationMinutes": 45,
    "isActive": true,
    "name": "Pettah to Maharagama",
    "operator": "BusMind Demo",
    "polyline": [
      [
        79.8557,
        6.9374
      ],
      [
        79.863,
        6.9167
      ],
      [
        79.9003,
        6.873
      ],
      [
        79.926,
        6.8489
      ]
    ],
    "province": "Western",
    "serviceType": "private",
    "stops": [
      {
        "stopId": "6b15d441c5d9884257678551",
        "sequence": 0,
        "distanceFromStartKm": 0,
        "fareStageFromStart": 0,
        "stop": {
          "_id": "6b15d441c5d9884257678551",
          "name": {
            "en": "Pettah",
            "si": "පිටකොටුව",
            "ta": "புறக்கோட்டை"
          },
          "isExample": true,
          "aliases": [
            "Pitakotuwa",
            "Purakkottai",
            "Central Bus Stand"
          ],
          "createdAt": "2026-12-06T21:31:45.109Z",
          "district": "Colombo",
          "isActive": true,
          "location": {
            "type": "Point",
            "coordinates": [
              79.8557,
              6.9374
            ]
          },
          "province": "Western",
          "updatedAt": "2026-12-06T21:31:45.109Z"
        }
      },
      {
        "stopId": "6b15d441c5d9884257678553",
        "sequence": 1,
        "distanceFromStartKm": 3,
        "fareStageFromStart": 2,
        "stop": {
          "_id": "6b15d441c5d9884257678553",
          "name": {
            "en": "Town Hall",
            "si": "නගර ශාලාව",
            "ta": "நகர மண்டபம்"
          },
          "isExample": true,
          "aliases": [
            "Nagara Shalawa",
            "Viharamahadevi Park"
          ],
          "createdAt": "2026-12-06T21:31:45.109Z",
          "district": "Colombo",
          "isActive": true,
          "location": {
            "type": "Point",
            "coordinates": [
              79.863,
              6.9167
            ]
          },
          "province": "Western",
          "updatedAt": "2026-12-06T21:31:45.109Z"
        }
      },
      {
        "stopId": "6b15d441c5d9884257678555",
        "sequence": 2,
        "distanceFromStartKm": 9,
        "fareStageFromStart": 4,
        "stop": {
          "_id": "6b15d441c5d9884257678555",
          "isExample": true,
          "name": {
            "en": "Nugegoda",
            "si": "නුගේගොඩ",
            "ta": "நுகேகொட"
          },
          "aliases": [
            "Nugegoda Junction",
            "Nukekoda"
          ],
          "createdAt": "2026-12-06T21:31:45.109Z",
          "district": "Colombo",
          "isActive": true,
          "location": {
            "type": "Point",
            "coordinates": [
              79.9003,
              6.873
            ]
          },
          "province": "Western",
          "updatedAt": "2026-12-06T21:31:45.109Z"
        }
      },
      {
        "stopId": "6b15d441c5d9884257678554",
        "sequence": 3,
        "distanceFromStartKm": 14,
        "fareStageFromStart": 6,
        "stop": {
          "_id": "6b15d441c5d9884257678554",
          "name": {
            "en": "Maharagama",
            "si": "මහරගම",
            "ta": "மகரகம"
          },
          "isExample": true,
          "aliases": [
            "Maharagama Junction"
          ],
          "createdAt": "2026-12-06T21:31:45.109Z",
          "district": "Colombo",
          "isActive": true,
          "location": {
            "type": "Point",
            "coordinates": [
              79.926,
              6.8489
            ]
          },
          "province": "Western",
          "updatedAt": "2026-12-06T21:31:45.109Z"
        }
      }
    ],
    "updatedAt": "2026-12-06T21:31:45.109Z"
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Invalid ID"
  }
}
```

**404 Not Found** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Route not found"
  }
}
```

<a id="route-buses"></a>

### `GET /api/v1/routes/{id}/buses`

**URL** · `http://localhost:5000/api/v1/routes/{id}/buses`

Lists buses on an active route. The path route takes precedence over the optional routeId filter.

**Access** · Public. **Rate limit** · No endpoint-specific bucket.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| `id` | Path | Yes | ObjectId string | — | — |
| `page` | Query | No | integer | `1` | min 1 · max 10000 |
| `limit` | Query | No | integer | `20` | min 1 · max 100 |
| `q` | Query | No | string | — | min chars 1 · max chars 80 |
| `routeId` | Query | No | ObjectId string | — | — |
| `operator` | Query | No | string | — | min chars 1 · max chars 80 |
| `status` | Query | No | string | — | `active`, `delayed`, `stopped`, `breakdown`, `offline`, `short_turned` |
| `lat` | Query | No | number | — | min -90 · max 90 |
| `lng` | Query | No | number | — | min -180 · max 180 |
| `radiusKm` | Query | No | number | `5` | min 0.1 · max 50 |

**cURL**

```bash
curl -i "$BASE_URL/api/v1/routes/${ROUTE_ID}/buses"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/routes/${routeId}/buses`);
```

**Axios**

```js
const result = await apiAxios(`/api/v1/routes/${routeId}/buses`);
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `items` | array of object | Items: `_id` ObjectId string (MongoDB record identifier used in path parameters.) required; `busNumber` string or null; `registrationNumber` string required; `operator` string required; `routeId` ObjectId string or null (Route registry ID.) required; `route` object or null (A registry route summary, or null when unavailable. · `_id` ObjectId string (MongoDB record identifier used in path parameters.) required; `routeNumber` string required; `name` string required); `capacity` integer (min 0) required; `currentStatus` string (`active`, `delayed`, `stopped`, `breakdown`, `offline`, `short_turned`) required; `busId` ObjectId string or null (Bus registry ID.) required; `location` GeoJSON Point object or null required; `speedKmh` number or null (min 0) required; `heading` number or null (min 0) required; `locationRecordedAt` UTC timestamp string or null (UTC timestamp supplied with the last accepted ping.) required; `isSimulation` boolean (True for simulator-generated evidence.) required; `isExample` boolean (True for example registry or timetable data.) required; `locationSource` string or null (Server-derived origin of the location or estimate. · `driver`, `conductor`, `passenger_copilot`, `simulator`, `admin`, `timetable`) required; `sourceTimestamp` UTC timestamp string or null (Time of the source evidence, in UTC.) required; `freshness` object (Age and freshness classification of the evidence. · `state` string (`fresh`, `stale`, `unavailable`, `scheduled`) required; `ageSeconds` integer or null (min 0) required) required; `verificationStatus` string (`live_gps_verified`, `crowd_pinged`, `timetable_estimate`, `unknown` · Server-derived evidence badge.) required; `crowdLevel` string (`low`, `moderate`, `crowded`, `unknown`); `reportedAt` UTC timestamp string or null (UTC time of the current crowd report or null.); `source` string or null (`passenger`, `driver`, `conductor`, `system`); `availableSeats` integer or null (Latest eligible staff-provided seat count or null. · min 0) |
| `page` | integer | One-based page index. |
| `limit` | integer | Maximum items requested for one page. |
| `hasMore` | boolean | Whether another page exists. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "items": [
      {
        "_id": "6b15d441c5d9884257678557",
        "busNumber": "DEMO-138",
        "registrationNumber": "DEMO-WP-138",
        "operator": "BusMind Demo",
        "routeId": "6b15d441c5d9884257678556",
        "route": {
          "_id": "6b15d441c5d9884257678556",
          "routeNumber": "138",
          "name": "Pettah to Maharagama"
        },
        "capacity": 40,
        "currentStatus": "offline",
        "busId": "6b15d441c5d9884257678557",
        "location": null,
        "speedKmh": null,
        "heading": null,
        "locationRecordedAt": null,
        "isSimulation": false,
        "isExample": true,
        "locationSource": null,
        "sourceTimestamp": null,
        "freshness": {
          "state": "unavailable",
          "ageSeconds": null
        },
        "verificationStatus": "unknown",
        "crowdLevel": "unknown",
        "reportedAt": null,
        "source": null,
        "availableSeats": null
      }
    ],
    "page": 1,
    "limit": 20,
    "hasMore": false
  }
}
```

**200 empty** · Isolated empty result with page number normalized

```json
{
  "success": true,
  "data": {
    "items": [],
    "page": 1,
    "limit": 20,
    "hasMore": false
  }
}
```

**400 Bad Request** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Invalid ID"
  }
}
```

**404 Not Found** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Route not found"
  }
}
```

## Bus stops

<a id="route-stops"></a>

### `GET /api/v1/routes/{id}/stops`

**URL** · `http://localhost:5000/api/v1/routes/{id}/stops`

Returns ordered stop rows as a bare data array. Each row includes sequence, distance, cumulative fare stage and the embedded stop record or null.

**Access** · Public. **Rate limit** · No endpoint-specific bucket.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| `id` | Path | Yes | ObjectId string | — | — |

**cURL**

```bash
curl -i "$BASE_URL/api/v1/routes/${ROUTE_ID}/stops"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/routes/${routeId}/stops`);
```

**Axios**

```js
const result = await apiAxios(`/api/v1/routes/${routeId}/stops`);
```

Fields in `data[]`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `stopId` | ObjectId string | Halt registry ID. |
| `sequence` | integer | min 0 |
| `distanceFromStartKm` | number | min 0 |
| `fareStageFromStart` | integer | min 0 |
| `stop` | Stop or null | See the example and schema. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": [
    {
      "stopId": "6b15d441c5d9884257678551",
      "sequence": 0,
      "distanceFromStartKm": 0,
      "fareStageFromStart": 0,
      "stop": {
        "_id": "6b15d441c5d9884257678551",
        "name": {
          "en": "Pettah",
          "si": "පිටකොටුව",
          "ta": "புறக்கோட்டை"
        },
        "isExample": true,
        "aliases": [
          "Pitakotuwa",
          "Purakkottai",
          "Central Bus Stand"
        ],
        "createdAt": "2026-12-06T21:31:45.109Z",
        "district": "Colombo",
        "isActive": true,
        "location": {
          "type": "Point",
          "coordinates": [
            79.8557,
            6.9374
          ]
        },
        "province": "Western",
        "updatedAt": "2026-12-06T21:31:45.109Z"
      }
    },
    {
      "stopId": "6b15d441c5d9884257678553",
      "sequence": 1,
      "distanceFromStartKm": 3,
      "fareStageFromStart": 2,
      "stop": {
        "_id": "6b15d441c5d9884257678553",
        "name": {
          "en": "Town Hall",
          "si": "නගර ශාලාව",
          "ta": "நகர மண்டபம்"
        },
        "isExample": true,
        "aliases": [
          "Nagara Shalawa",
          "Viharamahadevi Park"
        ],
        "createdAt": "2026-12-06T21:31:45.109Z",
        "district": "Colombo",
        "isActive": true,
        "location": {
          "type": "Point",
          "coordinates": [
            79.863,
            6.9167
          ]
        },
        "province": "Western",
        "updatedAt": "2026-12-06T21:31:45.109Z"
      }
    },
    {
      "stopId": "6b15d441c5d9884257678555",
      "sequence": 2,
      "distanceFromStartKm": 9,
      "fareStageFromStart": 4,
      "stop": {
        "_id": "6b15d441c5d9884257678555",
        "isExample": true,
        "name": {
          "en": "Nugegoda",
          "si": "නුගේගොඩ",
          "ta": "நுகேகொட"
        },
        "aliases": [
          "Nugegoda Junction",
          "Nukekoda"
        ],
        "createdAt": "2026-12-06T21:31:45.109Z",
        "district": "Colombo",
        "isActive": true,
        "location": {
          "type": "Point",
          "coordinates": [
            79.9003,
            6.873
          ]
        },
        "province": "Western",
        "updatedAt": "2026-12-06T21:31:45.109Z"
      }
    },
    {
      "stopId": "6b15d441c5d9884257678554",
      "sequence": 3,
      "distanceFromStartKm": 14,
      "fareStageFromStart": 6,
      "stop": {
        "_id": "6b15d441c5d9884257678554",
        "name": {
          "en": "Maharagama",
          "si": "මහරගම",
          "ta": "மகரகம"
        },
        "isExample": true,
        "aliases": [
          "Maharagama Junction"
        ],
        "createdAt": "2026-12-06T21:31:45.109Z",
        "district": "Colombo",
        "isActive": true,
        "location": {
          "type": "Point",
          "coordinates": [
            79.926,
            6.8489
          ]
        },
        "province": "Western",
        "updatedAt": "2026-12-06T21:31:45.109Z"
      }
    }
  ]
}
```

**400 Bad Request** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Invalid ID"
  }
}
```

**404 Not Found** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Route not found"
  }
}
```

<a id="list-stops"></a>

### `GET /api/v1/stops`

**URL** · `http://localhost:5000/api/v1/stops`

Lists active stops by names, aliases, district, or radius. Radius requires both lat and lng. Sort is English name, then _id.

**Access** · Public. **Rate limit** · No endpoint-specific bucket.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| `page` | Query | No | integer | `1` | min 1 · max 10000 |
| `limit` | Query | No | integer | `20` | min 1 · max 100 |
| `q` | Query | No | string | — | min chars 1 · max chars 80 |
| `lat` | Query | No | number | — | min -90 · max 90 |
| `lng` | Query | No | number | — | min -180 · max 180 |
| `radiusKm` | Query | No | number | `5` | min 0.1 · max 50 |

**cURL**

```bash
curl -i -G "$BASE_URL/api/v1/stops" \
  --data-urlencode "q=Pettah"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/stops`, { query: {
  "q": "Pettah"
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/stops`, { query: {
  "q": "Pettah"
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `items` | array of object | Items: `_id` ObjectId string (MongoDB record identifier used in path parameters.) required; `name` object (`en` string required; `si` string required; `ta` string required) required; `isExample` boolean (True for example registry or timetable data.) required; `aliases` array of string required; `createdAt` UTC timestamp string (UTC time when the record was created.) required; `district` string required; `isActive` boolean (Whether the record is eligible for active service or sign-in.) required; `location` GeoJSON Point object or null required; `province` string required; `updatedAt` UTC timestamp string (UTC time when it was updated.) required |
| `page` | integer | One-based page index. |
| `limit` | integer | Maximum items requested for one page. |
| `hasMore` | boolean | Whether another page exists. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "items": [
      {
        "_id": "6b15d441c5d9884257678551",
        "name": {
          "en": "Pettah",
          "si": "පිටකොටුව",
          "ta": "புறக்கோட்டை"
        },
        "isExample": true,
        "aliases": [
          "Pitakotuwa",
          "Purakkottai",
          "Central Bus Stand"
        ],
        "createdAt": "2026-12-06T21:31:45.109Z",
        "district": "Colombo",
        "isActive": true,
        "location": {
          "type": "Point",
          "coordinates": [
            79.8557,
            6.9374
          ]
        },
        "province": "Western",
        "updatedAt": "2026-12-06T21:31:45.109Z"
      }
    ],
    "page": 1,
    "limit": 20,
    "hasMore": false
  }
}
```

**200 empty** · Isolated empty result with page number normalized

```json
{
  "success": true,
  "data": {
    "items": [],
    "page": 1,
    "limit": 20,
    "hasMore": false
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Invalid page"
  }
}
```

<a id="get-stop"></a>

### `GET /api/v1/stops/{id}`

**URL** · `http://localhost:5000/api/v1/stops/{id}`

Reads an active halt record and its localized names and GeoJSON location.

**Access** · Public. **Rate limit** · No endpoint-specific bucket.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| `id` | Path | Yes | ObjectId string | — | — |

**cURL**

```bash
curl -i "$BASE_URL/api/v1/stops/${STOP_ID}"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/stops/${stopId}`);
```

**Axios**

```js
const result = await apiAxios(`/api/v1/stops/${stopId}`);
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `_id` | ObjectId string | MongoDB record identifier used in path parameters. |
| `name` | object | `en` string required; `si` string required; `ta` string required |
| `isExample` | boolean | True for example registry or timetable data. |
| `aliases` | array of string | See the example and schema. |
| `createdAt` | UTC timestamp string | UTC time when the record was created. |
| `district` | string | See the example and schema. |
| `isActive` | boolean | Whether the record is eligible for active service or sign-in. |
| `location` | GeoJSON Point object or null | See the example and schema. |
| `province` | string | See the example and schema. |
| `updatedAt` | UTC timestamp string | UTC time when it was updated. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "_id": "6b15d441c5d9884257678551",
    "name": {
      "en": "Pettah",
      "si": "පිටකොටුව",
      "ta": "புறக்கோட்டை"
    },
    "isExample": true,
    "aliases": [
      "Pitakotuwa",
      "Purakkottai",
      "Central Bus Stand"
    ],
    "createdAt": "2026-12-06T21:31:45.109Z",
    "district": "Colombo",
    "isActive": true,
    "location": {
      "type": "Point",
      "coordinates": [
        79.8557,
        6.9374
      ]
    },
    "province": "Western",
    "updatedAt": "2026-12-06T21:31:45.109Z"
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Invalid ID"
  }
}
```

**404 Not Found** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Stop not found"
  }
}
```

## Schedules

<a id="route-schedules"></a>

### `GET /api/v1/routes/{id}/schedules`

**URL** · `http://localhost:5000/api/v1/routes/{id}/schedules`

Lists active recurring templates and the corresponding dated trip, when materialized. trip can be null. verified requires lastVerifiedAt and isSimulation=false. Templates and dated trips may have different IDs. Sort is departureTime, tripOrder, _id.

**Access** · Public. **Rate limit** · No endpoint-specific bucket.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| `id` | Path | Yes | ObjectId string | — | — |
| `page` | Query | No | integer | `1` | min 1 · max 10000 |
| `limit` | Query | No | integer | `20` | min 1 · max 100 |
| `date` | Query | No | string | — | Local service date; defaults to today in Asia/Colombo. · date |
| `busId` | Query | No | ObjectId string | — | — |

**cURL**

```bash
curl -i -G "$BASE_URL/api/v1/routes/${ROUTE_ID}/schedules" \
  --data-urlencode "busId=$BUS_ID"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/routes/${routeId}/schedules`, { query: {
  "busId": busId
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/routes/${routeId}/schedules`, { query: {
  "busId": busId
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `items` | array of object | Items: `_id` ObjectId string (MongoDB record identifier used in path parameters.) required; `routeId` ObjectId string or null (Route registry ID.) required; `departureTime` string (Recurring local Asia/Colombo departure time.) required; `isExample` boolean (True for example registry or timetable data.) required; `busId` ObjectId string or null (Bus registry ID.); `createdAt` UTC timestamp string (UTC time when the record was created.) required; `estimatedDurationMinutes` integer required; `isActive` boolean (Whether the record is eligible for active service or sign-in.) required; `operatingDays` array of string (Items: `mon`, `tue`, `wed`, `thu`, `fri`, `sat`, `sun`) required; `tripOrder` integer (Template order within the service. · min 0) required; `updatedAt` UTC timestamp string (UTC time when it was updated.) required; `trip` DatedTrip or null required; `verified` boolean (True if the dated trip has verification and is not simulated.) required |
| `page` | integer | One-based page index. |
| `limit` | integer | Maximum items requested for one page. |
| `hasMore` | boolean | Whether another page exists. |
| `serviceDate` | string | See the example and schema. |
| `timeZone` | string | `Asia/Colombo` |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "items": [
      {
        "_id": "6b15d441c5d9884257678558",
        "routeId": "6b15d441c5d9884257678556",
        "departureTime": "08:00",
        "isExample": true,
        "busId": "6b15d441c5d9884257678557",
        "createdAt": "2026-12-06T21:31:45.109Z",
        "estimatedDurationMinutes": 45,
        "isActive": true,
        "operatingDays": [
          "mon",
          "tue",
          "wed",
          "thu",
          "fri",
          "sat",
          "sun"
        ],
        "tripOrder": 0,
        "updatedAt": "2026-12-06T21:31:45.109Z",
        "trip": {
          "_id": "6b15d442c5d9884257678567",
          "scheduleId": "6b15d441c5d9884257678558",
          "scheduledDepartureAt": "2026-12-07T02:30:00.000Z",
          "busId": "6b15d441c5d9884257678557",
          "createdAt": "2026-12-06T21:31:46.010Z",
          "departureStatus": "scheduled",
          "isActive": true,
          "isExample": true,
          "isSimulation": false,
          "routeId": "6b15d441c5d9884257678556",
          "updatedAt": "2026-12-06T21:31:46.010Z"
        },
        "verified": false
      },
      {
        "_id": "6b15d441c5d9884257678559",
        "routeId": "6b15d441c5d9884257678556",
        "departureTime": "17:30",
        "isExample": true,
        "busId": "6b15d441c5d9884257678557",
        "createdAt": "2026-12-06T21:31:45.109Z",
        "estimatedDurationMinutes": 45,
        "isActive": true,
        "operatingDays": [
          "mon",
          "tue",
          "wed",
          "thu",
          "fri",
          "sat",
          "sun"
        ],
        "tripOrder": 1,
        "updatedAt": "2026-12-06T21:31:45.109Z",
        "trip": {
          "_id": "6b15d442c5d9884257678568",
          "scheduleId": "6b15d441c5d9884257678559",
          "scheduledDepartureAt": "2026-12-07T12:00:00.000Z",
          "busId": "6b15d441c5d9884257678557",
          "createdAt": "2026-12-06T21:31:46.010Z",
          "departureStatus": "scheduled",
          "isActive": true,
          "isExample": true,
          "isSimulation": false,
          "routeId": "6b15d441c5d9884257678556",
          "updatedAt": "2026-12-06T21:31:46.010Z"
        },
        "verified": false
      },
      {
        "_id": "6b15d441c5d988425767855a",
        "routeId": "6b15d441c5d9884257678556",
        "departureTime": "19:00",
        "isExample": true,
        "busId": "6b15d441c5d9884257678557",
        "createdAt": "2026-12-06T21:31:45.109Z",
        "estimatedDurationMinutes": 45,
        "isActive": true,
        "operatingDays": [
          "mon",
          "tue",
          "wed",
          "thu",
          "fri",
          "sat",
          "sun"
        ],
        "tripOrder": 2,
        "updatedAt": "2026-12-06T21:31:45.109Z",
        "trip": {
          "_id": "6b15d442c5d9884257678569",
          "scheduleId": "6b15d441c5d988425767855a",
          "scheduledDepartureAt": "2026-12-07T13:30:00.000Z",
          "busId": "6b15d441c5d9884257678557",
          "createdAt": "2026-12-06T21:31:46.010Z",
          "departureStatus": "scheduled",
          "isActive": true,
          "isExample": true,
          "isSimulation": false,
          "routeId": "6b15d441c5d9884257678556",
          "updatedAt": "2026-12-06T21:31:46.010Z"
        },
        "verified": false
      }
    ],
    "page": 1,
    "limit": 20,
    "hasMore": false,
    "serviceDate": "2026-12-07",
    "timeZone": "Asia/Colombo"
  }
}
```

**200 empty** · Isolated empty result with page number normalized

```json
{
  "success": true,
  "data": {
    "items": [],
    "page": 1,
    "limit": 20,
    "hasMore": false,
    "serviceDate": "2026-12-07",
    "timeZone": "Asia/Colombo"
  }
}
```

**400 Bad Request** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Invalid ID"
  }
}
```

**404 Not Found** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Route not found"
  }
}
```

## Fare calculation

<a id="route-fare"></a>

### `GET /api/v1/routes/{id}/fare`

**URL** · `http://localhost:5000/api/v1/routes/{id}/fare`

Calculates the positive fare-stage difference (minimum 1) and selects the applicable fare row. Origin must precede destination on the same route. Latest effective exact operator table wins before the service-level fallback. A missing route or effective stage returns 404.

**Access** · Public. **Rate limit** · No endpoint-specific bucket.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| `id` | Path | Yes | ObjectId string | — | — |
| `fromStopId` | Query | Yes | ObjectId string | — | — |
| `toStopId` | Query | Yes | ObjectId string | — | — |

**cURL**

```bash
curl -i -G "$BASE_URL/api/v1/routes/${ROUTE_ID}/fare" \
  --data-urlencode "fromStopId=$ORIGIN_STOP_ID" \
  --data-urlencode "toStopId=$DESTINATION_STOP_ID"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/routes/${routeId}/fare`, { query: {
  "fromStopId": originStopId,
  "toStopId": destinationStopId
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/routes/${routeId}/fare`, { query: {
  "fromStopId": originStopId,
  "toStopId": destinationStopId
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `stage` | integer | min 0 |
| `fareLkr` | number or null | Fare amount in Sri Lankan rupees, when available. |
| `currency` | string | `LKR` |
| `sourceLabel` | string | Provenance label supplied by the fare-table operator. |
| `isOfficial` | boolean | True when the fare table is marked official. |
| `isExample` | boolean | True for example registry or timetable data. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "stage": 6,
    "fareLkr": 110,
    "currency": "LKR",
    "sourceLabel": "BusMind hackathon example fare table",
    "isOfficial": false,
    "isExample": true
  }
}
```

**400 Bad Request** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Invalid ID"
  }
}
```

**404 Not Found** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Effective fare not found"
  }
}
```

## Journey planning

<a id="search-journeys"></a>

### `GET /api/v1/journeys/search`

**URL** · `http://localhost:5000/api/v1/journeys/search`

Resolves active stops by IDs, names, aliases or district and searches ordered routes with up to three legs. Maximum ten results. via must be passed in travel order along the path. Legs include provenance-bearing fare or null. Total fareLkr is null if any leg has no fare. Durations are estimates.

**Access** · Public. **Rate limit** · No endpoint-specific bucket.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| `origin` | Query | Yes | string | — | min chars 1 · max chars 80 |
| `destination` | Query | Yes | string | — | min chars 1 · max chars 80 |
| `via` | Query | No | string | — | min chars 1 · max chars 80 |
| `language` | Query | No | string | `"en"` | `en`, `si`, `ta` |

**cURL**

```bash
curl -i -G "$BASE_URL/api/v1/journeys/search" \
  --data-urlencode "origin=Pettah" \
  --data-urlencode "destination=Maharagama" \
  --data-urlencode "language=en"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/journeys/search`, { query: {
  "origin": "Pettah",
  "destination": "Maharagama",
  "language": "en"
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/journeys/search`, { query: {
  "origin": "Pettah",
  "destination": "Maharagama",
  "language": "en"
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `journeys` | array of object | Items: `legs` array of object (Items: `routeId` ObjectId string or null (Route registry ID.) required; `routeNumber` string required; `boardStopId` ObjectId string required; `alightStopId` ObjectId string required; `estimateMinutes` integer (min 0) required; `fare` object or null (`stage` integer (min 0) required; `fareLkr` number or null (Fare amount in Sri Lankan rupees, when available. · min 0) required; `currency` string (`LKR`) required; `sourceLabel` string (Provenance label supplied by the fare-table operator.) required; `isOfficial` boolean (True when the fare table is marked official.) required; `isExample` boolean (True for example registry or timetable data.) required) required; `isExample` boolean (True for example registry or timetable data.) required) required; `transferStopIds` array of ObjectId string required; `estimateMinutes` integer (min 0) required; `fareLkr` number or null (Fare amount in Sri Lankan rupees, when available. · min 0) required; `currency` string (`LKR`) required; `isEstimate` boolean (True for calculated travel estimates.) required |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "journeys": [
      {
        "legs": [
          {
            "routeId": "6b15d441c5d9884257678556",
            "routeNumber": "138",
            "boardStopId": "6b15d441c5d9884257678551",
            "alightStopId": "6b15d441c5d9884257678554",
            "estimateMinutes": 45,
            "fare": {
              "stage": 6,
              "fareLkr": 110,
              "currency": "LKR",
              "sourceLabel": "BusMind hackathon example fare table",
              "isOfficial": false,
              "isExample": true
            },
            "isExample": true
          }
        ],
        "transferStopIds": [],
        "estimateMinutes": 45,
        "fareLkr": 110,
        "currency": "LKR",
        "isEstimate": true
      },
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
        "estimateMinutes": 18,
        "fareLkr": null,
        "currency": "LKR",
        "isEstimate": true
      },
      {
        "legs": [
          {
            "routeId": "6b15d441c5d9884257678556",
            "routeNumber": "138",
            "boardStopId": "6b15d441c5d9884257678551",
            "alightStopId": "6b15d441c5d9884257678553",
            "estimateMinutes": 10,
            "fare": {
              "stage": 2,
              "fareLkr": 50,
              "currency": "LKR",
              "sourceLabel": "BusMind hackathon example fare table",
              "isOfficial": false,
              "isExample": true
            },
            "isExample": true
          },
          {
            "routeId": "6b15d4422e3fc62a1e493213",
            "routeNumber": "500",
            "boardStopId": "6b15d441c5d9884257678553",
            "alightStopId": "6b15d441c5d9884257678554",
            "estimateMinutes": 35,
            "fare": null,
            "isExample": false
          }
        ],
        "transferStopIds": [
          "6b15d441c5d9884257678553"
        ],
        "estimateMinutes": 45,
        "fareLkr": null,
        "currency": "LKR",
        "isEstimate": true
      }
    ]
  }
}
```

**200 empty** · Illustrative

```json
{
  "success": true,
  "data": {
    "journeys": []
  }
}
```

**400 Bad Request** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Invalid origin"
  }
}
```

## GPS tracking

<a id="bus-location"></a>

### `GET /api/v1/buses/{id}/location`

**URL** · `http://localhost:5000/api/v1/buses/{id}/location`

Returns the last accepted snapshot, including null coordinates and timestamps before the first ping.

**Access** · Public. **Rate limit** · No endpoint-specific bucket.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| `id` | Path | Yes | ObjectId string | — | — |

**cURL**

```bash
curl -i "$BASE_URL/api/v1/buses/${BUS_ID}/location"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/buses/${busId}/location`);
```

**Axios**

```js
const result = await apiAxios(`/api/v1/buses/${busId}/location`);
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `busId` | ObjectId string or null | Bus registry ID. |
| `busNumber` | string or null | See the example and schema. |
| `routeId` | ObjectId string or null | Route registry ID. |
| `location` | GeoJSON Point object or null | See the example and schema. |
| `speedKmh` | number or null | min 0 |
| `heading` | number or null | min 0 |
| `locationRecordedAt` | UTC timestamp string or null | UTC timestamp supplied with the last accepted ping. |
| `isSimulation` | boolean | True for simulator-generated evidence. |
| `isExample` | boolean | True for example registry or timetable data. |
| `locationSource` | string or null | Server-derived origin of the location or estimate. |
| `sourceTimestamp` | UTC timestamp string or null | Time of the source evidence, in UTC. |
| `freshness` | object | Age and freshness classification of the evidence. |
| `verificationStatus` | string | Server-derived evidence badge. `live_gps_verified`, `crowd_pinged`, `timetable_estimate`, `unknown` · Server-derived evidence badge. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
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
    "speedKmh": 20,
    "heading": 90,
    "locationRecordedAt": "2026-12-06T21:31:46.983Z",
    "isSimulation": false,
    "isExample": true,
    "locationSource": "driver",
    "sourceTimestamp": "2026-12-06T21:31:46.983Z",
    "freshness": {
      "state": "fresh",
      "ageSeconds": 0
    },
    "verificationStatus": "live_gps_verified"
  }
}
```

**400 Bad Request** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Invalid ID"
  }
}
```

**404 Not Found** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Bus not found"
  }
}
```

<a id="bus-history"></a>

### `GET /api/v1/buses/{id}/history`

**URL** · `http://localhost:5000/api/v1/buses/{id}/history`

Lists accepted points ordered newest-first by recordedAt and _id. Contributor and ping IDs are omitted. Maximum time span one day. History may include points from earlier route assignments.

**Access** · Public. **Rate limit** · No endpoint-specific bucket.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| `id` | Path | Yes | ObjectId string | — | — |
| `page` | Query | No | integer | `1` | min 1 · max 10000 |
| `limit` | Query | No | integer | `20` | min 1 · max 100 |
| `from` | Query | No | UTC timestamp string | — | Default: to minus the maximum window. |
| `to` | Query | No | UTC timestamp string | — | Default: current UTC time. Must exceed from. |

**cURL**

```bash
curl -i -G "$BASE_URL/api/v1/buses/${BUS_ID}/history" \
  --data-urlencode "limit=5"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/buses/${busId}/history`, { query: {
  "limit": 5
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/buses/${busId}/history`, { query: {
  "limit": 5
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `items` | array of object | Items: `_id` ObjectId string (MongoDB record identifier used in path parameters.) required; `busId` ObjectId string or null (Bus registry ID.) required; `routeId` ObjectId string or null (Route registry ID.) required; `location` GeoJSON Point object or null required; `speedKmh` number or null (min 0) required; `heading` number or null (min 0) required; `recordedAt` UTC timestamp string required; `receivedAt` UTC timestamp string required; `source` string or null (`driver`, `conductor`, `passenger_copilot`, `simulator`, `admin`); `isSimulation` boolean (True for simulator-generated evidence.) required; `createdAt` UTC timestamp string (UTC time when the record was created.) required; `updatedAt` UTC timestamp string (UTC time when it was updated.) required; `isExample` boolean (True for example registry or timetable data.) required; `locationSource` string or null (Server-derived origin of the location or estimate. · `driver`, `conductor`, `passenger_copilot`, `simulator`, `admin`, `timetable`) required; `sourceTimestamp` UTC timestamp string or null (Time of the source evidence, in UTC.) required; `freshness` object (Age and freshness classification of the evidence. · `state` string (`fresh`, `stale`, `unavailable`, `scheduled`) required; `ageSeconds` integer or null (min 0) required) required; `verificationStatus` string (`live_gps_verified`, `crowd_pinged`, `timetable_estimate`, `unknown` · Server-derived evidence badge.) required |
| `page` | integer | One-based page index. |
| `limit` | integer | Maximum items requested for one page. |
| `hasMore` | boolean | Whether another page exists. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "items": [
      {
        "_id": "6b15d4422e3fc62a1e493271",
        "busId": "6b15d441c5d9884257678557",
        "routeId": "6b15d441c5d9884257678556",
        "location": {
          "type": "Point",
          "coordinates": [
            79.8557,
            6.9374
          ]
        },
        "speedKmh": 20,
        "heading": 90,
        "recordedAt": "2026-12-06T21:31:46.983Z",
        "receivedAt": "2026-12-06T21:31:46.986Z",
        "source": "driver",
        "isSimulation": false,
        "createdAt": "2026-12-06T21:31:46.994Z",
        "updatedAt": "2026-12-06T21:31:46.994Z",
        "isExample": true,
        "locationSource": "driver",
        "sourceTimestamp": "2026-12-06T21:31:46.983Z",
        "freshness": {
          "state": "fresh",
          "ageSeconds": 0
        },
        "verificationStatus": "live_gps_verified"
      }
    ],
    "page": 1,
    "limit": 5,
    "hasMore": false
  }
}
```

**200 empty** · Isolated empty result with page number normalized

```json
{
  "success": true,
  "data": {
    "items": [],
    "page": 1,
    "limit": 5,
    "hasMore": false
  }
}
```

**400 Bad Request** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Invalid ID"
  }
}
```

**404 Not Found** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Bus not found"
  }
}
```

## Arrival estimates

<a id="bus-eta"></a>

### `GET /api/v1/buses/{id}/eta`

**URL** · `http://localhost:5000/api/v1/buses/{id}/eta`

Returns route-stop estimates from recent GPS or a dated timetable fallback. An existing bus can return no arrivals when it is broken down, short-turned, has no usable evidence, or has no usable trip. Missing active route returns 404.

**Access** · Public. **Rate limit** · No endpoint-specific bucket.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| `id` | Path | Yes | ObjectId string | — | — |

**cURL**

```bash
curl -i "$BASE_URL/api/v1/buses/${BUS_ID}/eta"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/buses/${busId}/eta`);
```

**Axios**

```js
const result = await apiAxios(`/api/v1/buses/${busId}/eta`);
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `busId` | ObjectId string or null | Bus registry ID. |
| `busNumber` | string or null | Included when available. |
| `routeId` | ObjectId string or null | Route registry ID. |
| `isSimulation` | boolean | True for simulator-generated evidence. |
| `isExample` | boolean | True for example registry or timetable data. |
| `locationSource` | string or null | Server-derived origin of the location or estimate. |
| `sourceTimestamp` | UTC timestamp string or null | Time of the source evidence, in UTC. |
| `freshness` | object | Age and freshness classification of the evidence. |
| `verificationStatus` | string | Server-derived evidence badge. `live_gps_verified`, `crowd_pinged`, `timetable_estimate`, `unknown` · Server-derived evidence badge. |
| `arrivals` | array of object | ETA rows, ordered by upcoming stop or estimated time depending on the endpoint. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "busId": "6b15d441c5d9884257678557",
    "busNumber": "DEMO-138",
    "routeId": "6b15d441c5d9884257678556",
    "isSimulation": false,
    "isExample": true,
    "locationSource": "driver",
    "sourceTimestamp": "2026-12-06T21:31:46.983Z",
    "freshness": {
      "state": "fresh",
      "ageSeconds": 0
    },
    "verificationStatus": "live_gps_verified",
    "arrivals": [
      {
        "busId": "6b15d441c5d9884257678557",
        "busNumber": "DEMO-138",
        "routeId": "6b15d441c5d9884257678556",
        "isSimulation": false,
        "isExample": true,
        "locationSource": "driver",
        "sourceTimestamp": "2026-12-06T21:31:46.983Z",
        "freshness": {
          "state": "fresh",
          "ageSeconds": 0
        },
        "verificationStatus": "live_gps_verified",
        "stopId": "6b15d441c5d9884257678551",
        "etaMinutes": 0,
        "estimatedArrivalAt": "2026-12-06T21:31:47.087Z"
      },
      {
        "busId": "6b15d441c5d9884257678557",
        "busNumber": "DEMO-138",
        "routeId": "6b15d441c5d9884257678556",
        "isSimulation": false,
        "isExample": true,
        "locationSource": "driver",
        "sourceTimestamp": "2026-12-06T21:31:46.983Z",
        "freshness": {
          "state": "fresh",
          "ageSeconds": 0
        },
        "verificationStatus": "live_gps_verified",
        "stopId": "6b15d441c5d9884257678553",
        "etaMinutes": 10,
        "estimatedArrivalAt": "2026-12-06T21:41:47.087Z"
      },
      {
        "busId": "6b15d441c5d9884257678557",
        "busNumber": "DEMO-138",
        "routeId": "6b15d441c5d9884257678556",
        "isSimulation": false,
        "isExample": true,
        "locationSource": "driver",
        "sourceTimestamp": "2026-12-06T21:31:46.983Z",
        "freshness": {
          "state": "fresh",
          "ageSeconds": 0
        },
        "verificationStatus": "live_gps_verified",
        "stopId": "6b15d441c5d9884257678555",
        "etaMinutes": 29,
        "estimatedArrivalAt": "2026-12-06T22:00:47.087Z"
      },
      {
        "busId": "6b15d441c5d9884257678557",
        "busNumber": "DEMO-138",
        "routeId": "6b15d441c5d9884257678556",
        "isSimulation": false,
        "isExample": true,
        "locationSource": "driver",
        "sourceTimestamp": "2026-12-06T21:31:46.983Z",
        "freshness": {
          "state": "fresh",
          "ageSeconds": 0
        },
        "verificationStatus": "live_gps_verified",
        "stopId": "6b15d441c5d9884257678554",
        "etaMinutes": 45,
        "estimatedArrivalAt": "2026-12-06T22:16:47.087Z"
      }
    ]
  }
}
```

**200 empty** · Illustrative

```json
{
  "success": true,
  "data": {
    "busId": "6b15d441c5d9884257678557",
    "busNumber": "DEMO-138",
    "routeId": "6b15d441c5d9884257678556",
    "isSimulation": false,
    "isExample": true,
    "locationSource": "driver",
    "sourceTimestamp": "2026-12-06T21:31:46.983Z",
    "freshness": {
      "state": "fresh",
      "ageSeconds": 0
    },
    "verificationStatus": "live_gps_verified",
    "arrivals": []
  }
}
```

**400 Bad Request** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Invalid ID"
  }
}
```

**404 Not Found** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Bus not found"
  }
}
```

<a id="stop-arrivals"></a>

### `GET /api/v1/stops/{id}/arrivals`

**URL** · `http://localhost:5000/api/v1/stops/{id}/arrivals`

Returns chronologically ordered arrivals at an active halt, including timetable-only rows. The paginated array is data.arrivals. Trip-only rows may have busId=null and bus=null. Data includes crowding fields for live arrivals.

**Access** · Public. **Rate limit** · No endpoint-specific bucket.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| `id` | Path | Yes | ObjectId string | — | — |
| `page` | Query | No | integer | `1` | min 1 · max 10000 |
| `limit` | Query | No | integer | `20` | min 1 · max 100 |

**cURL**

```bash
curl -i "$BASE_URL/api/v1/stops/${STOP_ID}/arrivals"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/stops/${stopId}/arrivals`);
```

**Axios**

```js
const result = await apiAxios(`/api/v1/stops/${stopId}/arrivals`);
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `arrivals` | array of object | ETA rows, ordered by upcoming stop or estimated time depending on the endpoint. |
| `page` | integer | One-based page index. |
| `limit` | integer | Maximum items requested for one page. |
| `hasMore` | boolean | Whether another page exists. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "arrivals": [
      {
        "busId": "6b15d441c5d9884257678557",
        "busNumber": "DEMO-138",
        "routeId": "6b15d441c5d9884257678556",
        "isSimulation": false,
        "isExample": true,
        "locationSource": "driver",
        "sourceTimestamp": "2026-12-06T21:31:46.983Z",
        "freshness": {
          "state": "fresh",
          "ageSeconds": 0
        },
        "verificationStatus": "live_gps_verified",
        "stopId": "6b15d441c5d9884257678551",
        "etaMinutes": 0,
        "estimatedArrivalAt": "2026-12-06T21:31:47.097Z",
        "crowdLevel": "unknown",
        "reportedAt": null,
        "source": null,
        "availableSeats": null,
        "bus": {
          "_id": "6b15d441c5d9884257678557",
          "busNumber": "DEMO-138"
        },
        "route": {
          "name": "Pettah to Maharagama",
          "routeNumber": "138"
        }
      },
      {
        "isSimulation": false,
        "isExample": false,
        "locationSource": "timetable",
        "sourceTimestamp": "2026-12-06T21:31:44.819Z",
        "freshness": {
          "state": "scheduled",
          "ageSeconds": 2
        },
        "verificationStatus": "timetable_estimate",
        "tripId": "6b15d4422e3fc62a1e493217",
        "routeId": "6b15d4422e3fc62a1e493213",
        "stopId": "6b15d441c5d9884257678551",
        "busId": null,
        "busNumber": null,
        "bus": null,
        "route": {
          "name": "Verified local test service",
          "routeNumber": "500"
        },
        "estimatedArrivalAt": "2026-12-06T21:49:44.819Z",
        "etaMinutes": 18
      }
    ],
    "page": 1,
    "limit": 20,
    "hasMore": false
  }
}
```

**200 empty** · Isolated empty result with page number normalized

```json
{
  "success": true,
  "data": {
    "arrivals": [],
    "page": 1,
    "limit": 20,
    "hasMore": false
  }
}
```

**400 Bad Request** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Invalid ID"
  }
}
```

**404 Not Found** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Stop not found"
  }
}
```

## Crowding and occupancy

<a id="bus-crowding"></a>

### `GET /api/v1/buses/{id}/crowding`

**URL** · `http://localhost:5000/api/v1/buses/{id}/crowding`

Reads the preferred unexpired staff report or latest valid crowd report. When evidence expires crowdLevel=unknown and reportedAt, source, availableSeats are null.

**Access** · Public. **Rate limit** · No endpoint-specific bucket.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| `id` | Path | Yes | ObjectId string | — | — |

**cURL**

```bash
curl -i "$BASE_URL/api/v1/buses/${BUS_ID}/crowding"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/buses/${busId}/crowding`);
```

**Axios**

```js
const result = await apiAxios(`/api/v1/buses/${busId}/crowding`);
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `crowdLevel` | string | `low`, `moderate`, `crowded`, `unknown` |
| `reportedAt` | UTC timestamp string or null | UTC time of the current crowd report or null. |
| `source` | string or null | `passenger`, `driver`, `conductor`, `system` |
| `availableSeats` | integer or null | Latest eligible staff-provided seat count or null. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "crowdLevel": "moderate",
    "reportedAt": "2026-12-06T21:31:47.135Z",
    "source": "driver",
    "availableSeats": 8
  }
}
```

**400 Bad Request** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Invalid ID"
  }
}
```

**404 Not Found** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Bus not found"
  }
}
```

<a id="update-occupancy"></a>

### `PATCH /api/v1/buses/{id}/occupancy`

**URL** · `http://localhost:5000/api/v1/buses/{id}/occupancy`

Stores an occupancy report that expires in 20 minutes and publishes crowding events.

**Access** · Assigned driver/conductor, authority, or admin. **Rate limit** · 120 per minute shared by staff/simulator telemetry, status, occupancy, and departure.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Assigned driver/conductor, authority, or admin. |
| Content-Type | Header | Yes | `application/json` | — | — |
| `id` | Path | Yes | ObjectId string | — | — |
| `crowdLevel` | Body | Yes | string | — | `low`, `moderate`, `crowded` |
| `availableSeats` | Body | No | integer | — | Cannot exceed the selected bus capacity. · min 0 · max 500 |

**cURL**

```bash
curl -i -X PATCH "$BASE_URL/api/v1/buses/${BUS_ID}/occupancy" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  --data '{"crowdLevel":"moderate","availableSeats":8}'
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/buses/${busId}/occupancy`, { method: "PATCH", token, body: {
  "crowdLevel": "moderate",
  "availableSeats": 8
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/buses/${busId}/occupancy`, { method: "PATCH", token, body: {
  "crowdLevel": "moderate",
  "availableSeats": 8
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `busId` | ObjectId string or null | Bus registry ID. |
| `routeId` | ObjectId string or null | Route registry ID. |
| `crowdLevel` | string | `low`, `moderate`, `crowded`, `unknown` |
| `reportedAt` | UTC timestamp string or null | UTC time of the current crowd report or null. |
| `source` | string or null | `passenger`, `driver`, `conductor`, `system` |
| `availableSeats` | integer or null | Latest eligible staff-provided seat count or null. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "busId": "6b15d441c5d9884257678557",
    "routeId": "6b15d441c5d9884257678556",
    "crowdLevel": "moderate",
    "reportedAt": "2026-12-06T21:31:47.120Z",
    "source": "driver",
    "availableSeats": 8
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Missing or unsupported fields"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

**404 Not Found** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Bus not found"
  }
}
```

**429 Too Many Requests** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many requests"
  }
}
```

<a id="report-crowd"></a>

### `POST /api/v1/crowd-reports`

**URL** · `http://localhost:5000/api/v1/crowd-reports`

Submits crowd evidence with a 20-minute expiry. The returned crowd snapshot may favor a current staff update.

**Access** · Passenger, driver, or conductor. **Rate limit** · 20 per minute shared by incident, feedback, crowd, and hazard submission.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Passenger, driver, or conductor. |
| Content-Type | Header | Yes | `application/json` | — | — |
| `busId` | Body | Yes | ObjectId string | — | — |
| `routeId` | Body | No | ObjectId string | — | — |
| `level` | Body | Yes | string | — | `low`, `moderate`, `crowded` |

**cURL**

```bash
curl -i -X POST "$BASE_URL/api/v1/crowd-reports" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  --data "$(jq -nc --arg busId "$BUS_ID" '{"busId":$busId,"level":"crowded"}')"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/crowd-reports`, { method: "POST", token, body: {
  "busId": busId,
  "level": "crowded"
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/crowd-reports`, { method: "POST", token, body: {
  "busId": busId,
  "level": "crowded"
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `id` | ObjectId string | Public identifier used in follow-up calls. |
| `level` | string | `low`, `moderate`, `crowded` |
| `expiresAt` | UTC timestamp string | UTC expiry for this temporary record. |
| `busId` | ObjectId string or null | Bus registry ID. |
| `routeId` | ObjectId string or null | Route registry ID. |
| `crowdLevel` | string | `low`, `moderate`, `crowded`, `unknown` |
| `reportedAt` | UTC timestamp string or null | UTC time of the current crowd report or null. |
| `source` | string or null | `passenger`, `driver`, `conductor`, `system` |
| `availableSeats` | integer or null | Latest eligible staff-provided seat count or null. |


**201 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "id": "6b15d4432e3fc62a1e493306",
    "level": "crowded",
    "expiresAt": "2026-12-06T21:51:47.230Z",
    "busId": "6b15d441c5d9884257678557",
    "routeId": "6b15d441c5d9884257678556",
    "crowdLevel": "moderate",
    "reportedAt": "2026-12-06T21:31:47.135Z",
    "source": "driver",
    "availableSeats": 8
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Missing or unsupported fields"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

**404 Not Found** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Resource not found"
  }
}
```

**409 Conflict** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "CONFLICT",
    "message": "The bus is assigned to a different route"
  }
}
```

**429 Too Many Requests** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many requests"
  }
}
```

## Driver and conductor

<a id="submit-gps"></a>

### `POST /api/v1/buses/{id}/location`

**URL** · `http://localhost:5000/api/v1/buses/{id}/location`

Accepts GPS with original timestamp and updates the bus snapshot and history atomically. Conductor requires explicit permission. Recent buffered pings may be up to 24 hours old with at most 5 seconds future skew. Movement beyond 130 km/h plus tolerance fails. Same actor, ID, payload and route is an idempotent 200 with duplicate=true. Older, changed or conflicting data returns 409. Admin must use an example bus with simulator enabled.

**Access** · Assigned driver or GPS-enabled conductor; admin sends simulator data only. **Rate limit** · 120 per minute shared by staff/simulator telemetry, status, occupancy, and departure.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Assigned driver or GPS-enabled conductor; admin sends simulator data only. |
| Content-Type | Header | Yes | `application/json` | — | — |
| `id` | Path | Yes | ObjectId string | — | — |
| `pingId` | Body | Yes | string | — | min chars 1 · max chars 100 |
| `location` | Body | Yes | GeoJSON Point object | — | — |
| `recordedAt` | Body | Yes | UTC timestamp string | — | — |
| `speedKmh` | Body | No | number | — | min 0 · max 130 |
| `heading` | Body | No | number | — | min 0 · max 359.99 |
| `consent` | Body | No | `true` | — | — |

**cURL**

```bash
curl -i -X POST "$BASE_URL/api/v1/buses/${BUS_ID}/location" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  --data "$(jq -nc --arg now "$NOW" --arg pingId "$PING_ID" '{"pingId":$pingId,"location":{"type":"Point","coordinates":[79.8557,6.9374]},"recordedAt":$now,"speedKmh":20,"heading":90}')"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/buses/${busId}/location`, { method: "POST", token, body: {
  "pingId": pingId,
  "location": {
    "type": "Point",
    "coordinates": [
      79.8557,
      6.9374
    ]
  },
  "recordedAt": now,
  "speedKmh": 20,
  "heading": 90
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/buses/${busId}/location`, { method: "POST", token, body: {
  "pingId": pingId,
  "location": {
    "type": "Point",
    "coordinates": [
      79.8557,
      6.9374
    ]
  },
  "recordedAt": now,
  "speedKmh": 20,
  "heading": 90
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `busId` | ObjectId string or null | Bus registry ID. |
| `busNumber` | string or null | See the example and schema. |
| `routeId` | ObjectId string or null | Route registry ID. |
| `location` | GeoJSON Point object or null | See the example and schema. |
| `speedKmh` | number or null | min 0 |
| `heading` | number or null | min 0 |
| `locationRecordedAt` | UTC timestamp string or null | UTC timestamp supplied with the last accepted ping. |
| `isSimulation` | boolean | True for simulator-generated evidence. |
| `isExample` | boolean | True for example registry or timetable data. |
| `locationSource` | string or null | Server-derived origin of the location or estimate. |
| `sourceTimestamp` | UTC timestamp string or null | Time of the source evidence, in UTC. |
| `freshness` | object | Age and freshness classification of the evidence. |
| `verificationStatus` | string | Server-derived evidence badge. `live_gps_verified`, `crowd_pinged`, `timetable_estimate`, `unknown` · Server-derived evidence badge. |
| `duplicate` | boolean | True on a successful identical telemetry replay. |


**201 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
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
    "speedKmh": 20,
    "heading": 90,
    "locationRecordedAt": "2026-12-06T21:31:46.983Z",
    "isSimulation": false,
    "isExample": true,
    "locationSource": "driver",
    "sourceTimestamp": "2026-12-06T21:31:46.983Z",
    "freshness": {
      "state": "fresh",
      "ageSeconds": 0
    },
    "verificationStatus": "live_gps_verified",
    "duplicate": false
  }
}
```

**200 identical retry** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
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
    "speedKmh": 20,
    "heading": 90,
    "locationRecordedAt": "2026-12-06T21:31:46.983Z",
    "isSimulation": false,
    "isExample": true,
    "locationSource": "driver",
    "sourceTimestamp": "2026-12-06T21:31:46.983Z",
    "freshness": {
      "state": "fresh",
      "ageSeconds": 0
    },
    "verificationStatus": "live_gps_verified",
    "duplicate": true
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Missing or unsupported fields"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

**404 Not Found** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Bus not found"
  }
}
```

**409 Conflict** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "CONFLICT",
    "message": "Ping ID was already used for different data"
  }
}
```

**429 Too Many Requests** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many requests"
  }
}
```

<a id="update-bus-status"></a>

### `PATCH /api/v1/buses/{id}/status`

**URL** · `http://localhost:5000/api/v1/buses/{id}/status`

Updates operational status. Breakdown or short turn opens a deduplicated system signal.

**Access** · Assigned driver/conductor, authority, or admin. **Rate limit** · 120 per minute shared by staff/simulator telemetry, status, occupancy, and departure.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Assigned driver/conductor, authority, or admin. |
| Content-Type | Header | Yes | `application/json` | — | — |
| `id` | Path | Yes | ObjectId string | — | — |
| `currentStatus` | Body | Yes | string | — | `active`, `delayed`, `stopped`, `breakdown`, `offline`, `short_turned` |

**cURL**

```bash
curl -i -X PATCH "$BASE_URL/api/v1/buses/${BUS_ID}/status" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  --data '{"currentStatus":"delayed"}'
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/buses/${busId}/status`, { method: "PATCH", token, body: {
  "currentStatus": "delayed"
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/buses/${busId}/status`, { method: "PATCH", token, body: {
  "currentStatus": "delayed"
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `busId` | ObjectId string or null | Bus registry ID. |
| `routeId` | ObjectId string or null | Route registry ID. |
| `currentStatus` | string | `active`, `delayed`, `stopped`, `breakdown`, `offline`, `short_turned` |
| `isSimulation` | boolean | True for simulator-generated evidence. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "busId": "6b15d441c5d9884257678557",
    "routeId": "6b15d441c5d9884257678556",
    "currentStatus": "delayed",
    "isSimulation": false
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Missing or unsupported fields"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

**404 Not Found** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Bus not found"
  }
}
```

**429 Too Many Requests** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many requests"
  }
}
```

<a id="confirm-departure"></a>

### `POST /api/v1/trips/{id}/departure`

**URL** · `http://localhost:5000/api/v1/trips/{id}/departure`

Changes a dated trip departure status, and closes an open last-bus risk when a non-simulated departure is confirmed. Use a dated trip ID, not a schedule template ID. Actual time is accepted only for departed and defaults to now. It must be within the preceding 24 hours or 5 seconds ahead. Staff must be assigned to the bus and within 12 hours of scheduled departure. simulation=true is restricted to enabled simulator admins with an example trip.

**Access** · Assigned driver/conductor, authority, or admin. **Rate limit** · 120 per minute shared by staff/simulator telemetry, status, occupancy, and departure.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Assigned driver/conductor, authority, or admin. |
| Content-Type | Header | Yes | `application/json` | — | — |
| `id` | Path | Yes | ObjectId string | — | — |
| `simulation` | Query | No | string | — | `true` |
| `departureStatus` | Body | Yes | string | — | `departed`, `cancelled`, `unknown` |
| `actualDepartureAt` | Body | No | UTC timestamp string | — | — |

**cURL**

```bash
curl -i -X POST "$BASE_URL/api/v1/trips/${TRIP_ID}/departure" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  --data "$(jq -nc --arg now "$NOW" '{"departureStatus":"departed","actualDepartureAt":$now}')"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/trips/${tripId}/departure`, { method: "POST", token, body: {
  "departureStatus": "departed",
  "actualDepartureAt": now
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/trips/${tripId}/departure`, { method: "POST", token, body: {
  "departureStatus": "departed",
  "actualDepartureAt": now
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `scheduleId` | ObjectId string | See the example and schema. |
| `routeId` | ObjectId string or null | Route registry ID. |
| `busId` | ObjectId string or null | Bus registry ID. |
| `scheduledDepartureAt` | UTC timestamp string | Dated scheduled departure in UTC. |
| `actualDepartureAt` | UTC timestamp string | Confirmed departure time in UTC, when present. |
| `departureStatus` | string | State of the dated departure. `scheduled`, `departed`, `cancelled`, `unknown` · State of the dated departure. |
| `departureSource` | string | `driver`, `conductor`, `gps_rule`, `authority`, `simulator` |
| `lastVerifiedAt` | UTC timestamp string | Time at which a departure state was verified. |
| `isExample` | boolean | True for example registry or timetable data. |
| `isSimulation` | boolean | True for simulator-generated evidence. |
| `isActive` | boolean | Whether the record is eligible for active service or sign-in. |
| `_id` | ObjectId string | MongoDB record identifier used in path parameters. |
| `createdAt` | UTC timestamp string | UTC time when the record was created. |
| `updatedAt` | UTC timestamp string | UTC time when it was updated. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "scheduleId": "6b15d441c5d9884257678558",
    "routeId": "6b15d441c5d9884257678556",
    "busId": "6b15d441c5d9884257678557",
    "scheduledDepartureAt": "2026-12-07T02:30:00.000Z",
    "actualDepartureAt": "2026-12-06T21:31:47.325Z",
    "departureStatus": "departed",
    "departureSource": "driver",
    "lastVerifiedAt": "2026-12-06T21:31:47.326Z",
    "isExample": true,
    "isSimulation": false,
    "isActive": true,
    "_id": "6b15d442c5d9884257678567",
    "createdAt": "2026-12-06T21:31:46.010Z",
    "updatedAt": "2026-12-06T21:31:47.328Z"
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Missing or unsupported fields"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

**404 Not Found** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Dated trip not found"
  }
}
```

**429 Too Many Requests** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many requests"
  }
}
```

## Passenger co-pilot

<a id="submit-copilot"></a>

### `POST /api/v1/telemetry/copilot`

**URL** · `http://localhost:5000/api/v1/telemetry/copilot`

Submits short-lived passenger GPS evidence for a selected bus. Requires consent=true, recordedAt at most 45 seconds old, and placement within 0.7 km of route geometry. Recent assigned staff coverage or a repeat contribution to the same bus within 10 seconds returns 409, except identical retries return 200.

**Access** · Passenger. **Rate limit** · 12 per minute.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Passenger. |
| Content-Type | Header | Yes | `application/json` | — | — |
| `pingId` | Body | Yes | string | — | min chars 1 · max chars 100 |
| `location` | Body | Yes | GeoJSON Point object | — | — |
| `recordedAt` | Body | Yes | UTC timestamp string | — | — |
| `speedKmh` | Body | No | number | — | min 0 · max 130 |
| `heading` | Body | No | number | — | min 0 · max 359.99 |
| `consent` | Body | Yes | `true` | — | — |
| `busId` | Body | Yes | ObjectId string | — | — |

**cURL**

```bash
curl -i -X POST "$BASE_URL/api/v1/telemetry/copilot" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  --data "$(jq -nc --arg busId "$BUS_ID" --arg now "$NOW" --arg pingId "$PING_ID" '{"busId":$busId,"consent":true,"pingId":$pingId,"location":{"type":"Point","coordinates":[79.8557,6.9374]},"recordedAt":$now,"speedKmh":15}')"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/telemetry/copilot`, { method: "POST", token, body: {
  "busId": busId,
  "consent": true,
  "pingId": pingId,
  "location": {
    "type": "Point",
    "coordinates": [
      79.8557,
      6.9374
    ]
  },
  "recordedAt": now,
  "speedKmh": 15
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/telemetry/copilot`, { method: "POST", token, body: {
  "busId": busId,
  "consent": true,
  "pingId": pingId,
  "location": {
    "type": "Point",
    "coordinates": [
      79.8557,
      6.9374
    ]
  },
  "recordedAt": now,
  "speedKmh": 15
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `busId` | ObjectId string or null | Bus registry ID. |
| `busNumber` | string or null | See the example and schema. |
| `routeId` | ObjectId string or null | Route registry ID. |
| `location` | GeoJSON Point object or null | See the example and schema. |
| `speedKmh` | number or null | min 0 |
| `heading` | number or null | min 0 |
| `locationRecordedAt` | UTC timestamp string or null | UTC timestamp supplied with the last accepted ping. |
| `isSimulation` | boolean | True for simulator-generated evidence. |
| `isExample` | boolean | True for example registry or timetable data. |
| `locationSource` | string or null | Server-derived origin of the location or estimate. |
| `sourceTimestamp` | UTC timestamp string or null | Time of the source evidence, in UTC. |
| `freshness` | object | Age and freshness classification of the evidence. |
| `verificationStatus` | string | Server-derived evidence badge. `live_gps_verified`, `crowd_pinged`, `timetable_estimate`, `unknown` · Server-derived evidence badge. |
| `duplicate` | boolean | True on a successful identical telemetry replay. |


**201 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "busId": "6b15d441c5d988425767855c",
    "busNumber": "DEMO-128",
    "routeId": "6b15d441c5d988425767855b",
    "location": {
      "type": "Point",
      "coordinates": [
        79.926,
        6.8489
      ]
    },
    "speedKmh": 15,
    "heading": null,
    "locationRecordedAt": "2026-12-06T21:31:47.031Z",
    "isSimulation": false,
    "isExample": true,
    "locationSource": "passenger_copilot",
    "sourceTimestamp": "2026-12-06T21:31:47.031Z",
    "freshness": {
      "state": "fresh",
      "ageSeconds": 0
    },
    "verificationStatus": "crowd_pinged",
    "duplicate": false
  }
}
```

**200 identical retry** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "busId": "6b15d441c5d988425767855c",
    "busNumber": "DEMO-128",
    "routeId": "6b15d441c5d988425767855b",
    "location": {
      "type": "Point",
      "coordinates": [
        79.926,
        6.8489
      ]
    },
    "speedKmh": 15,
    "heading": null,
    "locationRecordedAt": "2026-12-06T21:31:47.031Z",
    "isSimulation": false,
    "isExample": true,
    "locationSource": "passenger_copilot",
    "sourceTimestamp": "2026-12-06T21:31:47.031Z",
    "freshness": {
      "state": "fresh",
      "ageSeconds": 0
    },
    "verificationStatus": "crowd_pinged",
    "duplicate": true
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Missing or unsupported fields"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

**404 Not Found** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Resource not found"
  }
}
```

**409 Conflict** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "CONFLICT",
    "message": "Recent assigned-staff GPS already covers this bus"
  }
}
```

**429 Too Many Requests** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many requests"
  }
}
```

## Halt check-ins

<a id="halt-check-in"></a>

### `POST /api/v1/stops/{id}/check-ins`

**URL** · `http://localhost:5000/api/v1/stops/{id}/check-ins`

Records or renews a 30-minute check-in keyed by authenticated user or anonymous request identity. An authenticated account must be a passenger. The optional route must serve the stop. A retry replaces the previous opt-in value. Anonymous identity is derived from request IP and user agent.

**Access** · Public with optional Bearer token. **Rate limit** · 12 per minute shared by halt check-in, rescue opt-in, and subscription creation.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Conditional | Bearer JWT | — | Public with optional Bearer token. |
| Content-Type | Header | Yes | `application/json` | — | — |
| `id` | Path | Yes | ObjectId string | — | — |
| `routeId` | Body | No | ObjectId string | — | — |
| `rescueOptIn` | Body | No | boolean | `false` | — |

**cURL**

```bash
curl -i -X POST "$BASE_URL/api/v1/stops/${STOP_ID}/check-ins" \
  -H 'Content-Type: application/json' \
  --data '{"rescueOptIn":false}'
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/stops/${stopId}/check-ins`, { method: "POST", body: {
  "rescueOptIn": false
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/stops/${stopId}/check-ins`, { method: "POST", body: {
  "rescueOptIn": false
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `stopId` | ObjectId string | Halt registry ID. |
| `routeId` | ObjectId string or null | Route registry ID. |
| `expiresAt` | UTC timestamp string | UTC expiry for this temporary record. |
| `rescueOptIn` | boolean | See the example and schema. |
| `waitingCount` | integer | Aggregate opt-in check-in count; no user identities. |
| `message` | string | See the example and schema. |


**201 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "stopId": "6b15d441c5d9884257678551",
    "routeId": null,
    "expiresAt": "2026-12-06T22:01:47.165Z",
    "rescueOptIn": false,
    "waitingCount": 0,
    "message": "Your check-in was recorded."
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Missing or unsupported fields"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

**404 Not Found** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Stop not found"
  }
}
```

**409 Conflict** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "CONFLICT",
    "message": "Stop is outside the selected active route"
  }
}
```

**429 Too Many Requests** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many requests"
  }
}
```

## Rescue services

<a id="rescue-opt-in"></a>

### `POST /api/v1/rescue/opt-ins`

**URL** · `http://localhost:5000/api/v1/rescue/opt-ins`

Registers explicit rescue consent on the passenger’s halt check-in and returns a waiting count.

**Access** · Passenger. **Rate limit** · 12 per minute shared by halt check-in, rescue opt-in, and subscription creation.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Passenger. |
| Content-Type | Header | Yes | `application/json` | — | — |
| `routeId` | Body | No | ObjectId string | — | — |
| `rescueOptIn` | Body | Yes | `true` | — | — |
| `stopId` | Body | Yes | ObjectId string | — | — |

**cURL**

```bash
curl -i -X POST "$BASE_URL/api/v1/rescue/opt-ins" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  --data "$(jq -nc --arg stopId "$STOP_ID" '{"stopId":$stopId,"rescueOptIn":true}')"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/rescue/opt-ins`, { method: "POST", token, body: {
  "stopId": stopId,
  "rescueOptIn": true
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/rescue/opt-ins`, { method: "POST", token, body: {
  "stopId": stopId,
  "rescueOptIn": true
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `stopId` | ObjectId string | Halt registry ID. |
| `routeId` | ObjectId string or null | Route registry ID. |
| `expiresAt` | UTC timestamp string | UTC expiry for this temporary record. |
| `rescueOptIn` | boolean | See the example and schema. |
| `waitingCount` | integer | Aggregate opt-in check-in count; no user identities. |
| `message` | string | See the example and schema. |


**201 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "stopId": "6b15d441c5d9884257678551",
    "routeId": null,
    "expiresAt": "2026-12-06T22:01:47.185Z",
    "rescueOptIn": true,
    "waitingCount": 1,
    "message": "Your check-in was recorded."
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Missing or unsupported fields"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

**404 Not Found** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Resource not found"
  }
}
```

**409 Conflict** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "CONFLICT",
    "message": "Stop is outside the selected active route"
  }
}
```

**429 Too Many Requests** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many requests"
  }
}
```

<a id="rescue-options"></a>

### `GET /api/v1/rescue/options`

**URL** · `http://localhost:5000/api/v1/rescue/options`

Calculates trips reachable from a halt affected by a current last-bus risk. Stops must differ. No active risk returns 409. Eligibility uses recently verified non-example, non-simulated departures and deterministic boarding estimates. Active risk with no eligible trip returns an empty options array.

**Access** · Public. **Rate limit** · 20 per minute.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| `originStopId` | Query | Yes | ObjectId string | — | — |
| `destinationStopId` | Query | Yes | ObjectId string | — | — |
| `incidentId` | Query | No | ObjectId string | — | — |

**cURL**

```bash
curl -i -G "$BASE_URL/api/v1/rescue/options" \
  --data-urlencode "originStopId=$ORIGIN_STOP_ID" \
  --data-urlencode "destinationStopId=$DESTINATION_STOP_ID"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/rescue/options`, { query: {
  "originStopId": originStopId,
  "destinationStopId": destinationStopId
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/rescue/options`, { query: {
  "originStopId": originStopId,
  "destinationStopId": destinationStopId
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `incidentId` | ObjectId string or null | See the example and schema. |
| `originStopId` | ObjectId string | See the example and schema. |
| `destinationStopId` | ObjectId string | See the example and schema. |
| `expiresAt` | UTC timestamp string | UTC expiry for this temporary record. |
| `options` | array of object | Items: `legs` array of object (Items: `routeId` ObjectId string or null (Route registry ID.) required; `routeNumber` string required; `boardStopId` ObjectId string required; `alightStopId` ObjectId string required; `estimateMinutes` integer (min 0) required; `fare` object or null required; `isExample` boolean (True for example registry or timetable data.) required) required; `transferStopIds` array of ObjectId string required; `estimateMinutes` integer (min 0) required; `fareLkr` number or null (Fare amount in Sri Lankan rupees, when available. · min 0) required; `currency` string (`LKR`) required; `isEstimate` boolean (True for calculated travel estimates.) required; `sourceConfidence` string (`verified_departure`) required |
| `waitingCount` | integer | Aggregate opt-in check-in count; no user identities. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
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
    "waitingCount": 1
  }
}
```

**200 empty** · Illustrative

```json
{
  "success": true,
  "data": {
    "incidentId": "6b15d442c5d9884257678574",
    "originStopId": "6b15d441c5d9884257678551",
    "destinationStopId": "6b15d441c5d9884257678554",
    "expiresAt": "2026-12-06T21:36:47.312Z",
    "options": [],
    "waitingCount": 1
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Invalid originStopId"
  }
}
```

**404 Not Found** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Resource not found"
  }
}
```

**409 Conflict** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "CONFLICT",
    "message": "No active last-bus risk serves this origin"
  }
}
```

**429 Too Many Requests** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many requests"
  }
}
```

## Alert subscriptions

<a id="list-alerts"></a>

### `GET /api/v1/alerts`

**URL** · `http://localhost:5000/api/v1/alerts`

Reads active incident and hazard matches for the signed-in passenger’s subscriptions. It is a current view of up to 100 alerts. Merged results are ordered by updatedAt descending. For hazards, type is the event label and hazardType is the classification.

**Access** · Passenger. **Rate limit** · No endpoint-specific bucket.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Passenger. |
| `page` | Query | No | integer | `1` | min 1 · max 10000 |
| `limit` | Query | No | integer | `20` | min 1 · max 100 |

**cURL**

```bash
curl -i "$BASE_URL/api/v1/alerts" \
  -H "Authorization: Bearer $ACCESS_TOKEN"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/alerts`, { token });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/alerts`, { token });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `items` | array of object | Items: `_id` ObjectId string (MongoDB record identifier used in path parameters.) required; `type` string required; `routeId` ObjectId string or null (Route registry ID.); `location` GeoJSON Point object or null; `severity` string (`low`, `medium`, `high`, `critical`) required; `source` string or null (`passenger`, `driver`, `conductor`, `authority`, `weather_api`, `system`) required; `description` string; `observedAt` UTC timestamp string (Time of the hazard observation or report.); `expiresAt` UTC timestamp string (UTC expiry for this temporary record.); `status` string required; `createdAt` UTC timestamp string (UTC time when the record was created.) required; `updatedAt` UTC timestamp string (UTC time when it was updated.) required; `hazardType` string; `busId` ObjectId string or null (Bus registry ID.); `signalStatus` string (`unverified`, `confirmed`, `predicted_risk`, `timetable_only`, `unknown`); `isSimulation` boolean (True for simulator-generated evidence.); `isExample` boolean (True for example registry or timetable data.) |
| `page` | integer | One-based page index. |
| `limit` | integer | Maximum items requested for one page. |
| `hasMore` | boolean | Whether another page exists. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "items": [
      {
        "_id": "6b15d4432e3fc62a1e493312",
        "type": "hazard:new",
        "routeId": "6b15d441c5d9884257678556",
        "location": {
          "type": "Point",
          "coordinates": [
            79.8557,
            6.9374
          ]
        },
        "severity": "low",
        "source": "passenger",
        "description": "Standing water beside Pettah halt.",
        "observedAt": "2026-12-06T21:31:47.244Z",
        "expiresAt": "2026-12-06T23:31:47.244Z",
        "status": "unverified",
        "createdAt": "2026-12-06T21:31:47.245Z",
        "updatedAt": "2026-12-06T21:31:47.245Z",
        "hazardType": "flood"
      },
      {
        "type": "breakdown",
        "_id": "6b15d4432e3fc62a1e4932fc",
        "busId": "6b15d441c5d9884257678557",
        "routeId": "6b15d441c5d9884257678556",
        "source": "driver",
        "severity": "low",
        "status": "open",
        "createdAt": "2026-12-06T21:31:47.216Z",
        "updatedAt": "2026-12-06T21:31:47.216Z",
        "signalStatus": "unverified",
        "isSimulation": false,
        "isExample": false
      },
      {
        "type": "breakdown",
        "_id": "6b15d4432e3fc62a1e4932f8",
        "busId": "6b15d441c5d9884257678557",
        "routeId": "6b15d441c5d9884257678556",
        "source": "passenger",
        "severity": "low",
        "status": "open",
        "createdAt": "2026-12-06T21:31:47.209Z",
        "updatedAt": "2026-12-06T21:31:47.209Z",
        "signalStatus": "unverified",
        "isSimulation": false,
        "isExample": false
      },
      {
        "type": "last_bus_risk",
        "_id": "6b15d442c5d9884257678574",
        "busId": "6b15d441c5d9884257678557",
        "routeId": "6b15d441c5d9884257678556",
        "source": "system",
        "severity": "medium",
        "status": "open",
        "createdAt": "2026-12-06T21:31:46.121Z",
        "updatedAt": "2026-12-06T21:31:46.121Z",
        "signalStatus": "timetable_only",
        "isSimulation": false,
        "isExample": true
      },
      {
        "type": "delay",
        "_id": "6b15d4422e3fc62a1e493219",
        "busId": "6b15d441c5d9884257678557",
        "routeId": "6b15d441c5d9884257678556",
        "source": "driver",
        "severity": "low",
        "status": "open",
        "createdAt": "2026-12-06T21:31:46.107Z",
        "updatedAt": "2026-12-06T21:31:46.107Z",
        "signalStatus": "unverified",
        "isSimulation": false,
        "isExample": false
      },
      {
        "type": "last_bus_risk",
        "_id": "6b15d4422e3fc62a1e493211",
        "routeId": "6b15d441c5d9884257678556",
        "source": "system",
        "severity": "low",
        "status": "open",
        "createdAt": "2026-12-06T21:31:46.092Z",
        "updatedAt": "2026-12-06T21:31:46.092Z",
        "signalStatus": "timetable_only",
        "isSimulation": false,
        "isExample": true
      }
    ],
    "page": 1,
    "limit": 20,
    "hasMore": false
  }
}
```

**200 empty** · Isolated empty result with page number normalized

```json
{
  "success": true,
  "data": {
    "items": [],
    "page": 1,
    "limit": 20,
    "hasMore": false
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Invalid page"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

<a id="subscribe-alerts"></a>

### `POST /api/v1/alert-subscriptions`

**URL** · `http://localhost:5000/api/v1/alert-subscriptions`

Creates a subscription for at least one bus, route, or stop and at least one event. Event types must be unique. When both a bus and route are supplied, their assignment must agree.

**Access** · Passenger. **Rate limit** · 12 per minute shared by halt check-in, rescue opt-in, and subscription creation.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Passenger. |
| Content-Type | Header | Yes | `application/json` | — | — |
| `routeId` | Body | No | ObjectId string | — | — |
| `busId` | Body | No | ObjectId string | — | — |
| `stopId` | Body | No | ObjectId string | — | — |
| `eventTypes` | Body | Yes | array of string | — | min items 1 · max items 12 · Unique values. · Items: `bus:location`, `bus:verification`, `bus:status`, `bus:occupancy`, `bus:eta`, `incident:new`, `incident:updated`, `crowding:updated`, `hazard:new`, `hazard:cleared`, `rescue:risk`, `rescue:options` |

**cURL**

```bash
curl -i -X POST "$BASE_URL/api/v1/alert-subscriptions" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  --data "$(jq -nc --arg routeId "$ROUTE_ID" '{"routeId":$routeId,"eventTypes":["incident:new","hazard:new","rescue:risk"]}')"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/alert-subscriptions`, { method: "POST", token, body: {
  "routeId": routeId,
  "eventTypes": [
    "incident:new",
    "hazard:new",
    "rescue:risk"
  ]
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/alert-subscriptions`, { method: "POST", token, body: {
  "routeId": routeId,
  "eventTypes": [
    "incident:new",
    "hazard:new",
    "rescue:risk"
  ]
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `userId` | ObjectId string | See the example and schema. |
| `routeId` | ObjectId string or null | Route registry ID. |
| `eventTypes` | array of string | Items: `bus:location`, `bus:verification`, `bus:status`, `bus:occupancy`, `bus:eta`, `incident:new`, `incident:updated`, `crowding:updated`, `hazard:new`, `hazard:cleared`, `rescue:risk`, `rescue:options` |
| `isActive` | boolean | Whether the record is eligible for active service or sign-in. |
| `_id` | ObjectId string | MongoDB record identifier used in path parameters. |
| `createdAt` | UTC timestamp string | UTC time when the record was created. |
| `updatedAt` | UTC timestamp string | UTC time when it was updated. |


**201 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "userId": "6b15d441c5d988425767854c",
    "routeId": "6b15d441c5d9884257678556",
    "eventTypes": [
      "incident:new",
      "hazard:new",
      "rescue:risk"
    ],
    "isActive": true,
    "_id": "6b15d4432e3fc62a1e4932f3",
    "createdAt": "2026-12-06T21:31:47.199Z",
    "updatedAt": "2026-12-06T21:31:47.199Z"
  }
}
```

**400 Bad Request** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Missing or unsupported fields"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

**404 Not Found** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Resource not found"
  }
}
```

**409 Conflict** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "CONFLICT",
    "message": "The bus is assigned to a different route"
  }
}
```

**429 Too Many Requests** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many requests"
  }
}
```

<a id="delete-subscription"></a>

### `DELETE /api/v1/alert-subscriptions/{id}`

**URL** · `http://localhost:5000/api/v1/alert-subscriptions/{id}`

Deletes the signed-in passenger’s own subscription. An ID owned by another passenger also returns 404.

**Access** · Passenger. **Rate limit** · No endpoint-specific bucket.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Passenger. |
| `id` | Path | Yes | ObjectId string | — | — |

**cURL**

```bash
curl -i -X DELETE "$BASE_URL/api/v1/alert-subscriptions/${SUBSCRIPTION_ID}" \
  -H "Authorization: Bearer $ACCESS_TOKEN"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/alert-subscriptions/${subscriptionId}`, { method: "DELETE", token });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/alert-subscriptions/${subscriptionId}`, { method: "DELETE", token });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `id` | ObjectId string | Public identifier used in follow-up calls. |
| `deleted` | boolean | See the example and schema. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "id": "6b15d4432e3fc62a1e4932f3",
    "deleted": true
  }
}
```

**400 Bad Request** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Missing or unsupported fields"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

**404 Not Found** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Alert subscription not found"
  }
}
```

## Incident reporting

<a id="report-incident"></a>

### `POST /api/v1/incidents`

**URL** · `http://localhost:5000/api/v1/incidents`

Creates an open unverified report with server-derived reporter identity and role.

**Access** · Passenger, driver, or conductor. **Rate limit** · 20 per minute shared by incident, feedback, crowd, and hazard submission.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Passenger, driver, or conductor. |
| Content-Type | Header | Yes | `application/json` | — | — |
| `type` | Body | Yes | string | — | `breakdown`, `overcrowding`, `delay`, `route_deviation`, `unsafe_driving`, `gps_loss`, `halt_dwell`, `short_turn`, `last_bus_risk`, `flood`, `landslide`, `road_closure`, `traffic`, `strike`, `other` |
| `description` | Body | Yes | string | — | min chars 1 · max chars 2000 |
| `severity` | Body | No | string or null | `"low"` | `low`, `medium`, `high`, `critical` |
| `busId` | Body | No | ObjectId string | — | — |
| `routeId` | Body | No | ObjectId string | — | — |
| `location` | Body | No | GeoJSON Point object | — | — |

**cURL**

```bash
curl -i -X POST "$BASE_URL/api/v1/incidents" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  --data "$(jq -nc --arg busId "$BUS_ID" '{"type":"breakdown","description":"Engine stalled near Pettah bus stand.","busId":$busId}')"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/incidents`, { method: "POST", token, body: {
  "type": "breakdown",
  "description": "Engine stalled near Pettah bus stand.",
  "busId": busId
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/incidents`, { method: "POST", token, body: {
  "type": "breakdown",
  "description": "Engine stalled near Pettah bus stand.",
  "busId": busId
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `busId` | ObjectId string or null | Bus registry ID. |
| `routeId` | ObjectId string or null | Route registry ID. |
| `reportedBy` | ObjectId string | Included when available. |
| `type` | string | See the example and schema. |
| `description` | string | Included when available. |
| `source` | string or null | `passenger`, `driver`, `conductor`, `authority`, `weather_api`, `system` |
| `severity` | string | `low`, `medium`, `high`, `critical` |
| `status` | string | See the example and schema. |
| `signalStatus` | string | `unverified`, `confirmed`, `predicted_risk`, `timetable_only`, `unknown` |
| `isSimulation` | boolean | True for simulator-generated evidence. |
| `isExample` | boolean | True for example registry or timetable data. |
| `_id` | ObjectId string | MongoDB record identifier used in path parameters. |
| `createdAt` | UTC timestamp string | UTC time when the record was created. |
| `updatedAt` | UTC timestamp string | UTC time when it was updated. |


**201 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "busId": "6b15d441c5d9884257678557",
    "routeId": "6b15d441c5d9884257678556",
    "reportedBy": "6b15d441c5d988425767854c",
    "type": "breakdown",
    "description": "Engine stalled near Pettah bus stand.",
    "source": "passenger",
    "severity": "low",
    "status": "open",
    "signalStatus": "unverified",
    "isSimulation": false,
    "isExample": false,
    "_id": "6b15d4432e3fc62a1e4932f8",
    "createdAt": "2026-12-06T21:31:47.209Z",
    "updatedAt": "2026-12-06T21:31:47.209Z"
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Missing or unsupported fields"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

**404 Not Found** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Resource not found"
  }
}
```

**409 Conflict** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "CONFLICT",
    "message": "The bus is assigned to a different route"
  }
}
```

**429 Too Many Requests** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many requests"
  }
}
```

<a id="list-incidents"></a>

### `GET /api/v1/incidents`

**URL** · `http://localhost:5000/api/v1/incidents`

Lists incidents with a redacted public view or full authority/admin view. Maximum optional date range 31 days. Sort is createdAt descending, then _id descending.

**Access** · Public with optional Bearer token. **Rate limit** · No endpoint-specific bucket.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Conditional | Bearer JWT | — | Public with optional Bearer token. |
| `page` | Query | No | integer | `1` | min 1 · max 10000 |
| `limit` | Query | No | integer | `20` | min 1 · max 100 |
| `busId` | Query | No | ObjectId string | — | — |
| `routeId` | Query | No | ObjectId string | — | — |
| `type` | Query | No | string | — | `breakdown`, `overcrowding`, `delay`, `route_deviation`, `unsafe_driving`, `gps_loss`, `halt_dwell`, `short_turn`, `last_bus_risk`, `flood`, `landslide`, `road_closure`, `traffic`, `strike`, `other` |
| `status` | Query | No | string | — | `open`, `acknowledged`, `investigating`, `resolved`, `rejected` |
| `from` | Query | No | UTC timestamp string | — | Default: to minus the maximum window. |
| `to` | Query | No | UTC timestamp string | — | Default: current UTC time. Must exceed from. |

**cURL**

```bash
curl -i -G "$BASE_URL/api/v1/incidents" \
  --data-urlencode "routeId=$ROUTE_ID"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/incidents`, { query: {
  "routeId": routeId
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/incidents`, { query: {
  "routeId": routeId
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `items` | array of object | Items: `_id` ObjectId string (MongoDB record identifier used in path parameters.) required; `busId` ObjectId string or null (Bus registry ID.); `routeId` ObjectId string or null (Route registry ID.); `type` string required; `source` string or null (`passenger`, `driver`, `conductor`, `authority`, `weather_api`, `system`) required; `severity` string (`low`, `medium`, `high`, `critical`) required; `status` string required; `createdAt` UTC timestamp string (UTC time when the record was created.) required; `updatedAt` UTC timestamp string (UTC time when it was updated.) required; `signalStatus` string (`unverified`, `confirmed`, `predicted_risk`, `timetable_only`, `unknown`); `isSimulation` boolean (True for simulator-generated evidence.) required; `isExample` boolean (True for example registry or timetable data.) required; `reportedBy` ObjectId string; `description` string; `scheduledTripId` ObjectId string |
| `page` | integer | One-based page index. |
| `limit` | integer | Maximum items requested for one page. |
| `hasMore` | boolean | Whether another page exists. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "items": [
      {
        "_id": "6b15d4432e3fc62a1e4932fc",
        "busId": "6b15d441c5d9884257678557",
        "routeId": "6b15d441c5d9884257678556",
        "type": "breakdown",
        "source": "driver",
        "severity": "low",
        "status": "open",
        "createdAt": "2026-12-06T21:31:47.216Z",
        "updatedAt": "2026-12-06T21:31:47.216Z",
        "signalStatus": "unverified",
        "isSimulation": false,
        "isExample": false
      },
      {
        "_id": "6b15d4432e3fc62a1e4932f8",
        "busId": "6b15d441c5d9884257678557",
        "routeId": "6b15d441c5d9884257678556",
        "type": "breakdown",
        "source": "passenger",
        "severity": "low",
        "status": "open",
        "createdAt": "2026-12-06T21:31:47.209Z",
        "updatedAt": "2026-12-06T21:31:47.209Z",
        "signalStatus": "unverified",
        "isSimulation": false,
        "isExample": false
      },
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
        "isExample": true
      },
      {
        "_id": "6b15d4422e3fc62a1e493219",
        "busId": "6b15d441c5d9884257678557",
        "routeId": "6b15d441c5d9884257678556",
        "type": "delay",
        "source": "driver",
        "severity": "low",
        "status": "open",
        "createdAt": "2026-12-06T21:31:46.107Z",
        "updatedAt": "2026-12-06T21:31:46.107Z",
        "signalStatus": "unverified",
        "isSimulation": false,
        "isExample": false
      },
      {
        "_id": "6b15d4422e3fc62a1e493211",
        "routeId": "6b15d441c5d9884257678556",
        "type": "last_bus_risk",
        "source": "system",
        "severity": "low",
        "status": "open",
        "createdAt": "2026-12-06T21:31:46.092Z",
        "updatedAt": "2026-12-06T21:31:46.092Z",
        "signalStatus": "timetable_only",
        "isSimulation": false,
        "isExample": true
      }
    ],
    "page": 1,
    "limit": 20,
    "hasMore": false
  }
}
```

**200 alternate access or filter** · Executed on isolated MongoDB with an authority token

```json
{
  "success": true,
  "data": {
    "items": [
      {
        "_id": "6b15d4432e3fc62a1e4932fc",
        "busId": "6b15d441c5d9884257678557",
        "routeId": "6b15d441c5d9884257678556",
        "reportedBy": "6b15d441c5d988425767854d",
        "type": "breakdown",
        "description": "Engine stalled near Pettah bus stand.",
        "source": "driver",
        "severity": "low",
        "status": "open",
        "signalStatus": "unverified",
        "isSimulation": false,
        "isExample": false,
        "createdAt": "2026-12-06T21:31:47.216Z",
        "updatedAt": "2026-12-06T21:31:47.216Z"
      },
      {
        "_id": "6b15d4432e3fc62a1e4932f8",
        "busId": "6b15d441c5d9884257678557",
        "routeId": "6b15d441c5d9884257678556",
        "reportedBy": "6b15d441c5d988425767854c",
        "type": "breakdown",
        "description": "Engine stalled near Pettah bus stand.",
        "source": "passenger",
        "severity": "low",
        "status": "open",
        "signalStatus": "unverified",
        "isSimulation": false,
        "isExample": false,
        "createdAt": "2026-12-06T21:31:47.209Z",
        "updatedAt": "2026-12-06T21:31:47.209Z"
      },
      {
        "_id": "6b15d442c5d9884257678574",
        "busId": "6b15d441c5d9884257678557",
        "createdAt": "2026-12-06T21:31:46.121Z",
        "description": "Final departure lacks current verification",
        "isExample": true,
        "isSimulation": false,
        "routeId": "6b15d441c5d9884257678556",
        "scheduledTripId": "6b15d442c5d9884257678569",
        "severity": "medium",
        "signalStatus": "timetable_only",
        "source": "system",
        "status": "open",
        "type": "last_bus_risk",
        "updatedAt": "2026-12-06T21:31:46.121Z"
      },
      {
        "_id": "6b15d4422e3fc62a1e493219",
        "busId": "6b15d441c5d9884257678557",
        "routeId": "6b15d441c5d9884257678556",
        "type": "delay",
        "description": "Delays near Town Hall",
        "source": "driver",
        "severity": "low",
        "status": "open",
        "signalStatus": "unverified",
        "isSimulation": false,
        "isExample": false,
        "createdAt": "2026-12-06T21:31:46.107Z",
        "updatedAt": "2026-12-06T21:31:46.107Z"
      },
      {
        "_id": "6b15d4422e3fc62a1e493211",
        "routeId": "6b15d441c5d9884257678556",
        "scheduledTripId": "6b15d442c5d9884257678567",
        "type": "last_bus_risk",
        "description": "Example final departure is unverified",
        "source": "system",
        "severity": "low",
        "status": "open",
        "signalStatus": "timetable_only",
        "isSimulation": false,
        "isExample": true,
        "createdAt": "2026-12-06T21:31:46.092Z",
        "updatedAt": "2026-12-06T21:31:46.092Z"
      }
    ],
    "page": 1,
    "limit": 20,
    "hasMore": false
  }
}
```

**200 empty** · Isolated empty result with page number normalized

```json
{
  "success": true,
  "data": {
    "items": [],
    "page": 1,
    "limit": 20,
    "hasMore": false
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Invalid page"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

<a id="get-incident"></a>

### `GET /api/v1/incidents/{id}`

**URL** · `http://localhost:5000/api/v1/incidents/{id}`

Reads the incident summary. Authority and admin receive the full record without the internal dedupe key.

**Access** · Public with optional Bearer token. **Rate limit** · No endpoint-specific bucket.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Conditional | Bearer JWT | — | Public with optional Bearer token. |
| `id` | Path | Yes | ObjectId string | — | — |

**cURL**

```bash
curl -i "$BASE_URL/api/v1/incidents/${INCIDENT_ID}"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/incidents/${incidentId}`);
```

**Axios**

```js
const result = await apiAxios(`/api/v1/incidents/${incidentId}`);
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `_id` | ObjectId string | MongoDB record identifier used in path parameters. |
| `busId` | ObjectId string or null | Bus registry ID. |
| `routeId` | ObjectId string or null | Route registry ID. |
| `type` | string | See the example and schema. |
| `source` | string or null | `passenger`, `driver`, `conductor`, `authority`, `weather_api`, `system` |
| `severity` | string | `low`, `medium`, `high`, `critical` |
| `status` | string | See the example and schema. |
| `createdAt` | UTC timestamp string | UTC time when the record was created. |
| `updatedAt` | UTC timestamp string | UTC time when it was updated. |
| `signalStatus` | string | `unverified`, `confirmed`, `predicted_risk`, `timetable_only`, `unknown` |
| `isSimulation` | boolean | True for simulator-generated evidence. |
| `isExample` | boolean | True for example registry or timetable data. |
| `reportedBy` | ObjectId string | Included when available. |
| `description` | string | Included when available. |
| `assignedTo` | ObjectId string | Included when available. |
| `location` | GeoJSON Point object | Included when available. |
| `aiSummary` | string | min chars 1 · max chars 2000 |
| `resolutionNotes` | string | min chars 1 · max chars 2000 |
| `resolvedAt` | UTC timestamp string | Included when available. |
| `scheduledTripId` | ObjectId string | Included when available. |
| `feedbackId` | ObjectId string | Included when available. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "_id": "6b15d4432e3fc62a1e4932f8",
    "busId": "6b15d441c5d9884257678557",
    "routeId": "6b15d441c5d9884257678556",
    "type": "breakdown",
    "source": "passenger",
    "severity": "low",
    "status": "open",
    "createdAt": "2026-12-06T21:31:47.209Z",
    "updatedAt": "2026-12-06T21:31:47.209Z",
    "signalStatus": "unverified",
    "isSimulation": false,
    "isExample": false
  }
}
```

**200 alternate access or filter** · Executed on isolated MongoDB with an authority token

```json
{
  "success": true,
  "data": {
    "_id": "6b15d4432e3fc62a1e4932f8",
    "busId": "6b15d441c5d9884257678557",
    "routeId": "6b15d441c5d9884257678556",
    "reportedBy": "6b15d441c5d988425767854c",
    "type": "breakdown",
    "description": "Engine stalled near Pettah bus stand.",
    "source": "passenger",
    "severity": "low",
    "status": "open",
    "signalStatus": "unverified",
    "isSimulation": false,
    "isExample": false,
    "createdAt": "2026-12-06T21:31:47.209Z",
    "updatedAt": "2026-12-06T21:31:47.209Z"
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Invalid ID"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**404 Not Found** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Incident not found"
  }
}
```

<a id="review-incident"></a>

### `PATCH /api/v1/incidents/{id}/status`

**URL** · `http://localhost:5000/api/v1/incidents/{id}/status`

Sets the reviewer and changes status plus optional classification and notes. Notes are required for resolved/rejected. Reload after a concurrent change returns 409.

**Access** · Authority or admin. **Rate limit** · No endpoint-specific bucket.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Authority or admin. |
| Content-Type | Header | Yes | `application/json` | — | — |
| `id` | Path | Yes | ObjectId string | — | — |
| `status` | Body | Yes | string | — | `acknowledged`, `investigating`, `resolved`, `rejected` |
| `resolutionNotes` | Body | No | string | — | min chars 1 · max chars 2000 |
| `type` | Body | No | string | — | `breakdown`, `overcrowding`, `delay`, `route_deviation`, `unsafe_driving`, `gps_loss`, `halt_dwell`, `short_turn`, `last_bus_risk`, `flood`, `landslide`, `road_closure`, `traffic`, `strike`, `other` |
| `severity` | Body | No | string | — | `low`, `medium`, `high`, `critical` |

**cURL**

```bash
curl -i -X PATCH "$BASE_URL/api/v1/incidents/${INCIDENT_ID}/status" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  --data '{"status":"resolved","resolutionNotes":"Operations verified a replacement bus."}'
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/incidents/${incidentId}/status`, { method: "PATCH", token, body: {
  "status": "resolved",
  "resolutionNotes": "Operations verified a replacement bus."
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/incidents/${incidentId}/status`, { method: "PATCH", token, body: {
  "status": "resolved",
  "resolutionNotes": "Operations verified a replacement bus."
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `_id` | ObjectId string | MongoDB record identifier used in path parameters. |
| `busId` | ObjectId string or null | Bus registry ID. |
| `routeId` | ObjectId string or null | Route registry ID. |
| `reportedBy` | ObjectId string | Included when available. |
| `type` | string | See the example and schema. |
| `description` | string | Included when available. |
| `source` | string or null | `passenger`, `driver`, `conductor`, `authority`, `weather_api`, `system` |
| `severity` | string | `low`, `medium`, `high`, `critical` |
| `status` | string | See the example and schema. |
| `signalStatus` | string | `unverified`, `confirmed`, `predicted_risk`, `timetable_only`, `unknown` |
| `isSimulation` | boolean | True for simulator-generated evidence. |
| `isExample` | boolean | True for example registry or timetable data. |
| `createdAt` | UTC timestamp string | UTC time when the record was created. |
| `updatedAt` | UTC timestamp string | UTC time when it was updated. |
| `assignedTo` | ObjectId string | Included when available. |
| `resolutionNotes` | string | Included when available. |
| `resolvedAt` | UTC timestamp string | Included when available. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "_id": "6b15d4432e3fc62a1e4932f8",
    "busId": "6b15d441c5d9884257678557",
    "routeId": "6b15d441c5d9884257678556",
    "reportedBy": "6b15d441c5d988425767854c",
    "type": "breakdown",
    "description": "Engine stalled near Pettah bus stand.",
    "source": "passenger",
    "severity": "low",
    "status": "resolved",
    "signalStatus": "confirmed",
    "isSimulation": false,
    "isExample": false,
    "createdAt": "2026-12-06T21:31:47.209Z",
    "updatedAt": "2026-12-06T21:31:47.385Z",
    "assignedTo": "6b15d441c5d988425767854f",
    "resolutionNotes": "Operations verified a replacement bus.",
    "resolvedAt": "2026-12-06T21:31:47.384Z"
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Missing or unsupported fields"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

**404 Not Found** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Incident not found"
  }
}
```

**409 Conflict** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "CONFLICT",
    "message": "Incident changed during review; reload it and retry"
  }
}
```

## Feedback

<a id="submit-feedback"></a>

### `POST /api/v1/feedback`

**URL** · `http://localhost:5000/api/v1/feedback`

Creates a service rating and optional comment for review.

**Access** · Any active signed-in user. **Rate limit** · 20 per minute shared by incident, feedback, crowd, and hazard submission.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Any active signed-in user. |
| Content-Type | Header | Yes | `application/json` | — | — |
| `busId` | Body | No | ObjectId string | — | — |
| `routeId` | Body | No | ObjectId string | — | — |
| `rating` | Body | Yes | integer | — | min 1 · max 5 |
| `comment` | Body | No | string | — | min chars 1 · max chars 2000 |

**cURL**

```bash
curl -i -X POST "$BASE_URL/api/v1/feedback" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  --data "$(jq -nc --arg busId "$BUS_ID" '{"rating":4,"comment":"The conductor announced the next stop.","busId":$busId}')"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/feedback`, { method: "POST", token, body: {
  "rating": 4,
  "comment": "The conductor announced the next stop.",
  "busId": busId
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/feedback`, { method: "POST", token, body: {
  "rating": 4,
  "comment": "The conductor announced the next stop.",
  "busId": busId
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `busId` | ObjectId string or null | Bus registry ID. |
| `routeId` | ObjectId string or null | Route registry ID. |
| `reportedBy` | ObjectId string | See the example and schema. |
| `rating` | integer | min 0 |
| `comment` | string | Included when available. |
| `status` | string | See the example and schema. |
| `_id` | ObjectId string | MongoDB record identifier used in path parameters. |
| `createdAt` | UTC timestamp string | UTC time when the record was created. |
| `updatedAt` | UTC timestamp string | UTC time when it was updated. |


**201 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "busId": "6b15d441c5d9884257678557",
    "routeId": "6b15d441c5d9884257678556",
    "reportedBy": "6b15d441c5d988425767854c",
    "rating": 4,
    "comment": "The conductor announced the next stop.",
    "status": "open",
    "_id": "6b15d4432e3fc62a1e493301",
    "createdAt": "2026-12-06T21:31:47.223Z",
    "updatedAt": "2026-12-06T21:31:47.223Z"
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Missing or unsupported fields"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**404 Not Found** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Resource not found"
  }
}
```

**409 Conflict** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "CONFLICT",
    "message": "The bus is assigned to a different route"
  }
}
```

**429 Too Many Requests** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many requests"
  }
}
```

## Weather and hazards

<a id="route-hazards"></a>

### `GET /api/v1/routes/{id}/hazards`

**URL** · `http://localhost:5000/api/v1/routes/{id}/hazards`

Lists unexpired active or unverified hazards along an active route.

**Access** · Public. **Rate limit** · No endpoint-specific bucket.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| `id` | Path | Yes | ObjectId string | — | — |
| `page` | Query | No | integer | `1` | min 1 · max 10000 |
| `limit` | Query | No | integer | `20` | min 1 · max 100 |

**cURL**

```bash
curl -i "$BASE_URL/api/v1/routes/${ROUTE_ID}/hazards"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/routes/${routeId}/hazards`);
```

**Axios**

```js
const result = await apiAxios(`/api/v1/routes/${routeId}/hazards`);
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `items` | array of Hazard | See the example and schema. |
| `page` | integer | One-based page index. |
| `limit` | integer | Maximum items requested for one page. |
| `hasMore` | boolean | Whether another page exists. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "items": [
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
        "status": "unverified"
      }
    ],
    "page": 1,
    "limit": 20,
    "hasMore": false
  }
}
```

**200 empty** · Isolated empty result with page number normalized

```json
{
  "success": true,
  "data": {
    "items": [],
    "page": 1,
    "limit": 20,
    "hasMore": false
  }
}
```

**400 Bad Request** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Invalid ID"
  }
}
```

**404 Not Found** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Route not found"
  }
}
```

<a id="nearby-hazards"></a>

### `GET /api/v1/hazards/nearby`

**URL** · `http://localhost:5000/api/v1/hazards/nearby`

Searches unexpired hazards within the provided radius of a halt or coordinate pair. Supply stopId or both lat and lng. A stopId combined with coordinates returns 400. Sort is observedAt newest first.

**Access** · Public. **Rate limit** · No endpoint-specific bucket.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| `page` | Query | No | integer | `1` | min 1 · max 10000 |
| `limit` | Query | No | integer | `20` | min 1 · max 100 |
| `lat` | Query | No | number | — | min -90 · max 90 |
| `lng` | Query | No | number | — | min -180 · max 180 |
| `radiusKm` | Query | No | number | `5` | min 0.1 · max 50 |
| `stopId` | Query | No | ObjectId string | — | — |

**cURL**

```bash
curl -i -G "$BASE_URL/api/v1/hazards/nearby" \
  --data-urlencode "stopId=$STOP_ID" \
  --data-urlencode "radiusKm=5"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/hazards/nearby`, { query: {
  "stopId": stopId,
  "radiusKm": 5
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/hazards/nearby`, { query: {
  "stopId": stopId,
  "radiusKm": 5
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `items` | array of Hazard | See the example and schema. |
| `page` | integer | One-based page index. |
| `limit` | integer | Maximum items requested for one page. |
| `hasMore` | boolean | Whether another page exists. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "items": [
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
        "status": "unverified"
      }
    ],
    "page": 1,
    "limit": 20,
    "hasMore": false
  }
}
```

**200 empty** · Isolated empty result with page number normalized

```json
{
  "success": true,
  "data": {
    "items": [],
    "page": 1,
    "limit": 20,
    "hasMore": false
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Invalid page"
  }
}
```

**404 Not Found** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Resource not found"
  }
}
```

<a id="report-hazard"></a>

### `POST /api/v1/hazard-reports`

**URL** · `http://localhost:5000/api/v1/hazard-reports`

Submits an unverified road hazard, usually attached to the nearest active route, with a two-hour expiry. The specified route must be within 1 km of the report. Conductor reports use source=driver. Authority/admin reports use source=authority.

**Access** · Any active signed-in user. **Rate limit** · 20 per minute shared by incident, feedback, crowd, and hazard submission.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Any active signed-in user. |
| Content-Type | Header | Yes | `application/json` | — | — |
| `type` | Body | Yes | string | — | `flood`, `landslide`, `road_closure`, `heavy_rain`, `other` |
| `location` | Body | Yes | GeoJSON Point object | — | — |
| `description` | Body | Yes | string | — | min chars 1 · max chars 2000 |
| `severity` | Body | No | string or null | `"low"` | `low`, `medium`, `high`, `critical` |
| `routeId` | Body | No | ObjectId string | — | — |

**cURL**

```bash
curl -i -X POST "$BASE_URL/api/v1/hazard-reports" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  --data "$(jq -nc --arg routeId "$ROUTE_ID" '{"type":"flood","location":{"type":"Point","coordinates":[79.8557,6.9374]},"description":"Standing water beside Pettah halt.","routeId":$routeId}')"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/hazard-reports`, { method: "POST", token, body: {
  "type": "flood",
  "location": {
    "type": "Point",
    "coordinates": [
      79.8557,
      6.9374
    ]
  },
  "description": "Standing water beside Pettah halt.",
  "routeId": routeId
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/hazard-reports`, { method: "POST", token, body: {
  "type": "flood",
  "location": {
    "type": "Point",
    "coordinates": [
      79.8557,
      6.9374
    ]
  },
  "description": "Standing water beside Pettah halt.",
  "routeId": routeId
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `_id` | ObjectId string | MongoDB record identifier used in path parameters. |
| `type` | string | See the example and schema. |
| `location` | GeoJSON Point object or null | See the example and schema. |
| `routeId` | ObjectId string or null | Route registry ID. |
| `severity` | string | `low`, `medium`, `high`, `critical` |
| `source` | string or null | `weather_api`, `passenger`, `driver`, `authority`, `system` |
| `description` | string | See the example and schema. |
| `observedAt` | UTC timestamp string | Time of the hazard observation or report. |
| `expiresAt` | UTC timestamp string | UTC expiry for this temporary record. |
| `status` | string | See the example and schema. |


**201 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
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
    "status": "unverified"
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Missing or unsupported fields"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**409 Conflict** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "CONFLICT",
    "message": "Hazard is outside the selected route corridor"
  }
}
```

**429 Too Many Requests** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many requests"
  }
}
```

## Last-bus monitoring

<a id="rescue-risks"></a>

### `GET /api/v1/rescue/risks`

**URL** · `http://localhost:5000/api/v1/rescue/risks`

Lists open, acknowledged or investigating last-bus risks created during the last 12 hours. If supplied together, filters intersect. The optional active stop is resolved to active routes that serve it. signalStatus exposes confidence and scheduledTripId may be absent.

**Access** · Public. **Rate limit** · No endpoint-specific bucket.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| `page` | Query | No | integer | `1` | min 1 · max 10000 |
| `limit` | Query | No | integer | `20` | min 1 · max 100 |
| `routeId` | Query | No | ObjectId string | — | — |
| `stopId` | Query | No | ObjectId string | — | — |

**cURL**

```bash
curl -i -G "$BASE_URL/api/v1/rescue/risks" \
  --data-urlencode "stopId=$STOP_ID"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/rescue/risks`, { query: {
  "stopId": stopId
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/rescue/risks`, { query: {
  "stopId": stopId
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `items` | array of object | Items: `_id` ObjectId string (MongoDB record identifier used in path parameters.) required; `busId` ObjectId string or null (Bus registry ID.); `routeId` ObjectId string or null (Route registry ID.); `type` string required; `source` string or null (`passenger`, `driver`, `conductor`, `authority`, `weather_api`, `system`) required; `severity` string (`low`, `medium`, `high`, `critical`) required; `status` string required; `createdAt` UTC timestamp string (UTC time when the record was created.) required; `updatedAt` UTC timestamp string (UTC time when it was updated.) required; `signalStatus` string (`unverified`, `confirmed`, `predicted_risk`, `timetable_only`, `unknown`); `isSimulation` boolean (True for simulator-generated evidence.) required; `isExample` boolean (True for example registry or timetable data.) required; `scheduledTripId` ObjectId string |
| `page` | integer | One-based page index. |
| `limit` | integer | Maximum items requested for one page. |
| `hasMore` | boolean | Whether another page exists. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "items": [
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
        "scheduledTripId": "6b15d442c5d9884257678569"
      },
      {
        "_id": "6b15d4422e3fc62a1e493211",
        "routeId": "6b15d441c5d9884257678556",
        "type": "last_bus_risk",
        "source": "system",
        "severity": "low",
        "status": "open",
        "createdAt": "2026-12-06T21:31:46.092Z",
        "updatedAt": "2026-12-06T21:31:46.092Z",
        "signalStatus": "timetable_only",
        "isSimulation": false,
        "isExample": true,
        "scheduledTripId": "6b15d442c5d9884257678567"
      }
    ],
    "page": 1,
    "limit": 20,
    "hasMore": false
  }
}
```

**200 empty** · Isolated empty result with page number normalized

```json
{
  "success": true,
  "data": {
    "items": [],
    "page": 1,
    "limit": 20,
    "hasMore": false
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Invalid page"
  }
}
```

**404 Not Found** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Resource not found"
  }
}
```

## Gemini AI

<a id="ask-assistant"></a>

### `POST /api/v1/ai/assistant`

**URL** · `http://localhost:5000/api/v1/ai/assistant`

Answers a transit question with source records from read-only tools when available. When dataAvailable=false, the endpoint returns a localized no-records message. Use sources and provenance for UI labels rather than parsing the generated text.

**Access** · Public. **Rate limit** · 15 per minute shared by all text AI operations.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Content-Type | Header | Yes | `application/json` | — | — |
| `question` | Body | Yes | string | — | min chars 1 · max chars 500 |
| `language` | Body | No | string or null | `"en"` | `en`, `si`, `ta` |

**cURL**

```bash
curl -i -X POST "$BASE_URL/api/v1/ai/assistant" \
  -H 'Content-Type: application/json' \
  --data '{"question":"Use the routes tool to find route 138 near Pettah.","language":"en"}'
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/ai/assistant`, { method: "POST", body: {
  "question": "Use the routes tool to find route 138 near Pettah.",
  "language": "en"
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/ai/assistant`, { method: "POST", body: {
  "question": "Use the routes tool to find route 138 near Pettah.",
  "language": "en"
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `answer` | string | See the example and schema. |
| `language` | string | `en`, `si`, `ta` |
| `sources` | array of object | Read-only tool results with source timestamps. |
| `dataAvailable` | boolean | Whether read-only source records were available for the answer. |


**200 success** · Executed on isolated MongoDB with a test provider

```json
{
  "success": true,
  "data": {
    "answer": "Example route 138 runs from Pettah to Maharagama.",
    "language": "en",
    "sources": [
      {
        "tool": "routes",
        "sourceTimestamp": "2026-12-06T21:31:47.341Z",
        "result": [
          {
            "_id": "6b15d441c5d9884257678556",
            "isExample": true,
            "routeNumber": "138",
            "name": "Pettah to Maharagama",
            "operator": "BusMind Demo",
            "updatedAt": "2026-12-06T21:31:45.109Z"
          }
        ]
      }
    ],
    "dataAvailable": true
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Missing or unsupported fields"
  }
}
```

**429 Too Many Requests** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many requests"
  }
}
```

**503 Service Unavailable** · Executed with an unavailable test provider

```json
{
  "success": false,
  "error": {
    "code": "SERVICE_UNAVAILABLE",
    "message": "AI service temporarily unavailable"
  }
}
```

<a id="explain-alert"></a>

### `POST /api/v1/ai/explain-alert/{id}`

**URL** · `http://localhost:5000/api/v1/ai/explain-alert/{id}`

Explains a stored incident using its sanitized alert summary and timestamp.

**Access** · Authority or admin. **Rate limit** · 15 per minute shared by all text AI operations.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Authority or admin. |
| Content-Type | Header | For a body | `application/json` | — | — |
| `id` | Path | Yes | ObjectId string | — | — |
| `language` | Body | No | string or null | `"en"` | `en`, `si`, `ta` |

**cURL**

```bash
curl -i -X POST "$BASE_URL/api/v1/ai/explain-alert/${INCIDENT_ID}" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  --data '{"language":"en"}'
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/ai/explain-alert/${incidentId}`, { method: "POST", token, body: {
  "language": "en"
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/ai/explain-alert/${incidentId}`, { method: "POST", token, body: {
  "language": "en"
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `alert` | object | `_id` ObjectId string (MongoDB record identifier used in path parameters.) required; `busId` ObjectId string or null (Bus registry ID.); `routeId` ObjectId string or null (Route registry ID.); `type` string required; `source` string or null (`passenger`, `driver`, `conductor`, `authority`, `weather_api`, `system`) required; `severity` string (`low`, `medium`, `high`, `critical`) required; `status` string required; `createdAt` UTC timestamp string (UTC time when the record was created.) required; `updatedAt` UTC timestamp string (UTC time when it was updated.) required; `signalStatus` string (`unverified`, `confirmed`, `predicted_risk`, `timetable_only`, `unknown`); `isSimulation` boolean (True for simulator-generated evidence.) required; `isExample` boolean (True for example registry or timetable data.) required |
| `language` | string | `en`, `si`, `ta` |
| `sourceTimestamp` | UTC timestamp string or null | Time of the source evidence, in UTC. |
| `answer` | string | See the example and schema. |


**200 success** · Executed on isolated MongoDB with a test provider

```json
{
  "success": true,
  "data": {
    "alert": {
      "_id": "6b15d4432e3fc62a1e4932f8",
      "busId": "6b15d441c5d9884257678557",
      "routeId": "6b15d441c5d9884257678556",
      "type": "breakdown",
      "source": "passenger",
      "severity": "low",
      "status": "open",
      "createdAt": "2026-12-06T21:31:47.209Z",
      "updatedAt": "2026-12-06T21:31:47.209Z",
      "signalStatus": "unverified",
      "isSimulation": false,
      "isExample": false
    },
    "language": "en",
    "sourceTimestamp": "2026-12-06T21:31:47.209Z",
    "answer": "Route 138 is listed in the example registry."
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Missing or unsupported fields"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

**404 Not Found** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Incident not found"
  }
}
```

**429 Too Many Requests** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many requests"
  }
}
```

**503 Service Unavailable** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "SERVICE_UNAVAILABLE",
    "message": "AI service temporarily unavailable"
  }
}
```

<a id="ai-route-insights"></a>

### `POST /api/v1/ai/route-insights`

**URL** · `http://localhost:5000/api/v1/ai/route-insights`

Returns route metrics and an AI-generated summary for a UTC date window.

**Access** · Authority or admin. **Rate limit** · 15 per minute shared by all text AI operations.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Authority or admin. |
| Content-Type | Header | Yes | `application/json` | — | — |
| `routeId` | Body | Yes | ObjectId string | — | — |
| `from` | Body | No | UTC timestamp string | — | Default: to minus the maximum window. |
| `to` | Body | No | UTC timestamp string | — | Default: current UTC time. Must exceed from. |
| `language` | Body | No | string or null | `"en"` | `en`, `si`, `ta` |

**cURL**

```bash
curl -i -X POST "$BASE_URL/api/v1/ai/route-insights" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  --data "$(jq -nc --arg routeId "$ROUTE_ID" '{"routeId":$routeId,"language":"en"}')"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/ai/route-insights`, { method: "POST", token, body: {
  "routeId": routeId,
  "language": "en"
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/ai/route-insights`, { method: "POST", token, body: {
  "routeId": routeId,
  "language": "en"
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `metrics` | object | `routeId` ObjectId string or null (Route registry ID.) required; `from` UTC timestamp string required; `to` UTC timestamp string required; `fleet` object required; `incidents` array of object (Items: `type` string required; `count` integer (min 0) required) required; `departures` array of object (Items: `status` string required; `isSimulation` boolean (True for simulator-generated evidence.) required; `isExample` boolean (True for example registry or timetable data.) required; `count` integer (min 0) required) required |
| `language` | string | `en`, `si`, `ta` |
| `sourceTimestamp` | UTC timestamp string or null | Time of the source evidence, in UTC. |
| `answer` | string | See the example and schema. |


**200 success** · Executed on isolated MongoDB with a test provider

```json
{
  "success": true,
  "data": {
    "metrics": {
      "routeId": "6b15d441c5d9884257678556",
      "from": "2026-11-05T21:31:47.364Z",
      "to": "2026-12-06T21:31:47.364Z",
      "fleet": {
        "delayed": 1
      },
      "incidents": [
        {
          "type": "breakdown",
          "count": 2
        },
        {
          "type": "delay",
          "count": 1
        },
        {
          "type": "last_bus_risk",
          "count": 2
        }
      ],
      "departures": [
        {
          "status": "scheduled",
          "isSimulation": false,
          "isExample": true,
          "count": 3
        }
      ]
    },
    "language": "en",
    "sourceTimestamp": "2026-12-06T21:31:47.366Z",
    "answer": "Route 138 is listed in the example registry."
  }
}
```

**400 Bad Request** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Missing or unsupported fields"
  }
}
```

**401 Unauthorized** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

**404 Not Found** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Route not found"
  }
}
```

**429 Too Many Requests** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many requests"
  }
}
```

**503 Service Unavailable** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "SERVICE_UNAVAILABLE",
    "message": "AI service temporarily unavailable"
  }
}
```

## AI incident classification

<a id="classify-incident"></a>

### `POST /api/v1/ai/classify-incident`

**URL** · `http://localhost:5000/api/v1/ai/classify-incident`

Suggests a category, severity, and summary for human review.

**Access** · Any active signed-in user. **Rate limit** · 15 per minute shared by all text AI operations.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Any active signed-in user. |
| Content-Type | Header | Yes | `application/json` | — | — |
| `description` | Body | Yes | string | — | min chars 1 · max chars 2000 |
| `language` | Body | No | string or null | `"en"` | `en`, `si`, `ta` |

**cURL**

```bash
curl -i -X POST "$BASE_URL/api/v1/ai/classify-incident" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  --data '{"description":"The bus could not continue after an engine fault.","language":"en"}'
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/ai/classify-incident`, { method: "POST", token, body: {
  "description": "The bus could not continue after an engine fault.",
  "language": "en"
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/ai/classify-incident`, { method: "POST", token, body: {
  "description": "The bus could not continue after an engine fault.",
  "language": "en"
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `type` | string | See the example and schema. |
| `severity` | string | `low`, `medium`, `high`, `critical` |
| `summary` | string | See the example and schema. |
| `advisory` | boolean | See the example and schema. |


**200 success** · Executed on isolated MongoDB with a test provider

```json
{
  "success": true,
  "data": {
    "type": "breakdown",
    "severity": "medium",
    "summary": "The example bus reported an engine fault.",
    "advisory": true
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Missing or unsupported fields"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**429 Too Many Requests** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many requests"
  }
}
```

**503 Service Unavailable** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "SERVICE_UNAVAILABLE",
    "message": "AI service temporarily unavailable"
  }
}
```

## AI translation

<a id="translate-incident"></a>

### `POST /api/v1/ai/translate-incident`

**URL** · `http://localhost:5000/api/v1/ai/translate-incident`

Returns the original description and a translation. The same language returns the supplied text.

**Access** · Any active signed-in user. **Rate limit** · 15 per minute shared by all text AI operations.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Any active signed-in user. |
| Content-Type | Header | Yes | `application/json` | — | — |
| `description` | Body | Yes | string | — | min chars 1 · max chars 2000 |
| `fromLanguage` | Body | Yes | string | — | `en`, `si`, `ta` |
| `toLanguage` | Body | Yes | string | — | `en`, `si`, `ta` |

**cURL**

```bash
curl -i -X POST "$BASE_URL/api/v1/ai/translate-incident" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  --data '{"description":"Heavy rain at Pettah.","fromLanguage":"en","toLanguage":"si"}'
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/ai/translate-incident`, { method: "POST", token, body: {
  "description": "Heavy rain at Pettah.",
  "fromLanguage": "en",
  "toLanguage": "si"
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/ai/translate-incident`, { method: "POST", token, body: {
  "description": "Heavy rain at Pettah.",
  "fromLanguage": "en",
  "toLanguage": "si"
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `original` | string | See the example and schema. |
| `translation` | string | See the example and schema. |
| `fromLanguage` | string | `en`, `si`, `ta` |
| `toLanguage` | string | `en`, `si`, `ta` |


**200 success** · Executed on isolated MongoDB with a test provider

```json
{
  "success": true,
  "data": {
    "original": "Heavy rain at Pettah.",
    "translation": "පිටකොටුවේ දැඩි වර්ෂාව.",
    "fromLanguage": "en",
    "toLanguage": "si"
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Missing or unsupported fields"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**429 Too Many Requests** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many requests"
  }
}
```

**503 Service Unavailable** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "SERVICE_UNAVAILABLE",
    "message": "AI service temporarily unavailable"
  }
}
```

## Bus image identification

<a id="identify-bus-image"></a>

### `POST /api/v1/ai/identify-bus-image`

**URL** · `http://localhost:5000/api/v1/ai/identify-bus-image`

Finds candidate registry matches from visible identifiers in one still image. Use multipart/form-data, exactly one image field and at most one language field. Corrupt, animated, oversized and unsupported files return 400. Provider or retention gate errors return 503. Photo processing is disabled until retention review. No telemetry is changed.

**Access** · Public. **Rate limit** · 5 per minute.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Content-Type | Header | Yes | `multipart/form-data` with browser boundary | — | — |
| `image` | Body | Yes | binary file | — | JPEG/PNG/WebP still, at most 5 MiB, 6000 pixels per edge and 16 megapixels. |
| `language` | Body | No | string | `"en"` | `en`, `si`, `ta` |

**cURL**

```bash
curl -i -X POST "$BASE_URL/api/v1/ai/identify-bus-image" \
  -F "image=@bus.jpg" \
  -F "language=en"
```

**Fetch API**

```js
const form = new FormData();
form.append('image', file);
form.append('language', 'en');
const result = await apiFetch(`/api/v1/ai/identify-bus-image`, { method: "POST", body: form });
```

**Axios**

```js
const form = new FormData();
form.append('image', file);
form.append('language', 'en');
const result = await apiAxios(`/api/v1/ai/identify-bus-image`, { method: "POST", body: form });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `matchStatus` | string | `matched`, `candidate`, `not_found` |
| `candidates` | array of object | Items: `matchKind` string (`bus`, `route`) required; `busId` ObjectId string or null (Bus registry ID.); `busNumber` string or null; `routeId` ObjectId string or null (Route registry ID.) required; `routeNumber` string required; `operator` string required; `isExample` boolean (True for example registry or timetable data.) required; `confidence` string (`low`, `medium`, `high`) required; `matchedFields` array of string (Items: `bus_number`, `registration_number`, `route_board`) required |
| `applicationImageRetained` | boolean | Always false for a completed image request. |


**200 success** · Executed on isolated MongoDB with a test provider

```json
{
  "success": true,
  "data": {
    "matchStatus": "matched",
    "candidates": [
      {
        "matchKind": "bus",
        "busId": "6b15d441c5d9884257678557",
        "busNumber": "DEMO-138",
        "routeId": "6b15d441c5d9884257678556",
        "routeNumber": "138",
        "operator": "BusMind Demo",
        "isExample": true,
        "confidence": "high",
        "matchedFields": [
          "bus_number",
          "route_board"
        ]
      }
    ],
    "applicationImageRetained": false
  }
}
```

**200 no registry match** · Illustrative

```json
{
  "success": true,
  "data": {
    "matchStatus": "not_found",
    "candidates": [],
    "applicationImageRetained": false
  }
}
```

**200 route-only candidate** · Illustrative

```json
{
  "success": true,
  "data": {
    "matchStatus": "candidate",
    "candidates": [
      {
        "matchKind": "route",
        "routeId": "6b15d441c5d9884257678556",
        "routeNumber": "138",
        "operator": "BusMind Demo",
        "isExample": true,
        "confidence": "low",
        "matchedFields": [
          "route_board"
        ]
      }
    ],
    "applicationImageRetained": false
  }
}
```

**400 Bad Request** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Upload one still image up to 5 MiB"
  }
}
```

**429 Too Many Requests** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many requests"
  }
}
```

**503 Service Unavailable** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "SERVICE_UNAVAILABLE",
    "message": "AI service temporarily unavailable"
  }
}
```

## Authority dashboards

<a id="dashboard-overview"></a>

### `GET /api/v1/dashboard/overview`

**URL** · `http://localhost:5000/api/v1/dashboard/overview`

Returns fleet and incident counts grouped by status, plus active hazard and open risk totals.

**Access** · Authority or admin. **Rate limit** · No endpoint-specific bucket.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Authority or admin. |

**cURL**

```bash
curl -i "$BASE_URL/api/v1/dashboard/overview" \
  -H "Authorization: Bearer $ACCESS_TOKEN"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/dashboard/overview`, { token });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/dashboard/overview`, { token });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `fleet` | object | See the example and schema. |
| `incidents` | object | See the example and schema. |
| `activeHazards` | integer | min 0 |
| `openRisks` | integer | min 0 |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "fleet": {
      "offline": 1,
      "delayed": 1
    },
    "incidents": {
      "resolved": 2,
      "open": 4
    },
    "activeHazards": 1,
    "openRisks": 2
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

<a id="dashboard-fleet"></a>

### `GET /api/v1/dashboard/fleet`

**URL** · `http://localhost:5000/api/v1/dashboard/fleet`

Lists public fleet data plus driver/conductor IDs and GPS sharing permission.

**Access** · Authority or admin. **Rate limit** · No endpoint-specific bucket.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Authority or admin. |
| `page` | Query | No | integer | `1` | min 1 · max 10000 |
| `limit` | Query | No | integer | `20` | min 1 · max 100 |
| `q` | Query | No | string | — | min chars 1 · max chars 80 |
| `routeId` | Query | No | ObjectId string | — | — |
| `operator` | Query | No | string | — | min chars 1 · max chars 80 |
| `status` | Query | No | string | — | `active`, `delayed`, `stopped`, `breakdown`, `offline`, `short_turned` |
| `lat` | Query | No | number | — | min -90 · max 90 |
| `lng` | Query | No | number | — | min -180 · max 180 |
| `radiusKm` | Query | No | number | `5` | min 0.1 · max 50 |

**cURL**

```bash
curl -i -G "$BASE_URL/api/v1/dashboard/fleet" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  --data-urlencode "routeId=$ROUTE_ID"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/dashboard/fleet`, { token, query: {
  "routeId": routeId
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/dashboard/fleet`, { token, query: {
  "routeId": routeId
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `items` | array of object | Items: `_id` ObjectId string (MongoDB record identifier used in path parameters.) required; `busNumber` string; `registrationNumber` string required; `operator` string required; `routeId` ObjectId string or null (Route registry ID.) required; `route` object or null (A registry route summary, or null when unavailable. · `_id` ObjectId string (MongoDB record identifier used in path parameters.) required; `routeNumber` string required; `name` string required); `capacity` integer (min 0) required; `currentStatus` string (`active`, `delayed`, `stopped`, `breakdown`, `offline`, `short_turned`) required; `busId` ObjectId string or null (Bus registry ID.) required; `location` GeoJSON Point object or null required; `speedKmh` number or null (min 0) required; `heading` number or null (min 0) required; `locationRecordedAt` UTC timestamp string or null (UTC timestamp supplied with the last accepted ping.) required; `isSimulation` boolean (True for simulator-generated evidence.) required; `isExample` boolean (True for example registry or timetable data.) required; `locationSource` string or null (Server-derived origin of the location or estimate. · `driver`, `conductor`, `passenger_copilot`, `simulator`, `admin`, `timetable`) required; `sourceTimestamp` UTC timestamp string or null (Time of the source evidence, in UTC.) required; `freshness` object (Age and freshness classification of the evidence. · `state` string (`fresh`, `stale`, `unavailable`, `scheduled`) required; `ageSeconds` integer or null (min 0) required) required; `verificationStatus` string (`live_gps_verified`, `crowd_pinged`, `timetable_estimate`, `unknown` · Server-derived evidence badge.) required; `crowdLevel` string (`low`, `moderate`, `crowded`, `unknown`); `reportedAt` UTC timestamp string or null (UTC time of the current crowd report or null.); `source` string or null (`passenger`, `driver`, `conductor`, `system`); `availableSeats` integer or null (Latest eligible staff-provided seat count or null. · min 0); `driverId` ObjectId string; `conductorId` ObjectId string; `conductorGpsEnabled` boolean |
| `page` | integer | One-based page index. |
| `limit` | integer | Maximum items requested for one page. |
| `hasMore` | boolean | Whether another page exists. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "items": [
      {
        "_id": "6b15d441c5d9884257678557",
        "busNumber": "DEMO-138",
        "registrationNumber": "DEMO-WP-138",
        "operator": "BusMind Demo",
        "routeId": "6b15d441c5d9884257678556",
        "route": {
          "_id": "6b15d441c5d9884257678556",
          "routeNumber": "138",
          "name": "Pettah to Maharagama"
        },
        "capacity": 40,
        "currentStatus": "delayed",
        "busId": "6b15d441c5d9884257678557",
        "location": {
          "type": "Point",
          "coordinates": [
            79.8557,
            6.9374
          ]
        },
        "speedKmh": 20,
        "heading": 90,
        "locationRecordedAt": "2026-12-06T21:31:46.983Z",
        "isSimulation": false,
        "isExample": true,
        "locationSource": "driver",
        "sourceTimestamp": "2026-12-06T21:31:46.983Z",
        "freshness": {
          "state": "fresh",
          "ageSeconds": 0
        },
        "verificationStatus": "live_gps_verified",
        "crowdLevel": "crowded",
        "reportedAt": "2026-12-06T21:31:47.236Z",
        "source": "driver",
        "availableSeats": 8,
        "driverId": "6b15d441c5d988425767854d",
        "conductorId": "6b15d441c5d988425767854e",
        "conductorGpsEnabled": true
      }
    ],
    "page": 1,
    "limit": 20,
    "hasMore": false
  }
}
```

**200 empty** · Isolated empty result with page number normalized

```json
{
  "success": true,
  "data": {
    "items": [],
    "page": 1,
    "limit": 20,
    "hasMore": false
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Invalid page"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

<a id="dashboard-alerts"></a>

### `GET /api/v1/dashboard/alerts`

**URL** · `http://localhost:5000/api/v1/dashboard/alerts`

Lists open, acknowledged and investigating incidents with authority detail. The open-status scope overrides the requested status filter.

**Access** · Authority or admin. **Rate limit** · No endpoint-specific bucket.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Authority or admin. |
| `page` | Query | No | integer | `1` | min 1 · max 10000 |
| `limit` | Query | No | integer | `20` | min 1 · max 100 |
| `busId` | Query | No | ObjectId string | — | — |
| `routeId` | Query | No | ObjectId string | — | — |
| `type` | Query | No | string | — | `breakdown`, `overcrowding`, `delay`, `route_deviation`, `unsafe_driving`, `gps_loss`, `halt_dwell`, `short_turn`, `last_bus_risk`, `flood`, `landslide`, `road_closure`, `traffic`, `strike`, `other` |
| `status` | Query | No | string | — | `open`, `acknowledged`, `investigating`, `resolved`, `rejected` |
| `from` | Query | No | UTC timestamp string | — | Default: to minus the maximum window. |
| `to` | Query | No | UTC timestamp string | — | Default: current UTC time. Must exceed from. |

**cURL**

```bash
curl -i -G "$BASE_URL/api/v1/dashboard/alerts" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  --data-urlencode "routeId=$ROUTE_ID"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/dashboard/alerts`, { token, query: {
  "routeId": routeId
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/dashboard/alerts`, { token, query: {
  "routeId": routeId
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `items` | array of object | Items: `_id` ObjectId string (MongoDB record identifier used in path parameters.) required; `busId` ObjectId string or null (Bus registry ID.); `routeId` ObjectId string or null (Route registry ID.); `reportedBy` ObjectId string; `type` string required; `description` string; `source` string or null (`passenger`, `driver`, `conductor`, `authority`, `weather_api`, `system`) required; `severity` string (`low`, `medium`, `high`, `critical`) required; `status` string required; `signalStatus` string (`unverified`, `confirmed`, `predicted_risk`, `timetable_only`, `unknown`); `isSimulation` boolean (True for simulator-generated evidence.) required; `isExample` boolean (True for example registry or timetable data.) required; `createdAt` UTC timestamp string (UTC time when the record was created.) required; `updatedAt` UTC timestamp string (UTC time when it was updated.) required; `scheduledTripId` ObjectId string |
| `page` | integer | One-based page index. |
| `limit` | integer | Maximum items requested for one page. |
| `hasMore` | boolean | Whether another page exists. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "items": [
      {
        "_id": "6b15d4432e3fc62a1e4932fc",
        "busId": "6b15d441c5d9884257678557",
        "routeId": "6b15d441c5d9884257678556",
        "reportedBy": "6b15d441c5d988425767854d",
        "type": "breakdown",
        "description": "Engine stalled near Pettah bus stand.",
        "source": "driver",
        "severity": "low",
        "status": "open",
        "signalStatus": "unverified",
        "isSimulation": false,
        "isExample": false,
        "createdAt": "2026-12-06T21:31:47.216Z",
        "updatedAt": "2026-12-06T21:31:47.216Z"
      },
      {
        "_id": "6b15d442c5d9884257678574",
        "busId": "6b15d441c5d9884257678557",
        "createdAt": "2026-12-06T21:31:46.121Z",
        "description": "Final departure lacks current verification",
        "isExample": true,
        "isSimulation": false,
        "routeId": "6b15d441c5d9884257678556",
        "scheduledTripId": "6b15d442c5d9884257678569",
        "severity": "medium",
        "signalStatus": "timetable_only",
        "source": "system",
        "status": "open",
        "type": "last_bus_risk",
        "updatedAt": "2026-12-06T21:31:46.121Z"
      },
      {
        "_id": "6b15d4422e3fc62a1e493219",
        "busId": "6b15d441c5d9884257678557",
        "routeId": "6b15d441c5d9884257678556",
        "type": "delay",
        "description": "Delays near Town Hall",
        "source": "driver",
        "severity": "low",
        "status": "open",
        "signalStatus": "unverified",
        "isSimulation": false,
        "isExample": false,
        "createdAt": "2026-12-06T21:31:46.107Z",
        "updatedAt": "2026-12-06T21:31:46.107Z"
      }
    ],
    "page": 1,
    "limit": 20,
    "hasMore": false
  }
}
```

**200 empty** · Isolated empty result with page number normalized

```json
{
  "success": true,
  "data": {
    "items": [],
    "page": 1,
    "limit": 20,
    "hasMore": false
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Invalid page"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

<a id="dashboard-rescue-risks"></a>

### `GET /api/v1/dashboard/rescue-risks`

**URL** · `http://localhost:5000/api/v1/dashboard/rescue-risks`

Lists open last-bus risks with current persisted rescue plans. Risk type and open status take precedence over filters.

**Access** · Authority or admin. **Rate limit** · No endpoint-specific bucket.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Authority or admin. |
| `page` | Query | No | integer | `1` | min 1 · max 10000 |
| `limit` | Query | No | integer | `20` | min 1 · max 100 |
| `busId` | Query | No | ObjectId string | — | — |
| `routeId` | Query | No | ObjectId string | — | — |
| `type` | Query | No | string | — | `breakdown`, `overcrowding`, `delay`, `route_deviation`, `unsafe_driving`, `gps_loss`, `halt_dwell`, `short_turn`, `last_bus_risk`, `flood`, `landslide`, `road_closure`, `traffic`, `strike`, `other` |
| `status` | Query | No | string | — | `open`, `acknowledged`, `investigating`, `resolved`, `rejected` |
| `from` | Query | No | UTC timestamp string | — | Default: to minus the maximum window. |
| `to` | Query | No | UTC timestamp string | — | Default: current UTC time. Must exceed from. |

**cURL**

```bash
curl -i -G "$BASE_URL/api/v1/dashboard/rescue-risks" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  --data-urlencode "routeId=$ROUTE_ID"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/dashboard/rescue-risks`, { token, query: {
  "routeId": routeId
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/dashboard/rescue-risks`, { token, query: {
  "routeId": routeId
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `items` | array of object | Items: `_id` ObjectId string (MongoDB record identifier used in path parameters.) required; `busId` ObjectId string or null (Bus registry ID.); `createdAt` UTC timestamp string (UTC time when the record was created.) required; `description` string; `isExample` boolean (True for example registry or timetable data.) required; `isSimulation` boolean (True for simulator-generated evidence.) required; `routeId` ObjectId string or null (Route registry ID.); `scheduledTripId` ObjectId string; `severity` string (`low`, `medium`, `high`, `critical`) required; `signalStatus` string (`unverified`, `confirmed`, `predicted_risk`, `timetable_only`, `unknown`); `source` string or null (`passenger`, `driver`, `conductor`, `authority`, `weather_api`, `system`) required; `status` string required; `type` string required; `updatedAt` UTC timestamp string (UTC time when it was updated.) required; `plans` array of PersistedRescuePlan required |
| `page` | integer | One-based page index. |
| `limit` | integer | Maximum items requested for one page. |
| `hasMore` | boolean | Whether another page exists. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "items": [
      {
        "_id": "6b15d442c5d9884257678574",
        "busId": "6b15d441c5d9884257678557",
        "createdAt": "2026-12-06T21:31:46.121Z",
        "description": "Final departure lacks current verification",
        "isExample": true,
        "isSimulation": false,
        "routeId": "6b15d441c5d9884257678556",
        "scheduledTripId": "6b15d442c5d9884257678569",
        "severity": "medium",
        "signalStatus": "timetable_only",
        "source": "system",
        "status": "open",
        "type": "last_bus_risk",
        "updatedAt": "2026-12-06T21:31:46.121Z",
        "plans": [
          {
            "_id": "6b15d443c5d9884257678577",
            "originStopId": "6b15d441c5d9884257678551",
            "incidentId": "6b15d442c5d9884257678574",
            "destinationStopId": "6b15d441c5d9884257678554",
            "createdAt": "2026-12-06T21:31:47.318Z",
            "expiresAt": "2026-12-06T21:36:47.312Z",
            "options": [
              {
                "legs": [
                  {
                    "routeId": "6b15d4422e3fc62a1e493213",
                    "boardStopId": "6b15d441c5d9884257678551",
                    "alightStopId": "6b15d441c5d9884257678554"
                  }
                ],
                "estimateMinutes": 36,
                "sourceConfidence": "verified_departure"
              }
            ],
            "updatedAt": "2026-12-06T21:31:47.318Z"
          }
        ]
      }
    ],
    "page": 1,
    "limit": 20,
    "hasMore": false
  }
}
```

**200 empty** · Isolated empty result with page number normalized

```json
{
  "success": true,
  "data": {
    "items": [],
    "page": 1,
    "limit": 20,
    "hasMore": false
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Invalid page"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

<a id="dashboard-hazards"></a>

### `GET /api/v1/dashboard/hazards`

**URL** · `http://localhost:5000/api/v1/dashboard/hazards`

Lists current unexpired active and unverified hazards, optionally scoped to a route.

**Access** · Authority or admin. **Rate limit** · No endpoint-specific bucket.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Authority or admin. |
| `page` | Query | No | integer | `1` | min 1 · max 10000 |
| `limit` | Query | No | integer | `20` | min 1 · max 100 |
| `routeId` | Query | No | ObjectId string | — | — |

**cURL**

```bash
curl -i -G "$BASE_URL/api/v1/dashboard/hazards" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  --data-urlencode "routeId=$ROUTE_ID"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/dashboard/hazards`, { token, query: {
  "routeId": routeId
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/dashboard/hazards`, { token, query: {
  "routeId": routeId
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `items` | array of Hazard | See the example and schema. |
| `page` | integer | One-based page index. |
| `limit` | integer | Maximum items requested for one page. |
| `hasMore` | boolean | Whether another page exists. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "items": [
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
        "status": "unverified"
      }
    ],
    "page": 1,
    "limit": 20,
    "hasMore": false
  }
}
```

**200 empty** · Isolated empty result with page number normalized

```json
{
  "success": true,
  "data": {
    "items": [],
    "page": 1,
    "limit": 20,
    "hasMore": false
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Invalid page"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

<a id="review-hazard"></a>

### `PATCH /api/v1/dashboard/hazards/{id}`

**URL** · `http://localhost:5000/api/v1/dashboard/hazards/{id}`

Marks a hazard active or cleared. Source and original observation timestamp are retained.

**Access** · Authority or admin. **Rate limit** · 60 per minute shared by registry writes, user updates, and hazard/feedback review.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Authority or admin. |
| Content-Type | Header | Yes | `application/json` | — | — |
| `id` | Path | Yes | ObjectId string | — | — |
| `status` | Body | Yes | string | — | `active`, `cleared` |
| `severity` | Body | No | string | — | `low`, `medium`, `high`, `critical` |
| `description` | Body | No | string | — | min chars 1 · max chars 2000 |

**cURL**

```bash
curl -i -X PATCH "$BASE_URL/api/v1/dashboard/hazards/${HAZARD_ID}" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  --data '{"status":"cleared"}'
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/dashboard/hazards/${hazardId}`, { method: "PATCH", token, body: {
  "status": "cleared"
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/dashboard/hazards/${hazardId}`, { method: "PATCH", token, body: {
  "status": "cleared"
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `_id` | ObjectId string | MongoDB record identifier used in path parameters. |
| `type` | string | See the example and schema. |
| `location` | GeoJSON Point object or null | See the example and schema. |
| `routeId` | ObjectId string or null | Route registry ID. |
| `severity` | string | `low`, `medium`, `high`, `critical` |
| `source` | string or null | `weather_api`, `passenger`, `driver`, `authority`, `system` |
| `description` | string | See the example and schema. |
| `observedAt` | UTC timestamp string | Time of the hazard observation or report. |
| `expiresAt` | UTC timestamp string | UTC expiry for this temporary record. |
| `status` | string | See the example and schema. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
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
    "status": "cleared"
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Missing or unsupported fields"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

**404 Not Found** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Hazard not found"
  }
}
```

**429 Too Many Requests** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many requests"
  }
}
```

<a id="dashboard-feedback"></a>

### `GET /api/v1/dashboard/feedback`

**URL** · `http://localhost:5000/api/v1/dashboard/feedback`

Lists service feedback records, optionally by route and review status.

**Access** · Authority or admin. **Rate limit** · No endpoint-specific bucket.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Authority or admin. |
| `page` | Query | No | integer | `1` | min 1 · max 10000 |
| `limit` | Query | No | integer | `20` | min 1 · max 100 |
| `routeId` | Query | No | ObjectId string | — | — |
| `status` | Query | No | string | — | `open`, `reviewed`, `closed` |

**cURL**

```bash
curl -i -G "$BASE_URL/api/v1/dashboard/feedback" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  --data-urlencode "status=open"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/dashboard/feedback`, { token, query: {
  "status": "open"
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/dashboard/feedback`, { token, query: {
  "status": "open"
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `items` | array of object | Items: `_id` ObjectId string (MongoDB record identifier used in path parameters.) required; `busId` ObjectId string or null (Bus registry ID.) required; `routeId` ObjectId string or null (Route registry ID.) required; `reportedBy` ObjectId string required; `rating` integer (min 0) required; `comment` string required; `status` string required; `createdAt` UTC timestamp string (UTC time when the record was created.) required; `updatedAt` UTC timestamp string (UTC time when it was updated.) required |
| `page` | integer | One-based page index. |
| `limit` | integer | Maximum items requested for one page. |
| `hasMore` | boolean | Whether another page exists. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "items": [
      {
        "_id": "6b15d4432e3fc62a1e493301",
        "busId": "6b15d441c5d9884257678557",
        "routeId": "6b15d441c5d9884257678556",
        "reportedBy": "6b15d441c5d988425767854c",
        "rating": 4,
        "comment": "The conductor announced the next stop.",
        "status": "open",
        "createdAt": "2026-12-06T21:31:47.223Z",
        "updatedAt": "2026-12-06T21:31:47.223Z"
      }
    ],
    "page": 1,
    "limit": 20,
    "hasMore": false
  }
}
```

**200 empty** · Isolated empty result with page number normalized

```json
{
  "success": true,
  "data": {
    "items": [],
    "page": 1,
    "limit": 20,
    "hasMore": false
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Invalid page"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

<a id="review-feedback"></a>

### `PATCH /api/v1/dashboard/feedback/{id}`

**URL** · `http://localhost:5000/api/v1/dashboard/feedback/{id}`

Reviews or closes feedback and can create or reuse a linked incident. The response contains feedback and incidentId, which is null without escalation.

**Access** · Authority or admin. **Rate limit** · 60 per minute shared by registry writes, user updates, and hazard/feedback review.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Authority or admin. |
| Content-Type | Header | Yes | `application/json` | — | — |
| `id` | Path | Yes | ObjectId string | — | — |
| `status` | Body | Yes | string | — | `reviewed`, `closed` |
| `escalate` | Body | No | object | — | `type` string (`breakdown`, `overcrowding`, `delay`, `route_deviation`, `unsafe_driving`, `gps_loss`, `halt_dwell`, `short_turn`, `last_bus_risk`, `flood`, `landslide`, `road_closure`, `traffic`, `strike`, `other`) required; `description` string (min chars 1 · max chars 2000) required; `severity` string (`low`, `medium`, `high`, `critical`) |

**cURL**

```bash
curl -i -X PATCH "$BASE_URL/api/v1/dashboard/feedback/${FEEDBACK_ID}" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  --data '{"status":"reviewed","escalate":{"type":"delay","description":"Review vehicle dispatch at Pettah."}}'
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/dashboard/feedback/${feedbackId}`, { method: "PATCH", token, body: {
  "status": "reviewed",
  "escalate": {
    "type": "delay",
    "description": "Review vehicle dispatch at Pettah."
  }
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/dashboard/feedback/${feedbackId}`, { method: "PATCH", token, body: {
  "status": "reviewed",
  "escalate": {
    "type": "delay",
    "description": "Review vehicle dispatch at Pettah."
  }
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `feedback` | object | `_id` ObjectId string (MongoDB record identifier used in path parameters.) required; `busId` ObjectId string or null (Bus registry ID.); `routeId` ObjectId string or null (Route registry ID.); `reportedBy` ObjectId string required; `rating` integer (min 0) required; `comment` string; `status` string required; `createdAt` UTC timestamp string (UTC time when the record was created.) required; `updatedAt` UTC timestamp string (UTC time when it was updated.) required |
| `incidentId` | ObjectId string or null | See the example and schema. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "feedback": {
      "_id": "6b15d4432e3fc62a1e493301",
      "busId": "6b15d441c5d9884257678557",
      "routeId": "6b15d441c5d9884257678556",
      "reportedBy": "6b15d441c5d988425767854c",
      "rating": 4,
      "comment": "The conductor announced the next stop.",
      "status": "reviewed",
      "createdAt": "2026-12-06T21:31:47.223Z",
      "updatedAt": "2026-12-06T21:31:47.223Z"
    },
    "incidentId": "6b15d4432e3fc62a1e4933bb"
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Missing or unsupported fields"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

**404 Not Found** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Feedback not found"
  }
}
```

**409 Conflict** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "CONFLICT",
    "message": "A record already exists with those values"
  }
}
```

**429 Too Many Requests** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many requests"
  }
}
```

## Analytics

<a id="dashboard-analytics"></a>

### `GET /api/v1/dashboard/analytics`

**URL** · `http://localhost:5000/api/v1/dashboard/analytics`

Returns current fleet counts and period aggregates of incidents and dated departures with provenance flags.

**Access** · Authority or admin. **Rate limit** · No endpoint-specific bucket.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Authority or admin. |
| `routeId` | Query | No | ObjectId string | — | — |
| `from` | Query | No | UTC timestamp string | — | Default: to minus the maximum window. |
| `to` | Query | No | UTC timestamp string | — | Default: current UTC time. Must exceed from. |

**cURL**

```bash
curl -i -G "$BASE_URL/api/v1/dashboard/analytics" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  --data-urlencode "routeId=$ROUTE_ID"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/dashboard/analytics`, { token, query: {
  "routeId": routeId
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/dashboard/analytics`, { token, query: {
  "routeId": routeId
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `routeId` | ObjectId string or null | Route registry ID. |
| `from` | UTC timestamp string | See the example and schema. |
| `to` | UTC timestamp string | See the example and schema. |
| `fleet` | object | See the example and schema. |
| `incidents` | array of object | Items: `type` string required; `count` integer (min 0) required |
| `departures` | array of object | Items: `status` string required; `isSimulation` boolean (True for simulator-generated evidence.) required; `isExample` boolean (True for example registry or timetable data.) required; `count` integer (min 0) required |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "routeId": "6b15d441c5d9884257678556",
    "from": "2026-11-05T21:31:47.421Z",
    "to": "2026-12-06T21:31:47.421Z",
    "fleet": {
      "delayed": 1
    },
    "incidents": [
      {
        "type": "breakdown",
        "count": 2
      },
      {
        "type": "delay",
        "count": 1
      },
      {
        "type": "last_bus_risk",
        "count": 2
      }
    ],
    "departures": [
      {
        "status": "scheduled",
        "isSimulation": false,
        "isExample": true,
        "count": 3
      }
    ]
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Invalid ID"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

**404 Not Found** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Route not found"
  }
}
```

<a id="dashboard-delays"></a>

### `GET /api/v1/dashboard/delays`

**URL** · `http://localhost:5000/api/v1/dashboard/delays`

Returns individual paginated current and historical delay views. History includes only verified non-example, non-simulated late departures.

**Access** · Authority or admin. **Rate limit** · No endpoint-specific bucket.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Authority or admin. |
| `page` | Query | No | integer | `1` | min 1 · max 10000 |
| `limit` | Query | No | integer | `20` | min 1 · max 100 |
| `routeId` | Query | No | ObjectId string | — | — |
| `from` | Query | No | UTC timestamp string | — | Default: to minus the maximum window. |
| `to` | Query | No | UTC timestamp string | — | Default: current UTC time. Must exceed from. |

**cURL**

```bash
curl -i -G "$BASE_URL/api/v1/dashboard/delays" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  --data-urlencode "routeId=$ROUTE_ID"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/dashboard/delays`, { token, query: {
  "routeId": routeId
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/dashboard/delays`, { token, query: {
  "routeId": routeId
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `current` | object | `items` array of object (Items: `_id` ObjectId string (MongoDB record identifier used in path parameters.) required; `busNumber` string or null required; `isExample` boolean (True for example registry or timetable data.) required; `currentStatus` string (`active`, `delayed`, `stopped`, `breakdown`, `offline`, `short_turned`) required; `isSimulation` boolean (True for simulator-generated evidence.) required; `routeId` ObjectId string or null (Route registry ID.) required) required; `page` integer (One-based page index. · min 0) required; `limit` integer (Maximum items requested for one page. · min 0) required; `hasMore` boolean (Whether another page exists.) required |
| `history` | object | `items` array of DelayedTrip required; `page` integer (One-based page index. · min 0) required; `limit` integer (Maximum items requested for one page. · min 0) required; `hasMore` boolean (Whether another page exists.) required |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "current": {
      "items": [
        {
          "_id": "6b15d441c5d9884257678557",
          "busNumber": "DEMO-138",
          "isExample": true,
          "currentStatus": "delayed",
          "isSimulation": false,
          "routeId": "6b15d441c5d9884257678556"
        }
      ],
      "page": 1,
      "limit": 20,
      "hasMore": false
    },
    "history": {
      "items": [],
      "page": 1,
      "limit": 20,
      "hasMore": false
    }
  }
}
```

**200 empty** · Illustrative

```json
{
  "success": true,
  "data": {
    "current": {
      "items": [],
      "page": 1,
      "limit": 20,
      "hasMore": false
    },
    "history": {
      "items": [],
      "page": 1,
      "limit": 20,
      "hasMore": false
    }
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Invalid page"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

**404 Not Found** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Route not found"
  }
}
```

<a id="dashboard-route-performance"></a>

### `GET /api/v1/dashboard/route-performance`

**URL** · `http://localhost:5000/api/v1/dashboard/route-performance`

Lists routes with counts and average delay from verified non-example, non-simulated departures. No qualifying departures yields zero counts and averageDelayMinutes=null. Early trips contribute zero to the average. A valid nonexistent routeId yields an empty page.

**Access** · Authority or admin. **Rate limit** · No endpoint-specific bucket.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Authority or admin. |
| `page` | Query | No | integer | `1` | min 1 · max 10000 |
| `limit` | Query | No | integer | `20` | min 1 · max 100 |
| `routeId` | Query | No | ObjectId string | — | — |
| `from` | Query | No | UTC timestamp string | — | Default: to minus the maximum window. |
| `to` | Query | No | UTC timestamp string | — | Default: current UTC time. Must exceed from. |

**cURL**

```bash
curl -i -G "$BASE_URL/api/v1/dashboard/route-performance" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  --data-urlencode "routeId=$ROUTE_ID"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/dashboard/route-performance`, { token, query: {
  "routeId": routeId
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/dashboard/route-performance`, { token, query: {
  "routeId": routeId
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `items` | array of object | Items: `_id` ObjectId string (MongoDB record identifier used in path parameters.) required; `isExample` boolean (True for example registry or timetable data.) required; `routeNumber` string required; `name` string required; `verifiedDepartures` integer (min 0) required; `delayedDepartures` integer (min 0) required; `averageDelayMinutes` number or null (Mean nonnegative delay among qualifying verified departures, or null. · min 0) required |
| `page` | integer | One-based page index. |
| `limit` | integer | Maximum items requested for one page. |
| `hasMore` | boolean | Whether another page exists. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "items": [
      {
        "_id": "6b15d441c5d9884257678556",
        "isExample": true,
        "routeNumber": "138",
        "name": "Pettah to Maharagama",
        "verifiedDepartures": 0,
        "delayedDepartures": 0,
        "averageDelayMinutes": null
      }
    ],
    "page": 1,
    "limit": 20,
    "hasMore": false
  }
}
```

**200 empty** · Illustrative

```json
{
  "success": true,
  "data": {
    "items": [],
    "page": 1,
    "limit": 20,
    "hasMore": false
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Invalid page"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

## Administration

<a id="create-bus"></a>

### `POST /api/v1/admin/buses`

**URL** · `http://localhost:5000/api/v1/admin/buses`

Creates the Bus registry record and returns the stored document. Bus and registration numbers are uppercased and unique. Route and optional staff references must be active. GPS sharing requires an assigned conductor. Moving a bus with an active schedule returns 409; a successful reassignment clears its GPS snapshot.

**Access** · Admin. **Rate limit** · 60 per minute shared by registry writes, user updates, and hazard/feedback review.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Admin. |
| Content-Type | Header | Yes | `application/json` | — | — |
| `busNumber` | Body | Yes | string | — | min chars 1 · max chars 160 |
| `registrationNumber` | Body | Yes | string | — | min chars 1 · max chars 160 |
| `operator` | Body | Yes | string | — | min chars 1 · max chars 160 |
| `routeId` | Body | Yes | ObjectId string | — | — |
| `driverId` | Body | No | ObjectId string or null | — | — |
| `conductorId` | Body | No | ObjectId string or null | — | — |
| `conductorGpsEnabled` | Body | No | boolean | `false` | — |
| `capacity` | Body | Yes | integer | — | min 1 · max 500 |
| `isExample` | Body | No | boolean | `false` | — |

**cURL**

```bash
curl -i -X POST "$BASE_URL/api/v1/admin/buses" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  --data "$(jq -nc --arg conductorId "$CONDUCTOR_ID" --arg driverId "$DRIVER_ID" --arg routeId "$ROUTE_ID" '{"busNumber":"HANDOFF-138","registrationNumber":"WP-TEST-138","operator":"BusMind Example","routeId":$routeId,"driverId":$driverId,"conductorId":$conductorId,"conductorGpsEnabled":true,"capacity":40,"isExample":true}')"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/admin/buses`, { method: "POST", token, body: {
  "busNumber": "HANDOFF-138",
  "registrationNumber": "WP-TEST-138",
  "operator": "BusMind Example",
  "routeId": routeId,
  "driverId": driverId,
  "conductorId": conductorId,
  "conductorGpsEnabled": true,
  "capacity": 40,
  "isExample": true
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/admin/buses`, { method: "POST", token, body: {
  "busNumber": "HANDOFF-138",
  "registrationNumber": "WP-TEST-138",
  "operator": "BusMind Example",
  "routeId": routeId,
  "driverId": driverId,
  "conductorId": conductorId,
  "conductorGpsEnabled": true,
  "capacity": 40,
  "isExample": true
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `busNumber` | string or null | See the example and schema. |
| `registrationNumber` | string | See the example and schema. |
| `operator` | string | See the example and schema. |
| `routeId` | ObjectId string or null | Route registry ID. |
| `driverId` | ObjectId string | Included when available. |
| `conductorId` | ObjectId string | Included when available. |
| `conductorGpsEnabled` | boolean | See the example and schema. |
| `capacity` | integer | min 0 |
| `currentStatus` | string | `active`, `delayed`, `stopped`, `breakdown`, `offline`, `short_turned` |
| `crowdLevel` | string | `low`, `moderate`, `crowded`, `unknown` |
| `isSimulation` | boolean | True for simulator-generated evidence. |
| `isExample` | boolean | True for example registry or timetable data. |
| `_id` | ObjectId string | MongoDB record identifier used in path parameters. |
| `createdAt` | UTC timestamp string | UTC time when the record was created. |
| `updatedAt` | UTC timestamp string | UTC time when it was updated. |


**201 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "busNumber": "HANDOFF-138",
    "registrationNumber": "WP-TEST-138",
    "operator": "BusMind Example",
    "routeId": "6b15d441c5d9884257678556",
    "driverId": "6b15d441c5d988425767854d",
    "conductorId": "6b15d441c5d988425767854e",
    "conductorGpsEnabled": true,
    "capacity": 40,
    "currentStatus": "offline",
    "crowdLevel": "unknown",
    "isSimulation": false,
    "isExample": true,
    "_id": "6b15d4432e3fc62a1e4933e3",
    "createdAt": "2026-12-06T21:31:47.589Z",
    "updatedAt": "2026-12-06T21:31:47.589Z"
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Missing or unsupported fields"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

**404 Not Found** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Resource not found"
  }
}
```

**409 Conflict** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "CONFLICT",
    "message": "A record already exists with those values"
  }
}
```

**429 Too Many Requests** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many requests"
  }
}
```

<a id="update-bus"></a>

### `PATCH /api/v1/admin/buses/{id}`

**URL** · `http://localhost:5000/api/v1/admin/buses/{id}`

Updates supplied fields on the Bus record and returns the stored document. Bus and registration numbers are uppercased and unique. Route and optional staff references must be active. GPS sharing requires an assigned conductor. Moving a bus with an active schedule returns 409; a successful reassignment clears its GPS snapshot.

**Access** · Admin. **Rate limit** · 60 per minute shared by registry writes, user updates, and hazard/feedback review.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Admin. |
| Content-Type | Header | Yes | `application/json` | — | — |
| `id` | Path | Yes | ObjectId string | — | — |
| `busNumber` | Body | No | string | — | min chars 1 · max chars 160 |
| `registrationNumber` | Body | No | string | — | min chars 1 · max chars 160 |
| `operator` | Body | No | string | — | min chars 1 · max chars 160 |
| `routeId` | Body | No | ObjectId string | — | — |
| `driverId` | Body | No | ObjectId string or null | — | — |
| `conductorId` | Body | No | ObjectId string or null | — | — |
| `conductorGpsEnabled` | Body | No | boolean | `false` | — |
| `capacity` | Body | No | integer | — | min 1 · max 500 |
| `isExample` | Body | No | boolean | `false` | — |

**cURL**

```bash
curl -i -X PATCH "$BASE_URL/api/v1/admin/buses/${ADMIN_BUS_ID}" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  --data '{"capacity":44}'
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/admin/buses/${adminBusId}`, { method: "PATCH", token, body: {
  "capacity": 44
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/admin/buses/${adminBusId}`, { method: "PATCH", token, body: {
  "capacity": 44
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `busNumber` | string or null | See the example and schema. |
| `registrationNumber` | string | See the example and schema. |
| `operator` | string | See the example and schema. |
| `routeId` | ObjectId string or null | Route registry ID. |
| `driverId` | ObjectId string | Included when available. |
| `conductorId` | ObjectId string | Included when available. |
| `conductorGpsEnabled` | boolean | See the example and schema. |
| `capacity` | integer | min 0 |
| `currentStatus` | string | `active`, `delayed`, `stopped`, `breakdown`, `offline`, `short_turned` |
| `crowdLevel` | string | `low`, `moderate`, `crowded`, `unknown` |
| `isSimulation` | boolean | True for simulator-generated evidence. |
| `isExample` | boolean | True for example registry or timetable data. |
| `_id` | ObjectId string | MongoDB record identifier used in path parameters. |
| `createdAt` | UTC timestamp string | UTC time when the record was created. |
| `updatedAt` | UTC timestamp string | UTC time when it was updated. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "busNumber": "HANDOFF-138",
    "registrationNumber": "WP-TEST-138",
    "operator": "BusMind Example",
    "routeId": "6b15d441c5d9884257678556",
    "driverId": "6b15d441c5d988425767854d",
    "conductorId": "6b15d441c5d988425767854e",
    "conductorGpsEnabled": true,
    "capacity": 44,
    "currentStatus": "offline",
    "crowdLevel": "unknown",
    "isSimulation": false,
    "isExample": true,
    "_id": "6b15d4432e3fc62a1e4933e3",
    "createdAt": "2026-12-06T21:31:47.589Z",
    "updatedAt": "2026-12-06T21:31:47.601Z"
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Missing or unsupported fields"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

**404 Not Found** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Bus not found"
  }
}
```

**409 Conflict** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "CONFLICT",
    "message": "A record already exists with those values"
  }
}
```

**429 Too Many Requests** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many requests"
  }
}
```

<a id="create-route"></a>

### `POST /api/v1/admin/routes`

**URL** · `http://localhost:5000/api/v1/admin/routes`

Creates the Route registry record and returns the stored document. Stops must be distinct active records with strictly increasing sequence and nondecreasing distance and fare stages.

**Access** · Admin. **Rate limit** · 60 per minute shared by registry writes, user updates, and hazard/feedback review.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Admin. |
| Content-Type | Header | Yes | `application/json` | — | — |
| `routeNumber` | Body | Yes | string | — | min chars 1 · max chars 160 |
| `name` | Body | Yes | string | — | min chars 1 · max chars 160 |
| `operator` | Body | Yes | string | — | min chars 1 · max chars 160 |
| `province` | Body | Yes | string | — | min chars 1 · max chars 160 |
| `district` | Body | Yes | string | — | min chars 1 · max chars 160 |
| `serviceType` | Body | Yes | string | — | `sltb`, `private`, `semi_luxury`, `luxury`, `expressway`, `other` |
| `stops` | Body | Yes | array of object | — | min items 2 · max items 300 · Items: `stopId` ObjectId string required; `sequence` integer (min 0 · max 10000) required; `distanceFromStartKm` number (min 0 · max 10000) required; `fareStageFromStart` integer (min 0 · max 10000) required |
| `polyline` | Body | No | array of coordinate tuple | — | Empty or at least two points. · max items 10000 · Items: [longitude, latitude] · min items 2 · max items 2 · Each pair uses longitude −180…180, latitude −90…90. |
| `estimatedDurationMinutes` | Body | Yes | integer | — | min 1 · max 1440 |
| `isActive` | Body | No | boolean | `true` | — |
| `isExample` | Body | No | boolean | `false` | — |

**cURL**

```bash
curl -i -X POST "$BASE_URL/api/v1/admin/routes" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  --data "$(jq -nc --arg destinationStopId "$DESTINATION_STOP_ID" --arg originStopId "$ORIGIN_STOP_ID" '{"routeNumber":"138X","name":"Pettah to Maharagama demo","operator":"BusMind Example","province":"Western","district":"Colombo","serviceType":"private","stops":[{"stopId":$originStopId,"sequence":0,"distanceFromStartKm":0,"fareStageFromStart":0},{"stopId":$destinationStopId,"sequence":1,"distanceFromStartKm":14,"fareStageFromStart":6}],"polyline":[[79.8557,6.9374],[79.926,6.8489]],"estimatedDurationMinutes":45,"isExample":true}')"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/admin/routes`, { method: "POST", token, body: {
  "routeNumber": "138X",
  "name": "Pettah to Maharagama demo",
  "operator": "BusMind Example",
  "province": "Western",
  "district": "Colombo",
  "serviceType": "private",
  "stops": [
    {
      "stopId": originStopId,
      "sequence": 0,
      "distanceFromStartKm": 0,
      "fareStageFromStart": 0
    },
    {
      "stopId": destinationStopId,
      "sequence": 1,
      "distanceFromStartKm": 14,
      "fareStageFromStart": 6
    }
  ],
  "polyline": [
    [
      79.8557,
      6.9374
    ],
    [
      79.926,
      6.8489
    ]
  ],
  "estimatedDurationMinutes": 45,
  "isExample": true
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/admin/routes`, { method: "POST", token, body: {
  "routeNumber": "138X",
  "name": "Pettah to Maharagama demo",
  "operator": "BusMind Example",
  "province": "Western",
  "district": "Colombo",
  "serviceType": "private",
  "stops": [
    {
      "stopId": originStopId,
      "sequence": 0,
      "distanceFromStartKm": 0,
      "fareStageFromStart": 0
    },
    {
      "stopId": destinationStopId,
      "sequence": 1,
      "distanceFromStartKm": 14,
      "fareStageFromStart": 6
    }
  ],
  "polyline": [
    [
      79.8557,
      6.9374
    ],
    [
      79.926,
      6.8489
    ]
  ],
  "estimatedDurationMinutes": 45,
  "isExample": true
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `routeNumber` | string | See the example and schema. |
| `name` | string | See the example and schema. |
| `operator` | string | See the example and schema. |
| `province` | string | See the example and schema. |
| `district` | string | See the example and schema. |
| `serviceType` | string | `sltb`, `private`, `semi_luxury`, `luxury`, `expressway`, `other` |
| `isActive` | boolean | Whether the record is eligible for active service or sign-in. |
| `isExample` | boolean | True for example registry or timetable data. |
| `stops` | array of object | Items: `stopId` ObjectId string (Halt registry ID.) required; `sequence` integer (min 0) required; `distanceFromStartKm` number (min 0) required; `fareStageFromStart` integer (min 0) required |
| `polyline` | array of coordinate tuple | Items: [longitude, latitude] · min items 2 · max items 2 · Each pair uses longitude −180…180, latitude −90…90. |
| `estimatedDurationMinutes` | integer | See the example and schema. |
| `_id` | ObjectId string | MongoDB record identifier used in path parameters. |
| `createdAt` | UTC timestamp string | UTC time when the record was created. |
| `updatedAt` | UTC timestamp string | UTC time when it was updated. |


**201 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "routeNumber": "138X",
    "name": "Pettah to Maharagama demo",
    "operator": "BusMind Example",
    "province": "Western",
    "district": "Colombo",
    "serviceType": "private",
    "isActive": true,
    "isExample": true,
    "stops": [
      {
        "stopId": "6b15d441c5d9884257678551",
        "sequence": 0,
        "distanceFromStartKm": 0,
        "fareStageFromStart": 0
      },
      {
        "stopId": "6b15d441c5d9884257678554",
        "sequence": 1,
        "distanceFromStartKm": 14,
        "fareStageFromStart": 6
      }
    ],
    "polyline": [
      [
        79.8557,
        6.9374
      ],
      [
        79.926,
        6.8489
      ]
    ],
    "estimatedDurationMinutes": 45,
    "_id": "6b15d4432e3fc62a1e4933d5",
    "createdAt": "2026-12-06T21:31:47.560Z",
    "updatedAt": "2026-12-06T21:31:47.560Z"
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Missing or unsupported fields"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

**404 Not Found** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Resource not found"
  }
}
```

**429 Too Many Requests** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many requests"
  }
}
```

<a id="update-route"></a>

### `PATCH /api/v1/admin/routes/{id}`

**URL** · `http://localhost:5000/api/v1/admin/routes/{id}`

Updates supplied fields on the Route record and returns the stored document. Stops must be distinct active records with strictly increasing sequence and nondecreasing distance and fare stages.

**Access** · Admin. **Rate limit** · 60 per minute shared by registry writes, user updates, and hazard/feedback review.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Admin. |
| Content-Type | Header | Yes | `application/json` | — | — |
| `id` | Path | Yes | ObjectId string | — | — |
| `routeNumber` | Body | No | string | — | min chars 1 · max chars 160 |
| `name` | Body | No | string | — | min chars 1 · max chars 160 |
| `operator` | Body | No | string | — | min chars 1 · max chars 160 |
| `province` | Body | No | string | — | min chars 1 · max chars 160 |
| `district` | Body | No | string | — | min chars 1 · max chars 160 |
| `serviceType` | Body | No | string | — | `sltb`, `private`, `semi_luxury`, `luxury`, `expressway`, `other` |
| `stops` | Body | No | array of object | — | min items 2 · max items 300 · Items: `stopId` ObjectId string required; `sequence` integer (min 0 · max 10000) required; `distanceFromStartKm` number (min 0 · max 10000) required; `fareStageFromStart` integer (min 0 · max 10000) required |
| `polyline` | Body | No | array of coordinate tuple | — | Empty or at least two points. · max items 10000 · Items: [longitude, latitude] · min items 2 · max items 2 · Each pair uses longitude −180…180, latitude −90…90. |
| `estimatedDurationMinutes` | Body | No | integer | — | min 1 · max 1440 |
| `isActive` | Body | No | boolean | `true` | — |
| `isExample` | Body | No | boolean | `false` | — |

**cURL**

```bash
curl -i -X PATCH "$BASE_URL/api/v1/admin/routes/${ADMIN_ROUTE_ID}" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  --data '{"estimatedDurationMinutes":48}'
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/admin/routes/${adminRouteId}`, { method: "PATCH", token, body: {
  "estimatedDurationMinutes": 48
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/admin/routes/${adminRouteId}`, { method: "PATCH", token, body: {
  "estimatedDurationMinutes": 48
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `routeNumber` | string | See the example and schema. |
| `name` | string | See the example and schema. |
| `operator` | string | See the example and schema. |
| `province` | string | See the example and schema. |
| `district` | string | See the example and schema. |
| `serviceType` | string | `sltb`, `private`, `semi_luxury`, `luxury`, `expressway`, `other` |
| `isActive` | boolean | Whether the record is eligible for active service or sign-in. |
| `isExample` | boolean | True for example registry or timetable data. |
| `stops` | array of object | Items: `stopId` ObjectId string (Halt registry ID.) required; `sequence` integer (min 0) required; `distanceFromStartKm` number (min 0) required; `fareStageFromStart` integer (min 0) required |
| `polyline` | array of coordinate tuple | Items: [longitude, latitude] · min items 2 · max items 2 · Each pair uses longitude −180…180, latitude −90…90. |
| `estimatedDurationMinutes` | integer | See the example and schema. |
| `_id` | ObjectId string | MongoDB record identifier used in path parameters. |
| `createdAt` | UTC timestamp string | UTC time when the record was created. |
| `updatedAt` | UTC timestamp string | UTC time when it was updated. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "routeNumber": "138X",
    "name": "Pettah to Maharagama demo",
    "operator": "BusMind Example",
    "province": "Western",
    "district": "Colombo",
    "serviceType": "private",
    "isActive": true,
    "isExample": true,
    "stops": [
      {
        "stopId": "6b15d441c5d9884257678551",
        "sequence": 0,
        "distanceFromStartKm": 0,
        "fareStageFromStart": 0
      },
      {
        "stopId": "6b15d441c5d9884257678554",
        "sequence": 1,
        "distanceFromStartKm": 14,
        "fareStageFromStart": 6
      }
    ],
    "polyline": [
      [
        79.8557,
        6.9374
      ],
      [
        79.926,
        6.8489
      ]
    ],
    "estimatedDurationMinutes": 48,
    "_id": "6b15d4432e3fc62a1e4933d5",
    "createdAt": "2026-12-06T21:31:47.560Z",
    "updatedAt": "2026-12-06T21:31:47.575Z"
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Missing or unsupported fields"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

**404 Not Found** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Route not found"
  }
}
```

**429 Too Many Requests** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many requests"
  }
}
```

<a id="create-stop"></a>

### `POST /api/v1/admin/stops`

**URL** · `http://localhost:5000/api/v1/admin/stops`

Creates the Stop registry record and returns the stored document. All three localized names are required whenever name is supplied.

**Access** · Admin. **Rate limit** · 60 per minute shared by registry writes, user updates, and hazard/feedback review.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Admin. |
| Content-Type | Header | Yes | `application/json` | — | — |
| `name` | Body | Yes | object | — | `en` string (min chars 1 · max chars 160) required; `si` string (min chars 1 · max chars 160) required; `ta` string (min chars 1 · max chars 160) required |
| `location` | Body | Yes | GeoJSON Point object | — | — |
| `province` | Body | Yes | string | — | min chars 1 · max chars 160 |
| `district` | Body | Yes | string | — | min chars 1 · max chars 160 |
| `aliases` | Body | No | array of string | — | max items 50 · Items: min chars 1 · max chars 160 |
| `isActive` | Body | No | boolean | `true` | — |
| `isExample` | Body | No | boolean | `false` | — |

**cURL**

```bash
curl -i -X POST "$BASE_URL/api/v1/admin/stops" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  --data '{"name":{"en":"Pettah Market Demo","si":"පිටකොටුව වෙළඳපොළ","ta":"புறக்கோட்டை சந்தை"},"location":{"type":"Point","coordinates":[79.8557,6.9374]},"province":"Western","district":"Colombo","aliases":["Pettah Market"],"isExample":true}'
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/admin/stops`, { method: "POST", token, body: {
  "name": {
    "en": "Pettah Market Demo",
    "si": "පිටකොටුව වෙළඳපොළ",
    "ta": "புறக்கோட்டை சந்தை"
  },
  "location": {
    "type": "Point",
    "coordinates": [
      79.8557,
      6.9374
    ]
  },
  "province": "Western",
  "district": "Colombo",
  "aliases": [
    "Pettah Market"
  ],
  "isExample": true
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/admin/stops`, { method: "POST", token, body: {
  "name": {
    "en": "Pettah Market Demo",
    "si": "පිටකොටුව වෙළඳපොළ",
    "ta": "புறக்கோட்டை சந்தை"
  },
  "location": {
    "type": "Point",
    "coordinates": [
      79.8557,
      6.9374
    ]
  },
  "province": "Western",
  "district": "Colombo",
  "aliases": [
    "Pettah Market"
  ],
  "isExample": true
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `name` | object | `en` string required; `si` string required; `ta` string required |
| `location` | GeoJSON Point object or null | See the example and schema. |
| `aliases` | array of string | See the example and schema. |
| `district` | string | See the example and schema. |
| `province` | string | See the example and schema. |
| `isActive` | boolean | Whether the record is eligible for active service or sign-in. |
| `isExample` | boolean | True for example registry or timetable data. |
| `_id` | ObjectId string | MongoDB record identifier used in path parameters. |
| `createdAt` | UTC timestamp string | UTC time when the record was created. |
| `updatedAt` | UTC timestamp string | UTC time when it was updated. |


**201 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "name": {
      "en": "Pettah Market Demo",
      "si": "පිටකොටුව වෙළඳපොළ",
      "ta": "புறக்கோட்டை சந்தை"
    },
    "location": {
      "type": "Point",
      "coordinates": [
        79.8557,
        6.9374
      ]
    },
    "aliases": [
      "Pettah Market"
    ],
    "district": "Colombo",
    "province": "Western",
    "isActive": true,
    "isExample": true,
    "_id": "6b15d4432e3fc62a1e4933c9",
    "createdAt": "2026-12-06T21:31:47.533Z",
    "updatedAt": "2026-12-06T21:31:47.533Z"
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Missing or unsupported fields"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

**429 Too Many Requests** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many requests"
  }
}
```

<a id="update-stop"></a>

### `PATCH /api/v1/admin/stops/{id}`

**URL** · `http://localhost:5000/api/v1/admin/stops/{id}`

Updates supplied fields on the Stop record and returns the stored document. All three localized names are required whenever name is supplied.

**Access** · Admin. **Rate limit** · 60 per minute shared by registry writes, user updates, and hazard/feedback review.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Admin. |
| Content-Type | Header | Yes | `application/json` | — | — |
| `id` | Path | Yes | ObjectId string | — | — |
| `name` | Body | No | object | — | `en` string (min chars 1 · max chars 160) required; `si` string (min chars 1 · max chars 160) required; `ta` string (min chars 1 · max chars 160) required |
| `location` | Body | No | GeoJSON Point object | — | — |
| `province` | Body | No | string | — | min chars 1 · max chars 160 |
| `district` | Body | No | string | — | min chars 1 · max chars 160 |
| `aliases` | Body | No | array of string | — | max items 50 · Items: min chars 1 · max chars 160 |
| `isActive` | Body | No | boolean | `true` | — |
| `isExample` | Body | No | boolean | `false` | — |

**cURL**

```bash
curl -i -X PATCH "$BASE_URL/api/v1/admin/stops/${ADMIN_STOP_ID}" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  --data '{"aliases":["Pettah Market","Pitakotuwa Market"]}'
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/admin/stops/${adminStopId}`, { method: "PATCH", token, body: {
  "aliases": [
    "Pettah Market",
    "Pitakotuwa Market"
  ]
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/admin/stops/${adminStopId}`, { method: "PATCH", token, body: {
  "aliases": [
    "Pettah Market",
    "Pitakotuwa Market"
  ]
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `name` | object | `en` string required; `si` string required; `ta` string required |
| `location` | GeoJSON Point object or null | See the example and schema. |
| `aliases` | array of string | See the example and schema. |
| `district` | string | See the example and schema. |
| `province` | string | See the example and schema. |
| `isActive` | boolean | Whether the record is eligible for active service or sign-in. |
| `isExample` | boolean | True for example registry or timetable data. |
| `_id` | ObjectId string | MongoDB record identifier used in path parameters. |
| `createdAt` | UTC timestamp string | UTC time when the record was created. |
| `updatedAt` | UTC timestamp string | UTC time when it was updated. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "name": {
      "en": "Pettah Market Demo",
      "si": "පිටකොටුව වෙළඳපොළ",
      "ta": "புறக்கோட்டை சந்தை"
    },
    "location": {
      "type": "Point",
      "coordinates": [
        79.8557,
        6.9374
      ]
    },
    "aliases": [
      "Pettah Market",
      "Pitakotuwa Market"
    ],
    "district": "Colombo",
    "province": "Western",
    "isActive": true,
    "isExample": true,
    "_id": "6b15d4432e3fc62a1e4933c9",
    "createdAt": "2026-12-06T21:31:47.533Z",
    "updatedAt": "2026-12-06T21:31:47.543Z"
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Missing or unsupported fields"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

**404 Not Found** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Stop not found"
  }
}
```

**429 Too Many Requests** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many requests"
  }
}
```

<a id="create-schedule"></a>

### `POST /api/v1/admin/schedules`

**URL** · `http://localhost:5000/api/v1/admin/schedules`

Creates the Schedule registry record and returns the stored document. A supplied bus must already belong to the route. Schedule changes refresh future unconfirmed dated trips.

**Access** · Admin. **Rate limit** · 60 per minute shared by registry writes, user updates, and hazard/feedback review.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Admin. |
| Content-Type | Header | Yes | `application/json` | — | — |
| `routeId` | Body | Yes | ObjectId string | — | — |
| `busId` | Body | No | ObjectId string or null | — | — |
| `departureTime` | Body | Yes | string | — | 24-hour Asia/Colombo local time. |
| `operatingDays` | Body | Yes | array of string | — | min items 1 · max items 7 · Unique values. · Items: `mon`, `tue`, `wed`, `thu`, `fri`, `sat`, `sun` |
| `tripOrder` | Body | Yes | integer | — | min 0 · max 10000 |
| `estimatedDurationMinutes` | Body | Yes | integer | — | min 1 · max 1440 |
| `isActive` | Body | No | boolean | `true` | — |
| `isExample` | Body | No | boolean | `false` | — |

**cURL**

```bash
curl -i -X POST "$BASE_URL/api/v1/admin/schedules" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  --data "$(jq -nc --arg busId "$BUS_ID" --arg routeId "$ROUTE_ID" '{"routeId":$routeId,"busId":$busId,"departureTime":"19:10","operatingDays":["mon","tue","wed","thu","fri","sat","sun"],"tripOrder":9,"estimatedDurationMinutes":45,"isExample":true}')"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/admin/schedules`, { method: "POST", token, body: {
  "routeId": routeId,
  "busId": busId,
  "departureTime": "19:10",
  "operatingDays": [
    "mon",
    "tue",
    "wed",
    "thu",
    "fri",
    "sat",
    "sun"
  ],
  "tripOrder": 9,
  "estimatedDurationMinutes": 45,
  "isExample": true
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/admin/schedules`, { method: "POST", token, body: {
  "routeId": routeId,
  "busId": busId,
  "departureTime": "19:10",
  "operatingDays": [
    "mon",
    "tue",
    "wed",
    "thu",
    "fri",
    "sat",
    "sun"
  ],
  "tripOrder": 9,
  "estimatedDurationMinutes": 45,
  "isExample": true
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `routeId` | ObjectId string or null | Route registry ID. |
| `busId` | ObjectId string or null | Bus registry ID. |
| `departureTime` | string | Recurring local Asia/Colombo departure time. |
| `operatingDays` | array of string | Items: `mon`, `tue`, `wed`, `thu`, `fri`, `sat`, `sun` |
| `tripOrder` | integer | Template order within the service. |
| `estimatedDurationMinutes` | integer | See the example and schema. |
| `isActive` | boolean | Whether the record is eligible for active service or sign-in. |
| `isExample` | boolean | True for example registry or timetable data. |
| `_id` | ObjectId string | MongoDB record identifier used in path parameters. |
| `createdAt` | UTC timestamp string | UTC time when the record was created. |
| `updatedAt` | UTC timestamp string | UTC time when it was updated. |


**201 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "routeId": "6b15d441c5d9884257678556",
    "busId": "6b15d441c5d9884257678557",
    "departureTime": "19:10",
    "operatingDays": [
      "mon",
      "tue",
      "wed",
      "thu",
      "fri",
      "sat",
      "sun"
    ],
    "tripOrder": 9,
    "estimatedDurationMinutes": 45,
    "isActive": true,
    "isExample": true,
    "_id": "6b15d4432e3fc62a1e4933f5",
    "createdAt": "2026-12-06T21:31:47.615Z",
    "updatedAt": "2026-12-06T21:31:47.615Z"
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Missing or unsupported fields"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

**404 Not Found** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Resource not found"
  }
}
```

**429 Too Many Requests** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many requests"
  }
}
```

<a id="update-schedule"></a>

### `PATCH /api/v1/admin/schedules/{id}`

**URL** · `http://localhost:5000/api/v1/admin/schedules/{id}`

Updates supplied fields on the Schedule record and returns the stored document. A supplied bus must already belong to the route. Schedule changes refresh future unconfirmed dated trips.

**Access** · Admin. **Rate limit** · 60 per minute shared by registry writes, user updates, and hazard/feedback review.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Admin. |
| Content-Type | Header | Yes | `application/json` | — | — |
| `id` | Path | Yes | ObjectId string | — | — |
| `routeId` | Body | No | ObjectId string | — | — |
| `busId` | Body | No | ObjectId string or null | — | — |
| `departureTime` | Body | No | string | — | 24-hour Asia/Colombo local time. |
| `operatingDays` | Body | No | array of string | — | min items 1 · max items 7 · Unique values. · Items: `mon`, `tue`, `wed`, `thu`, `fri`, `sat`, `sun` |
| `tripOrder` | Body | No | integer | — | min 0 · max 10000 |
| `estimatedDurationMinutes` | Body | No | integer | — | min 1 · max 1440 |
| `isActive` | Body | No | boolean | `true` | — |
| `isExample` | Body | No | boolean | `false` | — |

**cURL**

```bash
curl -i -X PATCH "$BASE_URL/api/v1/admin/schedules/${SCHEDULE_ID}" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  --data '{"estimatedDurationMinutes":50}'
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/admin/schedules/${scheduleId}`, { method: "PATCH", token, body: {
  "estimatedDurationMinutes": 50
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/admin/schedules/${scheduleId}`, { method: "PATCH", token, body: {
  "estimatedDurationMinutes": 50
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `routeId` | ObjectId string or null | Route registry ID. |
| `busId` | ObjectId string or null | Bus registry ID. |
| `departureTime` | string | Recurring local Asia/Colombo departure time. |
| `operatingDays` | array of string | Items: `mon`, `tue`, `wed`, `thu`, `fri`, `sat`, `sun` |
| `tripOrder` | integer | Template order within the service. |
| `estimatedDurationMinutes` | integer | See the example and schema. |
| `isActive` | boolean | Whether the record is eligible for active service or sign-in. |
| `isExample` | boolean | True for example registry or timetable data. |
| `_id` | ObjectId string | MongoDB record identifier used in path parameters. |
| `createdAt` | UTC timestamp string | UTC time when the record was created. |
| `updatedAt` | UTC timestamp string | UTC time when it was updated. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "routeId": "6b15d441c5d9884257678556",
    "busId": "6b15d441c5d9884257678557",
    "departureTime": "19:10",
    "operatingDays": [
      "mon",
      "tue",
      "wed",
      "thu",
      "fri",
      "sat",
      "sun"
    ],
    "tripOrder": 9,
    "estimatedDurationMinutes": 50,
    "isActive": true,
    "isExample": true,
    "_id": "6b15d4432e3fc62a1e4933f5",
    "createdAt": "2026-12-06T21:31:47.615Z",
    "updatedAt": "2026-12-06T21:31:47.632Z"
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Missing or unsupported fields"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

**404 Not Found** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Schedule not found"
  }
}
```

**429 Too Many Requests** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many requests"
  }
}
```

<a id="create-fare-table"></a>

### `POST /api/v1/admin/fares`

**URL** · `http://localhost:5000/api/v1/admin/fares`

Creates the FareTable registry record and returns the stored document. Stages must be unique. End time must follow start. isExample and isOfficial cannot both be true.

**Access** · Admin. **Rate limit** · 60 per minute shared by registry writes, user updates, and hazard/feedback review.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Admin. |
| Content-Type | Header | Yes | `application/json` | — | — |
| `serviceType` | Body | Yes | string | — | `sltb`, `private`, `semi_luxury`, `luxury`, `expressway`, `other` |
| `operator` | Body | No | string or null | — | min chars 1 · max chars 160 |
| `currency` | Body | No | string | `"LKR"` | `LKR` |
| `stages` | Body | Yes | array of object | — | min items 1 · max items 300 · Items: `stage` integer (min 1 · max 10000) required; `fareLkr` number (min 0 · max 100000) required |
| `effectiveFrom` | Body | Yes | UTC timestamp string | — | — |
| `effectiveTo` | Body | No | UTC timestamp string or null | — | — |
| `sourceLabel` | Body | Yes | string | — | min chars 1 · max chars 160 |
| `isOfficial` | Body | No | boolean | `false` | — |
| `isExample` | Body | No | boolean | `false` | — |

**cURL**

```bash
curl -i -X POST "$BASE_URL/api/v1/admin/fares" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  --data '{"serviceType":"private","operator":"BusMind Example","stages":[{"stage":6,"fareLkr":110}],"effectiveFrom":"2026-01-01T00:00:00.000Z","sourceLabel":"Demo stage table","isOfficial":false,"isExample":true}'
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/admin/fares`, { method: "POST", token, body: {
  "serviceType": "private",
  "operator": "BusMind Example",
  "stages": [
    {
      "stage": 6,
      "fareLkr": 110
    }
  ],
  "effectiveFrom": "2026-01-01T00:00:00.000Z",
  "sourceLabel": "Demo stage table",
  "isOfficial": false,
  "isExample": true
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/admin/fares`, { method: "POST", token, body: {
  "serviceType": "private",
  "operator": "BusMind Example",
  "stages": [
    {
      "stage": 6,
      "fareLkr": 110
    }
  ],
  "effectiveFrom": "2026-01-01T00:00:00.000Z",
  "sourceLabel": "Demo stage table",
  "isOfficial": false,
  "isExample": true
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `serviceType` | string | `sltb`, `private`, `semi_luxury`, `luxury`, `expressway`, `other` |
| `operator` | string | Included when available. |
| `currency` | string | `LKR` |
| `stages` | array of object | Items: `stage` integer (min 0) required; `fareLkr` number or null (Fare amount in Sri Lankan rupees, when available. · min 0) required |
| `effectiveFrom` | UTC timestamp string | See the example and schema. |
| `sourceLabel` | string | Provenance label supplied by the fare-table operator. |
| `isOfficial` | boolean | True when the fare table is marked official. |
| `isExample` | boolean | True for example registry or timetable data. |
| `_id` | ObjectId string | MongoDB record identifier used in path parameters. |
| `createdAt` | UTC timestamp string | UTC time when the record was created. |
| `updatedAt` | UTC timestamp string | UTC time when it was updated. |


**201 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "serviceType": "private",
    "operator": "BusMind Example",
    "currency": "LKR",
    "stages": [
      {
        "stage": 6,
        "fareLkr": 110
      }
    ],
    "effectiveFrom": "2026-01-01T00:00:00.000Z",
    "sourceLabel": "Demo stage table",
    "isOfficial": false,
    "isExample": true,
    "_id": "6b15d4432e3fc62a1e493411",
    "createdAt": "2026-12-06T21:31:47.651Z",
    "updatedAt": "2026-12-06T21:31:47.651Z"
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Missing or unsupported fields"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

**429 Too Many Requests** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many requests"
  }
}
```

<a id="update-fare-table"></a>

### `PATCH /api/v1/admin/fares/{id}`

**URL** · `http://localhost:5000/api/v1/admin/fares/{id}`

Updates supplied fields on the FareTable record and returns the stored document. Stages must be unique. End time must follow start. isExample and isOfficial cannot both be true.

**Access** · Admin. **Rate limit** · 60 per minute shared by registry writes, user updates, and hazard/feedback review.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Admin. |
| Content-Type | Header | Yes | `application/json` | — | — |
| `id` | Path | Yes | ObjectId string | — | — |
| `serviceType` | Body | No | string | — | `sltb`, `private`, `semi_luxury`, `luxury`, `expressway`, `other` |
| `operator` | Body | No | string or null | — | min chars 1 · max chars 160 |
| `currency` | Body | No | string | `"LKR"` | `LKR` |
| `stages` | Body | No | array of object | — | min items 1 · max items 300 · Items: `stage` integer (min 1 · max 10000) required; `fareLkr` number (min 0 · max 100000) required |
| `effectiveFrom` | Body | No | UTC timestamp string | — | — |
| `effectiveTo` | Body | No | UTC timestamp string or null | — | — |
| `sourceLabel` | Body | No | string | — | min chars 1 · max chars 160 |
| `isOfficial` | Body | No | boolean | `false` | — |
| `isExample` | Body | No | boolean | `false` | — |

**cURL**

```bash
curl -i -X PATCH "$BASE_URL/api/v1/admin/fares/${FARE_ID}" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  --data '{"sourceLabel":"Updated demo stage reference"}'
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/admin/fares/${fareId}`, { method: "PATCH", token, body: {
  "sourceLabel": "Updated demo stage reference"
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/admin/fares/${fareId}`, { method: "PATCH", token, body: {
  "sourceLabel": "Updated demo stage reference"
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `serviceType` | string | `sltb`, `private`, `semi_luxury`, `luxury`, `expressway`, `other` |
| `operator` | string | Included when available. |
| `currency` | string | `LKR` |
| `stages` | array of object | Items: `stage` integer (min 0) required; `fareLkr` number or null (Fare amount in Sri Lankan rupees, when available. · min 0) required |
| `effectiveFrom` | UTC timestamp string | See the example and schema. |
| `sourceLabel` | string | Provenance label supplied by the fare-table operator. |
| `isOfficial` | boolean | True when the fare table is marked official. |
| `isExample` | boolean | True for example registry or timetable data. |
| `_id` | ObjectId string | MongoDB record identifier used in path parameters. |
| `createdAt` | UTC timestamp string | UTC time when the record was created. |
| `updatedAt` | UTC timestamp string | UTC time when it was updated. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "serviceType": "private",
    "operator": "BusMind Example",
    "currency": "LKR",
    "stages": [
      {
        "stage": 6,
        "fareLkr": 110
      }
    ],
    "effectiveFrom": "2026-01-01T00:00:00.000Z",
    "sourceLabel": "Updated demo stage reference",
    "isOfficial": false,
    "isExample": true,
    "_id": "6b15d4432e3fc62a1e493411",
    "createdAt": "2026-12-06T21:31:47.651Z",
    "updatedAt": "2026-12-06T21:31:47.661Z"
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Missing or unsupported fields"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

**404 Not Found** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "FareTable not found"
  }
}
```

**429 Too Many Requests** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many requests"
  }
}
```

<a id="admin-users"></a>

### `GET /api/v1/admin/users`

**URL** · `http://localhost:5000/api/v1/admin/users`

Lists sanitized users, optionally filtered by case-insensitive name/email, role, or active state. Sort is email, then id.

**Access** · Admin. **Rate limit** · No endpoint-specific bucket.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Admin. |
| `page` | Query | No | integer | `1` | min 1 · max 10000 |
| `limit` | Query | No | integer | `20` | min 1 · max 100 |
| `q` | Query | No | string | — | min chars 1 · max chars 80 |
| `role` | Query | No | string | — | `passenger`, `driver`, `conductor`, `authority`, `admin` |
| `isActive` | Query | No | string | — | `true`, `false` |

**cURL**

```bash
curl -i -G "$BASE_URL/api/v1/admin/users" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  --data-urlencode "role=driver"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/admin/users`, { token, query: {
  "role": "driver"
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/admin/users`, { token, query: {
  "role": "driver"
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `items` | array of object | Items: `id` ObjectId string (Public identifier used in follow-up calls.) required; `name` string required; `email` string required; `role` string (`passenger`, `driver`, `conductor`, `authority`, `admin`) required; `preferredLanguage` string (`en`, `si`, `ta`) required; `isActive` boolean (Whether the record is eligible for active service or sign-in.) required |
| `page` | integer | One-based page index. |
| `limit` | integer | Maximum items requested for one page. |
| `hasMore` | boolean | Whether another page exists. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "items": [
      {
        "id": "6b15d441c5d988425767854d",
        "name": "Demo driver",
        "email": "driver@busmind.test",
        "role": "driver",
        "preferredLanguage": "en",
        "isActive": true
      }
    ],
    "page": 1,
    "limit": 20,
    "hasMore": false
  }
}
```

**200 empty** · Isolated empty result with page number normalized

```json
{
  "success": true,
  "data": {
    "items": [],
    "page": 1,
    "limit": 20,
    "hasMore": false
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Invalid page"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

<a id="update-user"></a>

### `PATCH /api/v1/admin/users/{id}`

**URL** · `http://localhost:5000/api/v1/admin/users/{id}`

Changes a user role or active state. Self-deactivation and self-demotion are blocked.

**Access** · Admin. **Rate limit** · 60 per minute shared by registry writes, user updates, and hazard/feedback review.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Admin. |
| Content-Type | Header | Yes | `application/json` | — | — |
| `id` | Path | Yes | ObjectId string | — | — |
| `role` | Body | No | string | — | `passenger`, `driver`, `conductor`, `authority`, `admin` |
| `isActive` | Body | No | boolean | — | — |

**cURL**

```bash
curl -i -X PATCH "$BASE_URL/api/v1/admin/users/${USER_ID}" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  --data '{"isActive":true}'
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/admin/users/${userId}`, { method: "PATCH", token, body: {
  "isActive": true
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/admin/users/${userId}`, { method: "PATCH", token, body: {
  "isActive": true
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `id` | ObjectId string | Public identifier used in follow-up calls. |
| `name` | string | See the example and schema. |
| `email` | string | See the example and schema. |
| `role` | string | `passenger`, `driver`, `conductor`, `authority`, `admin` |
| `preferredLanguage` | string | `en`, `si`, `ta` |
| `isActive` | boolean | Whether the record is eligible for active service or sign-in. |
| `lastLoginAt` | UTC timestamp string | UTC time of last successful login, omitted before first login. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "id": "6b15d441c5d988425767854d",
    "name": "Demo driver",
    "email": "driver@busmind.test",
    "role": "driver",
    "preferredLanguage": "en",
    "isActive": true
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Missing or unsupported fields"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

**404 Not Found** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "User not found"
  }
}
```

**409 Conflict** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "CONFLICT",
    "message": "Use another administrator account to change your own permissions"
  }
}
```

**429 Too Many Requests** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many requests"
  }
}
```

## Simulator controls

<a id="sim-status"></a>

### `GET /api/v1/simulator/status`

**URL** · `http://localhost:5000/api/v1/simulator/status`

Shows whether the simulator is enabled, its in-memory state, interval, and selected buses.

**Access** · Authority or admin. **Rate limit** · No endpoint-specific bucket.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Authority or admin. |

**cURL**

```bash
curl -i "$BASE_URL/api/v1/simulator/status" \
  -H "Authorization: Bearer $ACCESS_TOKEN"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/simulator/status`, { token });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/simulator/status`, { token });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `enabled` | boolean | See the example and schema. |
| `state` | string | `idle`, `running`, `paused` |
| `intervalMs` | integer | min 1 |
| `vehicles` | array of SimulatorVehicle | See the example and schema. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "enabled": true,
    "state": "idle",
    "intervalMs": 4000,
    "vehicles": []
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

<a id="sim-start"></a>

### `POST /api/v1/simulator/start`

**URL** · `http://localhost:5000/api/v1/simulator/start`

Starts from idle, inserts an initial simulation ping, and schedules subsequent ticks. Requires SIMULATOR_ENABLED=true outside production. Omit busIds to select up to ten example buses. Each selected bus needs an active route with usable polyline geometry.

**Access** · Admin. **Rate limit** · 30 per minute shared by simulator controls.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Admin. |
| Content-Type | Header | For a body | `application/json` | — | — |
| `busIds` | Body | No | array of ObjectId string | — | min items 1 · max items 10 · Unique values. |

**cURL**

```bash
curl -i -X POST "$BASE_URL/api/v1/simulator/start" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  --data "$(jq -nc --arg busId "$BUS_ID" '{"busIds":[$busId]}')"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/simulator/start`, { method: "POST", token, body: {
  "busIds": [
    busId
  ]
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/simulator/start`, { method: "POST", token, body: {
  "busIds": [
    busId
  ]
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `enabled` | boolean | See the example and schema. |
| `state` | string | `idle`, `running`, `paused` |
| `intervalMs` | integer | min 1 |
| `vehicles` | array of SimulatorVehicle | See the example and schema. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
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
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Missing or unsupported fields"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

**404 Not Found** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Resource not found"
  }
}
```

**409 Conflict** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "CONFLICT",
    "message": "Reset the existing simulation first"
  }
}
```

**429 Too Many Requests** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many requests"
  }
}
```

<a id="sim-pause"></a>

### `POST /api/v1/simulator/pause`

**URL** · `http://localhost:5000/api/v1/simulator/pause`

Pauses a running simulation. Requires SIMULATOR_ENABLED=true outside production.

**Access** · Admin. **Rate limit** · 30 per minute shared by simulator controls.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Admin. |
| Content-Type | Header | For a body | `application/json` | — | — |

**cURL**

```bash
curl -i -X POST "$BASE_URL/api/v1/simulator/pause" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  --data '{}'
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/simulator/pause`, { method: "POST", token, body: {} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/simulator/pause`, { method: "POST", token, body: {} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `enabled` | boolean | See the example and schema. |
| `state` | string | `idle`, `running`, `paused` |
| `intervalMs` | integer | min 1 |
| `vehicles` | array of SimulatorVehicle | See the example and schema. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "enabled": true,
    "state": "paused",
    "intervalMs": 4000,
    "vehicles": [
      {
        "busId": "6b15d441c5d9884257678557",
        "routeId": "6b15d441c5d9884257678556",
        "fault": "breakdown"
      }
    ]
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Missing or unsupported fields"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

**409 Conflict** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "CONFLICT",
    "message": "Simulation is not running"
  }
}
```

**429 Too Many Requests** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many requests"
  }
}
```

<a id="sim-resume"></a>

### `POST /api/v1/simulator/resume`

**URL** · `http://localhost:5000/api/v1/simulator/resume`

Resumes a paused simulation. Requires SIMULATOR_ENABLED=true outside production.

**Access** · Admin. **Rate limit** · 30 per minute shared by simulator controls.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Admin. |
| Content-Type | Header | For a body | `application/json` | — | — |

**cURL**

```bash
curl -i -X POST "$BASE_URL/api/v1/simulator/resume" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  --data '{}'
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/simulator/resume`, { method: "POST", token, body: {} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/simulator/resume`, { method: "POST", token, body: {} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `enabled` | boolean | See the example and schema. |
| `state` | string | `idle`, `running`, `paused` |
| `intervalMs` | integer | min 1 |
| `vehicles` | array of SimulatorVehicle | See the example and schema. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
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
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Missing or unsupported fields"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

**409 Conflict** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "CONFLICT",
    "message": "Simulation is not paused"
  }
}
```

**429 Too Many Requests** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many requests"
  }
}
```

<a id="sim-reset"></a>

### `POST /api/v1/simulator/reset`

**URL** · `http://localhost:5000/api/v1/simulator/reset`

Stops simulation and clears active simulated locations on selected example buses. GPS history is retained. Requires SIMULATOR_ENABLED=true outside production.

**Access** · Admin. **Rate limit** · 30 per minute shared by simulator controls.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Admin. |
| Content-Type | Header | For a body | `application/json` | — | — |

**cURL**

```bash
curl -i -X POST "$BASE_URL/api/v1/simulator/reset" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  --data '{}'
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/simulator/reset`, { method: "POST", token, body: {} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/simulator/reset`, { method: "POST", token, body: {} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `enabled` | boolean | See the example and schema. |
| `state` | string | `idle`, `running`, `paused` |
| `intervalMs` | integer | min 1 |
| `vehicles` | array of SimulatorVehicle | See the example and schema. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
    "enabled": true,
    "state": "idle",
    "intervalMs": 4000,
    "vehicles": []
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Missing or unsupported fields"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

**429 Too Many Requests** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many requests"
  }
}
```

<a id="sim-events"></a>

### `POST /api/v1/simulator/events`

**URL** · `http://localhost:5000/api/v1/simulator/events`

Sets or clears a scenario on a selected simulator bus. Requires SIMULATOR_ENABLED=true outside production. Requires a non-idle simulation. A new fault replaces the previous selected fault; clear applies to the current fault.

**Access** · Admin. **Rate limit** · 30 per minute shared by simulator controls.

| Input | In | Required | Type | Default | Constraints |
| --- | --- | --- | --- | --- | --- |
| Authorization | Header | Yes | Bearer JWT | — | Admin. |
| Content-Type | Header | Yes | `application/json` | — | — |
| `busId` | Body | Yes | ObjectId string | — | — |
| `type` | Body | Yes | string | — | `breakdown`, `stoppage`, `deviation`, `gps_loss`, `short_turn`, `clear` |

**cURL**

```bash
curl -i -X POST "$BASE_URL/api/v1/simulator/events" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  --data "$(jq -nc --arg busId "$BUS_ID" '{"busId":$busId,"type":"breakdown"}')"
```

**Fetch API**

```js
const result = await apiFetch(`/api/v1/simulator/events`, { method: "POST", token, body: {
  "busId": busId,
  "type": "breakdown"
} });
```

**Axios**

```js
const result = await apiAxios(`/api/v1/simulator/events`, { method: "POST", token, body: {
  "busId": busId,
  "type": "breakdown"
} });
```

Fields in `data`.

| Field | Type | Interpretation |
| --- | --- | --- |
| `enabled` | boolean | See the example and schema. |
| `state` | string | `idle`, `running`, `paused` |
| `intervalMs` | integer | min 1 |
| `vehicles` | array of SimulatorVehicle | See the example and schema. |


**200 success** · Executed on isolated MongoDB

```json
{
  "success": true,
  "data": {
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
  }
}
```

**400 Bad Request** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "Missing or unsupported fields"
  }
}
```

**401 Unauthorized** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Valid authentication is required"
  }
}
```

**403 Forbidden** · Executed on isolated server

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Permission denied"
  }
}
```

**404 Not Found** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Simulated bus not found"
  }
}
```

**409 Conflict** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "CONFLICT",
    "message": "Start a simulation first"
  }
}
```

**429 Too Many Requests** · Illustrative

```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many requests"
  }
}
```
