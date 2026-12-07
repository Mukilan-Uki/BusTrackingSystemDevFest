# Frontend implementation progress

Base is `main` at `a027781c31373831c9b4ffe5a760b1411bac2a16`. Frontend work is on `feature/frontend-implementation`.

- Foundation verified with three role-routing tests and a production build. The backend is authoritative for permissions, response shapes, and GPS evidence.
- The baseline contract checks matched 80 REST operations and 12 Socket.IO server events. The loopback HTTP check requires permission to bind.
- Passenger directory, journey, fares, schedules, bus details, and stop arrivals now use REST. Unit tests and the production build pass. The full backend suite passed 22 tests against its isolated replica set. The initial browser run reached the isolated web servers but Chromium could not start because its host libraries were missing.
