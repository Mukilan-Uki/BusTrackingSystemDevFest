# Frontend implementation progress

Base is `main` at `a027781c31373831c9b4ffe5a760b1411bac2a16`. Frontend work is on `feature/frontend-implementation`.

- Foundation verified with three role-routing tests and a production build. The backend is authoritative for permissions, response shapes, and GPS evidence.
- The baseline contract checks matched 80 REST operations and 12 Socket.IO server events. The loopback HTTP check requires permission to bind.
- Passenger directory, journey, fares, schedules, bus details, and stop arrivals now use REST. Unit tests and the production build pass. The full backend suite passed 22 tests against its isolated replica set. The initial browser run reached the isolated web servers but Chromium could not start because its host libraries were missing.
- Leaflet maps, live bus evidence, shared Socket.IO rooms, cached updates, and alert subscriptions are integrated. Six client tests pass, including coordinate conversion and reconnect behavior. Chromium passed the mobile direct/transfer journey check against real REST after the missing libraries were extracted to /tmp.
- Driver, conductor, authority, and admin dashboards are integrated. Browser tests passed for staff assignments and role rejection, conductor occupancy, authority fleet map rendering, and admin creation of a multilingual stop. Admin fare and inactive-resource editing uses browser receipts where registry reads are missing. The authority occupancy chart describes the current fleet result page.
- Advanced flows are wired for halt links, rescue consent and options, incidents, crowding reports, feedback, weather hazards, Gemini text and still images, and development simulator controls. The seven browser scenarios passed after correcting selectors to use the controls’ accessible names. The browser received real GPS and ETA Socket.IO frames and observed simulator breakdown and reset. AI and weather responses used controlled providers.

## Final verification

- Client dependency installation and production build passed. Vitest passed 11 tests covering role guards, API envelopes and errors, upload and QR validation, telemetry payloads, coordinates, realtime lifecycle, and the coverage matrix.
- Chromium passed all eight isolated frontend scenarios through the Vite proxy and actual Express and Socket.IO servers. The reconnect scenario also passed three consecutive targeted runs. The browser exercised role access, auth reload and sign-out, invalid sessions, registry search, fares, check-ins, verified rescue options, driver GPS submission, conductor occupancy, admin stop creation, and live simulator traffic.
- The backend’s 22 tests passed against its own isolated MongoDB replica set. No Atlas writes were performed.
- The opt-in live Gemini assistant check passed separately. Browser translation, incident classification, multipart image identification, and weather used controlled providers. Vision and weather were disabled in the existing local backend configuration.
- The coverage matrix records frontend verification and backend-only or unavailable operations. Remaining product limits include admin discovery of fare and inactive records, subscription discovery across devices, historical occupancy, and partial Sinhala and Tamil UI coverage.
