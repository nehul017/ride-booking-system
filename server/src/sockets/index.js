import { Server } from 'socket.io';
import { env } from '../config/env.js';
import { DriverLocation } from '../models/DriverLocation.js';
import { DriverProfile } from '../models/DriverProfile.js';
import { Ride } from '../models/Ride.js';
import { User } from '../models/User.js';
import { acceptRide, rejectRide } from '../services/dispatch/dispatchService.js';
import { completeTrip, markArrived, startTrip } from '../services/ride/rideService.js';
import { updateDriverLocation } from '../services/tracking/trackingService.js';
import { verifyAccessToken } from '../utils/tokens.js';

const disconnectTimers = new Map();

function ackError(ack, error) {
  ack?.({ ok: false, message: error.message || 'Request failed' });
}

export function initSocket(httpServer) {
  const io = new Server(httpServer, {
    cors: { origin: env.clientOrigin, credentials: true },
  });

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error('Authentication required'));
      const payload = verifyAccessToken(token);
      const user = await User.findById(payload.sub).select('role status');
      if (!user || user.status !== 'active') return next(new Error('Unauthorized'));
      socket.user = { id: String(user._id), role: user.role };
      return next();
    } catch {
      return next(new Error('Unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    socket.join(`user:${socket.user.id}`);
    if (socket.user.role === 'admin') socket.join('admin:live');

    if (socket.user.role === 'driver') {
      const pending = disconnectTimers.get(socket.user.id);
      if (pending) clearTimeout(pending);
      DriverProfile.updateOne({ user: socket.user.id }, { socketConnected: true }).catch(() => {});
      socket.emit('driver:online', { connected: true });
    }

    socket.on('ride:subscribe', async (rideId) => {
      if (!/^[a-f\d]{24}$/i.test(String(rideId || ''))) return;
      const ride = await Ride.findById(rideId).select('rider driver');
      if (!ride) return;
      const allowed =
        socket.user.role === 'admin' ||
        String(ride.rider) === socket.user.id ||
        String(ride.driver) === socket.user.id;
      if (!allowed) {
        socket.emit('error', { message: 'You cannot subscribe to this ride' });
        return;
      }
      socket.join(`ride:${rideId}`);
    });

    socket.on('driver:location-update', async (payload = {}, ack) => {
      if (socket.user.role !== 'driver') return ackError(ack, new Error('Drivers only'));
      try {
        const data = await updateDriverLocation(socket.user.id, payload);
        ack?.({ ok: true, data });
      } catch (error) {
        ackError(ack, error);
      }
    });

    socket.on('driver:accept-ride', async (payload = {}, ack) => {
      if (socket.user.role !== 'driver') return ackError(ack, new Error('Drivers only'));
      try {
        const result = await acceptRide(payload.rideId, socket.user.id);
        ack?.({ ok: true, rideId: String(result.ride._id) });
      } catch (error) {
        ackError(ack, error);
      }
    });

    socket.on('driver:reject-ride', async (payload = {}, ack) => {
      if (socket.user.role !== 'driver') return ackError(ack, new Error('Drivers only'));
      try {
        await rejectRide(payload.rideId, socket.user.id, 'rejected');
        ack?.({ ok: true });
      } catch (error) {
        ackError(ack, error);
      }
    });

    socket.on('driver:arrived', async (payload = {}, ack) => {
      if (socket.user.role !== 'driver') return;
      try {
        await markArrived(payload.rideId, socket.user.id);
        ack?.({ ok: true });
      } catch (error) {
        ackError(ack, error);
      }
    });

    socket.on('driver:start-ride', async (payload = {}, ack) => {
      if (socket.user.role !== 'driver') return;
      try {
        await startTrip(payload.rideId, socket.user.id, payload.pin);
        ack?.({ ok: true });
      } catch (error) {
        ackError(ack, error);
      }
    });

    socket.on('driver:complete-ride', async (payload = {}, ack) => {
      if (socket.user.role !== 'driver') return;
      try {
        const result = await completeTrip(payload.rideId, socket.user.id);
        ack?.({ ok: true, paymentId: String(result.payment._id) });
      } catch (error) {
        ackError(ack, error);
      }
    });

    socket.on('disconnect', () => {
      if (socket.user.role !== 'driver') return;
      const timer = setTimeout(async () => {
        const room = io.sockets.adapter.rooms.get(`user:${socket.user.id}`);
        if (room && room.size > 0) return;
        disconnectTimers.delete(socket.user.id);
        const profile = await DriverProfile.findOne({ user: socket.user.id });
        if (!profile) return;
        profile.socketConnected = false;
        if (!profile.activeRide && profile.isOnline) {
          profile.isOnline = false;
          await DriverLocation.updateOne({ driver: socket.user.id }, { isOnline: false });
          io.to('admin:live').emit('admin:driver-location-update', {
            driverId: socket.user.id,
            online: false,
          });
        } else if (profile.activeRide) {
          io.to('admin:live').emit('admin:live-ride-update', {
            rideId: String(profile.activeRide),
            driverDisconnected: true,
          });
        }
        await profile.save();
      }, 20000);
      disconnectTimers.set(socket.user.id, timer);
    });
  });

  return io;
}
