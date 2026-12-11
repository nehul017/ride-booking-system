import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import { connectDb } from './config/db.js';
import { env } from './config/env.js';
import { Admin } from './models/Admin.js';
import { DriverLocation } from './models/DriverLocation.js';
import { DriverProfile } from './models/DriverProfile.js';
import { FareConfiguration } from './models/FareConfiguration.js';
import { Coupon } from './models/Coupon.js';
import { PlatformSettings } from './models/PlatformSettings.js';
import { RiderProfile } from './models/RiderProfile.js';
import { User } from './models/User.js';
import { Vehicle } from './models/Vehicle.js';
import { toPoint } from './utils/geo.js';

const fares = [
  {
    category: 'economy',
    displayName: 'Economy',
    description: 'Everyday rides for up to 4 passengers',
    baseFareCents: 300,
    perMileCents: 150,
    perMinuteCents: 25,
    bookingFeeCents: 100,
    minimumFareCents: 600,
    cancellationFeeCents: 500,
    seats: 4,
  },
  {
    category: 'comfort',
    displayName: 'Comfort',
    description: 'Newer cars with extra legroom',
    baseFareCents: 500,
    perMileCents: 200,
    perMinuteCents: 35,
    bookingFeeCents: 150,
    minimumFareCents: 900,
    cancellationFeeCents: 600,
    seats: 4,
  },
  {
    category: 'premium',
    displayName: 'Premium',
    description: 'High-end sedans',
    baseFareCents: 800,
    perMileCents: 300,
    perMinuteCents: 50,
    bookingFeeCents: 200,
    minimumFareCents: 1400,
    cancellationFeeCents: 800,
    seats: 4,
  },
  {
    category: 'suv',
    displayName: 'SUV',
    description: 'Room for the whole group',
    baseFareCents: 1000,
    perMileCents: 350,
    perMinuteCents: 60,
    bookingFeeCents: 250,
    minimumFareCents: 1800,
    cancellationFeeCents: 900,
    seats: 6,
  },
];

const drivers = [
  {
    email: 'economy.driver@rideflow.local',
    firstName: 'Maya',
    lastName: 'Chen',
    category: 'economy',
    plate: 'ECO1001',
    make: 'Toyota',
    model: 'Corolla',
    color: 'Silver',
    lat: 40.758,
    lng: -73.9855,
  },
  {
    email: 'comfort.driver@rideflow.local',
    firstName: 'Andre',
    lastName: 'Brooks',
    category: 'comfort',
    plate: 'COM2002',
    make: 'Honda',
    model: 'Accord',
    color: 'Black',
    lat: 40.7484,
    lng: -73.9857,
  },
  {
    email: 'premium.driver@rideflow.local',
    firstName: 'Lena',
    lastName: 'Park',
    category: 'premium',
    plate: 'PRM3003',
    make: 'BMW',
    model: '5 Series',
    color: 'White',
    lat: 40.7527,
    lng: -73.9772,
  },
  {
    email: 'suv.driver@rideflow.local',
    firstName: 'Chris',
    lastName: 'Nguyen',
    category: 'suv',
    plate: 'SUV4004',
    make: 'Chevrolet',
    model: 'Suburban',
    color: 'Blue',
    lat: 40.7506,
    lng: -73.9935,
  },
];

async function upsertUser({ email, password, firstName, lastName, role, phone }) {
  const passwordHash = await bcrypt.hash(password, 12);
  const user = await User.findOneAndUpdate(
    { email },
    {
      email,
      passwordHash,
      firstName,
      lastName,
      role,
      phone,
      emailVerified: true,
      phoneVerified: true,
      status: 'active',
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  return user;
}

async function seed() {
  await connectDb();
  if (!fs.existsSync(env.uploadDir)) fs.mkdirSync(env.uploadDir, { recursive: true });
  const placeholder = path.join(env.uploadDir, 'seed-placeholder.pdf');
  if (!fs.existsSync(placeholder)) {
    fs.writeFileSync(
      placeholder,
      'RideFlow seed document. Replace with a real upload in the driver portal.',
    );
  }

  await PlatformSettings.findOneAndUpdate({ key: 'default' }, { key: 'default' }, { upsert: true });
  for (const fare of fares) {
    await FareConfiguration.findOneAndUpdate({ category: fare.category }, fare, { upsert: true });
  }
  await Coupon.findOneAndUpdate(
    { code: 'WELCOME10' },
    {
      code: 'WELCOME10',
      description: '10% off, up to $5',
      type: 'percent',
      percentOff: 10,
      maxDiscountCents: 500,
      usageLimit: 1000,
      active: true,
    },
    { upsert: true },
  );

  const [adminFirst, adminLast] = env.adminName.split(' ');
  const admin = await upsertUser({
    email: env.adminEmail,
    password: env.adminPassword,
    firstName: adminFirst || 'Platform',
    lastName: adminLast || 'Admin',
    role: 'admin',
  });
  await Admin.findOneAndUpdate({ user: admin._id }, { user: admin._id }, { upsert: true });

  const rider = await upsertUser({
    email: 'rider@rideflow.local',
    password: 'Rider123!',
    firstName: 'Jordan',
    lastName: 'Blake',
    role: 'rider',
    phone: '+12125550101',
  });
  await RiderProfile.findOneAndUpdate(
    { user: rider._id },
    {
      user: rider._id,
      favoriteLocations: [
        {
          label: 'Home',
          address: 'Times Square, Manhattan, NY',
          location: toPoint(-73.9855, 40.758),
        },
        {
          label: 'Work',
          address: '20 W 34th St, New York, NY',
          location: toPoint(-73.9857, 40.7484),
        },
      ],
    },
    { upsert: true },
  );

  for (const driver of drivers) {
    const user = await upsertUser({
      email: driver.email,
      password: 'Driver123!',
      firstName: driver.firstName,
      lastName: driver.lastName,
      role: 'driver',
      phone: `+1212555${driver.plate.slice(-4)}`,
    });
    const vehicle = await Vehicle.findOneAndUpdate(
      { plate: driver.plate },
      {
        driver: user._id,
        make: driver.make,
        model: driver.model,
        year: 2022,
        color: driver.color,
        plate: driver.plate,
        category: driver.category,
        seats: driver.category === 'suv' ? 6 : 4,
        status: 'active',
      },
      { upsert: true, new: true },
    );
    const document = {
      filename: 'seed-placeholder.pdf',
      originalName: `${driver.category}-document.pdf`,
      mimeType: 'application/pdf',
      uploadedAt: new Date(),
      status: 'approved',
    };
    await DriverProfile.findOneAndUpdate(
      { user: user._id },
      {
        user: user._id,
        verificationStatus: 'approved',
        isOnline: true,
        vehicle: vehicle._id,
        activeRide: null,
        documents: {
          license: document,
          registration: document,
          insurance: document,
          photo: document,
        },
      },
      { upsert: true },
    );
    await DriverLocation.findOneAndUpdate(
      { driver: user._id },
      { driver: user._id, location: toPoint(driver.lng, driver.lat), isOnline: true, heading: 90 },
      { upsert: true },
    );
  }

  console.log('Seed complete.');
  console.log(`Admin  ${env.adminEmail} / ${env.adminPassword}`);
  console.log('Rider  rider@rideflow.local / Rider123!');
  console.log(
    'Drivers economy.driver@rideflow.local and comfort/premium/suv variants / Driver123!',
  );
  console.log('Demo drivers are online near Midtown Manhattan.');
  process.exit(0);
}

seed().catch((error) => {
  console.error(error);
  process.exit(1);
});
