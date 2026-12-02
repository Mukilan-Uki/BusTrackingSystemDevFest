import express from 'express';

const app = express();

app.use(express.json());

app.get('/health', (_req, res) => {
  res.status(200).json({
    success: true,
    service: 'busmind-sl-server',
    status: 'ok'
  });
});

export default app;
