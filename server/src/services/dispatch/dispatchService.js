import mongoose from 'mongoose';
import { DriverLocation } from '../../models/DriverLocation.js';
import { DriverProfile } from '../../models/DriverProfile.js';
import { Ride } from '../../models/Ride.js';
import { User } from '../../models/User.js';
import { Vehicle } from '../../models/Vehicle.js';
import { getSettings } from '../../models/PlatformSettings.js';
import { notify } from '../notification/notificationService.js';
import { ApiError } from '../../utils/ApiError.js';
import { hashOtp, randomOtp } from '../../utils/tokens.js';

let ioRef = null;

export function bindDispatchIo(io) {
  ioRef = io;
}

function emitToUser(userId, event, payload) {
  ioRef?.to(`user:${userId}`).emit(event, payload);
}

function emitToRide(rideId, event, payload) {
  ioRef?.to(`ride:${rideId}`).emit(event, payload);
}

function emitAdmin(event, payload) {
  ioRef?.to('admin:live').emit(event, payload);
}

export async function findCandidates(ride, radiusMeters) {
  const [lng, lat] = ride.pickup.location.coordinates;
  const nearby = await DriverLocation.aggregate([
    {
      $geoNear: {
        near: { type: 'Point', coordinates: [lng, lat] },
        distanceField: 'distanceMeters',
        maxDistance: radiusMeters,
        spherical: true,
        query: { isOnline: true },
      },
    },
    {
      $lookup: {
        from: 'driverprofiles',
        localField: 'driver',
        foreignField: 'user',
        as: 'profile',
      },
    },
    { $unwind: '$profile' },
    {
      $match: {
        'profile.verificationStatus': 'approved',
        'profile.isOnline': true,
        'profile.activeRide': null,
      },
    },
    {
      $lookup: {
        from: 'vehicles',
        localField: 'profile.vehicle',
        foreignField: '_id',
        as: 'vehicle',
      },
    },
    { $unwind: '$vehicle' },
    { $match: { 'vehicle.category': ride.category, 'vehicle.status': 'active' } },
    { $sort: { distanceMeters: 1 } },
    { $limit: 25 },
  ]);
  return nearby;
}

export function publicOffer(ride, candidate) {
  return {
    rideId: String(ride._id),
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
      totalCents: ride.estimate.totalCents,
      currency: ride.estimate.currency,
      driverEarningsCents: ride.estimate.driverEarningsCents,
    },
    rider: { firstName: ride.riderFirstName || 'Rider' },
    driverDistanceMeters: Math.round(candidate.distanceMeters),
    expiresAt: candidate.expiresAt,
  };
}

async function riderFirstName(ride) {
  if (ride.populated?.('rider') || ride.rider?.firstName) return ride.rider.firstName;
  const populated = await ride.populate('rider', 'firstName');
  return populated.rider?.firstName || 'Rider';
}

export async function offerNextWave(rideId) {
  const settings = await getSettings();
  const ride = await Ride.findById(rideId);
  if (!ride || ride.status !== 'searching') return null;

  const pending = ride.offers.some(
    (offer) => offer.status === 'pending' && offer.expiresAt > new Date(),
  );
  if (pending) return ride;

  const offeredIds = new Set(ride.offers.map((offer) => String(offer.driver)));
  const radius = ride.dispatch?.radiusMeters || settings.matchRadiusMeters;
  const candidates = (await findCandidates(ride, radius)).filter(
    (item) => !offeredIds.has(String(item.driver)),
  );

  if (!candidates.length) {
    const attempt = (ride.dispatch?.attempt || 0) + 1;
    if (attempt >= settings.maxDispatchAttempts) {
      ride.status = 'expired';
      ride.timeline.push({ status: 'expired', at: new Date(), note: 'No drivers accepted' });
      ride.dispatch.attempt = attempt;
      await ride.save();
      emitToUser(ride.rider, 'ride:expired', { rideId: String(ride._id) });
      emitAdmin('admin:live-ride-update', { rideId: String(ride._id), status: 'expired' });
      await notify(ride.rider, {
        type: 'ride.expired',
        title: 'No drivers available',
        body: 'We could not find a driver for this trip. Please try again.',
        data: { rideId: String(ride._id) },
      });
      return ride;
    }
    ride.dispatch = {
      radiusMeters: Math.round(radius * settings.radiusGrowthFactor),
      attempt,
    };
    await ride.save();
    return offerNextWave(ride._id);
  }

  const batch = candidates.slice(0, settings.offerBatchSize);
  const expiresAt = new Date(Date.now() + settings.offerTimeoutSeconds * 1000);
  const firstName = await riderFirstName(ride);
  ride.riderFirstName = firstName;

  for (const candidate of batch) {
    ride.offers.push({
      driver: candidate.driver,
      status: 'pending',
      offeredAt: new Date(),
      expiresAt,
    });
    const payload = publicOffer(ride, { ...candidate, expiresAt });
    emitToUser(candidate.driver, 'driver:ride-request', payload);
    await notify(candidate.driver, {
      type: 'ride.offer',
      title: 'New ride request',
      body: `${ride.pickup.address} to ${ride.destination.address}`,
      data: { rideId: String(ride._id), expiresAt },
    });
  }

  ride.dispatch = { radiusMeters: radius, attempt: ride.dispatch?.attempt || 1 };
  await ride.save();
  emitToUser(ride.rider, 'ride:searching', {
    rideId: String(ride._id),
    driversNotified: batch.length,
    attempt: ride.dispatch.attempt,
  });
  return ride;
}

export async function startDispatch(rideId) {
  const ride = await Ride.findById(rideId);
  if (!ride) return null;
  const settings = await getSettings();
  ride.status = 'searching';
  ride.dispatch = { radiusMeters: settings.matchRadiusMeters, attempt: 1 };
  await ride.save();
  emitToUser(ride.rider, 'ride:requested', { rideId: String(ride._id), status: 'searching' });
  emitAdmin('admin:live-ride-update', { rideId: String(ride._id), status: 'searching' });
  return offerNextWave(ride._id);
}

export async function acceptRide(rideId, driverId) {
  const pin = randomOtp();
  const driverObjectId = new mongoose.Types.ObjectId(driverId);
  const claimed = await Ride.findOneAndUpdate(
    {
      _id: rideId,
      status: 'searching',
      driver: null,
      offers: {
        $elemMatch: { driver: driverObjectId, status: 'pending', expiresAt: { $gt: new Date() } },
      },
    },
    {
      $set: {
        driver: driverObjectId,
        status: 'accepted',
        acceptedAt: new Date(),
        otpHash: hashOtp(pin),
        startPin: pin,
        'offers.$[current].status': 'accepted',
      },
    },
    {
      new: true,
      arrayFilters: [{ 'current.driver': driverObjectId, 'current.status': 'pending' }],
    },
  );

  if (!claimed) {
    throw new ApiError(409, 'This ride is no longer available');
  }

  const profile = await DriverProfile.findOne({ user: driverId });
  const vehicle = profile?.vehicle ? await Vehicle.findById(profile.vehicle) : null;
  const eligible =
    profile &&
    profile.verificationStatus === 'approved' &&
    profile.isOnline &&
    !profile.activeRide &&
    vehicle &&
    vehicle.status === 'active' &&
    vehicle.category === claimed.category;

  const driverClaim = eligible
    ? await DriverProfile.findOneAndUpdate(
        { user: driverObjectId, verificationStatus: 'approved', isOnline: true, activeRide: null },
        { $set: { activeRide: claimed._id } },
        { new: true },
      )
    : null;

  if (!driverClaim) {
    await Ride.findOneAndUpdate(
      { _id: rideId, driver: driverObjectId, status: 'accepted' },
      {
        $set: { driver: null, status: 'searching', 'offers.$[current].status': 'rejected' },
        $unset: { otpHash: 1, startPin: 1, acceptedAt: 1, vehicle: 1 },
      },
      { arrayFilters: [{ 'current.driver': driverObjectId }] },
    );
    throw new ApiError(409, 'You cannot accept this ride right now');
  }

  await Ride.updateOne(
    { _id: rideId },
    {
      $set: {
        vehicle: vehicle._id,
        'offers.$[others].status': 'lost',
      },
      $push: { timeline: { status: 'accepted', at: new Date(), actor: driverObjectId } },
    },
    { arrayFilters: [{ 'others.driver': { $ne: driverObjectId }, 'others.status': 'pending' }] },
  );

  const ride = await Ride.findById(rideId)
    .populate('rider', 'firstName lastName')
    .populate('driver', 'firstName lastName')
    .populate('vehicle');

  const driverCard = await driverCardFor(ride);
  emitToUser(ride.rider._id, 'ride:driver-assigned', {
    rideId: String(ride._id),
    driver: driverCard,
    startPin: pin,
  });
  emitToRide(ride._id, 'ride:driver-assigned', { rideId: String(ride._id), driver: driverCard });
  for (const offer of ride.offers) {
    if (String(offer.driver) !== String(driverId) && offer.status === 'lost') {
      emitToUser(offer.driver, 'driver:ride-closed', {
        rideId: String(ride._id),
        reason: 'assigned',
      });
    }
  }
  emitToUser(driverId, 'driver:ride-assigned', { rideId: String(ride._id), startRequired: true });
  emitAdmin('admin:live-ride-update', {
    rideId: String(ride._id),
    status: 'accepted',
    driverId: String(driverId),
  });
  await notify(ride.rider._id, {
    type: 'ride.assigned',
    title: 'Driver assigned',
    body: `${driverCard.firstName} is on the way.`,
    data: { rideId: String(ride._id) },
  });
  return { ride, startPin: pin };
}

export async function rejectRide(rideId, driverId, reason = 'rejected') {
  const ride = await Ride.findOneAndUpdate(
    {
      _id: rideId,
      status: 'searching',
      offers: { $elemMatch: { driver: driverId, status: 'pending' } },
    },
    { $set: { 'offers.$.status': reason === 'expired' ? 'expired' : 'rejected' } },
    { new: true },
  );
  if (!ride) throw new ApiError(404, 'No pending request found');
  emitToUser(driverId, 'driver:ride-closed', { rideId: String(rideId), reason });
  const stillPending = ride.offers.some(
    (offer) => offer.status === 'pending' && offer.expiresAt > new Date(),
  );
  if (!stillPending) await offerNextWave(ride._id);
  return ride;
}

export async function expireOffers() {
  const now = new Date();
  const rides = await Ride.find({
    status: 'searching',
    offers: { $elemMatch: { status: 'pending', expiresAt: { $lte: now } } },
  });
  for (const ride of rides) {
    let changed = false;
    for (const offer of ride.offers) {
      if (offer.status === 'pending' && offer.expiresAt <= now) {
        offer.status = 'expired';
        changed = true;
        emitToUser(offer.driver, 'driver:ride-closed', {
          rideId: String(ride._id),
          reason: 'expired',
        });
      }
    }
    if (changed) await ride.save();
    const stillPending = ride.offers.some(
      (offer) => offer.status === 'pending' && offer.expiresAt > now,
    );
    if (!stillPending && ride.status === 'searching') {
      await offerNextWave(ride._id);
    }
  }
}

export async function driverCardFor(ride) {
  const driver = ride.driver?.firstName ? ride.driver : null;
  const profile = await DriverProfile.findOne({ user: ride.driver?._id || ride.driver });
  const vehicle = ride.vehicle?.plate ? ride.vehicle : await Vehicle.findById(ride.vehicle);
  const location = await DriverLocation.findOne({ driver: ride.driver?._id || ride.driver });
  const user = driver || (await User.findById(ride.driver).select('firstName lastName'));
  return {
    id: String(user?._id || ride.driver),
    firstName: user?.firstName || 'Driver',
    lastInitial: user?.lastName ? `${user.lastName.charAt(0)}.` : '',
    ratingAvg: profile?.ratingAvg ?? 5,
    ratingCount: profile?.ratingCount ?? 0,
    vehicle: vehicle
      ? {
          make: vehicle.make,
          model: vehicle.model,
          color: vehicle.color,
          plate: vehicle.plate,
          category: vehicle.category,
        }
      : null,
    location: location
      ? {
          lat: location.location.coordinates[1],
          lng: location.location.coordinates[0],
          heading: location.heading,
        }
      : null,
  };
}

export async function releaseDriver(driverId) {
  await DriverProfile.updateOne({ user: driverId }, { $set: { activeRide: null } });
}
