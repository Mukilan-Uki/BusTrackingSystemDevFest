import { materializeTrips } from './registry.js';
import { scanGpsLoss } from './tracking.js';
import { monitorLastBus } from './rescue.js';
import { scanWeather } from './hazards.js';
import { minute } from '../utils/time.js';

export function startJobs(config, publish) {
  const jobs = [];
  const running = new Set();
  function schedule(name, interval, fn, runNow = true) {
    let active;
    const run = () => {
      if (active) return;
      active = Promise.resolve().then(fn).catch((error) => console.error(`${name} job failed`, error.name))
        .finally(() => { running.delete(active); active = undefined; });
      running.add(active);
    };
    if (runNow) run();
    const timer = setInterval(run, interval);
    timer.unref();
    jobs.push(timer);
  }
  schedule('Dated trips and last bus', minute, async () => {
    const now = new Date();
    await materializeTrips(now);
    await monitorLastBus(config, publish, now);
  });
  schedule('GPS loss', 15000, () => scanGpsLoss(config, publish), false);
  if (config.weatherEnabled) schedule('Weather', config.weatherInterval, () => scanWeather(publish));
  return async () => {
    for (const timer of jobs) clearInterval(timer);
    await Promise.allSettled(running);
  };
}
