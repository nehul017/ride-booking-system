import mongoose from 'mongoose';

const favoriteSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, maxlength: 40 },
    address: { type: String, required: true, maxlength: 200 },
    location: {
      type: { type: String, enum: ['Point'], default: 'Point' },
      coordinates: { type: [Number], required: true },
    },
  },
  { _id: true },
);

const paymentMethodSchema = new mongoose.Schema(
  {
    provider: { type: String, enum: ['stripe', 'dev'], required: true },
    providerMethodId: { type: String, required: true },
    brand: { type: String, required: true },
    last4: { type: String, required: true, minlength: 4, maxlength: 4 },
    expMonth: Number,
    expYear: Number,
    isDefault: { type: Boolean, default: false },
  },
  { _id: true },
);

const riderProfileSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    stripeCustomerId: String,
    favoriteLocations: { type: [favoriteSchema], default: [] },
    savedPaymentMethods: { type: [paymentMethodSchema], default: [] },
    ratingAvg: { type: Number, default: 5, min: 0, max: 5 },
    ratingCount: { type: Number, default: 0 },
  },
  { timestamps: true },
);

export const RiderProfile = mongoose.model('RiderProfile', riderProfileSchema);
