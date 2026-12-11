import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import morgan from 'morgan';
import swaggerUi from 'swagger-ui-express';
import { parse as parseYaml } from 'yaml';
import { env } from './config/env.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { sanitizeInput } from './middleware/auth.js';
import { handleStripeEvent } from './services/payment/paymentService.js';
import { asyncHandler } from './utils/asyncHandler.js';
import apiRoutes from './routes/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(
    helmet({
      // Google Maps, Stripe.js, and Swagger UI need external or inline scripts.
      // The rest of Helmet stays on. Tighten this policy when those domains are fixed.
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  app.use(cors({ origin: env.clientOrigin, credentials: true }));
  app.use(morgan(env.nodeEnv === 'production' ? 'combined' : 'dev'));
  app.post(
    '/api/payments/webhook',
    express.raw({ type: 'application/json' }),
    asyncHandler(async (req, res) => {
      const event = await handleStripeEvent(req.body, req.headers['stripe-signature']);
      res.json({ received: true, type: event.type });
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use(sanitizeInput);
  app.use(
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 600,
      standardHeaders: true,
      legacyHeaders: false,
    }),
  );

  app.get('/api/health', (_req, res) => {
    res.json({
      success: true,
      data: {
        service: 'ride-hailing-api',
        maps: env.googleMapsApiKey ? 'google' : 'estimated',
        payments: env.paymentProvider === 'stripe' && env.stripeSecretKey ? 'stripe' : 'dev',
        email: env.resendApiKey ? 'resend' : 'unconfigured',
        sms: env.twilioAccountSid ? 'twilio' : 'unconfigured',
      },
    });
  });

  const openapiPath = path.resolve(__dirname, '../../docs/openapi.yaml');
  if (fs.existsSync(openapiPath)) {
    const spec = parseYaml(fs.readFileSync(openapiPath, 'utf8'));
    app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(spec));
  }

  app.use('/api', apiRoutes);

  const clientDist = path.resolve(__dirname, '../../client/dist');
  if (env.nodeEnv === 'production' && fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.use((req, res, next) => {
      if (req.path.startsWith('/api')) return next();
      return res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
