import { Payment } from '../models/Payment.js';
import { Review } from '../models/Review.js';
import { Ride, ACTIVE_RIDE_STATUSES } from '../models/Ride.js';
import { DriverProfile } from '../models/DriverProfile.js';
import { RiderProfile } from '../models/RiderProfile.js';
import { audit } from '../services/audit.js';
import { acceptRide, rejectRide } from '../services/dispatch/dispatchService.js';
import { quoteAllCategories } from '../services/fare/fareService.js';
import { buildRoute, resolvePlace, searchPlaces } from '../services/maps/mapsService.js';
import { confirmDevPayment } from '../services/payment/paymentService.js';
import {
  addRideMessage,
  cancelRide,
  completeTrip,
  createRideForRider,
  markArrived,
  presentRide,
  requestCall,
  startTrip,
} from '../services/ride/rideService.js';
import { startDispatch } from '../services/dispatch/dispatchService.js';
import { updateDriverLocation } from '../services/tracking/trackingService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendOk } from '../utils/apiResponse.js';
import { parsePage } from '../utils/pagination.js';
import { ApiError } from '../utils/ApiError.js';

export const searchLocations = asyncHandler(async (req, res) => {
  const result = await searchPlaces(String(req.query.q || ''));
  sendOk(res, result);
});

export const estimateFare = asyncHandler(async (req, res) => {
  const pickup = await resolvePlace(req.body.pickup);
  const destination = await resolvePlace(req.body.destination);
  const route = await buildRoute(pickup, destination);
  const quote = await quoteAllCategories({
    distanceMeters: route.distanceMeters,
    durationSeconds: route.durationSeconds,
    couponCode: req.body.couponCode,
  });
  sendOk(res, {
    pickup,
    destination,
    route,
    surge: {
      enabled: quote.settings.surgeEnabled,
      multiplier: quote.settings.surgeEnabled ? quote.settings.surgeMultiplier : 1,
    },
    currency: quote.settings.currency,
    categories: quote.categories,
  });
});

export const createRide = asyncHandler(async (req, res) => {
  const pickup = await resolvePlace(req.body.pickup);
  const destination = await resolvePlace(req.body.destination);
  const route = await buildRoute(pickup, destination);
  const ride = await createRideForRider({
    riderId: req.user.id,
    pickup,
    destination,
    route,
    category: req.body.category,
    couponCode: req.body.couponCode,
  });
  await startDispatch(ride._id);
  const data = await presentRide(ride, req.user, { includePin: true });
  sendOk(res, data, undefined, 201);
});

export const listRides = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePage(req.query);
  const filter = {};
  if (req.user.role === 'rider') filter.rider = req.user.id;
  if (req.user.role === 'driver') filter.driver = req.user.id;
  if (req.query.status) filter.status = String(req.query.status);
  const [items, total] = await Promise.all([
    Ride.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('vehicle', 'make model color plate category'),
    Ride.countDocuments(filter),
  ]);
  const data = await Promise.all(items.map((ride) => presentRide(ride, req.user)));
  sendOk(res, data, { page, limit, total });
});

export const pendingOffers = asyncHandler(async (req, res) => {
  const rides = await Ride.find({
    status: 'searching',
    offers: {
      $elemMatch: { driver: req.user.id, status: 'pending', expiresAt: { $gt: new Date() } },
    },
  }).populate('rider', 'firstName');
  sendOk(
    res,
    rides.map((ride) => {
      const offer = ride.offers.find(
        (item) => String(item.driver) === req.user.id && item.status === 'pending',
      );
      return {
        rideId: ride.id,
        category: ride.category,
        pickup: {
          address: ride.pickup.address,
          lat: ride.pickup.location.coordinates[1],
          lng: ride.pickup.location.coordinates[0],
        },
        destination: {
          address: ride.destination.address,
          lat: ride.destination.location.coordinates[1],
          lng: ride.destination.location.coordinates[0],
        },
        distanceMeters: ride.distanceMeters,
        durationSeconds: ride.durationSeconds,
        fare: {
          totalCents: ride.estimate?.totalCents,
          driverEarningsCents: ride.estimate?.driverEarningsCents,
          currency: ride.estimate?.currency || 'usd',
        },
        rider: { firstName: ride.rider?.firstName || 'Rider' },
        expiresAt: offer?.expiresAt,
      };
    }),
  );
});

export const getActiveRide = asyncHandler(async (req, res) => {
  const filter = { status: { $in: ACTIVE_RIDE_STATUSES } };
  if (req.user.role === 'rider') filter.rider = req.user.id;
  else if (req.user.role === 'driver') filter.driver = req.user.id;
  else throw new ApiError(403, 'Not available');
  const ride = await Ride.findOne(filter).sort({ createdAt: -1 });
  if (!ride) return sendOk(res, null);
  sendOk(res, await presentRide(ride, req.user, { includePin: true }));
});

export const getRide = asyncHandler(async (req, res) => {
  const ride = await Ride.findById(req.params.id);
  if (!ride) throw new ApiError(404, 'Ride not found');
  sendOk(res, await presentRide(ride, req.user, { includePin: true }));
});

export const cancel = asyncHandler(async (req, res) => {
  const result = await cancelRide({
    rideId: req.params.id,
    actor: req.user,
    reason: req.body.reason,
  });
  await audit(req, 'ride.cancel', 'Ride', req.params.id, { reason: req.body.reason });
  sendOk(res, {
    ride: await presentRide(result.ride, req.user),
    payment: result.payment
      ? {
          id: result.payment.payment.id,
          provider: result.payment.provider,
          clientSecret: result.payment.clientSecret,
        }
      : null,
  });
});

export const accept = asyncHandler(async (req, res) => {
  const result = await acceptRide(req.params.id, req.user.id);
  const data = await presentRide(result.ride, req.user);
  delete data.startPin;
  sendOk(res, data);
});

export const reject = asyncHandler(async (req, res) => {
  await rejectRide(req.params.id, req.user.id, 'rejected');
  sendOk(res, { rejected: true });
});

export const arrived = asyncHandler(async (req, res) => {
  const ride = await markArrived(req.params.id, req.user.id);
  sendOk(res, await presentRide(ride, req.user));
});

export const start = asyncHandler(async (req, res) => {
  const ride = await startTrip(req.params.id, req.user.id, req.body.pin);
  sendOk(res, await presentRide(ride, req.user));
});

export const complete = asyncHandler(async (req, res) => {
  const result = await completeTrip(req.params.id, req.user.id);
  sendOk(res, {
    ride: await presentRide(result.ride, req.user),
    payment: {
      id: result.payment.id,
      status: result.payment.status,
      provider: result.provider,
      clientSecret: result.clientSecret,
      amountCents: result.payment.amountCents,
      receiptNumber: result.payment.receiptNumber,
    },
  });
});

export const message = asyncHandler(async (req, res) => {
  const msg = await addRideMessage({ rideId: req.params.id, user: req.user, body: req.body.body });
  sendOk(res, msg, undefined, 201);
});

export const callRequest = asyncHandler(async (req, res) => {
  sendOk(res, await requestCall(req.params.id, req.user));
});

export const confirmPayment = asyncHandler(async (req, res) => {
  const payment = await confirmDevPayment(req.params.id, req.user.id);
  sendOk(res, payment);
});

export const getReceipt = asyncHandler(async (req, res) => {
  const payment = await Payment.findById(req.params.id).populate('ride');
  if (!payment) throw new ApiError(404, 'Receipt not found');
  const riderId = String(payment.rider);
  const driverId = payment.driver ? String(payment.driver) : null;
  const allowed = req.user.role === 'admin' || req.user.id === riderId || req.user.id === driverId;
  if (!allowed) throw new ApiError(403, 'You cannot view this receipt');
  sendOk(res, payment);
});

export const createReview = asyncHandler(async (req, res) => {
  const ride = await Ride.findById(req.body.rideId);
  if (!ride || ride.status !== 'completed')
    throw new ApiError(409, 'You can review a completed ride');
  const isRider = req.user.role === 'rider' && String(ride.rider) === req.user.id;
  const isDriver = req.user.role === 'driver' && String(ride.driver) === req.user.id;
  if (!isRider && !isDriver) throw new ApiError(403, 'You were not on this ride');
  const reviewee = isRider ? ride.driver : ride.rider;
  const review = await Review.create({
    ride: ride._id,
    reviewer: req.user.id,
    reviewee,
    reviewerRole: req.user.role,
    rating: req.body.rating,
    comment: req.body.comment || '',
  });
  if (isRider) {
    const profile = await DriverProfile.findOne({ user: reviewee });
    if (profile) {
      const count = profile.ratingCount + 1;
      profile.ratingAvg = (profile.ratingAvg * profile.ratingCount + req.body.rating) / count;
      profile.ratingCount = count;
      await profile.save();
    }
  } else {
    const profile = await RiderProfile.findOne({ user: reviewee });
    if (profile) {
      const count = profile.ratingCount + 1;
      profile.ratingAvg = (profile.ratingAvg * profile.ratingCount + req.body.rating) / count;
      profile.ratingCount = count;
      await profile.save();
    }
  }
  sendOk(res, review, undefined, 201);
});

export const updateLocation = asyncHandler(async (req, res) => {
  sendOk(res, await updateDriverLocation(req.user.id, req.body));
});
