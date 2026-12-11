import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export function signAccessToken(user) {
  return jwt.sign({ sub: String(user._id), role: user.role, type: 'access' }, env.jwtAccessSecret, {
    expiresIn: env.jwtAccessExpires,
  });
}

export function signRefreshToken(user, jti) {
  return jwt.sign(
    { sub: String(user._id), role: user.role, type: 'refresh', jti },
    env.jwtRefreshSecret,
    {
      expiresIn: env.jwtRefreshExpires,
    },
  );
}

export function verifyAccessToken(token) {
  const payload = jwt.verify(token, env.jwtAccessSecret);
  if (payload.type !== 'access') throw new Error('Invalid token type');
  return payload;
}

export function verifyRefreshToken(token) {
  const payload = jwt.verify(token, env.jwtRefreshSecret);
  if (payload.type !== 'refresh') throw new Error('Invalid token type');
  return payload;
}

export function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

export function hashToken(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function randomOtp() {
  return String(crypto.randomInt(0, 10000)).padStart(4, '0');
}

export function hashOtp(otp) {
  return crypto.createHmac('sha256', env.jwtAccessSecret).update(String(otp)).digest('hex');
}

export function otpMatches(otp, hash) {
  if (!otp || !hash) return false;
  const next = hashOtp(otp);
  const a = Buffer.from(next);
  const b = Buffer.from(hash);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
