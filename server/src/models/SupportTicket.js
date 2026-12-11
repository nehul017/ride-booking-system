import mongoose from 'mongoose';

const ticketMessageSchema = new mongoose.Schema(
  {
    sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    senderRole: { type: String, enum: ['rider', 'driver', 'admin'], required: true },
    body: { type: String, required: true, maxlength: 2000 },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true },
);

const supportTicketSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    userRole: { type: String, enum: ['rider', 'driver'], required: true },
    ride: { type: mongoose.Schema.Types.ObjectId, ref: 'Ride' },
    subject: { type: String, required: true, maxlength: 140 },
    status: { type: String, enum: ['open', 'pending', 'resolved'], default: 'open', index: true },
    priority: { type: String, enum: ['low', 'normal', 'high'], default: 'normal' },
    messages: { type: [ticketMessageSchema], default: [] },
  },
  { timestamps: true },
);

export const SupportTicket = mongoose.model('SupportTicket', supportTicketSchema);
