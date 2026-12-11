import mongoose from 'mongoose';

const platformSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'default', unique: true },
    currency: { type: String, default: 'usd' },
    taxRate: { type: Number, default: 0.08, min: 0, max: 0.3 },
    commissionRate: { type: Number, default: 0.2, min: 0, max: 0.5 },
    surgeEnabled: { type: Boolean, default: false },
    surgeMultiplier: { type: Number, default: 1, min: 1, max: 5 },
    matchRadiusMeters: { type: Number, default: 20000, min: 500, max: 100000 },
    offerTimeoutSeconds: { type: Number, default: 20, min: 8, max: 120 },
    maxDispatchAttempts: { type: Number, default: 4, min: 1, max: 12 },
    offerBatchSize: { type: Number, default: 3, min: 1, max: 10 },
    radiusGrowthFactor: { type: Number, default: 1.4, min: 1, max: 3 },
  },
  { timestamps: true },
);

export const PlatformSettings = mongoose.model('PlatformSettings', platformSettingsSchema);

export async function getSettings() {
  let settings = await PlatformSettings.findOne({ key: 'default' });
  if (!settings) settings = await PlatformSettings.create({ key: 'default' });
  return settings;
}
