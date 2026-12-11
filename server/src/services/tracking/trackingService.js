import { DriverLocation } from '../../models/DriverLocation.js';
import { DriverProfile } from '../../models/DriverProfile.js';
import { Ride } from '../../models/Ride.js';
import { ApiError } from '../../utils/ApiError.js';
import { isValidCoord, toPoint } from '../../utils/geo.js';

let ioRef = null;

export function bindTrackingIo(io) {
  ioRef = io;
}

export async function updateDriverLocation(driverId, { lat, lng, heading = 0, speed = 0 }) {
  const latitude = Number(lat);
  const longitude = Number(lng);
  if (!isValidCoord(latitude, longitude)) throw new ApiError(400, 'Invalid location');

  const profile = await DriverProfile.findOne({ user: driverId });
  if (!profile) throw new ApiError(404, 'Driver profile not found');

  const location = await DriverLocation.findOneAndUpdate(
    { driver: driverId },
    {
      $set: {
        location: toPoint(longitude, latitude),
        heading,
        speed,
        isOnline: profile.isOnline,
      },
    },
    { upsert: true, new: true },
  );

  const payload = {
    driverId: String(driverId),
    lat: latitude,
    lng: longitude,
    heading,
    speed,
    updatedAt: location.updatedAt,
  };

  ioRef?.to('admin:live').emit('admin:driver-location-update', payload);

  if (profile.activeRide) {
    const ride = await Ride.findOne({
      _id: profile.activeRide,
      driver: driverId,
      status: { $in: ['accepted', 'arrived', 'in_progress'] },
    });
    if (ride) {
      ride.trail.push({ coordinates: [longitude, latitude], recordedAt: new Date() });
      if (ride.trail.length > 600) ride.trail = ride.trail.slice(-600);
      await ride.save();
      const update = { rideId: String(ride._id), ...payload };
      ioRef?.to(`ride:${ride._id}`).emit('ride:location-updated', update);
      ioRef?.to(`user:${ride.rider}`).emit('ride:location-updated', update);
      ioRef
        ?.to('admin:live')
        .emit('admin:live-ride-update', {
          rideId: String(ride._id),
          location: payload,
          status: ride.status,
        });
    }
  }

  return payload;
}
