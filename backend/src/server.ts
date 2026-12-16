import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { connectDB } from './config/db';
import { errorHandler } from './middleware/errorHandler';
import { initSentry, sentryErrorHandler } from './config/sentry';
import { httpLogger, log } from './utils/logger';
import { csrfProtection, getCsrfToken } from './middleware/csrf';
import { sanitizeInput } from './middleware/sanitize';

import authRoutes from './routes/auth';
import artisanRoutes from './routes/artisans';
import reviewRoutes from './routes/reviews';
import verificationRoutes from './routes/verification';
import paymentRoutes from './routes/payments';
import warrantyRoutes from './routes/warranty';
import adminRoutes from './routes/admin';
import uploadRoutes from './routes/upload';
import notificationRoutes from './routes/notifications';
import messageRoutes from './routes/messages';
import bookingRoutes from './routes/bookings';
import accountRoutes from './routes/account';
import pushTokenRoutes from './routes/pushTokens';
import contractRoutes from './routes/contracts';
import escrowRoutes from './routes/escrow';
import disputeRoutes from './routes/disputes';
import legalRoutes from './routes/legal';
import priceRoutes from './routes/prices';
import webPushRoutes from './routes/webPush';
import payoutRoutes from './routes/payout';
import merchantRoutes from './routes/merchants';
import productRoutes from './routes/products';
import merchantVerificationRoutes from './routes/merchantVerification';
import materialOrderRoutes from './routes/materialOrders';
import materialEscrowRoutes from './routes/materialEscrow';
import merchantReviewRoutes from './routes/merchantReviews';
import servicesRoutes from './routes/services';
import quotesRoutes from './routes/quotes';
import referralRoutes from './routes/referrals';
import materialsAdvanceRoutes from './routes/materialsAdvance';
import fisseRoutes from './routes/fisse';
import { startDisputeEscalationJob } from './jobs/disputeEscalation';
import { startAutoCertificationJob } from './jobs/autoCertification';
import { startBookingAutoCancelJob } from './jobs/bookingAutoCancel';
import { startMaterialOrderAutoCancelJob } from './jobs/materialOrderAutoCancel';
import { startMaterialAutoConfirmJob } from './jobs/materialAutoConfirm';

const app = express();

// Initialize Sentry (must be first)
initSentry(app);

// Security
app.use(helmet());

// Parse allowed origins from CLIENT_URL (comma-separated) and add defaults
const allowedOrigins = [
  ...(process.env.CLIENT_URL?.split(',').map(url => url.trim()) || ['http://localhost:3000']),
  'https://korrectng.ng',
  'https://www.korrectng.ng',
  'exp://localhost:8081',
];

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (mobile apps, Postman, etc.)
      if (!origin) return callback(null, true);

      // Check exact match or Vercel preview URLs
      const isAllowed =
        allowedOrigins.includes(origin) ||
        origin.endsWith('.vercel.app'); // Allow all Vercel preview deployments

      if (isAllowed) {
        callback(null, true);
      } else {
        callback(new Error(`CORS not allowed for origin: ${origin}`));
      }
    },
    credentials: true,
    exposedHeaders: ['X-Refreshed-Token'],
  })
);

// HTTP request logging
app.use(httpLogger);

// Rate limiting - generous limit for normal usage
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 1000, // 1000 requests per 15 minutes per IP
  message: { success: false, error: 'Too many requests, please try again later' },
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api/', limiter);

// Body parsing - raw body for webhooks
app.use('/api/v1/payments/webhook', express.raw({ type: 'application/json' }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Input sanitization (NoSQL injection + XSS prevention)
app.use(sanitizeInput);

// CSRF Protection (must be after cookieParser)
app.use(csrfProtection);

// CSRF Token endpoint
app.get('/api/v1/csrf-token', getCsrfToken);

// Routes
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/artisans', artisanRoutes);
app.use('/api/v1/reviews', reviewRoutes);
app.use('/api/v1/verification', verificationRoutes);
app.use('/api/v1/payments', paymentRoutes);
app.use('/api/v1/warranty', warrantyRoutes);
app.use('/api/v1/admin', adminRoutes);
app.use('/api/v1/upload', uploadRoutes);
app.use('/api/v1/notifications', notificationRoutes);
app.use('/api/v1/messages', messageRoutes);
app.use('/api/v1/bookings', bookingRoutes);
app.use('/api/v1/account', accountRoutes);
app.use('/api/v1/push-tokens', pushTokenRoutes);
app.use('/api/v1/contracts', contractRoutes);
app.use('/api/v1/escrow', escrowRoutes);
app.use('/api/v1/disputes', disputeRoutes);
app.use('/api/v1/legal', legalRoutes);
app.use('/api/v1/prices', priceRoutes);
app.use('/api/v1/web-push', webPushRoutes);
app.use('/api/v1/payout', payoutRoutes);
app.use('/api/v1/merchants', merchantRoutes);
app.use('/api/v1/products', productRoutes);
app.use('/api/v1/merchant-verification', merchantVerificationRoutes);
app.use('/api/v1/material-orders', materialOrderRoutes);
app.use('/api/v1/material-escrow', materialEscrowRoutes);
app.use('/api/v1/merchant-reviews', merchantReviewRoutes);
app.use('/api/v1/services', servicesRoutes);
app.use('/api/v1/quotes', quotesRoutes);
app.use('/api/v1/referrals', referralRoutes);
app.use('/api/v1/materials-advance', materialsAdvanceRoutes);
app.use('/api/v1/fisse', fisseRoutes);

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Sentry error handler (must be before custom error handler)
app.use(sentryErrorHandler());

// Error handler
app.use(errorHandler);

const PORT = parseInt(process.env.PORT || '5000', 10);
const HOST = '0.0.0.0';

async function start() {
  try {
    console.log(`Starting server on ${HOST}:${PORT}...`);
    await connectDB();
    console.log('Database connected, starting HTTP server...');

    app.listen(PORT, HOST, () => {
      console.log(`Server listening on ${HOST}:${PORT}`);
      log.info(`Server running on port ${PORT}`, { port: PORT, env: process.env.NODE_ENV });

      // Start background jobs
      startDisputeEscalationJob();
      startAutoCertificationJob();
      startBookingAutoCancelJob();
      startMaterialOrderAutoCancelJob();
      startMaterialAutoConfirmJob();
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

start();

export default app;
