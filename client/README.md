# BusMind SL frontend

BusMind SL links passengers and transport staff to the repository’s Express REST API and authenticated Socket.IO server. It uses React, JavaScript, Vite, Bootstrap 5, TanStack Query, and Leaflet.

## Run locally

Use Node.js 24 or newer to support the backend. Set up the backend environment using its README and a development MongoDB replica set. Supply backend secrets and any demo-account passwords through the backend environment. Set `CLIENT_URL=http://localhost:5173` on the backend.

```bash
npm --prefix server ci
npm --prefix client ci
cp client/.env.example client/.env.local
npm --prefix server run dev
```

In another terminal, run the client.

```bash
npm --prefix client run dev -- --strictPort
```

Open `http://localhost:5173`. For demonstration data and staff accounts, follow the [demonstration guide](docs/DEMO_GUIDE.md) against an isolated local database.

| Public setting | Local default | Deployment |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `/api/v1`, proxied to port 5000 | In Vercel, set this to `https://<your-render-service>.onrender.com/api/v1` and redeploy. The relative default only works with the local Vite proxy. |
| `VITE_SOCKET_URL` | `http://localhost:5000` in development | Use the public HTTPS backend origin. For same-origin production hosting, omit this value and proxy `/socket.io/`. |

Both settings are public and resolved at build time. Vite uses the configured socket origin as the development API proxy target when the API base is relative. The backend expects the exact frontend origin in its REST and Socket.IO origin allowlist, including scheme and any nondefault port. Geolocation and camera features require a secure context or localhost.

## Build and deploy

```bash
npm --prefix client run build
npm --prefix client run preview
```

Serve `client/dist/` over HTTPS with an SPA fallback to `index.html` for client routes. Configure the API and Socket.IO proxy paths ahead of that fallback when using same-origin hosting. The Vite development proxy is available during development. Use an absolute backend API URL or equivalent reverse proxy for preview and hosting. For larger deployments, review the map tile provider’s usage terms and capacity.

## Test

```bash
npm --prefix client test
npm --prefix client exec -- playwright install chromium
MONGOMS_DISTRO=ubuntu-24.04 MONGOMS_DOWNLOAD_DIR=/tmp/busmind-mongodb npm --prefix client run test:browser
MONGOMS_DOWNLOAD_DIR=/tmp/busmind-mongodb npm --prefix server test
```

Use the distro argument on compatible Linux hosts or an installed compatible MongoDB binary via `MONGOMS_SYSTEM_BINARY`. Playwright starts its own Vite server, actual backend handlers and Socket.IO, and a temporary MongoDB replica set seeded with isolated example data. The fixture generates its own password and JWT signing secret. Chromium requires its host runtime libraries.

To test the configured live Gemini text provider separately with the isolated backend, run the optional test below. It reads the Gemini key from `server/.env` in the fixture server process and sends a synthetic transport question.

```bash
BUSMIND_LIVE_GEMINI=true MONGOMS_DISTRO=ubuntu-24.04 MONGOMS_DOWNLOAD_DIR=/tmp/busmind-mongodb npm --prefix client run test:browser -- live-provider.spec.js
``` The browser suite controls AI and weather provider responses to exercise normal HTTP and upload handling without service credentials.

- [API and realtime coverage](docs/API_COVERAGE.md)
- [Frontend architecture and limitations](docs/ARCHITECTURE.md)
- [Demonstration guide](docs/DEMO_GUIDE.md)
- [Implementation progress](IMPLEMENTATION_PROGRESS.md)
