import { Coupon } from '../../models/Coupon.js';
import { DriverProfile } from '../../models/DriverProfile.js';
import { Ride, ACTIVE_RIDE_STATUSES } from '../../models/Ride.js';
import { User } from '../../models/User.js';
import { ApiError } from '../../utils/ApiError.js';
import { pathDistanceMeters, toPoint } from '../../utils/geo.js';
import { otpMatches } from '../../utils/tokens.js';
import { driverCardFor, releaseDriver } from '../dispatch/dispatchService.js';
import { quoteCategory } from '../fare/fareService.js';
import { notify } from '../notification/notificationService.js';
import { createRidePayment } from '../payment/paymentService.js';
import { assertTransition, driverCanCancel, riderCanCancel } from './rideState.js';

let ioRef = null;

export function bindRideIo(io) {
  ioRef = io;
}

function emitRide(ride, event, payload) {
  ioRef?.to(`ride:${ride._id}`).emit(event, payload);
  ioRef?.to(`user:${ride.rider}`).emit(event, payload);
  if (ride.driver) ioRef?.to(`user:${ride.driver}`).emit(event, payload);
  ioRef
    ?.to('admin:live')
    .emit('admin:live-ride-update', { rideId: String(ride._id), status: ride.status, ...payload });
}

export async function presentRide(ride, viewer, { includePin = false } = {}) {
  const fresh = await Ride.findById(ride._id || ride)
    .select(includePin ? '+startPin' : '')
    .populate('rider', 'firstName lastName')
    .populate('driver', 'firstName lastName')
    .populate('vehicle', 'make model color plate category');
  if (!fresh) throw new ApiError(404, 'Ride not found');

  const riderId = String(fresh.rider._id);
  const driverId = fresh.driver ? String(fresh.driver._id) : null;
  const allowed =
    viewer.role === 'admin' ||
    (viewer.role === 'rider' && viewer.id === riderId) ||
    (viewer.role === 'driver' && viewer.id === driverId);
  if (!allowed) throw new ApiError(403, 'You cannot view this ride');

  const data = fresh.toObject();
  delete data.otpHash;
  if (!(
    viewer.role === 'rider' &&
    viewer.id === riderId &&
    ['accepted', 'arrived'].includes(fresh.status)
  )) {
    delete data.startPin;
  }
  if (viewer.role !== 'admin') delete data.offers;
  if (fresh.driver) data.driverCard = await driverCardFor(fresh);
  data.rider = { id: riderId, firstName: fresh.rider.firstName };
  if (viewer.role === 'driver') delete data.rider.lastName;
  return data;
}

export async function createRideForRider({
  riderId,
  pickup,
  destination,
  route,
  category,
  couponCode,
}) {
  const existing = await Ride.findOne({ rider: riderId, status: { $in: ACTIVE_RIDE_STATUSES } });
  if (existing) throw new ApiError(409, 'You already have an active ride');

  const quote = await quoteCategory({
    category,
    distanceMeters: route.distanceMeters,
    durationSeconds: route.durationSeconds,
    couponCode,
  });

  let appliedCoupon = null;
  if (quote.fare.couponCode && quote.coupon) {
    appliedCoupon = await Coupon.findOneAndUpdate(
      { _id: quote.coupon._id, active: true, usedCount: { $lt: quote.coupon.usageLimit } },
      { $inc: { usedCount: 1 } },
      { new: true },
    );
    if (!appliedCoupon) throw new ApiError(400, 'Promo code has reached its usage limit');
  }

  const ride = await Ride.create({
    rider: riderId,
    pickup: { address: pickup.address, location: toPoint(pickup.lng, pickup.lat) },
    destination: {
      address: destination.address,
      location: toPoint(destination.lng, destination.lat),
    },
    category,
    status: 'searching',
    distanceMeters: route.distanceMeters,
    durationSeconds: route.durationSeconds,
    routePath: route.path,
    estimate: quote.fare,
    coupon: appliedCoupon?._id,
    timeline: [{ status: 'searching', at: new Date(), actor: riderId, note: 'Ride requested' }],
  });
  return ride;
}

export async function cancelRide({ rideId, actor, reason }) {
  const ride = await Ride.findById(rideId);
  if (!ride) throw new ApiError(404, 'Ride not found');
  const isRider = actor.role === 'rider' && String(ride.rider) === actor.id;
  const isDriver = actor.role === 'driver' && String(ride.driver) === actor.id;
  const isAdmin = actor.role === 'admin';
  if (!isRider && !isDriver && !isAdmin) throw new ApiError(403, 'You cannot cancel this ride');
  if (isRider && !riderCanCancel(ride.status))
    throw new ApiError(409, 'This ride can no longer be cancelled');
  if (isDriver && !driverCanCancel(ride.status))
    throw new ApiError(409, 'This ride can no longer be cancelled');
  if (!reason || reason.trim().length < 3)
    throw new ApiError(400, 'A cancellation reason is required');

  assertTransition(ride.status, 'cancelled');
  const previous = ride.status;
  const pendingDrivers = ride.offers
    .filter((offer) => offer.status === 'pending')
    .map((offer) => offer.driver);
  ride.status = 'cancelled';
  ride.cancelReason = reason.trim();
  ride.cancelledBy = isAdmin ? 'admin' : isDriver ? 'driver' : 'rider';
  ride.cancelledAt = new Date();
  ride.offers.forEach((offer) => {
    if (offer.status === 'pending') offer.status = 'lost';
  });
  ride.timeline.push({ status: 'cancelled', at: new Date(), actor: actor.id, note: reason.trim() });
  await ride.save();

  if (ride.driver) await releaseDriver(ride.driver);
  if (ride.coupon && ride.paymentStatus !== 'paid') {
    await Coupon.updateOne(
      { _id: ride.coupon, usedCount: { $gt: 0 } },
      { $inc: { usedCount: -1 } },
    );
  }
  for (const driverId of pendingDrivers) {
    ioRef
      ?.to(`user:${driverId}`)
      .emit('driver:ride-closed', { rideId: String(ride._id), reason: 'cancelled' });
  }

  let payment = null;
  const fee = ride.estimate?.cancellationFeeCents || 0;
  if (isRider && ['accepted', 'arrived'].includes(previous) && fee > 0) {
    const result = await createRidePayment(ride, {
      kind: 'cancellation',
      amountCents: fee,
      breakdown: { cancellationFeeCents: fee, currency: 'usd' },
    });
    payment = result;
  }

  emitRide(ride, 'ride:cancelled', {
    rideId: String(ride._id),
    cancelledBy: ride.cancelledBy,
    reason: ride.cancelReason,
  });
  const notifyUser = isRider ? ride.driver : ride.rider;
  if (notifyUser) {
    await notify(notifyUser, {
      type: 'ride.cancelled',
      title: 'Ride cancelled',
      body: reason.trim(),
      data: { rideId: String(ride._id) },
    });
  }
  return { ride, payment };
}

export async function markArrived(rideId, driverId) {
  const ride = await Ride.findOne({ _id: rideId, driver: driverId });
  if (!ride) throw new ApiError(404, 'Ride not found');
  assertTransition(ride.status, 'arrived');
  ride.status = 'arrived';
  ride.arrivedAt = new Date();
  ride.timeline.push({ status: 'arrived', at: new Date(), actor: driverId });
  await ride.save();
  emitRide(ride, 'ride:driver-arrived', { rideId: String(ride._id) });
  await notify(ride.rider, {
    type: 'ride.arrived',
    title: 'Your driver has arrived',
    body: 'Share your trip PIN so the driver can start the ride.',
    data: { rideId: String(ride._id) },
  });
  return ride;
}

export async function startTrip(rideId, driverId, pin) {
  const ride = await Ride.findOne({ _id: rideId, driver: driverId }).select('+otpHash +startPin');
  if (!ride) throw new ApiError(404, 'Ride not found');
  assertTransition(ride.status, 'in_progress');
  if (!otpMatches(pin, ride.otpHash)) throw new ApiError(400, 'Trip PIN is incorrect');
  ride.status = 'in_progress';
  ride.startedAt = new Date();
  ride.otpHash = undefined;
  ride.startPin = undefined;
  ride.timeline.push({ status: 'in_progress', at: new Date(), actor: driverId });
  await ride.save();
  emitRide(ride, 'ride:started', { rideId: String(ride._id) });
  return ride;
}

export async function completeTrip(rideId, driverId) {
  const ride = await Ride.findOne({ _id: rideId, driver: driverId }).populate('rider', 'firstName');
  if (!ride) throw new ApiError(404, 'Ride not found');
  assertTransition(ride.status, 'completed');

  const trailPath = ride.trail
    .map((point) => point.coordinates)
    .filter((pair) => pair?.length === 2);
  const actualDistance =
    trailPath.length > 1 ? Math.round(pathDistanceMeters(trailPath)) : ride.distanceMeters;
  const actualDuration = ride.startedAt
    ? Math.max(60, Math.round((Date.now() - ride.startedAt.getTime()) / 1000))
    : ride.durationSeconds;

  const quote = await quoteCategory({
    category: ride.category,
    distanceMeters: actualDistance,
    durationSeconds: actualDuration,
    reservedCouponId: ride.coupon,
  });

  ride.status = 'completed';
  ride.completedAt = new Date();
  ride.actualDistanceMeters = actualDistance;
  ride.actualDurationSeconds = actualDuration;
  ride.finalFare = quote.fare;
  ride.timeline.push({ status: 'completed', at: new Date(), actor: driverId });
  await ride.save();
  await releaseDriver(driverId);

  const paymentResult = await createRidePayment(ride, {
    kind: 'trip',
    amountCents: quote.fare.totalCents,
    breakdown: quote.fare,
  });

  emitRide(ride, 'ride:completed', {
    rideId: String(ride._id),
    fare: quote.fare,
    payment: {
      id: paymentResult.payment.id,
      status: paymentResult.payment.status,
      provider: paymentResult.provider,
      clientSecret: paymentResult.clientSecret,
      receiptNumber: paymentResult.payment.receiptNumber,
    },
  });
  await notify(ride.rider._id || ride.rider, {
    type: 'ride.completed',
    title: 'Trip completed',
    body: 'Review your fare and finish payment.',
    data: { rideId: String(ride._id) },
  });
  return { ride, ...paymentResult };
}

export async function addRideMessage({ rideId, user, body }) {
  const text = body?.trim();
  if (!text) throw new ApiError(400, 'Message is required');
  const ride = await Ride.findById(rideId);
  if (!ride) throw new ApiError(404, 'Ride not found');
  const isRider = user.role === 'rider' && String(ride.rider) === user.id;
  const isDriver = user.role === 'driver' && String(ride.driver) === user.id;
  if (!isRider && !isDriver) throw new ApiError(403, 'You cannot message on this ride');
  if (!['accepted', 'arrived', 'in_progress'].includes(ride.status)) {
    throw new ApiError(409, 'Messaging is available during an active trip');
  }
  ride.messages.push({ sender: user.id, senderRole: user.role, body: text });
  await ride.save();
  const message = ride.messages[ride.messages.length - 1];
  const payload = {
    rideId: String(ride._id),
    message: {
      id: message.id,
      senderRole: message.senderRole,
      body: message.body,
      createdAt: message.createdAt,
    },
  };
  ioRef?.to(`user:${ride.rider}`).emit('ride:message', payload);
  ioRef?.to(`user:${ride.driver}`).emit('ride:message', payload);
  return payload.message;
}

export async function requestCall(rideId, user) {
  const ride = await Ride.findById(rideId);
  if (!ride || !ride.driver) throw new ApiError(404, 'No assigned driver for this ride');
  const isRider = user.role === 'rider' && String(ride.rider) === user.id;
  const isDriver = user.role === 'driver' && String(ride.driver) === user.id;
  if (!isRider && !isDriver) throw new ApiError(403, 'You cannot contact this ride');
  const target = isRider ? ride.driver : ride.rider;
  await notify(target, {
    type: 'ride.call-request',
    title: 'Contact request',
    body: 'The other person asked you to continue the conversation in the trip chat. Phone numbers stay private.',
    data: { rideId: String(ride._id) },
  });
  return {
    mode: 'in_app',
    message: 'Phone numbers are hidden. We notified them to reply in the trip chat.',
  };
}

export async function loadParticipant(userId) {
  return User.findById(userId).select('firstName lastName role');
}
