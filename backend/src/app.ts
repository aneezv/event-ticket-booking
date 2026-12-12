import cors from 'cors';
import express, { Express, NextFunction, Request, Response } from 'express';
import authRouter from './routes/auth.routes.js';
import bookingRouter from './routes/booking.routes.js';
import eventRouter from './routes/event.routes.js';

const app: Express = express();
const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins,
    allowedHeaders: ['Content-Type', 'Authorization'],
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  }),
);
app.use(express.json());

// Health check endpoint
app.get('/health', (_req: Request, res: Response) => {
  res.status(200).json({ status: 'ok' });
});

app.use('/api/auth', authRouter);
app.use('/api/events', eventRouter);
app.use('/api/bookings', bookingRouter);

// 404 handler for unmatched routes
app.use((_req: Request, res: Response) => {
  res.status(404).json({ error: 'Route not found' });
});

// Global error handler (never leak stack traces)
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  const statusCode =
    'statusCode' in err && typeof err.statusCode === 'number'
      ? err.statusCode
      : 500;

  const message = statusCode === 500 ? 'Internal server error' : err.message;
  res.status(statusCode).json({ error: message });
});

export default app;
