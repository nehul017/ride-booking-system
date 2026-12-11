import { Coupon } from '../../models/Coupon.js';
import { FareConfiguration } from '../../models/FareConfiguration.js';
import { getSettings } from '../../models/PlatformSettings.js';
import { ApiError } from '../../utils/ApiError.js';

const METERS_PER_MILE = 1609.344;

export function calculateFare({
  config,
  distanceMeters,
  durationSeconds,
  surgeMultiplier = 1,
  taxRate = 0.08,
  coupon,
}) {
  const miles = distanceMeters / METERS_PER_MILE;
  const minutes = durationSeconds / 60;
  const baseCents = config.baseFareCents;
  const distanceChargeCents = Math.round(miles * config.perMileCents);
  const timeChargeCents = Math.round(minutes * config.perMinuteCents);
  const bookingFeeCents = config.bookingFeeCents;
  const rawSubtotal = baseCents + distanceChargeCents + timeChargeCents + bookingFeeCents;
  const surge = Math.max(1, Number(surgeMultiplier) || 1);
  const surged = Math.round(rawSubtotal * surge);
  const minimumFareApplied = surged < config.minimumFareCents;
  const subtotalCents = Math.max(surged, config.minimumFareCents);

  let discountCents = 0;
  let couponCode;
  if (coupon) {
    const categoryOk = !coupon.categories?.length || coupon.categories.includes(config.category);
    const minOk = subtotalCents >= (coupon.minSubtotalCents || 0);
    if (categoryOk && minOk) {
      if (coupon.type === 'percent') {
        discountCents = Math.round(subtotalCents * (coupon.percentOff / 100));
        if (coupon.maxDiscountCents)
          discountCents = Math.min(discountCents, coupon.maxDiscountCents);
      } else {
        discountCents = coupon.amountOffCents || 0;
      }
      discountCents = Math.max(0, Math.min(discountCents, subtotalCents));
      couponCode = coupon.code;
    }
  }

  const taxable = subtotalCents - discountCents;
  const taxCents = Math.round(taxable * taxRate);
  const totalCents = taxable + taxCents;

  return {
    currency: config.currency || 'usd',
    category: config.category,
    displayName: config.displayName,
    description: config.description,
    seats: config.seats,
    baseCents,
    distanceChargeCents,
    timeChargeCents,
    bookingFeeCents,
    surgeMultiplier: surge,
    surgeAmountCents: surged - rawSubtotal,
    minimumFareApplied,
    subtotalCents,
    discountCents,
    taxCents,
    taxRate,
    totalCents,
    cancellationFeeCents: config.cancellationFeeCents,
    couponCode,
    miles: Number(miles.toFixed(2)),
    minutes: Number(minutes.toFixed(1)),
  };
}

export function applyCommission(fare, commissionRate) {
  const commissionBase = Math.max(0, fare.subtotalCents - fare.discountCents);
  const commissionCents = Math.round(commissionBase * commissionRate);
  const driverEarningsCents = commissionBase - commissionCents;
  return { ...fare, commissionCents, driverEarningsCents };
}

export async function loadActiveCoupon(code) {
  if (!code) return null;
  const coupon = await Coupon.findOne({ code: String(code).trim().toUpperCase(), active: true });
  if (!coupon) throw new ApiError(400, 'Promo code is not valid');
  if (coupon.expiresAt && coupon.expiresAt.getTime() < Date.now()) {
    throw new ApiError(400, 'Promo code has expired');
  }
  if (coupon.usedCount >= coupon.usageLimit) {
    throw new ApiError(400, 'Promo code has reached its usage limit');
  }
  return coupon;
}

export async function quoteAllCategories({ distanceMeters, durationSeconds, couponCode }) {
  const [settings, configs, coupon] = await Promise.all([
    getSettings(),
    FareConfiguration.find({ active: true }).sort({ baseFareCents: 1 }),
    couponCode ? loadActiveCoupon(couponCode) : Promise.resolve(null),
  ]);
  if (!configs.length) throw new ApiError(500, 'Fare configuration is missing');
  const surge = settings.surgeEnabled ? settings.surgeMultiplier : 1;
  const categories = configs.map((config) =>
    calculateFare({
      config,
      distanceMeters,
      durationSeconds,
      surgeMultiplier: surge,
      taxRate: settings.taxRate,
      coupon,
    }),
  );
  return { settings, coupon, categories };
}

export async function quoteCategory({
  category,
  distanceMeters,
  durationSeconds,
  couponCode,
  reservedCouponId,
}) {
  const [settings, config] = await Promise.all([
    getSettings(),
    FareConfiguration.findOne({ category, active: true }),
  ]);
  if (!config) throw new ApiError(400, 'That ride category is unavailable');
  let coupon = null;
  if (reservedCouponId) {
    coupon = await Coupon.findById(reservedCouponId);
  } else if (couponCode) {
    coupon = await loadActiveCoupon(couponCode);
  }
  const surge = settings.surgeEnabled ? settings.surgeMultiplier : 1;
  const fare = applyCommission(
    calculateFare({
      config,
      distanceMeters,
      durationSeconds,
      surgeMultiplier: surge,
      taxRate: settings.taxRate,
      coupon,
    }),
    settings.commissionRate,
  );
  return { settings, coupon, fare };
}
