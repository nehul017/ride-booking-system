import fs from 'fs';
import path from 'path';
import { AuditLog } from '../models/AuditLog.js';
import { Coupon } from '../models/Coupon.js';
import { DriverLocation } from '../models/DriverLocation.js';
import { DriverProfile } from '../models/DriverProfile.js';
import { FareConfiguration } from '../models/FareConfiguration.js';
import { Payment } from '../models/Payment.js';
import { Payout } from '../models/Payout.js';
import { getSettings, PlatformSettings } from '../models/PlatformSettings.js';
import { Review } from '../models/Review.js';
import { Ride } from '../models/Ride.js';
import { User } from '../models/User.js';
import { Vehicle } from '../models/Vehicle.js';
import { env } from '../config/env.js';
import { audit } from '../services/audit.js';
import { notify } from '../services/notification/notificationService.js';
import { refundPayment } from '../services/payment/paymentService.js';
import { presentRide } from '../services/ride/rideService.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendOk } from '../utils/apiResponse.js';
import { parsePage } from '../utils/pagination.js';

export const overview = asyncHandler(async (_req, res) => {
  const [
    riders,
    drivers,
    activeDrivers,
    pendingDrivers,
    rides,
    ongoing,
    completed,
    cancelled,
    payments,
    settings,
  ] = await Promise.all([
    User.countDocuments({ role: 'rider' }),
    User.countDocuments({ role: 'driver' }),
    DriverProfile.countDocuments({ isOnline: true, verificationStatus: 'approved' }),
    DriverProfile.countDocuments({ verificationStatus: 'pending' }),
    Ride.countDocuments(),
    Ride.countDocuments({ status: { $in: ['searching', 'accepted', 'arrived', 'in_progress'] } }),
    Ride.countDocuments({ status: 'completed' }),
    Ride.countDocuments({ status: 'cancelled' }),
    Payment.aggregate([
      { $match: { status: 'paid' } },
      { $group: { _id: null, total: { $sum: '$amountCents' }, count: { $sum: 1 } } },
    ]),
    getSettings(),
  ]);
  const paid = payments[0]?.total || 0;
  const commission = await Ride.aggregate([
    { $match: { status: 'completed', paymentStatus: { $in: ['paid', 'waived'] } } },
    { $group: { _id: null, total: { $sum: '$finalFare.commissionCents' } } },
  ]);
  const recent = await Ride.find()
    .sort({ createdAt: -1 })
    .limit(8)
    .populate('rider', 'firstName lastName');
  sendOk(res, {
    riders,
    drivers,
    activeDrivers,
    pendingDrivers,
    rides,
    ongoing,
    completed,
    cancelled,
    revenueCents: paid,
    commissionCents: commission[0]?.total || 0,
    currency: settings.currency,
    recent,
  });
});

export const analytics = asyncHandler(async (_req, res) => {
  const since = new Date();
  since.setDate(since.getDate() - 13);
  since.setHours(0, 0, 0, 0);
  const rows = await Ride.aggregate([
    { $match: { createdAt: { $gte: since } } },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
        rides: { $sum: 1 },
        completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
        revenueCents: {
          $sum: {
            $cond: [
              { $eq: ['$status', 'completed'] },
              { $ifNull: ['$finalFare.totalCents', 0] },
              0,
            ],
          },
        },
      },
    },
    { $sort: { _id: 1 } },
  ]);
  sendOk(res, rows);
});

export const listUsers = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePage(req.query);
  const role = req.params.role;
  const filter = { role };
  if (req.query.q) {
    const q = String(req.query.q).trim();
    filter.$or = [
      { email: new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') },
      { firstName: new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') },
      { lastName: new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') },
    ];
  }
  const [items, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    User.countDocuments(filter),
  ]);
  sendOk(res, items, { page, limit, total });
});

export const setUserStatus = asyncHandler(async (req, res) => {
  const user = await User.findOne({ _id: req.params.id, role: { $in: ['rider', 'driver'] } });
  if (!user) throw new ApiError(404, 'User not found');
  user.status = req.body.status;
  await user.save();
  if (user.role === 'driver' && req.body.status === 'suspended') {
    await DriverProfile.updateOne(
      { user: user._id },
      { isOnline: false, verificationStatus: 'suspended' },
    );
    await DriverLocation.updateOne({ driver: user._id }, { isOnline: false });
  }
  await audit(req, 'user.status', 'User', user._id, { status: user.status });
  sendOk(res, user);
});

export const listDrivers = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePage(req.query);
  const filter = {};
  if (req.query.verificationStatus)
    filter.verificationStatus = String(req.query.verificationStatus);
  const [items, total] = await Promise.all([
    DriverProfile.find(filter)
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('user', 'firstName lastName email phone status')
      .populate('vehicle'),
    DriverProfile.countDocuments(filter),
  ]);
  sendOk(res, items, { page, limit, total });
});

export const decideDriver = asyncHandler(async (req, res) => {
  const profile = await DriverProfile.findOne({ user: req.params.id });
  if (!profile) throw new ApiError(404, 'Driver not found');
  if (req.body.decision === 'approved') {
    const docs = ['license', 'registration', 'insurance', 'photo'];
    const ready = docs.every((key) => profile.documents[key]?.filename);
    if (!ready || !profile.vehicle)
      throw new ApiError(400, 'Vehicle and all documents are required before approval');
    docs.forEach((key) => {
      profile.documents[key].status = 'approved';
    });
  }
  profile.verificationStatus = req.body.decision;
  profile.rejectionReason = req.body.reason || '';
  if (req.body.decision !== 'approved') profile.isOnline = false;
  await profile.save();
  await notify(profile.user, {
    type: 'driver.verification',
    title: `Application ${req.body.decision}`,
    body: req.body.reason || `Your driver application is ${req.body.decision}.`,
    data: { status: req.body.decision },
  });
  await audit(req, 'driver.verification', 'DriverProfile', profile._id, req.body);
  sendOk(res, profile);
});

export const adminDocument = asyncHandler(async (req, res) => {
  const profile = await DriverProfile.findOne({ user: req.params.id });
  const doc = profile?.documents?.[req.params.type];
  if (!doc?.filename) throw new ApiError(404, 'Document not found');
  const filePath = path.resolve(env.uploadDir, path.basename(doc.filename));
  if (!fs.existsSync(filePath)) throw new ApiError(404, 'File missing');
  res.sendFile(filePath);
});

export const listVehicles = asyncHandler(async (req, res) => {
  const vehicles = await Vehicle.find()
    .sort({ createdAt: -1 })
    .limit(200)
    .populate('driver', 'firstName lastName email');
  sendOk(res, vehicles);
});

export const setVehicleStatus = asyncHandler(async (req, res) => {
  const vehicle = await Vehicle.findByIdAndUpdate(
    req.params.id,
    { status: req.body.status },
    { new: true },
  );
  if (!vehicle) throw new ApiError(404, 'Vehicle not found');
  await audit(req, 'vehicle.status', 'Vehicle', vehicle._id, { status: vehicle.status });
  sendOk(res, vehicle);
});

export const listRides = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePage(req.query);
  const filter = {};
  if (req.query.status) filter.status = String(req.query.status);
  const [items, total] = await Promise.all([
    Ride.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('rider', 'firstName lastName')
      .populate('driver', 'firstName lastName'),
    Ride.countDocuments(filter),
  ]);
  sendOk(res, items, { page, limit, total });
});

export const adminRide = asyncHandler(async (req, res) => {
  const ride = await Ride.findById(req.params.id);
  if (!ride) throw new ApiError(404, 'Ride not found');
  sendOk(res, await presentRide(ride, req.user));
});

export const liveMap = asyncHandler(async (_req, res) => {
  const [drivers, rides] = await Promise.all([
    DriverLocation.find({ isOnline: true }).populate({
      path: 'driver',
      select: 'firstName lastName',
    }),
    Ride.find({ status: { $in: ['searching', 'accepted', 'arrived', 'in_progress'] } })
      .populate('rider', 'firstName')
      .populate('driver', 'firstName'),
  ]);
  sendOk(res, {
    drivers: drivers.map((item) => ({
      driverId: item.driver?._id,
      name: item.driver ? `${item.driver.firstName} ${item.driver.lastName}` : 'Driver',
      lat: item.location.coordinates[1],
      lng: item.location.coordinates[0],
      heading: item.heading,
      updatedAt: item.updatedAt,
    })),
    rides,
  });
});

export const listFares = asyncHandler(async (_req, res) => {
  sendOk(res, await FareConfiguration.find().sort({ baseFareCents: 1 }));
});

export const updateFare = asyncHandler(async (req, res) => {
  const fare = await FareConfiguration.findOneAndUpdate(
    { category: req.params.category },
    req.body,
    { new: true },
  );
  if (!fare) throw new ApiError(404, 'Category not found');
  await audit(req, 'fare.update', 'FareConfiguration', fare._id, req.body);
  sendOk(res, fare);
});

export const getPlatformSettings = asyncHandler(async (_req, res) => {
  sendOk(res, await getSettings());
});

export const updatePlatformSettings = asyncHandler(async (req, res) => {
  const settings = await PlatformSettings.findOneAndUpdate({ key: 'default' }, req.body, {
    new: true,
    upsert: true,
  });
  await audit(req, 'settings.update', 'PlatformSettings', settings._id, req.body);
  sendOk(res, settings);
});

export const listCoupons = asyncHandler(async (_req, res) => {
  sendOk(res, await Coupon.find().sort({ createdAt: -1 }));
});

export const createCoupon = asyncHandler(async (req, res) => {
  const coupon = await Coupon.create({ ...req.body, code: req.body.code.toUpperCase() });
  await audit(req, 'coupon.create', 'Coupon', coupon._id, { code: coupon.code });
  sendOk(res, coupon, undefined, 201);
});

export const updateCoupon = asyncHandler(async (req, res) => {
  const coupon = await Coupon.findByIdAndUpdate(req.params.id, req.body, { new: true });
  if (!coupon) throw new ApiError(404, 'Coupon not found');
  sendOk(res, coupon);
});

export const listPayments = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePage(req.query);
  const filter = {};
  if (req.query.status) filter.status = String(req.query.status);
  const [items, total] = await Promise.all([
    Payment.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Payment.countDocuments(filter),
  ]);
  sendOk(res, items, { page, limit, total });
});

export const refund = asyncHandler(async (req, res) => {
  const payment = await Payment.findById(req.params.id);
  if (!payment) throw new ApiError(404, 'Payment not found');
  const result = await refundPayment(payment, req.body.amountCents, req.body.note);
  await audit(req, 'payment.refund', 'Payment', payment._id, { amountCents: req.body.amountCents });
  sendOk(res, result.payment);
});

export const listPayouts = asyncHandler(async (_req, res) => {
  const payouts = await Payout.find()
    .sort({ createdAt: -1 })
    .limit(100)
    .populate('driver', 'firstName lastName email');
  sendOk(res, payouts);
});

export const createPayout = asyncHandler(async (req, res) => {
  const profile = await DriverProfile.findOne({ user: req.body.driverId });
  if (!profile) throw new ApiError(404, 'Driver not found');
  const payout = await Payout.create({
    driver: req.body.driverId,
    amountCents: req.body.amountCents,
    note: req.body.note,
    status: 'pending',
  });
  await audit(req, 'payout.create', 'Payout', payout._id, { amountCents: payout.amountCents });
  sendOk(res, payout, undefined, 201);
});

export const markPayout = asyncHandler(async (req, res) => {
  const payout = await Payout.findById(req.params.id);
  if (!payout) throw new ApiError(404, 'Payout not found');
  payout.status = req.body.status;
  payout.processedBy = req.user.id;
  payout.processedAt = new Date();
  await payout.save();
  await notify(payout.driver, {
    type: 'payout.updated',
    title: `Payout ${payout.status}`,
    body: `$${(payout.amountCents / 100).toFixed(2)} is ${payout.status}.`,
    data: { payoutId: String(payout._id) },
  });
  sendOk(res, payout);
});

export const listReviews = asyncHandler(async (_req, res) => {
  const reviews = await Review.find()
    .sort({ createdAt: -1 })
    .limit(100)
    .populate('reviewer', 'firstName lastName')
    .populate('reviewee', 'firstName lastName');
  sendOk(res, reviews);
});

export const listAudit = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePage(req.query);
  const [items, total] = await Promise.all([
    AuditLog.find()
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('actor', 'firstName lastName email role'),
    AuditLog.countDocuments(),
  ]);
  sendOk(res, items, { page, limit, total });
});

export const exportRides = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.from || req.query.to) {
    filter.createdAt = {};
    if (req.query.from) filter.createdAt.$gte = new Date(String(req.query.from));
    if (req.query.to) filter.createdAt.$lte = new Date(String(req.query.to));
  }
  const rides = await Ride.find(filter)
    .sort({ createdAt: -1 })
    .limit(5000)
    .populate('rider', 'email')
    .populate('driver', 'email');
  const header =
    'id,createdAt,status,category,rider,driver,distanceMeters,totalCents,paymentStatus';
  const lines = rides.map((ride) =>
    [
      ride.id,
      ride.createdAt.toISOString(),
      ride.status,
      ride.category,
      ride.rider?.email || '',
      ride.driver?.email || '',
      ride.actualDistanceMeters || ride.distanceMeters,
      ride.finalFare?.totalCents || ride.estimate?.totalCents || 0,
      ride.paymentStatus,
    ].join(','),
  );
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="rides.csv"');
  res.send([header, ...lines].join('\n'));
});
