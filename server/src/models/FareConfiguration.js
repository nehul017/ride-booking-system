import mongoose from 'mongoose';

const fareConfigurationSchema = new mongoose.Schema(
  {
    category: {
      type: String,
      enum: ['economy', 'comfort', 'premium', 'suv'],
      required: true,
      unique: true,
    },
    displayName: { type: String, required: true },
    description: { type: String, default: '' },
    baseFareCents: { type: Number, required: true, min: 0 },
    perMileCents: { type: Number, required: true, min: 0 },
    perMinuteCents: { type: Number, required: true, min: 0 },
    bookingFeeCents: { type: Number, required: true, min: 0 },
    minimumFareCents: { type: Number, required: true, min: 0 },
    cancellationFeeCents: { type: Number, required: true, min: 0 },
    seats: { type: Number, default: 4 },
    currency: { type: String, default: 'usd' },
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export const FareConfiguration = mongoose.model('FareConfiguration', fareConfigurationSchema);
