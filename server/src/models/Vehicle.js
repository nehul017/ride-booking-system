import mongoose from 'mongoose';

const vehicleSchema = new mongoose.Schema(
  {
    driver: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    make: { type: String, required: true, trim: true, maxlength: 40 },
    model: { type: String, required: true, trim: true, maxlength: 40 },
    year: { type: Number, required: true, min: 1990, max: 2100 },
    color: { type: String, required: true, trim: true, maxlength: 30 },
    plate: { type: String, required: true, unique: true, uppercase: true, trim: true },
    category: {
      type: String,
      enum: ['economy', 'comfort', 'premium', 'suv'],
      required: true,
      index: true,
    },
    seats: { type: Number, default: 4, min: 1, max: 8 },
    status: { type: String, enum: ['active', 'suspended'], default: 'active', index: true },
  },
  { timestamps: true },
);

export const Vehicle = mongoose.model('Vehicle', vehicleSchema);
