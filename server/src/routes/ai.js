import multer from 'multer';
import { Incident, languages } from '../models/index.js';
import { operations } from '../middleware/auth.js';
import { fields, handle, limit, ok, oneOf, record, string } from '../middleware/http.js';
import { aiText, assistant, classify, createGemini, identifyImage, questionInput } from '../services/ai.js';
import { incidentSummary } from '../services/tracking.js';
import { routeMetrics } from '../services/metrics.js';
import { minute } from '../utils/time.js';

export default function aiRoutes(router, { auth, config, aiProvider }) {
  const provider = aiProvider ?? createGemini(config);
  const rate = limit(minute, 15);
  const imageRate = limit(minute, 5);
  const upload = multer({ storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 + 1, files: 1, fields: 1, fieldSize: 32, parts: 3 } }).single('image');
  const language = (value) => oneOf(value ?? 'en', languages, 'language');
  router.post('/ai/assistant', rate, handle(async (req, res) => {
    const input = questionInput(fields(req.body, ['question', 'language'], ['question']));
    ok(res, await assistant(provider, input.question, input.language, config));
  }));
  router.post('/ai/classify-incident', rate, auth.require(), handle(async (req, res) => {
    fields(req.body, ['description', 'language'], ['description']);
    ok(res, await classify(provider, string(req.body.description, 'description', 2000), language(req.body.language)));
  }));
  router.post('/ai/explain-alert/:id', rate, auth.require(...operations), handle(async (req, res) => {
    fields(req.body, ['language']);
    const item = await record(Incident, req.params.id);
    const input = { alert: incidentSummary(item), language: language(req.body.language), sourceTimestamp: item.updatedAt };
    ok(res, { ...input, answer: await aiText(provider, 'Explain the stored alert and label unverified signals.', input) });
  }));
  router.post('/ai/route-insights', rate, auth.require(...operations), handle(async (req, res) => {
    fields(req.body, ['routeId', 'from', 'to', 'language'], ['routeId']);
    const data = await routeMetrics(req.body);
    const input = { metrics: data, language: language(req.body.language), sourceTimestamp: new Date() };
    ok(res, { ...input, answer: await aiText(provider, 'Summarize calculated route metrics in plain language.', input) });
  }));
  router.post('/ai/identify-bus-image', imageRate, upload, handle(async (req, res) => {
    fields(req.body, ['language']);
    ok(res, await identifyImage(provider, req.file?.buffer, language(req.body.language), config.imageEnabled));
  }));
  router.post('/ai/translate-incident', rate, auth.require(), handle(async (req, res) => {
    fields(req.body, ['description', 'fromLanguage', 'toLanguage'], ['description', 'fromLanguage', 'toLanguage']);
    const original = string(req.body.description, 'description', 2000);
    const fromLanguage = language(req.body.fromLanguage);
    const toLanguage = language(req.body.toLanguage);
    const translation = fromLanguage === toLanguage ? original : await aiText(provider,
      'Translate the text faithfully into the specified target language. Preserve all factual uncertainty.',
      { original, fromLanguage, toLanguage, language: toLanguage }, 'translation');
    ok(res, { original, translation, fromLanguage, toLanguage });
  }));
}
