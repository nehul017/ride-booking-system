import mongoose from 'mongoose';

const driverLocationSchema = new mongoose.Schema(
  {
    driver: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    location: {
      type: { type: String, enum: ['Point'], default: 'Point' },
      coordinates: { type: [Number], required: true },
    },
    heading: { type: Number, default: 0 },
    speed: { type: Number, default: 0 },
    isOnline: { type: Boolean, default: false, index: true },
  },
  { timestamps: true },
);

driverLocationSchema.index({ location: '2dsphere' });

export const DriverLocation = mongoose.model('DriverLocation', driverLocationSchema);
