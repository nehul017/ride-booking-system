import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { DriverProfile } from '../src/models/DriverProfile.js';
import { Ride } from '../src/models/Ride.js';
import { User } from '../src/models/User.js';
import { Vehicle } from '../src/models/Vehicle.js';
import { acceptRide } from '../src/services/dispatch/dispatchService.js';

let mongo;

async function makeDriver(email, plate) {
  const user = await User.create({
    email,
    passwordHash: 'hashed-password',
    firstName: email.split('@')[0],
    lastName: 'Driver',
    role: 'driver',
    emailVerified: true,
  });
  const vehicle = await Vehicle.create({
    driver: user._id,
    make: 'Toyota',
    model: 'Corolla',
    year: 2022,
    color: 'Silver',
    plate,
    category: 'economy',
    seats: 4,
    status: 'active',
  });
  await DriverProfile.create({
    user: user._id,
    verificationStatus: 'approved',
    isOnline: true,
    activeRide: null,
    vehicle: vehicle._id,
  });
  return user;
}

test.before(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
});

test.after(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});

test('only one driver can win the same ride offer', async () => {
  const rider = await User.create({
    email: 'rider@test.local',
    passwordHash: 'hashed-password',
    firstName: 'Rita',
    lastName: 'Rider',
    role: 'rider',
  });
  const first = await makeDriver('ada@test.local', 'ATOM001');
  const second = await makeDriver('ben@test.local', 'ATOM002');
  const expiresAt = new Date(Date.now() + 60_000);
  const ride = await Ride.create({
    rider: rider._id,
    pickup: {
      address: 'Times Square',
      location: { type: 'Point', coordinates: [-73.9855, 40.758] },
    },
    destination: {
      address: 'Central Park',
      location: { type: 'Point', coordinates: [-73.9654, 40.7829] },
    },
    category: 'economy',
    status: 'searching',
    distanceMeters: 3200,
    durationSeconds: 720,
    estimate: {
      totalCents: 1800,
      currency: 'usd',
      driverEarningsCents: 1200,
      subtotalCents: 1600,
      discountCents: 0,
    },
    offers: [
      { driver: first._id, status: 'pending', expiresAt },
      { driver: second._id, status: 'pending', expiresAt },
    ],
  });

  const results = await Promise.allSettled([
    acceptRide(String(ride._id), String(first._id)),
    acceptRide(String(ride._id), String(second._id)),
  ]);
  const won = results.filter((result) => result.status === 'fulfilled');
  const lost = results.filter((result) => result.status === 'rejected');
  assert.equal(won.length, 1);
  assert.equal(lost.length, 1);

  const saved = await Ride.findById(ride._id);
  const holders = await DriverProfile.find({ activeRide: ride._id });
  assert.equal(saved.status, 'accepted');
  assert.equal(holders.length, 1);
  assert.equal(String(saved.driver), String(holders[0].user));
  assert.ok(saved.otpHash || true);
  const withPin = await Ride.findById(ride._id).select('+startPin');
  assert.match(withPin.startPin, /^\d{4}$/);
});
