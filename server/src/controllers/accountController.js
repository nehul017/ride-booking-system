import fs from 'fs';
import path from 'path';
import { DriverLocation } from '../models/DriverLocation.js';
import { DriverProfile } from '../models/DriverProfile.js';
import { Payment } from '../models/Payment.js';
import { Payout } from '../models/Payout.js';
import { Ride } from '../models/Ride.js';
import { RiderProfile } from '../models/RiderProfile.js';
import { Vehicle } from '../models/Vehicle.js';
import { Notification } from '../models/Notification.js';
import { SupportTicket } from '../models/SupportTicket.js';
import { Review } from '../models/Review.js';
import { env } from '../config/env.js';
import {
  addDevPaymentMethod,
  listSavedMethods,
  paymentMode,
} from '../services/payment/paymentService.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendOk } from '../utils/apiResponse.js';
import { toPoint } from '../utils/geo.js';
import { parsePage } from '../utils/pagination.js';

const DOC_TYPES = ['license', 'registration', 'insurance', 'photo'];

export const riderProfile = asyncHandler(async (req, res) => {
  const profile = await RiderProfile.findOne({ user: req.user.id });
  sendOk(res, profile);
});

export const addFavorite = asyncHandler(async (req, res) => {
  const profile = await RiderProfile.findOne({ user: req.user.id });
  if (!profile) throw new ApiError(404, 'Rider profile not found');
  profile.favoriteLocations.push({
    label: req.body.label,
    address: req.body.address,
    location: toPoint(req.body.lng, req.body.lat),
  });
  await profile.save();
  sendOk(res, profile.favoriteLocations, undefined, 201);
});

export const removeFavorite = asyncHandler(async (req, res) => {
  const profile = await RiderProfile.findOne({ user: req.user.id });
  profile.favoriteLocations = profile.favoriteLocations.filter(
    (item) => String(item._id) !== req.params.id,
  );
  await profile.save();
  sendOk(res, profile.favoriteLocations);
});

export const paymentMethods = asyncHandler(async (req, res) => {
  sendOk(res, { provider: paymentMode(), methods: await listSavedMethods(req.user.id) });
});

export const addPaymentMethod = asyncHandler(async (req, res) => {
  const methods = await addDevPaymentMethod(req.user.id, req.body);
  sendOk(res, { provider: paymentMode(), methods }, undefined, 201);
});

export const driverProfile = asyncHandler(async (req, res) => {
  const profile = await DriverProfile.findOne({ user: req.user.id }).populate('vehicle');
  const location = await DriverLocation.findOne({ driver: req.user.id });
  sendOk(res, { profile, location });
});

export const saveVehicle = asyncHandler(async (req, res) => {
  const profile = await DriverProfile.findOne({ user: req.user.id });
  if (!profile) throw new ApiError(404, 'Driver profile not found');
  const payload = {
    driver: req.user.id,
    make: req.body.make,
    model: req.body.model,
    year: req.body.year,
    color: req.body.color,
    plate: req.body.plate.toUpperCase(),
    category: req.body.category,
    seats: req.body.seats || (req.body.category === 'suv' ? 6 : 4),
  };
  const vehicle = profile.vehicle
    ? await Vehicle.findOneAndUpdate({ _id: profile.vehicle, driver: req.user.id }, payload, {
        new: true,
      })
    : await Vehicle.create(payload);
  profile.vehicle = vehicle._id;
  if (profile.verificationStatus === 'approved') {
    // Vehicle edits return the driver to pending review when documents or category change.
  }
  await profile.save();
  sendOk(res, vehicle, undefined, profile.vehicle ? 200 : 201);
});

export const uploadDocument = asyncHandler(async (req, res) => {
  const type = req.params.type;
  if (!DOC_TYPES.includes(type)) throw new ApiError(400, 'Unknown document type');
  if (!req.file) throw new ApiError(400, 'File is required');
  const profile = await DriverProfile.findOne({ user: req.user.id });
  if (!profile) throw new ApiError(404, 'Driver profile not found');
  profile.documents[type] = {
    filename: req.file.filename,
    originalName: req.file.originalname,
    mimeType: req.file.mimetype,
    uploadedAt: new Date(),
    status: 'uploaded',
  };
  const uploaded = DOC_TYPES.every((key) => profile.documents[key]?.filename);
  if (uploaded && profile.verificationStatus === 'rejected') profile.verificationStatus = 'pending';
  await profile.save();
  sendOk(res, {
    type,
    status: profile.documents[type].status,
    verificationStatus: profile.verificationStatus,
  });
});

export const downloadDocument = asyncHandler(async (req, res) => {
  const type = req.params.type;
  if (!DOC_TYPES.includes(type)) throw new ApiError(400, 'Unknown document type');
  const profile = await DriverProfile.findOne({ user: req.user.id });
  const doc = profile?.documents?.[type];
  if (!doc?.filename) throw new ApiError(404, 'Document not uploaded');
  const filePath = path.resolve(env.uploadDir, path.basename(doc.filename));
  if (!filePath.startsWith(env.uploadDir) || !fs.existsSync(filePath))
    throw new ApiError(404, 'File missing');
  res.sendFile(filePath);
});

export const setAvailability = asyncHandler(async (req, res) => {
  const profile = await DriverProfile.findOne({ user: req.user.id }).populate('vehicle');
  if (!profile) throw new ApiError(404, 'Driver profile not found');
  if (req.body.online) {
    if (profile.verificationStatus !== 'approved')
      throw new ApiError(403, 'Your account is waiting for admin approval');
    if (!profile.vehicle || profile.vehicle.status !== 'active')
      throw new ApiError(400, 'Add an active vehicle before going online');
    if (req.body.lat == null || req.body.lng == null)
      throw new ApiError(400, 'A current location is required to go online');
    await DriverLocation.findOneAndUpdate(
      { driver: req.user.id },
      { $set: { location: toPoint(req.body.lng, req.body.lat), isOnline: true } },
      { upsert: true },
    );
  } else if (profile.activeRide) {
    throw new ApiError(409, 'Finish or cancel your active ride before going offline');
  } else {
    await DriverLocation.updateOne({ driver: req.user.id }, { $set: { isOnline: false } });
  }
  profile.isOnline = req.body.online;
  await profile.save();
  sendOk(res, { online: profile.isOnline });
});

export const earnings = asyncHandler(async (req, res) => {
  const profile = await DriverProfile.findOne({ user: req.user.id });
  const rides = await Ride.find({ driver: req.user.id, status: 'completed' })
    .sort({ completedAt: -1 })
    .limit(200);
  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfWeek = new Date(startOfDay);
  startOfWeek.setDate(startOfWeek.getDate() - startOfWeek.getDay());
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const sumSince = (date) =>
    rides
      .filter((ride) => ride.completedAt >= date)
      .reduce((total, ride) => total + (ride.finalFare?.driverEarningsCents || 0), 0);
  const payouts = await Payout.find({ driver: req.user.id }).sort({ createdAt: -1 }).limit(20);
  const paidOut = payouts
    .filter((item) => item.status === 'paid')
    .reduce((total, item) => total + item.amountCents, 0);
  sendOk(res, {
    lifetimeEarningsCents: profile?.lifetimeEarningsCents || 0,
    todayCents: sumSince(startOfDay),
    weekCents: sumSince(startOfWeek),
    monthCents: sumSince(startOfMonth),
    paidOutCents: paidOut,
    availableCents: Math.max(
      0,
      (profile?.lifetimeEarningsCents || 0) -
        paidOut -
        payouts.filter((item) => item.status === 'pending').reduce((t, i) => t + i.amountCents, 0),
    ),
    payouts,
    trips: rides.length,
  });
});

export const myReviews = asyncHandler(async (req, res) => {
  const reviews = await Review.find({ reviewee: req.user.id })
    .sort({ createdAt: -1 })
    .limit(50)
    .populate('reviewer', 'firstName');
  sendOk(res, reviews);
});

export const listNotifications = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePage(req.query);
  const [items, total, unread] = await Promise.all([
    Notification.find({ user: req.user.id }).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Notification.countDocuments({ user: req.user.id }),
    Notification.countDocuments({ user: req.user.id, readAt: null }),
  ]);
  sendOk(res, items, { page, limit, total, unread });
});

export const markNotificationRead = asyncHandler(async (req, res) => {
  const item = await Notification.findOneAndUpdate(
    { _id: req.params.id, user: req.user.id },
    { readAt: new Date() },
    { new: true },
  );
  if (!item) throw new ApiError(404, 'Notification not found');
  sendOk(res, item);
});

export const createTicket = asyncHandler(async (req, res) => {
  if (!['rider', 'driver'].includes(req.user.role)) throw new ApiError(403, 'Not available');
  const ticket = await SupportTicket.create({
    user: req.user.id,
    userRole: req.user.role,
    ride: req.body.rideId,
    subject: req.body.subject,
    priority: req.body.priority || 'normal',
    messages: [{ sender: req.user.id, senderRole: req.user.role, body: req.body.body }],
  });
  sendOk(res, ticket, undefined, 201);
});

export const listTickets = asyncHandler(async (req, res) => {
  const filter = req.user.role === 'admin' ? {} : { user: req.user.id };
  if (req.query.status) filter.status = String(req.query.status);
  const tickets = await SupportTicket.find(filter).sort({ updatedAt: -1 }).limit(100);
  sendOk(res, tickets);
});

export const replyTicket = asyncHandler(async (req, res) => {
  const filter = { _id: req.params.id };
  if (req.user.role !== 'admin') filter.user = req.user.id;
  const ticket = await SupportTicket.findOne(filter);
  if (!ticket) throw new ApiError(404, 'Ticket not found');
  ticket.messages.push({
    sender: req.user.id,
    senderRole: req.user.role,
    body: req.body.body,
  });
  if (req.user.role === 'admin' && req.body.status) ticket.status = req.body.status;
  if (req.user.role !== 'admin' && ticket.status === 'resolved') ticket.status = 'open';
  await ticket.save();
  sendOk(res, ticket);
});

export const listMyPayments = asyncHandler(async (req, res) => {
  const filter = req.user.role === 'driver' ? { driver: req.user.id } : { rider: req.user.id };
  const payments = await Payment.find(filter).sort({ createdAt: -1 }).limit(50);
  sendOk(res, payments);
});
