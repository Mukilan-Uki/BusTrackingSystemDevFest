import { randomUUID } from 'node:crypto';
import { Bus, Incident, Route } from '../models/index.js';
import { bad, conflict, forbidden, id, missing } from '../middleware/http.js';
import { distanceKm } from '../utils/geo.js';
import { incidentSummary, ingest, sameId, setSignal } from '../services/tracking.js';

function pointAt(line, lengths, progress) {
  for (let index = 0; index < lengths.length; index++) {
    if (progress <= lengths[index] || index === lengths.length - 1) {
      const ratio = lengths[index] ? Math.min(1, progress / lengths[index]) : 0;
      return line[index].map((coord, dimension) => coord + (line[index + 1][dimension] - coord) * ratio);
    }
    progress -= lengths[index];
  }
  return line.at(-1);
}

export function createSimulator(config, publish) {
  let state = 'idle';
  let timer;
  let running = Promise.resolve();
  let vehicles = [];
  const faults = ['breakdown', 'stoppage', 'deviation', 'gps_loss', 'short_turn'];
  const events = { breakdown: 'breakdown', stoppage: 'halt_dwell', deviation: 'route_deviation',
    gps_loss: 'gps_loss', short_turn: 'short_turn' };
  const status = () => ({ enabled: config.simulatorEnabled, state, intervalMs: config.simulatorInterval,
    vehicles: vehicles.map(({ busId, routeId, fault }) => ({ busId, routeId, fault })) });

  function serialize(action) {
    const pending = running.then(action);
    running = pending.catch(() => {});
    return pending;
  }

  async function tick() {
    for (const vehicle of vehicles) {
      if (['gps_loss', 'breakdown'].includes(vehicle.fault)) continue;
      const now = Date.now();
      const speed = vehicle.fault === 'stoppage' ? 0 : 32;
      const distance = ((now - vehicle.clock) / 3600000) * speed;
      const direction = vehicle.fault === 'short_turn' ? -1 : vehicle.direction;
      const progress = Math.min(vehicle.total, Math.max(0, vehicle.progress + direction * distance));
      const coords = pointAt(vehicle.line, vehicle.lengths, progress);
      if (vehicle.fault === 'deviation') coords[1] += 0.01;
      const result = await ingest({ busId: vehicle.busId, simulator: true, config, publish,
        body: { pingId: randomUUID(), location: { type: 'Point', coordinates: coords },
          recordedAt: new Date(now).toISOString(), speedKmh: speed },
        resetPosition: vehicle.reposition
      });
      vehicle.reposition = false;
      vehicle.progress = progress;
      vehicle.clock = now;
      if (progress === vehicle.total || progress === 0) vehicle.direction = progress === vehicle.total ? -1 : 1;
      if (!result.isSimulation) throw new Error('Simulation provenance missing');
    }
  }

  function schedule() {
    let pending = false;
    timer = setInterval(() => {
      if (pending) return;
      pending = true;
      void serialize(async () => { if (state === 'running') await tick(); })
        .catch((error) => console.error('Simulator tick failed', error.name))
        .finally(() => { pending = false; });
    }, config.simulatorInterval);
    timer.unref();
  }

  async function updateStatus(vehicle, currentStatus) {
    const bus = await Bus.findOneAndUpdate({ _id: vehicle.busId, isExample: true, isSimulation: true },
      { $set: { currentStatus } }, { new: true });
    if (bus) await publish('bus:status', { busId: bus._id, routeId: bus.routeId, currentStatus, isSimulation: true });
    return bus;
  }

  return {
    status,
    async action(action, input) {
      if (!config.simulatorEnabled) throw forbidden();
      return serialize(async () => {
        if (action === 'start') {
          if (state !== 'idle') throw conflict('Reset the existing simulation first');
          if (input.busIds !== undefined && (!Array.isArray(input.busIds) || !input.busIds.length || input.busIds.length > 10)) {
            throw bad('Select one to ten example buses');
          }
          const ids = input.busIds?.map((value) => id(value, 'busId'));
          if (ids && new Set(ids).size !== ids.length) throw bad('Bus IDs must be unique');
          const selected = await Bus.find({ isExample: true, ...(ids && { _id: { $in: ids } }) })
            .sort({ busNumber: 1 }).limit(10).lean();
          if (!selected.length || (ids && selected.length !== ids.length)) throw missing('Example bus');
          const ready = [];
          for (const bus of selected) {
            const route = await Route.findOne({ _id: bus.routeId, isActive: true }).lean();
            if (!route?.polyline || route.polyline.length < 2) throw conflict('Example buses need an active route with geometry');
            const line = route.polyline;
            const lengths = line.slice(1).map((point, index) => distanceKm(line[index], point));
            const total = lengths.reduce((sum, length) => sum + length, 0);
            if (total <= 0) throw conflict('Route geometry needs distinct coordinates');
            ready.push({ busId: String(bus._id), routeId: String(route._id), line, lengths, total, progress: 0,
              direction: 1, clock: Date.now(), fault: null, reposition: true });
          }
          vehicles = ready;
          state = 'running';
          try {
            await tick();
            for (const vehicle of vehicles) await updateStatus(vehicle, 'active');
          } catch (error) {
            state = 'paused';
            throw error;
          }
          schedule();
        } else if (action === 'pause') {
          if (state !== 'running') throw conflict('Simulation is not running');
          clearInterval(timer);
          state = 'paused';
        } else if (action === 'resume') {
          if (state !== 'paused') throw conflict('Simulation is not paused');
          state = 'running';
          for (const vehicle of vehicles) vehicle.clock = Date.now();
          schedule();
        } else if (action === 'reset') {
          clearInterval(timer);
          state = 'idle';
          const ids = vehicles.map(({ busId }) => busId);
          for (const vehicle of vehicles) await updateStatus(vehicle, 'offline');
          await Bus.updateMany({ _id: { $in: ids }, isExample: true, isSimulation: true }, {
            $set: { isSimulation: false, currentStatus: 'offline' },
            $unset: { latestLocation: 1, locationRecordedAt: 1, locationSource: 1, speedKmh: 1, heading: 1 }
          });
          const open = await Incident.find({ busId: { $in: ids }, isSimulation: true, source: 'system', status: 'open',
            type: { $in: Object.values(events) } }).lean();
          await Incident.updateMany({ _id: { $in: open.map(({ _id }) => _id) }, status: 'open' },
            { $set: { status: 'resolved', resolvedAt: new Date(), resolutionNotes: 'Simulation reset' }, $unset: { dedupeKey: 1 } });
          for (const item of open) await publish('incident:updated', incidentSummary({ ...item, status: 'resolved' }));
          vehicles = [];
        } else if (action === 'events') {
          if (state === 'idle') throw conflict('Start a simulation first');
          const busId = id(input.busId, 'busId');
          const vehicle = vehicles.find((record) => sameId(record.busId, busId));
          if (!vehicle) throw missing('Simulated bus');
          if (![...faults, 'clear'].includes(input.type)) throw bad('Invalid simulation event');
          const previous = vehicle.fault;
          vehicle.fault = input.type === 'clear' ? null : input.type;
          vehicle.clock = Date.now();
          if (input.type === 'deviation' || previous === 'deviation') vehicle.reposition = true;
          const currentStatus = { breakdown: 'breakdown', stoppage: 'stopped', short_turn: 'short_turned' }[input.type] ?? 'active';
          const bus = await updateStatus(vehicle, currentStatus);
          if (bus && vehicle.fault) await setSignal(bus, events[input.type], `Simulated ${input.type.replaceAll('_', ' ')}`, publish);
          if (bus && !vehicle.fault && previous) {
            const item = await Incident.findOneAndUpdate({
              busId, isSimulation: true, source: 'system', type: events[previous], status: 'open'
            }, { $set: { status: 'resolved', resolvedAt: new Date() }, $unset: { dedupeKey: 1 } }, { new: true });
            if (item) await publish('incident:updated', incidentSummary(item));
          }
        }
        return status();
      });
    },
    async stop() {
      clearInterval(timer);
      await running;
    }
  };
}
