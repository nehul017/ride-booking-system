import Stripe from 'stripe';
import { env } from '../../config/env.js';
import { Payment } from '../../models/Payment.js';
import { Ride } from '../../models/Ride.js';
import { DriverProfile } from '../../models/DriverProfile.js';
import { RiderProfile } from '../../models/RiderProfile.js';
import { ApiError } from '../../utils/ApiError.js';
import { notify } from '../notification/notificationService.js';

let stripeClient = null;
let ioRef = null;

export function bindPaymentIo(io) {
  ioRef = io;
}

export function getStripe() {
  if (!env.stripeSecretKey) return null;
  if (!stripeClient) stripeClient = new Stripe(env.stripeSecretKey);
  return stripeClient;
}

export function paymentMode() {
  if (env.paymentProvider === 'stripe' && env.stripeSecretKey) return 'stripe';
  return 'dev';
}

function receiptNumber() {
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `RF-${stamp}-${rand}`;
}

export async function createRidePayment(ride, { kind = 'trip', amountCents, breakdown }) {
  const provider = paymentMode();
  const payment = await Payment.create({
    ride: ride._id,
    rider: ride.rider._id || ride.rider,
    driver: ride.driver?._id || ride.driver,
    amountCents,
    currency: 'usd',
    kind,
    status: amountCents === 0 ? 'paid' : 'pending',
    provider,
    receiptNumber: receiptNumber(),
    breakdown,
    paidAt: amountCents === 0 ? new Date() : undefined,
  });

  if (amountCents === 0) {
    await Ride.updateOne({ _id: ride._id }, { paymentStatus: 'waived' });
    return { payment, clientSecret: null, provider };
  }

  if (provider === 'stripe') {
    const stripe = getStripe();
    const intent = await stripe.paymentIntents.create({
      amount: amountCents,
      currency: 'usd',
      metadata: { rideId: String(ride._id), paymentId: String(payment._id), kind },
      automatic_payment_methods: { enabled: true },
    });
    payment.stripePaymentIntentId = intent.id;
    payment.status = 'processing';
    await payment.save();
    await Ride.updateOne({ _id: ride._id }, { paymentStatus: 'pending' });
    return { payment, clientSecret: intent.client_secret, provider };
  }

  await Ride.updateOne({ _id: ride._id }, { paymentStatus: 'pending' });
  return { payment, clientSecret: null, provider: 'dev' };
}

export async function markPaymentPaid(payment, { chargeId } = {}) {
  if (payment.status === 'paid') return payment;
  payment.status = 'paid';
  payment.paidAt = new Date();
  if (chargeId) payment.stripeChargeId = chargeId;
  await payment.save();

  const ride = await Ride.findById(payment.ride);
  if (ride) {
    ride.paymentStatus = 'paid';
    await ride.save();
    const earnings = ride.finalFare?.driverEarningsCents || ride.estimate?.driverEarningsCents || 0;
    if (payment.kind === 'trip' && ride.driver && earnings > 0) {
      await DriverProfile.updateOne(
        { user: ride.driver },
        { $inc: { lifetimeEarningsCents: earnings } },
      );
    }
    await notify(ride.rider, {
      type: 'payment.paid',
      title: 'Payment received',
      body: `Receipt ${payment.receiptNumber}`,
      data: { rideId: String(ride._id), paymentId: String(payment._id) },
    });
    ioRef?.to(`user:${ride.rider}`).emit('ride:payment-paid', {
      rideId: String(ride._id),
      paymentId: String(payment._id),
      receiptNumber: payment.receiptNumber,
    });
  }
  return payment;
}

export async function confirmDevPayment(paymentId, riderId) {
  if (paymentMode() !== 'dev') throw new ApiError(400, 'Development payments are disabled');
  const payment = await Payment.findOne({ _id: paymentId, rider: riderId });
  if (!payment) throw new ApiError(404, 'Payment not found');
  if (!['pending', 'processing'].includes(payment.status)) {
    throw new ApiError(409, 'Payment cannot be confirmed');
  }
  return markPaymentPaid(payment);
}

export async function refundPayment(payment, amountCents, actorNote) {
  if (payment.status !== 'paid') throw new ApiError(409, 'Only paid charges can be refunded');
  const amount = amountCents || payment.amountCents;
  if (amount > payment.amountCents - payment.refundedCents) {
    throw new ApiError(400, 'Refund exceeds the remaining amount');
  }
  if (payment.provider === 'stripe') {
    const stripe = getStripe();
    if (!stripe || !payment.stripePaymentIntentId)
      throw new ApiError(400, 'Stripe payment is missing an intent');
    await stripe.refunds.create({
      payment_intent: payment.stripePaymentIntentId,
      amount,
    });
  }
  payment.refundedCents += amount;
  if (payment.refundedCents >= payment.amountCents) payment.status = 'refunded';
  await payment.save();
  await Ride.updateOne({ _id: payment.ride }, { paymentStatus: 'refunded' });
  return { payment, note: actorNote || '' };
}

export async function handleStripeEvent(rawBody, signature) {
  const stripe = getStripe();
  if (!stripe || !env.stripeWebhookSecret) {
    throw new ApiError(400, 'Stripe webhooks are not configured');
  }
  const event = stripe.webhooks.constructEvent(rawBody, signature, env.stripeWebhookSecret);
  if (event.type === 'payment_intent.succeeded') {
    const intent = event.data.object;
    const payment = await Payment.findOne({ stripePaymentIntentId: intent.id });
    if (payment) await markPaymentPaid(payment, { chargeId: intent.latest_charge });
  }
  if (event.type === 'payment_intent.payment_failed') {
    const intent = event.data.object;
    const payment = await Payment.findOne({ stripePaymentIntentId: intent.id });
    if (payment && payment.status !== 'paid') {
      payment.status = 'failed';
      payment.failureMessage = intent.last_payment_error?.message || 'Payment failed';
      await payment.save();
      await Ride.updateOne({ _id: payment.ride }, { paymentStatus: 'failed' });
    }
  }
  return event;
}

export async function listSavedMethods(userId) {
  const profile = await RiderProfile.findOne({ user: userId });
  return profile?.savedPaymentMethods || [];
}

export async function addDevPaymentMethod(userId, { brand = 'Visa', last4 = '4242' }) {
  if (paymentMode() !== 'dev')
    throw new ApiError(400, 'Use Stripe setup when live payments are enabled');
  if (!/^\d{4}$/.test(last4)) throw new ApiError(400, 'Enter only the last 4 digits');
  const profile = await RiderProfile.findOne({ user: userId });
  if (!profile) throw new ApiError(404, 'Rider profile not found');
  profile.savedPaymentMethods.forEach((method) => {
    method.isDefault = false;
  });
  profile.savedPaymentMethods.push({
    provider: 'dev',
    providerMethodId: `dev_${Date.now()}`,
    brand,
    last4,
    isDefault: true,
  });
  await profile.save();
  return profile.savedPaymentMethods;
}
