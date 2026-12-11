import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const nodeEnv = process.env.NODE_ENV || 'development';

export const env = {
  nodeEnv,
  port: Number(process.env.PORT || 4000),
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/ride_hailing',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET || 'dev-only-access-secret-change-me',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || 'dev-only-refresh-secret-change-me',
  jwtAccessExpires: process.env.JWT_ACCESS_EXPIRES || '15m',
  jwtRefreshExpires: process.env.JWT_REFRESH_EXPIRES || '7d',
  exposeDevTokens: process.env.EXPOSE_DEV_TOKENS === 'true' && nodeEnv !== 'production',
  paymentProvider:
    process.env.PAYMENT_PROVIDER || (process.env.STRIPE_SECRET_KEY ? 'stripe' : 'dev'),
  stripeSecretKey: process.env.STRIPE_SECRET_KEY || '',
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET || '',
  googleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY || '',
  resendApiKey: process.env.RESEND_API_KEY || '',
  emailFrom: process.env.EMAIL_FROM || 'RideFlow <noreply@rideflow.local>',
  twilioAccountSid: process.env.TWILIO_ACCOUNT_SID || '',
  twilioAuthToken: process.env.TWILIO_AUTH_TOKEN || '',
  twilioFrom: process.env.TWILIO_FROM || '',
  adminEmail: process.env.ADMIN_EMAIL || 'admin@rideflow.local',
  adminPassword: process.env.ADMIN_PASSWORD || 'ChangeMeAdmin123!',
  adminName: process.env.ADMIN_NAME || 'Platform Admin',
  uploadDir: path.resolve(__dirname, '../../uploads'),
};

export function assertEnv() {
  if (env.nodeEnv !== 'production') return;
  const weak = [env.jwtAccessSecret, env.jwtRefreshSecret].some((secret) =>
    secret.startsWith('dev-only-'),
  );
  if (weak) {
    throw new Error('Set JWT_ACCESS_SECRET and JWT_REFRESH_SECRET before running in production.');
  }
  if (process.env.EXPOSE_DEV_TOKENS === 'true') {
    throw new Error('EXPOSE_DEV_TOKENS must be false in production.');
  }
  if (env.paymentProvider === 'dev') {
    throw new Error('PAYMENT_PROVIDER=dev is not allowed in production.');
  }
}
