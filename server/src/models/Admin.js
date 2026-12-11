import mongoose from 'mongoose';

const adminSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    permissions: {
      type: [String],
      default: [
        'riders',
        'drivers',
        'rides',
        'fares',
        'payments',
        'support',
        'reports',
        'settings',
      ],
    },
  },
  { timestamps: true },
);

export const Admin = mongoose.model('Admin', adminSchema);
