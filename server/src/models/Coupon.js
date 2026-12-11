import mongoose from 'mongoose';

const couponSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    description: { type: String, default: '' },
    type: { type: String, enum: ['percent', 'fixed'], required: true },
    percentOff: { type: Number, min: 1, max: 100 },
    amountOffCents: { type: Number, min: 1 },
    maxDiscountCents: Number,
    minSubtotalCents: { type: Number, default: 0 },
    usageLimit: { type: Number, default: 1000 },
    usedCount: { type: Number, default: 0 },
    expiresAt: Date,
    active: { type: Boolean, default: true },
    categories: { type: [String], default: [] },
  },
  { timestamps: true },
);

export const Coupon = mongoose.model('Coupon', couponSchema);
