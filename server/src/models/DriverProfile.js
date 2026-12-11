import mongoose from 'mongoose';

const documentSchema = new mongoose.Schema(
  {
    filename: String,
    originalName: String,
    mimeType: String,
    uploadedAt: Date,
    status: {
      type: String,
      enum: ['missing', 'uploaded', 'approved', 'rejected'],
      default: 'missing',
    },
  },
  { _id: false },
);

const driverProfileSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    verificationStatus: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'suspended'],
      default: 'pending',
      index: true,
    },
    rejectionReason: { type: String, maxlength: 500 },
    isOnline: { type: Boolean, default: false, index: true },
    socketConnected: { type: Boolean, default: false },
    activeRide: { type: mongoose.Schema.Types.ObjectId, ref: 'Ride', default: null },
    vehicle: { type: mongoose.Schema.Types.ObjectId, ref: 'Vehicle' },
    documents: {
      license: { type: documentSchema, default: () => ({ status: 'missing' }) },
      registration: { type: documentSchema, default: () => ({ status: 'missing' }) },
      insurance: { type: documentSchema, default: () => ({ status: 'missing' }) },
      photo: { type: documentSchema, default: () => ({ status: 'missing' }) },
    },
    ratingAvg: { type: Number, default: 5, min: 0, max: 5 },
    ratingCount: { type: Number, default: 0 },
    lifetimeEarningsCents: { type: Number, default: 0 },
    stripeAccountId: String,
  },
  { timestamps: true },
);

driverProfileSchema.index({ verificationStatus: 1, isOnline: 1, activeRide: 1 });

export const DriverProfile = mongoose.model('DriverProfile', driverProfileSchema);
