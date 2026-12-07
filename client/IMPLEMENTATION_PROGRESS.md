# Frontend implementation progress

Base is `main` at `a027781c31373831c9b4ffe5a760b1411bac2a16`. Frontend work is on `feature/frontend-implementation`.

- Foundation verified with three role-routing tests and a production build. The backend is authoritative for permissions, response shapes, and GPS evidence.
- The baseline contract checks matched 80 REST operations and 12 Socket.IO server events. The loopback HTTP check requires permission to bind.
- Passenger directory, journey, fares, schedules, bus details, and stop arrivals now use REST. Unit tests and the production build pass. The full backend suite passed 22 tests against its isolated replica set. The initial browser run reached the isolated web servers but Chromium could not start because its host libraries were missing.
- Leaflet maps, live bus evidence, shared Socket.IO rooms, cached updates, and alert subscriptions are integrated. Six client tests pass, including coordinate conversion and reconnect behavior. Chromium passed the mobile direct/transfer journey check against real REST after the missing libraries were extracted to /tmp.
- Driver, conductor, authority, and admin dashboards are integrated. Browser tests passed for staff assignments and role rejection, conductor occupancy, authority fleet map rendering, and admin creation of a multilingual stop. Admin fare and inactive-resource editing uses browser receipts where registry reads are missing. The authority occupancy chart describes the current fleet result page.
- Advanced flows are wired for halt links, rescue consent and options, incidents, crowding reports, feedback, weather hazards, Gemini text and still images, and development simulator controls. The seven browser scenarios passed after correcting selectors to use the controls’ accessible names. The browser received real GPS and ETA Socket.IO frames and observed simulator breakdown and reset. AI and weather responses used controlled providers.
