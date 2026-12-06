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

export function createApp(config, services = {}) {
  const app = express();
  const auth = createAuth(config);
  const router = express.Router();
  const context = { publish: async () => {}, ...services, config, auth };
  app.disable('x-powered-by');
  app.set('query parser', 'simple');
  app.use(helmet());
  app.use(cors({ origin: (origin, cb) => {
    if (!origin || config.origins.includes(origin)) return cb(null, true);
    return cb(forbidden());
  } }));
  app.use(express.json({ limit: '64kb' }));
  app.get('/health', (_req, res) => res.json({
    success: true, service: 'busmind-sl-server', status: 'ok'
  }));
  authRoutes(router, context);
  registryRoutes(router, context);
  trackingRoutes(router, context);
  reportRoutes(router, context);
  aiRoutes(router, context);
  app.use('/api/v1', router);
  app.use((_req, _res, next) => next(missing('Endpoint')));
  app.use(errorHandler);
  return { app, auth };
}
