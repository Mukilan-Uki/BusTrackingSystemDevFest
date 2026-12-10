import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { createAuth } from './middleware/auth.js';
import { errorHandler, forbidden, missing } from './middleware/http.js';
import authRoutes from './routes/auth.js';
import registryRoutes from './routes/registry.js';
import trackingRoutes from './routes/tracking.js';
import reportRoutes from './routes/reports.js';
import aiRoutes from './routes/ai.js';
import operationRoutes from './routes/operations.js';
import simulatorRoutes from './routes/simulator.js';
import { documentationRoutes } from './routes/docs.js';
import { createSimulator } from './simulator/simulator.js';

export function createApp(config, services = {}) {
  const app = express();
  const auth = createAuth(config);
  const router = express.Router();
  const allowedOrigins = new Set([...config.origins, 'https://bus-tracking-system-dev-fest.vercel.app']);
  const context = { publish: async () => {}, ...services, config, auth };
  const simulator = createSimulator(config, context.publish);
  context.simulator = simulator;
  app.disable('x-powered-by');
  app.set('query parser', 'simple');
  if (config.proxyHops) app.set('trust proxy', config.proxyHops);
  app.use(helmet());
  app.use(cors({ origin: (origin, cb) => {
    const localDevelopmentOrigin = !config.production &&
      /^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(origin ?? '');
    if (!origin || allowedOrigins.has(origin) || localDevelopmentOrigin) return cb(null, true);
    return cb(forbidden());
  } }));
  app.use(express.json({ limit: '64kb' }));
  app.get('/health', (_req, res) => res.json({
    success: true, service: 'busmind-sl-server', status: 'ok'
  }));
  documentationRoutes(app, config);
  authRoutes(router, context);
  registryRoutes(router, context);
  trackingRoutes(router, context);
  reportRoutes(router, context);
  aiRoutes(router, context);
  operationRoutes(router, context);
  simulatorRoutes(router, context);
  app.use('/api/v1', router);
  app.use((_req, _res, next) => next(missing('Endpoint')));
  app.use(errorHandler);
  return { app, auth, simulator };
}
