import path from 'path';
import { Router } from 'express';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { env } from '../config/env.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import * as auth from '../controllers/authController.js';
import * as rides from '../controllers/rideController.js';
import * as account from '../controllers/accountController.js';
import * as admin from '../controllers/adminController.js';
import {
  availabilitySchema,
  cancelSchema,
  couponSchema,
  createRideSchema,
  decisionSchema,
  devCardSchema,
  estimateSchema,
  favoriteSchema,
  fareUpdateSchema,
  forgotSchema,
  idParam,
  locationSchema,
  loginSchema,
  messageSchema,
  payoutSchema,
  phoneSchema,
  pinSchema,
  profileSchema,
  registerSchema,
  resetSchema,
  reviewSchema,
  settingsSchema,
  ticketSchema,
  vehicleSchema,
  verifyPhoneSchema,
  emailTokenSchema,
} from '../validators/schemas.js';

const router = Router();
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
});

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, env.uploadDir),
    filename: (req, file, cb) => {
      const ext = path
        .extname(file.originalname || '')
        .toLowerCase()
        .replace(/[^.a-z0-9]/g, '');
      cb(null, `${req.user.id}-${file.fieldname}-${Date.now()}${ext || ''}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    if (!allowed.includes(file.mimetype)) return cb(new Error('Upload a JPG, PNG, WEBP, or PDF'));
    return cb(null, true);
  },
});

const ticketReplySchema = z.object({
  params: z.object({ id: z.string().regex(/^[a-f\d]{24}$/i) }),
  body: z.object({
    body: z.string().trim().min(1).max(2000),
    status: z.enum(['open', 'pending', 'resolved']).optional(),
  }),
});

const statusSchema = z.object({
  params: z.object({ id: z.string().regex(/^[a-f\d]{24}$/i) }),
  body: z.object({ status: z.enum(['active', 'suspended']) }),
});

const vehicleStatusSchema = z.object({
  params: z.object({ id: z.string().regex(/^[a-f\d]{24}$/i) }),
  body: z.object({ status: z.enum(['active', 'suspended']) }),
});

const refundSchema = z.object({
  params: z.object({ id: z.string().regex(/^[a-f\d]{24}$/i) }),
  body: z.object({
    amountCents: z.number().int().min(1).optional(),
    note: z.string().max(300).optional(),
  }),
});

const payoutStatusSchema = z.object({
  params: z.object({ id: z.string().regex(/^[a-f\d]{24}$/i) }),
  body: z.object({ status: z.enum(['paid', 'rejected']) }),
});

router.use('/auth', authLimiter);
router.post('/auth/register', validate(registerSchema), auth.register);
router.post('/auth/login', validate(loginSchema), auth.login);
router.post('/auth/refresh', auth.refresh);
router.post('/auth/logout', auth.logout);
router.post('/auth/verify-email', validate(emailTokenSchema), auth.verifyEmail);
router.post('/auth/forgot-password', validate(forgotSchema), auth.forgotPassword);
router.post('/auth/reset-password', validate(resetSchema), auth.resetPassword);
router.get('/auth/me', requireAuth, auth.me);
router.patch('/auth/me', requireAuth, validate(profileSchema), auth.updateProfile);
router.post('/auth/phone/request', requireAuth, validate(phoneSchema), auth.requestPhoneOtp);
router.post('/auth/phone/verify', requireAuth, validate(verifyPhoneSchema), auth.verifyPhone);

router.get('/locations/search', rides.searchLocations);
router.post('/fares/estimate', requireAuth, validate(estimateSchema), rides.estimateFare);
router.get('/fares', requireAuth, admin.listFares);

router.post(
  '/rides',
  requireAuth,
  requireRole('rider'),
  validate(createRideSchema),
  rides.createRide,
);
router.get('/rides', requireAuth, rides.listRides);
router.get('/rides/active', requireAuth, requireRole('rider', 'driver'), rides.getActiveRide);
router.get('/rides/:id', requireAuth, validate(idParam), rides.getRide);
router.post('/rides/:id/cancel', requireAuth, validate(cancelSchema), rides.cancel);
router.post(
  '/rides/:id/accept',
  requireAuth,
  requireRole('driver'),
  validate(idParam),
  rides.accept,
);
router.post(
  '/rides/:id/reject',
  requireAuth,
  requireRole('driver'),
  validate(idParam),
  rides.reject,
);
router.post(
  '/rides/:id/arrived',
  requireAuth,
  requireRole('driver'),
  validate(idParam),
  rides.arrived,
);
router.post(
  '/rides/:id/start',
  requireAuth,
  requireRole('driver'),
  validate(pinSchema),
  rides.start,
);
router.post(
  '/rides/:id/complete',
  requireAuth,
  requireRole('driver'),
  validate(idParam),
  rides.complete,
);
router.post('/rides/:id/messages', requireAuth, validate(messageSchema), rides.message);
router.post('/rides/:id/call-request', requireAuth, validate(idParam), rides.callRequest);

router.get('/riders/me', requireAuth, requireRole('rider'), account.riderProfile);
router.post(
  '/riders/favorites',
  requireAuth,
  requireRole('rider'),
  validate(favoriteSchema),
  account.addFavorite,
);
router.delete('/riders/favorites/:id', requireAuth, requireRole('rider'), account.removeFavorite);

router.get('/drivers/offers', requireAuth, requireRole('driver'), rides.pendingOffers);
router.get('/drivers/me', requireAuth, requireRole('driver'), account.driverProfile);
router.put(
  '/drivers/vehicle',
  requireAuth,
  requireRole('driver'),
  validate(vehicleSchema),
  account.saveVehicle,
);
router.post(
  '/drivers/documents/:type',
  requireAuth,
  requireRole('driver'),
  upload.single('file'),
  account.uploadDocument,
);
router.get(
  '/drivers/documents/:type',
  requireAuth,
  requireRole('driver'),
  account.downloadDocument,
);
router.post(
  '/drivers/availability',
  requireAuth,
  requireRole('driver'),
  validate(availabilitySchema),
  account.setAvailability,
);
router.post(
  '/drivers/location',
  requireAuth,
  requireRole('driver'),
  validate(locationSchema),
  rides.updateLocation,
);
router.get('/drivers/earnings', requireAuth, requireRole('driver'), account.earnings);
router.get('/drivers/reviews', requireAuth, requireRole('driver'), account.myReviews);

router.get('/payments/methods', requireAuth, requireRole('rider'), account.paymentMethods);
router.post(
  '/payments/methods',
  requireAuth,
  requireRole('rider'),
  validate(devCardSchema),
  account.addPaymentMethod,
);
router.get('/payments', requireAuth, account.listMyPayments);
router.post(
  '/payments/:id/confirm-dev',
  requireAuth,
  requireRole('rider'),
  validate(idParam),
  rides.confirmPayment,
);
router.get('/payments/:id', requireAuth, validate(idParam), rides.getReceipt);

router.post(
  '/reviews',
  requireAuth,
  requireRole('rider', 'driver'),
  validate(reviewSchema),
  rides.createReview,
);
router.get('/notifications', requireAuth, account.listNotifications);
router.post('/notifications/:id/read', requireAuth, account.markNotificationRead);

router.post(
  '/support',
  requireAuth,
  requireRole('rider', 'driver'),
  validate(ticketSchema),
  account.createTicket,
);
router.get('/support', requireAuth, account.listTickets);
router.post('/support/:id/messages', requireAuth, validate(ticketReplySchema), account.replyTicket);

router.get('/admin/overview', requireAuth, requireRole('admin'), admin.overview);
router.get('/admin/analytics', requireAuth, requireRole('admin'), admin.analytics);
router.get('/admin/users/:role', requireAuth, requireRole('admin'), admin.listUsers);
router.patch(
  '/admin/users/:id/status',
  requireAuth,
  requireRole('admin'),
  validate(statusSchema),
  admin.setUserStatus,
);
router.get('/admin/drivers', requireAuth, requireRole('admin'), admin.listDrivers);
router.post(
  '/admin/drivers/:id/verification',
  requireAuth,
  requireRole('admin'),
  validate(decisionSchema),
  admin.decideDriver,
);
router.get(
  '/admin/drivers/:id/documents/:type',
  requireAuth,
  requireRole('admin'),
  admin.adminDocument,
);
router.get('/admin/vehicles', requireAuth, requireRole('admin'), admin.listVehicles);
router.patch(
  '/admin/vehicles/:id',
  requireAuth,
  requireRole('admin'),
  validate(vehicleStatusSchema),
  admin.setVehicleStatus,
);
router.get('/admin/rides', requireAuth, requireRole('admin'), admin.listRides);
router.get(
  '/admin/rides/:id',
  requireAuth,
  requireRole('admin'),
  validate(idParam),
  admin.adminRide,
);
router.get('/admin/live', requireAuth, requireRole('admin'), admin.liveMap);
router.patch(
  '/admin/fares/:category',
  requireAuth,
  requireRole('admin'),
  validate(fareUpdateSchema),
  admin.updateFare,
);
router.get('/admin/settings', requireAuth, requireRole('admin'), admin.getPlatformSettings);
router.patch(
  '/admin/settings',
  requireAuth,
  requireRole('admin'),
  validate(settingsSchema),
  admin.updatePlatformSettings,
);
router.get('/admin/coupons', requireAuth, requireRole('admin'), admin.listCoupons);
router.post(
  '/admin/coupons',
  requireAuth,
  requireRole('admin'),
  validate(couponSchema),
  admin.createCoupon,
);
router.patch(
  '/admin/coupons/:id',
  requireAuth,
  requireRole('admin'),
  validate(idParam),
  admin.updateCoupon,
);
router.get('/admin/payments', requireAuth, requireRole('admin'), admin.listPayments);
router.post(
  '/admin/payments/:id/refund',
  requireAuth,
  requireRole('admin'),
  validate(refundSchema),
  admin.refund,
);
router.get('/admin/payouts', requireAuth, requireRole('admin'), admin.listPayouts);
router.post(
  '/admin/payouts',
  requireAuth,
  requireRole('admin'),
  validate(payoutSchema),
  admin.createPayout,
);
router.patch(
  '/admin/payouts/:id',
  requireAuth,
  requireRole('admin'),
  validate(payoutStatusSchema),
  admin.markPayout,
);
router.get('/admin/reviews', requireAuth, requireRole('admin'), admin.listReviews);
router.get('/admin/audit-logs', requireAuth, requireRole('admin'), admin.listAudit);
router.get('/admin/reports/rides.csv', requireAuth, requireRole('admin'), admin.exportRides);

export default router;
