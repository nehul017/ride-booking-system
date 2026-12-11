import { Notification } from '../../models/Notification.js';

let ioRef = null;

export function bindNotificationIo(io) {
  ioRef = io;
}

export async function notify(userId, payload) {
  const notification = await Notification.create({
    user: userId,
    type: payload.type,
    title: payload.title,
    body: payload.body,
    data: payload.data || {},
  });
  ioRef?.to(`user:${userId}`).emit('notification', {
    id: notification.id,
    type: notification.type,
    title: notification.title,
    body: notification.body,
    data: notification.data,
    createdAt: notification.createdAt,
  });
  return notification;
}
