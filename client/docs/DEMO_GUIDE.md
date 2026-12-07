# Demonstration guide

Use a local or separately authorized development replica set with example data. Set `CLIENT_URL=http://localhost:5173` and `SIMULATOR_ENABLED=true` on that backend. Supply all role-specific seed passwords through the backend environment.

```bash
npm --prefix server run seed
npm --prefix server run dev
```

In another terminal, run `npm --prefix client run dev -- --strictPort`. Open `http://localhost:5173`. The seed outputs account emails. Use the corresponding passwords from your backend setup.

## Passenger

1. Search Pettah to Maharagama for a direct example, then Pettah to Kottawa for a transfer. Open the route, compare fare and timetable evidence, and open a halt’s arrival board.
2. Open **Halt check-in** from the footer or dashboard. Scan a same-origin link to `/halt/<stopId>` where supported or select a stop manually. Sign in as a passenger before using rescue opt-in. Use the **Alerts** dashboard to subscribe to a bus, route, or stop.
3. Open **Weather and hazards** and choose a halt. A weather hazard appears when the backend’s heavy-rain job has a relevant observation. Empty results are normal.
4. Try the transport assistant and, if enabled, still-image identification. Submit an incident and review the optional AI classification and translation before sending. Gemini requires server configuration and vision requires the server’s retention-review setting.

## Roles and live simulation

1. Sign in as a driver or conductor and open the assigned bus. Confirm or update a dated departure when available, change occupancy, and inspect the status confirmation. Start foreground GPS only when appropriate while parked. A device position on an example route may be rejected if it fails the backend’s movement checks.
2. Open **Administration** as an admin. Use search and existing relationships to inspect the registry. Open **Development simulator**, select an example bus with route geometry, and start it.
3. In another signed-in browser session, track the selected bus and check GPS, timestamp, simulated provenance, and ETA. In the simulator, trigger breakdown, GPS loss, deviation, stoppage, or short turn. Clear faults between scenarios. Open the authority Alerts or Incidents views to inspect the event that was persisted. Pause, resume, and reset from the admin panel.
4. Update available seats or crowding using the ordinary conductor or authority controls while viewing a simulated bus. The simulator moves buses and injects faults. Occupancy is managed through its regular endpoint.
5. Use a real last-bus risk in the isolated instance to demonstrate rescue results. The job needs the appropriate Colombo service window and missing or cancelled final departure evidence. A reachable alternative requires a recent verified departure on an eligible non-example, non-simulated service. If the seeded demo has no eligible alternative, show the active warning and empty state.

## Simulator CLI

The CLI can also use the isolated backend’s configured admin seed password or a supplied access token. Obtain bus IDs from the development API or by selecting and inspecting a bus in the client.

```bash
npm --prefix server run simulator -- status
npm --prefix server run simulator -- start "<example-bus-id>"
npm --prefix server run simulator -- events "<example-bus-id>" gps_loss
npm --prefix server run simulator -- events "<example-bus-id>" clear
npm --prefix server run simulator -- pause
npm --prefix server run simulator -- resume
npm --prefix server run simulator -- reset
```

Simulator state lives in the server process. Reset clears the current simulated position but retains GPS history and resolves its open fault incidents.
