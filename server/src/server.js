import http from 'http';
import { createApp } from './app.js';
import { connectDb } from './config/db.js';
import { assertEnv, env } from './config/env.js';
import { expireOffers, bindDispatchIo } from './services/dispatch/dispatchService.js';
import { bindNotificationIo } from './services/notification/notificationService.js';
import { bindPaymentIo } from './services/payment/paymentService.js';
import { bindRideIo } from './services/ride/rideService.js';
import { bindTrackingIo } from './services/tracking/trackingService.js';
import { initSocket } from './sockets/index.js';
import fs from 'fs';

assertEnv();
if (!fs.existsSync(env.uploadDir)) fs.mkdirSync(env.uploadDir, { recursive: true });

const app = createApp();
const server = http.createServer(app);
const io = initSocket(server);
bindDispatchIo(io);
bindNotificationIo(io);
bindPaymentIo(io);
bindRideIo(io);
bindTrackingIo(io);

connectDb()
  .then(() => {
    setInterval(() => {
      expireOffers().catch((error) => console.error('Dispatch tick failed', error));
    }, 5000);
    server.listen(env.port, () => {
      console.log(`API listening on http://localhost:${env.port}`);
      console.log(`OpenAPI docs at http://localhost:${env.port}/api/docs`);
    });
  })
  .catch((error) => {
    console.error('Failed to start server', error);
    process.exit(1);
  });
