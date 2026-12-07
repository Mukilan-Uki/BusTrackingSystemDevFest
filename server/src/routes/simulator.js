import { operations } from '../middleware/auth.js';
import { fields, handle, limit, ok } from '../middleware/http.js';
import { minute } from '../utils/time.js';

export default function simulatorRoutes(router, { auth, simulator }) {
  const admin = auth.require('admin');
  const rate = limit(minute, 30);
  router.get('/simulator/status', auth.require(...operations), (_req, res) => ok(res, simulator.status()));
  for (const action of ['start', 'pause', 'resume', 'reset', 'events']) {
    router.post(`/simulator/${action}`, rate, admin, handle(async (req, res) => {
      const allowed = action === 'start' ? ['busIds'] : action === 'events' ? ['type', 'busId'] : [];
      const input = fields(req.body ?? {}, allowed, action === 'events' ? allowed : []);
      ok(res, await simulator.action(action, input));
    }));
  }
}
