import express from 'express';
import { fileURLToPath } from 'node:url';
import getAbsoluteFSPath from 'swagger-ui-dist/absolute-path.js';

const spec = fileURLToPath(new URL('../../docs/openapi.yaml', import.meta.url));
const ui = fileURLToPath(new URL('../docs/', import.meta.url));

export function documentationRoutes(app, config) {
  if (!(config.swaggerEnabled ?? !config.production)) return;
  app.use('/api-docs/ui', express.static(ui, { index: false, redirect: false }));
  app.use('/api-docs/assets', express.static(getAbsoluteFSPath(), { index: false, redirect: false }));

  app.get('/api-docs', (_req, res) => res.type('html').send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>BusMind SL API</title>
  <link rel="stylesheet" href="/api-docs/assets/swagger-ui.css">
  <script defer src="/api-docs/assets/swagger-ui-bundle.js"></script>
  <script defer src="/api-docs/ui/swagger-init.js"></script>
</head>
<body><div id="swagger-ui"></div></body>
</html>`));
  app.get('/api-docs/openapi.yaml', (_req, res, next) => {
    res.type('application/yaml').sendFile(spec, (error) => { if (error) next(error); });
  });
}
