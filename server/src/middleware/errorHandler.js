import mongoose from 'mongoose';
import { ZodError } from 'zod';
import { ApiError } from '../utils/ApiError.js';

export function notFound(req, res) {
  res
    .status(404)
    .json({ success: false, message: `Route not found: ${req.method} ${req.originalUrl}` });
}

export function errorHandler(err, req, res, _next) {
  if (err?.name === 'MulterError' || err?.message === 'Upload a JPG, PNG, WEBP, or PDF') {
    return res.status(400).json({ success: false, message: err.message });
  }

  if (err instanceof ZodError) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: err.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
    });
  }

  if (err instanceof mongoose.Error.ValidationError) {
    return res.status(400).json({ success: false, message: err.message });
  }

  if (err?.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || 'value';
    return res.status(409).json({ success: false, message: `That ${field} is already in use.` });
  }

  const status = err instanceof ApiError ? err.statusCode : err.statusCode || 500;
  if (status >= 500) {
    console.error(err);
  }
  return res.status(status).json({
    success: false,
    message: status >= 500 ? 'Something went wrong' : err.message,
    details: err instanceof ApiError ? err.details : undefined,
  });
}
