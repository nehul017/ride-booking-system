import assert from 'node:assert/strict';
import test from 'node:test';
import { applyCommission, calculateFare } from '../src/services/fare/fareService.js';

const economy = {
  category: 'economy',
  displayName: 'Economy',
  description: 'Everyday',
  seats: 4,
  baseFareCents: 300,
  perMileCents: 150,
  perMinuteCents: 25,
  bookingFeeCents: 100,
  minimumFareCents: 600,
  cancellationFeeCents: 500,
  currency: 'usd',
};

test('fare adds base, distance, time, and booking fee before tax', () => {
  const fare = calculateFare({
    config: economy,
    distanceMeters: 1609.344,
    durationSeconds: 600,
    surgeMultiplier: 1,
    taxRate: 0.08,
  });
  assert.equal(fare.baseCents, 300);
  assert.equal(fare.distanceChargeCents, 150);
  assert.equal(fare.timeChargeCents, 250);
  assert.equal(fare.bookingFeeCents, 100);
  assert.equal(fare.subtotalCents, 800);
  assert.equal(fare.taxCents, 64);
  assert.equal(fare.totalCents, 864);
  assert.equal(fare.minimumFareApplied, false);
});

test('minimum fare replaces a short-trip subtotal before tax', () => {
  const fare = calculateFare({
    config: economy,
    distanceMeters: 100,
    durationSeconds: 60,
    taxRate: 0.08,
  });
  assert.equal(fare.minimumFareApplied, true);
  assert.equal(fare.subtotalCents, 600);
  assert.equal(fare.totalCents, 648);
});

test('surge, percent promo, and commission are applied on the server formula', () => {
  const fare = calculateFare({
    config: economy,
    distanceMeters: 1609.344,
    durationSeconds: 600,
    surgeMultiplier: 1.5,
    taxRate: 0.1,
    coupon: {
      code: 'WELCOME10',
      type: 'percent',
      percentOff: 10,
      maxDiscountCents: 500,
      categories: [],
      minSubtotalCents: 0,
    },
  });
  assert.equal(fare.surgeAmountCents, 400);
  assert.equal(fare.subtotalCents, 1200);
  assert.equal(fare.discountCents, 120);
  assert.equal(fare.taxCents, 108);
  assert.equal(fare.totalCents, 1188);
  const withCommission = applyCommission(fare, 0.2);
  assert.equal(withCommission.commissionCents, 216);
  assert.equal(withCommission.driverEarningsCents, 864);
});
