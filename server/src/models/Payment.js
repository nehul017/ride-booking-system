import mongoose from 'mongoose';

const paymentSchema = new mongoose.Schema(
  {
    ride: { type: mongoose.Schema.Types.ObjectId, ref: 'Ride', required: true, index: true },
    rider: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    driver: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    amountCents: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'usd' },
    kind: { type: String, enum: ['trip', 'cancellation'], required: true },
    status: {
      type: String,
      enum: ['pending', 'processing', 'paid', 'failed', 'refunded'],
      default: 'pending',
      index: true,
    },
    provider: { type: String, enum: ['stripe', 'dev'], required: true },
    stripePaymentIntentId: { type: String, index: true },
    stripeChargeId: String,
    receiptNumber: { type: String, unique: true },
    breakdown: mongoose.Schema.Types.Mixed,
    failureMessage: String,
    refundedCents: { type: Number, default: 0 },
    paidAt: Date,
  },
  { timestamps: true },
);

export const Payment = mongoose.model('Payment', paymentSchema);
