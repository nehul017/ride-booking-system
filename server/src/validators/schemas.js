import { z } from 'zod';

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');

export const registerSchema = z.object({
  body: z.object({
    firstName: z.string().trim().min(1).max(60),
    lastName: z.string().trim().min(1).max(60),
    email: z.string().email(),
    phone: z.string().trim().min(8).max(20).optional().or(z.literal('')),
    password: z
      .string()
      .min(8)
      .max(72)
      .regex(/[A-Za-z]/, 'Include a letter')
      .regex(/\d/, 'Include a number'),
    role: z.enum(['rider', 'driver']),
  }),
});

export const loginSchema = z.object({
  body: z.object({
    email: z.string().email(),
    password: z.string().min(1),
    portal: z.enum(['rider', 'driver', 'admin']).optional(),
  }),
});

export const emailTokenSchema = z.object({
  body: z.object({ token: z.string().min(10) }),
});

export const phoneSchema = z.object({
  body: z.object({ phone: z.string().trim().min(8).max(20) }),
});

export const verifyPhoneSchema = z.object({
  body: z.object({ code: z.string().regex(/^\d{4,6}$/) }),
});

export const forgotSchema = z.object({
  body: z.object({ email: z.string().email() }),
});

export const resetSchema = z.object({
  body: z.object({
    token: z.string().min(10),
    password: z
      .string()
      .min(8)
      .max(72)
      .regex(/[A-Za-z]/)
      .regex(/\d/),
  }),
});

export const placeSchema = z.object({
  address: z.string().trim().min(2).max(200).optional(),
  name: z.string().max(200).optional(),
  lat: z.number().gte(-90).lte(90).optional(),
  lng: z.number().gte(-180).lte(180).optional(),
  placeId: z.string().optional(),
  id: z.string().optional(),
});

export const estimateSchema = z.object({
  body: z.object({
    pickup: placeSchema,
    destination: placeSchema,
    couponCode: z.string().max(40).optional().or(z.literal('')),
  }),
});

export const createRideSchema = z.object({
  body: z.object({
    pickup: placeSchema,
    destination: placeSchema,
    category: z.enum(['economy', 'comfort', 'premium', 'suv']),
    couponCode: z.string().max(40).optional().or(z.literal('')),
  }),
});

export const idParam = z.object({ params: z.object({ id: objectId }) });

export const cancelSchema = z.object({
  params: z.object({ id: objectId }),
  body: z.object({ reason: z.string().trim().min(3).max(300) }),
});

export const pinSchema = z.object({
  params: z.object({ id: objectId }),
  body: z.object({ pin: z.string().regex(/^\d{4}$/) }),
});

export const messageSchema = z.object({
  params: z.object({ id: objectId }),
  body: z.object({ body: z.string().trim().min(1).max(500) }),
});

export const reviewSchema = z.object({
  body: z.object({
    rideId: objectId,
    rating: z.number().int().min(1).max(5),
    comment: z.string().max(500).optional().or(z.literal('')),
  }),
});

export const favoriteSchema = z.object({
  body: z.object({
    label: z.string().trim().min(1).max(40),
    address: z.string().trim().min(2).max(200),
    lat: z.number().gte(-90).lte(90),
    lng: z.number().gte(-180).lte(180),
  }),
});

export const vehicleSchema = z.object({
  body: z.object({
    make: z.string().trim().min(1).max(40),
    model: z.string().trim().min(1).max(40),
    year: z.number().int().min(1990).max(2100),
    color: z.string().trim().min(1).max(30),
    plate: z.string().trim().min(2).max(12),
    category: z.enum(['economy', 'comfort', 'premium', 'suv']),
    seats: z.number().int().min(1).max(8).optional(),
  }),
});

export const locationSchema = z.object({
  body: z.object({
    lat: z.number().gte(-90).lte(90),
    lng: z.number().gte(-180).lte(180),
    heading: z.number().optional(),
    speed: z.number().optional(),
  }),
});

export const availabilitySchema = z.object({
  body: z.object({
    online: z.boolean(),
    lat: z.number().gte(-90).lte(90).optional(),
    lng: z.number().gte(-180).lte(180).optional(),
  }),
});

export const profileSchema = z.object({
  body: z.object({
    firstName: z.string().trim().min(1).max(60).optional(),
    lastName: z.string().trim().min(1).max(60).optional(),
    phone: z.string().trim().min(8).max(20).optional(),
  }),
});

export const ticketSchema = z.object({
  body: z.object({
    subject: z.string().trim().min(3).max(140),
    body: z.string().trim().min(3).max(2000),
    rideId: objectId.optional(),
    priority: z.enum(['low', 'normal', 'high']).optional(),
  }),
});

export const fareUpdateSchema = z.object({
  params: z.object({ category: z.enum(['economy', 'comfort', 'premium', 'suv']) }),
  body: z.object({
    displayName: z.string().min(1).max(40).optional(),
    description: z.string().max(200).optional(),
    baseFareCents: z.number().int().min(0).optional(),
    perMileCents: z.number().int().min(0).optional(),
    perMinuteCents: z.number().int().min(0).optional(),
    bookingFeeCents: z.number().int().min(0).optional(),
    minimumFareCents: z.number().int().min(0).optional(),
    cancellationFeeCents: z.number().int().min(0).optional(),
    active: z.boolean().optional(),
  }),
});

export const settingsSchema = z.object({
  body: z.object({
    taxRate: z.number().min(0).max(0.3).optional(),
    commissionRate: z.number().min(0).max(0.5).optional(),
    surgeEnabled: z.boolean().optional(),
    surgeMultiplier: z.number().min(1).max(5).optional(),
    matchRadiusMeters: z.number().int().min(500).max(100000).optional(),
    offerTimeoutSeconds: z.number().int().min(8).max(120).optional(),
    maxDispatchAttempts: z.number().int().min(1).max(12).optional(),
    offerBatchSize: z.number().int().min(1).max(10).optional(),
  }),
});

export const couponSchema = z.object({
  body: z.object({
    code: z.string().trim().min(3).max(20),
    description: z.string().max(200).optional(),
    type: z.enum(['percent', 'fixed']),
    percentOff: z.number().min(1).max(100).optional(),
    amountOffCents: z.number().int().min(1).optional(),
    maxDiscountCents: z.number().int().min(1).optional(),
    usageLimit: z.number().int().min(1).optional(),
    expiresAt: z.string().datetime().optional(),
    active: z.boolean().optional(),
    categories: z.array(z.enum(['economy', 'comfort', 'premium', 'suv'])).optional(),
  }),
});

export const devCardSchema = z.object({
  body: z.object({
    brand: z.string().trim().min(2).max(20).optional(),
    last4: z.string().regex(/^\d{4}$/),
  }),
});

export const payoutSchema = z.object({
  body: z.object({
    driverId: objectId,
    amountCents: z.number().int().min(1),
    note: z.string().max(300).optional(),
  }),
});

export const decisionSchema = z.object({
  params: z.object({ id: objectId }),
  body: z.object({
    decision: z.enum(['approved', 'rejected', 'suspended']),
    reason: z.string().max(500).optional(),
  }),
});
