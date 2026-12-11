import mongoose from 'mongoose';

const placeSchema = new mongoose.Schema(
  {
    address: { type: String, required: true, maxlength: 200 },
    location: {
      type: { type: String, enum: ['Point'], default: 'Point' },
      coordinates: { type: [Number], required: true },
    },
  },
  { _id: false },
);

const offerSchema = new mongoose.Schema(
  {
    driver: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'rejected', 'expired', 'lost'],
      default: 'pending',
    },
    offeredAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true },
  },
  { _id: false },
);

const messageSchema = new mongoose.Schema(
  {
    sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    senderRole: { type: String, enum: ['rider', 'driver'], required: true },
    body: { type: String, required: true, maxlength: 500 },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true },
);

const fareSchema = new mongoose.Schema(
  {
    currency: { type: String, default: 'usd' },
    baseCents: Number,
    distanceChargeCents: Number,
    timeChargeCents: Number,
    bookingFeeCents: Number,
    surgeMultiplier: Number,
    surgeAmountCents: Number,
    minimumFareApplied: Boolean,
    subtotalCents: Number,
    discountCents: Number,
    taxCents: Number,
    taxRate: Number,
    totalCents: Number,
    cancellationFeeCents: Number,
    commissionCents: Number,
    driverEarningsCents: Number,
    couponCode: String,
  },
  { _id: false },
);

const rideSchema = new mongoose.Schema(
  {
    rider: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    driver: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    vehicle: { type: mongoose.Schema.Types.ObjectId, ref: 'Vehicle', default: null },
    pickup: { type: placeSchema, required: true },
    destination: { type: placeSchema, required: true },
    category: { type: String, enum: ['economy', 'comfort', 'premium', 'suv'], required: true },
    status: {
      type: String,
      enum: [
        'searching',
        'accepted',
        'arrived',
        'in_progress',
        'completed',
        'cancelled',
        'expired',
      ],
      default: 'searching',
      index: true,
    },
    distanceMeters: { type: Number, required: true },
    durationSeconds: { type: Number, required: true },
    actualDistanceMeters: Number,
    actualDurationSeconds: Number,
    routePath: { type: [[Number]], default: [] },
    trail: {
      type: [
        {
          coordinates: [Number],
          recordedAt: Date,
        },
      ],
      default: [],
    },
    estimate: fareSchema,
    finalFare: fareSchema,
    coupon: { type: mongoose.Schema.Types.ObjectId, ref: 'Coupon' },
    otpHash: { type: String, select: false },
    startPin: { type: String, select: false },
    paymentStatus: {
      type: String,
      enum: ['none', 'pending', 'authorized', 'paid', 'failed', 'refunded', 'waived'],
      default: 'none',
    },
    offers: { type: [offerSchema], default: [] },
    dispatch: {
      radiusMeters: Number,
      attempt: { type: Number, default: 0 },
    },
    messages: { type: [messageSchema], default: [] },
    cancelReason: { type: String, maxlength: 300 },
    cancelledBy: { type: String, enum: ['rider', 'driver', 'admin', 'system'] },
    timeline: {
      type: [
        {
          status: String,
          at: Date,
          actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
          note: String,
        },
      ],
      default: [],
    },
    acceptedAt: Date,
    arrivedAt: Date,
    startedAt: Date,
    completedAt: Date,
    cancelledAt: Date,
  },
  { timestamps: true },
);

rideSchema.index({ 'pickup.location': '2dsphere' });
rideSchema.index({ rider: 1, createdAt: -1 });
rideSchema.index({ driver: 1, status: 1 });
rideSchema.index({ status: 1, createdAt: -1 });

export const ACTIVE_RIDE_STATUSES = ['searching', 'accepted', 'arrived', 'in_progress'];
export const Ride = mongoose.model('Ride', rideSchema);
