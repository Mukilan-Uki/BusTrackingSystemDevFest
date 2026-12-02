# BusMind SL

> **An AI-powered intelligence platform for a smarter, more connected Sri Lankan public transport network.**

- **Category:** Government Digitalisation
- **Competition:** DevFest AI Kasthiram 2026
- **Status:** Architecture & Specification Ready (Prototype Stage)

---

## Table of Contents

1. [Project Introduction](#1-project-introduction)
2. [Problem Statement](#2-problem-statement)
3. [Project Objectives](#3-project-objectives)
4. [Team Member Responsibilities](#4-team-member-responsibilities)
5. [Prototype & Simulated GPS Notice](#5-prototype--simulated-gps-notice)
6. [System Architecture](#6-system-architecture)
7. [Main Features](#7-main-features)
8. [Technology Stack](#8-technology-stack)
9. [Project Folder Structure](#9-project-folder-structure)
10. [Database Overview](#10-database-overview)
11. [API & Real-Time Events Overview](#11-api--real-time-events-overview)
12. [Gemini AI Configuration & Capabilities](#12-gemini-ai-configuration--capabilities)
13. [Installation & Environment Setup](#13-installation--environment-setup)
14. [Running the Platform (Planned Commands)](#14-running-the-platform-planned-commands)
15. [Demo Accounts & Seed Data Policy](#15-demo-accounts--seed-data-policy)
16. [End-to-End Demonstration Scenario](#16-end-to-end-demonstration-scenario)
17. [Deployment Plan](#17-deployment-plan)
18. [Security & Engineering Standards](#18-security--engineering-standards)
19. [Known Limitations & Future Improvements](#19-known-limitations--future-improvements)

---

## 1. Project Introduction

**BusMind SL** is a national-scale public transportation intelligence platform designed for Sri Lanka. It connects **passengers**, **bus operators/drivers**, and **government transport authorities** through a unified MERN-stack backend powered by real-time WebSockets (Socket.IO), deterministic ETA & anomaly detection engines, and Google Gemini AI.

The platform demonstrates a national-level digitalisation vision using a manageable, realistic Sri Lankan regional demonstration dataset (such as Route 138 and surrounding corridors) so the entire team can build, test, and showcase a cohesive end-to-end system.

---

## 2. Problem Statement

Sri Lanka's public bus network serves millions of daily commuters, yet passengers and transport authorities face major operational and informational gaps:

- **Lack of Real-Time Visibility:** Passengers have no reliable way to know where a bus is, whether it is delayed, or when it will arrive at their stop.
- **Language Barriers:** Transport tools rarely support seamless queries across **English**, **Sinhala**, and **Tamil**.
- **Fragmented Incident Reporting:** Breakdowns, route deviations, overcrowding, and unsafe driving are not systematically captured or surfaced to authorities in real time.
- **Reactive Governance:** Transport authorities lack a unified live command centre with automated anomaly detection and operational analytics to manage fleet performance proactively.

---

## 3. Project Objectives

1. **Empower Passengers** with live bus tracking, route/stop search, crowding levels, incident reporting, ETA predictions, and a multilingual AI transport assistant.
2. **Equip Government Authorities** with a protected Transport Command Centre featuring live fleet monitoring, interactive maps, AI-assisted alert explanations, incident workflows, and route analytics.
3. **Simulate Realistic Fleet Telemetry** through a dedicated GPS Simulator that follows predefined route polylines and triggers operational anomalies (breakdowns, stoppages, route deviations, GPS loss).
4. **Deliver Grounded AI Intelligence** using Google Gemini via server-side function calling so AI answers and summaries are strictly backed by verified MongoDB records—never hallucinated schedules or locations.
5. **Maintain Production-Ready Architecture** so simulated GPS feeds can be swapped cleanly for real hardware GPS devices and official government APIs in the future.

---

## 4. Team Member Responsibilities

| Member | Primary Ownership | Key Modules & Deliverables |
| :--- | :--- | :--- |
| **Mukilan** | **Backend & AI Integration** | Express REST API (`/api/v1`), MongoDB/Mongoose schemas & seed scripts, JWT/RBAC auth, Socket.IO server, ETA prediction engine, rule-based anomaly detection engine, Google Gemini SDK integration (multilingual assistant with tool calling, incident classification, alert explanation, route insights). |
| **Mithu** | **Passenger Application** | Public-facing responsive React UI: Home, Live Bus Tracking (Leaflet), Route & Stop Search, Bus Details, Journey Info, Multilingual AI Chat UI (EN/SI/TA), Incident Reporting, Crowding UI, Auth & Passenger Profile, reusable design system components. |
| **Dilu** | **Government Dashboard & GPS Simulator** | Protected Authority Command Centre (Overview, Live Fleet, Map Monitoring, Routes, Bus & Incident Management, AI Alerts, Crowd Monitoring, Route Analytics with Recharts, Simulator Controls, Settings) and the GPS Simulator (polyline movement, multi-bus simulation, fault/anomaly triggers). |

> **Shared Goal:** All three interfaces (`Passenger App`, `Government Command Centre`, `GPS Simulator`) talk to the **exact same Express + MongoDB + Socket.IO backend**.

---

## 5. Prototype & Simulated GPS Notice

> **Important Transparency Rule:**
> Because this is a competition prototype without direct access to official Sri Lankan government GPS hardware or live transport agency APIs:
> - **All bus GPS coordinates and movement are simulated** along predefined Sri Lankan route coordinates.
> - Every UI screen showing live tracking, ETAs, or analytics **must clearly display a "Simulated GPS / Prototype Data" indicator**.
> - The system **never** presents simulated bus positions or sample schedules as official live government data.
> - The ingestion layer (`POST /api/v1/buses/:id/location`) is architected so real GPS trackers can plug into the same pipeline later.

---

## 6. System Architecture

BusMind SL consists of three connected client/tool interfaces communicating with a centralized Node.js/Express backend, MongoDB database, and Google Gemini API.

```mermaid
flowchart LR
    subgraph Clients["Connected Interfaces"]
        PA["Passenger App\n(React + Vite + Leaflet)"]
        GC["Government Command Centre\n(Protected React Dashboard + Recharts)"]
        SIM["GPS Simulator\n(Web UI & Standalone Node Process)"]
    end

    subgraph Backend["Express.js + Socket.IO Server (/api/v1)"]
        API["REST Controllers & RBAC Middleware"]
        WS["Socket.IO Real-Time Broker\n(route:<id>, bus:<id>)"]
        ETA["ETA Prediction Engine\n(Distance / Speed / Freshness)"]
        ANO["Rule-Based Anomaly Engine\n(Stoppage, Deviation, GPS Loss, Breakdown)"]
        AI["Gemini AI Service\n(Function Calling & Structured JSON)"]
    end

    subgraph External["Data & AI Services"]
        DB[("MongoDB / Atlas\n8 Mongoose Collections")]
        GEM["Google Gemini API\n(@google/genai)"]
    end

    PA <-->|"HTTPS REST + Socket.IO"| API
    PA <-->|"Live Tracking & Alerts"| WS
    GC <-->|"Protected REST + Socket.IO"| API
    GC <-->|"Fleet & Alert Streams"| WS
    SIM -->|"Protected GPS Ingestion"| API

    API --> ETA
    API --> ANO
    API --> AI
    API <--> DB
    ETA <--> DB
    ANO --> DB
    ANO --> WS
    API --> WS
    AI <-->|"Backend Tools Only"| DB
    AI <-->|"Server-Side Key"| GEM
```

---

## 7. Main Features

### A. Passenger Application (Public-Facing)
1. **Landing / Home:** Branding, unified bus/route/stop search, live map preview, nearby buses (when location permission is granted), active alerts, popular seeded routes, AI quick access, and simulated-data badge.
2. **Live Bus Tracking:** Interactive Leaflet + OpenStreetMap view with route polylines, bus markers, current status, last GPS update timestamp, simulated GPS badge, and live stop ETAs.
3. **Route & Stop Search:** Search by route number, route name, origin, destination, or stop (supporting English, Sinhala, and Tamil stop names) to view ordered stops, active buses, and predicted arrivals.
4. **Bus Details & Journey Information:** Bus number, registration, operator, speed, capacity, current location, crowding level, and stop-by-stop ETA confidence (`High`, `Medium`, `Low`, or unreliable if GPS is stale).
5. **Multilingual AI Transport Assistant (BusMind AI):** Natural-language chat in **English**, **Sinhala**, and **Tamil**, grounded in real MongoDB queries via Gemini function calling with source timestamps.
6. **Incident Reporting:** Passengers can report breakdowns, overcrowding, unusual delays, route changes, unsafe driving, or other issues tied to a bus or route.
7. **Crowding Information:** Displays `Low`, `Moderate`, `Crowded`, or `Unknown` with latest report timestamps and clear attribution (passenger-reported vs. system-estimated).
8. **Auth & Profile:** Registration, login, and preferred language selection (`en`, `si`, `ta`).

### B. Government Transport Command Centre (Protected Authority Dashboard)
1. **Overview:** Real-time database counts for registered buses, active buses, delayed buses, stopped buses, breakdown reports, open incidents, and monitored routes.
2. **Live Fleet:** Filterable table by route, district, province, operator, and status.
3. **Map Monitoring:** Live Leaflet fleet map with route overlays, moving markers, selected bus inspection, and active incident pins.
4. **Routes & Bus Management:** Inspect and manage monitored routes, stops, and fleet records.
5. **Incident Management:** Review passenger/system reports, inspect AI-suggested categories & severity, confirm/reject incidents, update severity, and resolve with resolution notes.
6. **AI Alerts:** Rule-detected anomalies (unusual stoppage, route deviation, GPS loss, unexpected inactivity, breakdown) paired with Gemini-generated plain-language explanations and verification checklists.
7. **Crowd Monitoring:** Fleet-wide crowding visibility from recent passenger reports.
8. **Route Analytics:** Real calculations from prototype records using Recharts (average journey duration, active bus count, delayed percentage, incident frequency, crowd distribution, route activity).
9. **Simulator Controls & Settings:** Protected controls to start/pause/resume/reset bus simulations, trigger faults, and inspect system thresholds.

### C. GPS Simulator
- Runs either via the **protected Command Centre UI** or as a **standalone Node.js process**.
- Moves multiple buses independently along predefined route coordinate polylines at configurable intervals (default **3–5 seconds**).
- Supports **Start**, **Pause**, **Resume**, **Reset**, and **Speed Adjustment**.
- Triggers realistic operational events on demand: **Breakdown**, **Unexpected Stoppage**, **Route Deviation**, and **GPS Signal Loss**.
- Logs every ping to MongoDB (`GPSLog`), updates `Bus.latestLocation`, runs ETA & anomaly checks, and broadcasts updates via Socket.IO.

### D. Core Backend Intelligence Engines
- **ETA Prediction Engine (Mathematical, non-AI):** Computes `ETA minutes = (remaining distance / estimated speed) * 60` adjusted by recent movement, stop sequence, and GPS freshness. Returns arrival minutes, expected time, confidence (`High` / `Medium` / `Low`), and staleness warnings.
- **Anomaly Detection Engine (Rule-Based, works without Gemini):**
  - *Unusual Stoppage:* Stationary beyond threshold (default 10 mins).
  - *Route Deviation:* Distance from predefined route polyline exceeds threshold.
  - *GPS Loss:* No valid GPS update within threshold (default 60 secs).
  - *Unexpected Inactivity:* Active-marked bus remains inactive unexpectedly.
  - *Breakdown:* Triggered by simulator/operator.
  - Deduplicates ongoing alerts so authorities are not flooded with repeat alerts for the same event.

---

## 8. Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React.js, Vite, JavaScript, Tailwind CSS, React Router, Axios, Socket.IO Client, Leaflet, React Leaflet, Recharts, Lucide React |
| **Backend** | Node.js, Express.js, Mongoose, Socket.IO, JWT (`jsonwebtoken`), `bcrypt`, Express Validation Middleware, Helmet, CORS, Express Rate Limit |
| **Database** | MongoDB / MongoDB Atlas |
| **Maps** | Leaflet + OpenStreetMap (no paid Google Maps API required) |
| **AI** | Google Gemini API via official `@google/genai` JavaScript SDK (server-side only) |
| **Testing** | Vitest / Jest, Supertest, Postman-compatible REST endpoints |
| **Deployment** | Frontend: Netlify or Vercel • Backend: Render • Database: MongoDB Atlas |

---

## 9. Project Folder Structure

Planned monorepo layout:

```text
busmind-sl/
├── client/                     # React + Vite frontend (Passenger App + Authority Dashboard + Simulator UI)
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   │   ├── common/         # Shared design system (buttons, cards, badges, tables, dialogs, alerts)
│   │   │   ├── map/            # Reusable Leaflet map, markers, route polylines
│   │   │   ├── bus/            # Bus cards, ETA widgets, crowding indicators
│   │   │   └── dashboard/      # Authority charts, fleet tables, incident review panels
│   │   ├── pages/
│   │   │   ├── passenger/      # Home, Tracking, Search, BusDetails, Assistant, Report, Crowding, Profile
│   │   │   ├── authority/      # Overview, LiveFleet, Map, Routes, Buses, Incidents, Alerts, Analytics, Simulator
│   │   │   └── auth/           # Login & Register
│   │   ├── layouts/
│   │   ├── hooks/
│   │   ├── services/           # Axios API clients & Socket.IO setup
│   │   ├── context/            # Auth & real-time state contexts
│   │   ├── utils/
│   │   ├── App.jsx
│   │   └── main.jsx
│   └── package.json
├── server/                     # Node.js + Express + Socket.IO backend
│   ├── src/
│   │   ├── config/             # DB connection, env validation, Gemini client
│   │   ├── models/             # 8 Mongoose schemas
│   │   ├── controllers/        # Thin HTTP request handlers
│   │   ├── routes/             # /api/v1 route definitions
│   │   ├── middleware/         # Auth, RBAC, validation, rate limiting, error handling
│   │   ├── services/           # ETA, anomaly detection, gemini.service.js, analytics, etc.
│   │   ├── sockets/            # Socket.IO room & broadcast handlers
│   │   ├── simulator/          # Polyline GPS simulator runner & state manager
│   │   ├── utils/              # Geo distance helpers, response formatters, seed scripts
│   │   ├── app.js
│   │   └── server.js
│   └── package.json
├── docs/
│   ├── architecture.md
│   ├── database-schema.md
│   ├── api-documentation.md
│   └── demo-scenario.md
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

---

## 10. Database Overview

The backend uses **8 Mongoose models** designed for MongoDB Atlas compatibility, proper indexing, and consistent timestamps:

| Model | Key Fields | Purpose |
| :--- | :--- | :--- |
| **User** | `name`, `email`, `passwordHash`, `role` (`passenger`, `authority`, `admin`, `driver`), `preferredLanguage`, `isActive`, `createdAt` | Authentication, role-based access control, language preferences. |
| **Bus** | `busNumber`, `registrationNumber`, `operator`, `routeId`, `driverId`, `capacity`, `currentStatus`, `crowdLevel`, `latestLocation`, `isSimulation` | Live fleet registry and latest telemetry snapshot. |
| **Route** | `routeNumber`, `name`, `operator`, `province`, `district`, `stops` (ordered), `estimatedDurationMinutes`, `isActive` | Corridor definitions and route coordinates/polylines. |
| **Stop** | `name` (`en`, `si`, `ta`), `latitude`, `longitude`, `district`, `province`, `isActive` | Multilingual bus stop directory with geolocation. |
| **GPSLog** | `busId`, `routeId`, `latitude`, `longitude`, `speedKmh`, `heading`, `recordedAt`, `source` | Historical telemetry trail for ETA smoothing, playback, and anomaly checks. |
| **Incident** | `busId`, `routeId`, `type`, `description`, `source`, `severity`, `location`, `status`, `aiSummary`, `reportedBy`, `createdAt`, `resolvedAt` | Passenger-reported issues and system-detected anomalies. |
| **CrowdReport** | `busId`, `routeId`, `level`, `reportedBy`, `createdAt`, `expiresAt` | Time-bounded passenger crowding reports. |
| **Schedule** | `routeId`, `busId`, `departureTime`, `operatingDays`, `estimatedDurationMinutes`, `isActive` | Prototype demonstration schedules (explicitly non-official). |

---

## 11. API & Real-Time Events Overview

### REST API (`/api/v1`)

- **Auth:** `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `PATCH /auth/profile`
- **Buses:** `GET /buses`, `GET /buses/:id`, `GET /buses/:id/location`, `GET /buses/:id/history`, `GET /buses/:id/eta`, `GET /buses/nearby`, `POST /buses/:id/location` *(protected)*, `PATCH /buses/:id/status` *(protected)*
- **Routes:** `GET /routes`, `GET /routes/:id`, `GET /routes/:id/buses`, `GET /routes/:id/stops`
- **Stops:** `GET /stops`, `GET /stops/:id`, `GET /stops/:id/arrivals`
- **Incidents:** `POST /incidents`, `GET /incidents`, `GET /incidents/:id`, `PATCH /incidents/:id/status` *(authority/admin)*
- **Crowding:** `POST /crowd-reports`, `GET /buses/:id/crowding`
- **Dashboard *(authority/admin)*:** `GET /dashboard/overview`, `GET /dashboard/fleet`, `GET /dashboard/alerts`, `GET /dashboard/analytics`, `GET /dashboard/delays`, `GET /dashboard/route-performance`
- **AI:** `POST /ai/assistant`, `POST /ai/classify-incident`, `POST /ai/explain-alert/:id` *(authority/admin)*, `POST /ai/route-insights` *(authority/admin)*
- **Simulator *(protected)*:** Endpoints to start, pause, resume, reset simulations, and trigger breakdown/stoppage/deviation/GPS-loss events.
- **Health:** `GET /health`

### Socket.IO Real-Time Events

- **Rooms:** `route:<routeId>`, `bus:<busId>` (validated on subscription)
- **Server-to-Client Events:**
  - `bus:location` — Live coordinate, speed, heading, and timestamp updates
  - `bus:status` — Active, delayed, stopped, or breakdown transitions
  - `bus:eta` — Updated stop arrival predictions
  - `incident:new` — Newly reported or anomaly-detected incidents
  - `incident:updated` — Authority confirmation, severity changes, or resolution
  - `crowding:updated` — Updated bus crowding level

---

## 12. Gemini AI Configuration & Capabilities

All AI calls live exclusively on the backend in `server/src/services/gemini.service.js` using `@google/genai`. API keys are **never** placed in Vite (`VITE_*`) variables or frontend code.

### 4 Core AI Endpoints
1. **Multilingual Transport Assistant (`POST /api/v1/ai/assistant`):**
   - Understands and replies in **English**, **Sinhala**, and **Tamil**.
   - Uses Gemini **function calling** with validated backend tools:
     - `getNextBus`
     - `getBusLocation`
     - `getRouteInformation`
     - `getActiveIncidents`
     - `getBusCrowding`
     - `getStopInformation`
   - Never invents bus numbers, fares, ETAs, or schedules—returns database-grounded answers with data timestamps.
2. **Incident Classification (`POST /api/v1/ai/classify-incident`):**
   - Suggests category, severity, short summary, and recommended authority review in structured JSON (treated strictly as an AI suggestion pending human review).
3. **Alert Explanation (`POST /api/v1/ai/explain-alert/:id`):**
   - Translates verified anomaly logs into clear explanations of what happened, why it triggered, and what authorities should verify.
4. **Route Insights (`POST /api/v1/ai/route-insights`):**
   - Summarizes real stored MongoDB route metrics in plain language without fabricating figures.

### Graceful Degradation
If `GEMINI_API_KEY` is missing, rate-limited, or Gemini is unreachable, AI endpoints return a friendly error while live map tracking, search, ETA calculation, and rule-based anomaly detection continue operating normally.

---

## 13. Installation & Environment Setup

### Prerequisites
- **Node.js** (v18+ or v20+ LTS recommended)
- **npm**
- **MongoDB** (local instance or MongoDB Atlas cluster URI)
- **Google Gemini API Key** (from Google AI Studio, for AI features)

### Planned Environment Variables (`.env.example`)

Never commit real `.env` files or secrets to Git. Each developer should copy `.env.example` to `.env` locally:

```env
# Server
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:5173

# Database
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/busmind_sl

# Authentication
JWT_SECRET=replace_with_long_random_secret
JWT_EXPIRES_IN=7d

# Google Gemini (Backend Only)
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-2.5-flash

# Anomaly & Simulator Thresholds
ANOMALY_STOPPAGE_MINUTES=10
ANOMALY_GPS_LOSS_SECONDS=60
SIMULATOR_INTERVAL_MS=4000

# Seed Script Passwords (for local demo accounts only)
SEED_PASSENGER_PASSWORD=replace_with_demo_password
SEED_AUTHORITY_PASSWORD=replace_with_demo_password
SEED_ADMIN_PASSWORD=replace_with_demo_password
SEED_DRIVER_PASSWORD=replace_with_demo_password
```

Client (`client/.env` — non-secret config only):

```env
VITE_API_BASE_URL=http://localhost:5000/api/v1
VITE_SOCKET_URL=http://localhost:5000
```

---

## 14. Running the Platform (Planned Commands)

Once the `server/` and `client/` packages are initialized:

### 1. Install Dependencies
```bash
# Backend
cd server && npm install

# Frontend
cd ../client && npm install
```

### 2. Seed Demonstration Data
Seeds Sri Lankan routes (e.g., Route 138 and regional corridors), multilingual stops, 10–20 buses, operators, sample schedules, sample incidents, and demo users:
```bash
cd server && npm run seed
```

### 3. Start Backend Server
```bash
cd server && npm run dev
```

### 4. Start Frontend Application
```bash
cd client && npm run dev
```

### 5. Start Standalone GPS Simulator (or use Command Centre UI)
```bash
cd server && npm run simulator
```

---

## 15. Demo Accounts & Seed Data Policy

- Demo accounts are created via the backend seed script using passwords defined in `.env` (`SEED_*_PASSWORD`), **never hardcoded in source control**.
- Seeded roles cover:
  - `passenger` — Public commuter access, incident reporting, crowding updates, AI assistant.
  - `authority` — Access to the Government Command Centre, alert review, and incident resolution.
  - `admin` — Full fleet, user, and simulator administrative controls.
  - `driver` — Driver telemetry/status permissions.
- Example queries for testing the AI assistant once seeded:
  - English: *"When is the next bus to Maharagama?"* / *"Which buses are travelling on route 138?"*
  - Sinhala: *"කෝට්ටේ සිට කොළඹට යන ඊළඟ බස් එක කවදාද?"*
  - Tamil: *"கொழும்புக்கு அடுத்த பேருந்து எப்போது வரும்?"*

---

## 16. End-to-End Demonstration Scenario

Our competition demo validates this complete 16-step connected flow across all three interfaces:

1. Start the Express + MongoDB backend.
2. Start the React frontend.
3. Start the GPS Simulator.
4. Log in to the Passenger App as a passenger.
5. Search for buses on **Route 138**.
6. View the bus's **simulated live location** on the Leaflet map.
7. View the calculated **ETA** and confidence level for a selected stop.
8. Ask **BusMind AI** when the next bus will arrive (tested across EN/SI/TA).
9. Receive a concise answer grounded in live MongoDB data with a timestamp.
10. Open the **Government Command Centre** in a second browser window as an authority user.
11. Trigger a **simulated breakdown** or **unusual stoppage** from the GPS Simulator.
12. The backend Anomaly Detection Engine identifies the issue automatically.
13. An incident alert appears in real time on the Command Centre via Socket.IO.
14. **Gemini** generates a human-readable explanation of what happened and what to verify.
15. The Passenger interface receives the relevant route disruption update in real time.
16. The authority reviews the incident, adds resolution notes, and marks it resolved.

---

## 17. Deployment Plan

- **Frontend (`client/`):** Deployed to **Netlify** or **Vercel** with `VITE_API_BASE_URL` and `VITE_SOCKET_URL` pointing to the hosted backend.
- **Backend (`server/`):** Deployed to **Render** with all secrets (`MONGODB_URI`, `JWT_SECRET`, `GEMINI_API_KEY`, `CORS` origin) configured in Render environment settings.
- **Database:** **MongoDB Atlas** free/shared cluster with IP/network rules configured for Render.

---

## 18. Security & Engineering Standards

- Passwords hashed with `bcrypt`; stateless auth via signed `JWT`.
- Strict role-based authorization (`passenger`, `authority`, `admin`, `driver`) enforced on the backend—never trust client-submitted roles.
- Protected GPS ingestion and simulator endpoints (disabled or restricted in production environments).
- Rate limiting on `/auth/*` and `/ai/*` routes, `helmet` security headers, strict `CORS`, and input/MongoDB ObjectId validation.
- Thin controllers; all domain logic isolated in `server/src/services/`.
- Every frontend screen handles **loading**, **empty**, **error**, **stale GPS**, and **Gemini-unavailable** states cleanly.

---

## 19. Known Limitations & Future Improvements

### Current Prototype Limitations
- Uses **simulated GPS telemetry** and a **regional demonstration dataset** rather than live NTC/SLTB hardware feeds.
- Sample schedules and route timings are illustrative only and not official timetables.
- Crowding data relies on recent passenger reports or system estimates rather than onboard IoT passenger counters.

### Future Improvements
- Integration with physical onboard GPS/GSM IoT trackers and official Sri Lankan transport authority APIs.
- Automated GTFS / GTFS-Realtime feed support.
- Onboard computer-vision or ticket-machine crowding integration.
- Push notifications (SMS / Web Push) for saved commuter routes and severe disruptions.
- Predictive ML delay forecasting trained on accumulated historical `GPSLog` data.
