import bcrypt from 'bcryptjs';
import { Admin } from '../models/Admin.js';
import { DriverProfile } from '../models/DriverProfile.js';
import { RiderProfile } from '../models/RiderProfile.js';
import { User } from '../models/User.js';
import { sendEmail, sendSms } from '../services/mailer.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendOk } from '../utils/apiResponse.js';
import {
  hashToken,
  randomOtp,
  randomToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../utils/tokens.js';
import { env } from '../config/env.js';
import { audit } from '../services/audit.js';

const cookieOptions = {
  httpOnly: true,
  secure: env.nodeEnv === 'production',
  sameSite: 'lax',
  path: '/api/auth',
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

function publicUser(user) {
  return {
    id: user.id,
    email: user.email,
    phone: user.phone || '',
    firstName: user.firstName,
    lastName: user.lastName,
    role: user.role,
    emailVerified: user.emailVerified,
    phoneVerified: user.phoneVerified,
    status: user.status,
  };
}

async function issueSession(res, user) {
  const jti = randomToken(16);
  const sessions = (user.refreshSessions || [])
    .filter((session) => session.expiresAt > new Date())
    .slice(-4);
  sessions.push({ jti, expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) });
  user.refreshSessions = sessions;
  await user.save();
  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user, jti);
  res.cookie('refreshToken', refreshToken, cookieOptions);
  return accessToken;
}

export const register = asyncHandler(async (req, res) => {
  const { firstName, lastName, email, phone, password, role } = req.body;
  const passwordHash = await bcrypt.hash(password, 12);
  const emailToken = randomToken(24);
  const user = await User.create({
    firstName,
    lastName,
    email,
    phone: phone || undefined,
    passwordHash,
    role,
    emailVerifyTokenHash: hashToken(emailToken),
    emailVerifyExpires: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });
  if (role === 'rider') await RiderProfile.create({ user: user._id });
  if (role === 'driver') await DriverProfile.create({ user: user._id });

  const verifyLink = `${env.clientOrigin}/verify-email?token=${emailToken}`;
  const emailResult = await sendEmail({
    to: user.email,
    subject: 'Verify your RideFlow email',
    text: `Confirm your email: ${verifyLink}`,
  });
  await audit(req, 'auth.register', 'User', user._id, { role });
  sendOk(
    res,
    {
      user: publicUser(user),
      verification: {
        emailDelivered: emailResult.delivered,
        devEmailToken: env.exposeDevTokens && !emailResult.delivered ? emailToken : undefined,
      },
    },
    undefined,
    201,
  );
});

export const login = asyncHandler(async (req, res) => {
  const { email, password, portal } = req.body;
  const user = await User.findOne({ email: email.toLowerCase() }).select(
    '+passwordHash +refreshSessions',
  );
  if (!user) throw new ApiError(401, 'Invalid email or password');
  const match = await bcrypt.compare(password, user.passwordHash);
  if (!match) throw new ApiError(401, 'Invalid email or password');
  if (user.status !== 'active') throw new ApiError(403, 'This account is suspended');
  if (portal && user.role !== portal)
    throw new ApiError(403, `Use the ${user.role} sign-in page for this account`);
  const accessToken = await issueSession(res, user);
  await audit(req, 'auth.login', 'User', user._id, { role: user.role });
  sendOk(res, { accessToken, user: publicUser(user) });
});

export const refresh = asyncHandler(async (req, res) => {
  const token = req.cookies?.refreshToken || req.body?.refreshToken;
  if (!token) throw new ApiError(401, 'Refresh token missing');
  let payload;
  try {
    payload = verifyRefreshToken(token);
  } catch {
    throw new ApiError(401, 'Invalid refresh token');
  }
  const user = await User.findById(payload.sub).select('+refreshSessions');
  if (!user || user.status !== 'active') throw new ApiError(401, 'Invalid refresh token');
  const session = user.refreshSessions.find(
    (item) => item.jti === payload.jti && item.expiresAt > new Date(),
  );
  if (!session) throw new ApiError(401, 'Session expired');
  user.refreshSessions = user.refreshSessions.filter((item) => item.jti !== payload.jti);
  const accessToken = await issueSession(res, user);
  sendOk(res, { accessToken, user: publicUser(user) });
});

export const logout = asyncHandler(async (req, res) => {
  const token = req.cookies?.refreshToken;
  if (token) {
    try {
      const payload = verifyRefreshToken(token);
      await User.updateOne(
        { _id: payload.sub },
        { $pull: { refreshSessions: { jti: payload.jti } } },
      );
    } catch {
      // Ignore invalid cookies on logout.
    }
  }
  res.clearCookie('refreshToken', { ...cookieOptions, maxAge: 0 });
  sendOk(res, { loggedOut: true });
});

export const me = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) throw new ApiError(404, 'User not found');
  const extra = {};
  if (user.role === 'driver')
    extra.driver = await DriverProfile.findOne({ user: user._id }).populate('vehicle');
  if (user.role === 'rider') extra.rider = await RiderProfile.findOne({ user: user._id });
  if (user.role === 'admin') extra.admin = await Admin.findOne({ user: user._id });
  sendOk(res, { user: publicUser(user), ...extra });
});

export const verifyEmail = asyncHandler(async (req, res) => {
  const user = await User.findOne({
    emailVerifyTokenHash: hashToken(req.body.token),
    emailVerifyExpires: { $gt: new Date() },
  }).select('+emailVerifyTokenHash');
  if (!user) throw new ApiError(400, 'Verification link is invalid or expired');
  user.emailVerified = true;
  user.emailVerifyTokenHash = undefined;
  user.emailVerifyExpires = undefined;
  await user.save();
  sendOk(res, { verified: true });
});

export const requestPhoneOtp = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id).select('+phoneOtpHash');
  const code = randomOtp();
  user.phone = req.body.phone;
  user.phoneVerified = false;
  user.phoneOtpHash = hashToken(code);
  user.phoneOtpExpires = new Date(Date.now() + 10 * 60 * 1000);
  await user.save();
  const sms = await sendSms({ to: req.body.phone, body: `Your RideFlow code is ${code}` });
  sendOk(res, {
    sent: sms.delivered,
    devCode: env.exposeDevTokens && !sms.delivered ? code : undefined,
  });
});

export const verifyPhone = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id).select('+phoneOtpHash +phoneOtpExpires');
  if (!user.phoneOtpHash || !user.phoneOtpExpires || user.phoneOtpExpires < new Date()) {
    throw new ApiError(400, 'Code expired. Request a new one.');
  }
  if (hashToken(req.body.code) !== user.phoneOtpHash) throw new ApiError(400, 'Incorrect code');
  user.phoneVerified = true;
  user.phoneOtpHash = undefined;
  user.phoneOtpExpires = undefined;
  await user.save();
  sendOk(res, { phoneVerified: true });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: req.body.email.toLowerCase() }).select(
    '+resetTokenHash',
  );
  const response = { sent: true };
  if (user) {
    const token = randomToken(24);
    user.resetTokenHash = hashToken(token);
    user.resetExpires = new Date(Date.now() + 30 * 60 * 1000);
    await user.save();
    const link = `${env.clientOrigin}/reset-password?token=${token}`;
    const emailResult = await sendEmail({
      to: user.email,
      subject: 'Reset your RideFlow password',
      text: `Reset your password: ${link}`,
    });
    if (env.exposeDevTokens && !emailResult.delivered) response.devResetToken = token;
  }
  sendOk(res, response);
});

export const resetPassword = asyncHandler(async (req, res) => {
  const user = await User.findOne({
    resetTokenHash: hashToken(req.body.token),
    resetExpires: { $gt: new Date() },
  }).select('+passwordHash +resetTokenHash +refreshSessions');
  if (!user) throw new ApiError(400, 'Reset link is invalid or expired');
  user.passwordHash = await bcrypt.hash(req.body.password, 12);
  user.resetTokenHash = undefined;
  user.resetExpires = undefined;
  user.refreshSessions = [];
  await user.save();
  sendOk(res, { reset: true });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) throw new ApiError(404, 'User not found');
  if (req.body.firstName) user.firstName = req.body.firstName;
  if (req.body.lastName) user.lastName = req.body.lastName;
  if (req.body.phone && req.body.phone !== user.phone) {
    user.phone = req.body.phone;
    user.phoneVerified = false;
  }
  await user.save();
  sendOk(res, { user: publicUser(user) });
});
