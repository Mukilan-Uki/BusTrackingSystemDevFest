import multer from 'multer';
import { Bus, CrowdReport, Incident, languages, validCoordinates } from '../models/index.js';
import { operations } from '../middleware/auth.js';
import { bad, fields, handle, id, limit, missing, ok, oneOf, record, string } from '../middleware/http.js';
import { aiText, assistant, classify, createGemini, estimateCrowdImage, identifyImage, journeyAssistant, questionInput } from '../services/ai.js';
import { incidentSummary } from '../services/tracking.js';
import { routeMetrics } from '../services/metrics.js';
import { transaction } from '../config/transaction.js';
import { crowdSnapshot } from '../services/registry.js';
import { minute } from '../utils/time.js';

export default function aiRoutes(router, { auth, config, aiProvider, publish = async () => {} }) {
  const provider = aiProvider ?? createGemini(config);
  const rate = limit(minute, 15);
  const imageRate = limit(minute, 5);
  const crowdImageRate = limit(minute, 3);
  const upload = multer({ storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 + 1, files: 1, fields: 1, fieldSize: 32, parts: 3 } }).single('image');
  const language = (value) => oneOf(value ?? 'en', languages, 'language');
  router.post('/ai/assistant', rate, handle(async (req, res) => {
    const input = questionInput(fields(req.body, ['question', 'language'], ['question']));
    ok(res, await assistant(provider, input.question, input.language, config));
  }));
  router.post('/ai/journey-chat', rate, handle(async (req, res) => {
    fields(req.body, ['messages', 'language', 'location'], ['messages']);
    if (!Array.isArray(req.body.messages) || !req.body.messages.length || req.body.messages.length > 16) {
      throw bad('Send between 1 and 16 chat messages');
    }
    const messages = req.body.messages.map((message) => {
      fields(message, ['role', 'text'], ['role', 'text']);
      return { role: oneOf(message.role, ['user', 'assistant'], 'chat role'), text: string(message.text, 'chat message', 1000) };
    });
    if (messages.at(-1).role !== 'user') throw bad('The latest chat message must be from the user');
    const selectedLanguage = language(req.body.language);
    let location;
    if (req.body.location !== undefined) {
      fields(req.body.location, ['latitude', 'longitude'], ['latitude', 'longitude']);
      const { latitude, longitude } = req.body.location;
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || !validCoordinates([longitude, latitude])) {
        throw bad('Invalid shared location');
      }
      location = { latitude, longitude };
    }
    ok(res, await journeyAssistant(provider, messages, selectedLanguage, config, location));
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
  router.post('/ai/estimate-crowd-image', crowdImageRate, upload, handle(async (req, res) => {
    fields(req.body, ['busId'], ['busId']);
    const busId = id(req.body.busId, 'bus ID');
    const existing = await Bus.findOne({ _id: busId, isExample: true }).lean();
    if (!existing) throw missing('Demo bus');
    const estimate = await estimateCrowdImage(provider, req.file?.buffer, config.imageEnabled);
    if (!estimate.applied) {
      return ok(res, { ...estimate, busId: String(existing._id), busNumber: existing.busNumber,
        crowdLevel: estimate.level === 'unclear' ? 'unknown' : estimate.level, source: 'ai_camera', reportedAt: null });
    }
    const bus = await transaction(async (session) => {
      const item = await Bus.findOne({ _id: busId, isExample: true }).session(session);
      if (!item) throw missing('Demo bus');
      item.crowdLevel = estimate.level;
      await item.save({ session });
      await CrowdReport.create([{ busId: item._id, routeId: item.routeId, source: 'ai_camera',
        level: estimate.level, expiresAt: new Date(Date.now() + 20 * minute) }], { session });
      return item.toObject();
    });
    const result = { ...estimate, busId: String(bus._id), busNumber: bus.busNumber, routeId: String(bus.routeId),
      ...await crowdSnapshot(bus) };
    await publish('bus:occupancy', result);
    await publish('crowding:updated', result);
    ok(res, result);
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
