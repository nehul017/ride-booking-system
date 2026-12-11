# Deployment

## Services

- Node.js 20 or newer
- MongoDB 7 with a 2dsphere index on driver locations (created by Mongoose on startup)
- The API serves the built client from `client/dist` when `NODE_ENV=production`

## Production environment

Set every secret in the host environment. Do not deploy the development `.env`.

Required:

- `NODE_ENV=production`
- `MONGODB_URI`
- `CLIENT_ORIGIN` (the public site origin)
- `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` (long random values)
- `PAYMENT_PROVIDER=stripe`
- `STRIPE_SECRET_KEY` (test key until launch, then live)
- `STRIPE_WEBHOOK_SECRET`
- `EXPOSE_DEV_TOKENS` unset or `false`

Optional, and not active until present:

- `GOOGLE_MAPS_API_KEY` and `VITE_GOOGLE_MAPS_API_KEY` (rebuild the client after changing the Vite key)
- `RESEND_API_KEY` and `EMAIL_FROM`
- `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM`

`assertEnv()` refuses to boot production when JWT secrets are still the development defaults, when dev tokens are exposed, or when payments stay on the `dev` provider.

## Build

```bash
npm install --prefix server
npm install --prefix client
npm run build --prefix client
NODE_ENV=production npm start --prefix server
```

Point Stripe webhooks at `https://<host>/api/payments/webhook`. The route reads the raw body and verifies the signature before any payment is marked paid.

## What stays manual

- Driver document review is an admin action.
- Payouts are a ledger. Stripe Connect transfers are not sent, because drivers do not have connected accounts in this build.
- Google Maps and live SMS/email stay inactive until their credentials are set. The app uses an offline US place list, route estimates, and development verification codes instead.
